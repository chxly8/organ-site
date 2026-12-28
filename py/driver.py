"""homr를 브라우저에서 돌리는 연결 코드. homr 자체는 고치지 않는다.
모델 계산은 JavaScript(onnxruntime-web)가 비동기로 하므로, 결과가 아직 없으면
Need를 던지고 계산이 끝난 뒤 같은 단계를 다시 실행한다."""
import sys, types, json, copy, hashlib
import xml.etree.ElementTree as ET
import numpy as np

class Need(Exception):
    def __init__(self, kind, key, data): self.kind, self.key, self.data = kind, key, data

cache = {}

class InferenceSession:
    def __init__(self, path, **_):
        self.kind = 'numbers' if 'numbers' in path else 'pieces' if 'pieces' in path else 'relations'
    def run(self, _outputs, inputs):
        key = self.kind + hashlib.md5(b''.join(np.ascontiguousarray(v).tobytes() for v in inputs.values())).hexdigest()
        if key not in cache: raise Need(self.kind, key, inputs)
        return cache[key]
    def get_providers(self): return []

ort = types.ModuleType('onnxruntime')
ort.InferenceSession = InferenceSession; ort.OrtValue = object
ort.get_available_providers = lambda: ['CPUExecutionProvider']
sys.modules['onnxruntime'] = ort
for name, attrs in {'homr.title_detection': ['detect_title', 'download_ocr_weights'], 'homr.pdf_utils': ['render_pdf_to_image'], 'homr.download_utils': ['download_file', 'unzip_file']}.items():
    m = types.ModuleType(name)
    for a in attrs: setattr(m, a, lambda *a, **k: None)
    sys.modules[name] = m
# homr는 lzma를 디스크 캐시에만 쓴다. 여기서는 캐시를 쓰지 않고 Pyodide 기본 구성에도 없다.
lz = types.ModuleType('lzma'); lz.LZMAError = type('LZMAError', (Exception,), {}); sys.modules.setdefault('lzma', lz)
import homr
homr.download_utils = sys.modules['homr.download_utils']

from homr import main as hm, staff_parsing, simple_logging
from homr.segmentation import inference_segnet as seg
from homr.system_repair import repair_systems
from homr.music_xml_generator import generate_xml, last_time_signatures, XmlGeneratorArguments
from homr.transformer.configs import Config
from homr.transformer.vocabulary import EncodedSymbol, is_upper_or_has_no_position

config = Config()
inv = [{v: k for k, v in getattr(config, n + '_vocab').items()} for n in ('rhythm', 'pitch', 'lift', 'position', 'articulation', 'slur')]

class Patches:
    """모든 조각을 모아 한 번에 계산을 부탁한다."""
    def __init__(self): self.pending, self.done = [], None
    def run(self, batch):
        if self.done is None:
            self.pending.extend(batch); return np.zeros((len(batch), 320, 320), np.int64)
        out, self.done = self.done[:len(batch)], self.done[len(batch):]
        return out
seg_inference = seg.inference
def inference(*a, **k):
    out = seg_inference(*a, **k)
    if seg._segnet_inference.pending: raise Need('segnet', None, seg._segnet_inference.pending)
    return out
seg.inference = inference

prepare = staff_parsing.prepare_staff_image
prepared = {}
def prepare_cached(debug, index, *a, **k):
    if index not in prepared: prepared[index] = prepare(debug, index, *a, **k)
    image, staff, to_page = prepared[index]
    return image.copy(), staff, to_page
staff_parsing.prepare_staff_image = prepare_cached
def read_staff(staff, staff_image, config):
    key = 'staff' + hashlib.md5(staff_image.tobytes()).hexdigest()
    if key not in cache: raise Need('staff', key, staff_image)
    r = copy.deepcopy(cache[key])
    return r if staff.is_grandstaff else [s for s in r if is_upper_or_has_no_position(s.position)]
staff_parsing.parse_staff_tromr = read_staff

times = None

async def read_page(path, js, first):
    """사진 한 장 -> MusicXML과 악보 줄 위치"""
    global times
    cache.clear(); prepared.clear()
    if first: times = None
    patches = seg._segnet_inference = Patches()
    total = done = 0
    async def solve(f):
        nonlocal done
        while True:
            try: return f()
            except Need as e:
                if e.kind == 'segnet':
                    outs = []
                    for i, p in enumerate(e.data):
                        js.progress('segnet', i, len(e.data))
                        r = await js.segnet(np.ascontiguousarray(p, np.float32).ravel())
                        outs.append(np.asarray(r.to_py()).astype(np.int64).reshape(320, 320))
                    patches.done, patches.pending = np.stack(outs), []
                elif e.kind == 'staff':
                    js.progress('staff', done, total)
                    r = (await js.staff(np.ascontiguousarray(e.data, np.uint8).ravel())).to_py()
                    done += 1
                    syms = []
                    for t in r:
                        w = [inv[k][int(t[k])] for k in range(6)]
                        syms.append(EncodedSymbol(rhythm=w[0], pitch=w[1], lift=w[2], position=w[3], articulation=w[4], slur=w[5], coordinates=np.array([[t[6], t[7]]])))
                    cache[e.key] = syms
                else:
                    names = list(e.data); arrs = [np.ascontiguousarray(e.data[n], np.float32) for n in names]
                    r = await js.small(e.kind, json.dumps([[n, a.shape] for n, a in zip(names, arrs)]), *[a.ravel() for a in arrs])
                    cache[e.key] = [np.asarray(d.to_py(), np.float32).reshape(s.to_py()) for d, s in r]
    cfg = hm.ProcessingConfig(False, False, False, False, -1, False, False, False, False)
    single = await solve(lambda: hm.detect_single_staffs(path, cfg))
    js.release('segnet')
    systems = await solve(lambda: hm.group_staffs(single.predictions, single.staffs))
    systems = repair_systems(single.debug, systems)
    boxes = []
    for s in systems:
        u = float(np.mean([t.average_unit_size for t in s.staffs]))
        x0, x1 = min(t.min_x for t in s.staffs), max(t.max_x for t in s.staffs)
        y0, y1 = min(t.min_y for t in s.staffs), max(t.max_y for t in s.staffs)
        c = [single.to_input_image((x, y)) for x in (x0 - 3 * u, x1 + 2 * u) for y in (y0 - 5 * u, y1 + 5 * u)]
        boxes.append([float(min(p[0] for p in c)), float(min(p[1] for p in c)), float(max(p[0] for p in c)), float(max(p[1] for p in c))])
    total = sum(len(s.staffs) for s in systems)
    voices = await solve(lambda: staff_parsing.parse_staffs(single.debug, systems, single.predictions.preprocessed, Config(), page_to_input_image=single.to_input_image))
    root = generate_xml(XmlGeneratorArguments(), voices, '', times)
    times = last_time_signatures(root)
    return json.dumps({'xml': ET.tostring(root, encoding='unicode'), 'boxes': boxes})
