// 악보 인식 작업자: Pyodide(homr) + onnxruntime-web. 모든 계산은 이 기기 안에서 한다.
importScripts('ort/ort.wasm.min.js','py/pyodide.js');
{ // 블록 안에 두어야 Pyodide가 살피는 전역 이름(read 등)과 겹치지 않는다
ort.env.wasm.wasmPaths=new URL('ort/',location.href).href;
ort.env.wasm.numThreads=self.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||2):1;
let index,py,read,got=0,all=0;
const sess={};
const say=(stage,i,n)=>postMessage({type:'progress',stage,i,n});
async function model(name){
  if(sess[name])return sess[name];
  index=index||await (await fetch('models/index.json')).json();
  const [parts,size]=index[name],buf=new Uint8Array(size);let at=0;
  for(let i=0;i<parts;i++){const r=await fetch(`models/${name}.${i}.bin`);if(!r.ok)throw Error('모델 파일을 받지 못했습니다: '+r.url);const rd=r.body.getReader();for(;;){const {done,value}=await rd.read();if(done)break;buf.set(value,at);at+=value.length;got+=value.length;say('download',got,all)}}
  if(at!==size)throw Error('모델 파일이 온전하지 않습니다: '+name);
  return sess[name]=await ort.InferenceSession.create(buf,{executionProviders:['wasm']});
}
const F=(d,s)=>new ort.Tensor('float32',d,s);
const big=py=>{const b=py.getBuffer?py.getBuffer('f32'):null;if(!b)return py;const d=new Float32Array(b.data);b.release();return d};
const js={
  progress:say,
  release:async n=>{const s=sess[n];delete sess[n];await s?.release()},
  segnet:async p=>{const s=await model('segnet'),o=await s.run({[s.inputNames[0]]:F(big(p),[1,3,320,320])});return Uint8Array.from(Object.values(o)[0].data,Number)},
  small:async(kind,spec,...a)=>{const s=await model(kind),feed={};JSON.parse(spec).forEach(([n,sh],i)=>feed[n]=F(big(a[i]),sh));const o=await s.run(feed);return s.outputNames.map(n=>[Float32Array.from(o[n].data),[...o[n].dims]])},
  staff:async img=>{
    const b=img.getBuffer(),g=new Float32Array(b.data.length);for(let i=0;i<g.length;i++)g[i]=(b.data[i]/255-.7931)/.1738;b.release();
    const enc=await model('encoder'),dec=await model('decoder');
    const ctx=(await enc.run({input:F(g,[1,1,256,1280])})).output,[,,dim]=ctx.dims,one=F(ctx.data.slice(0,dim),[1,1,dim]);
    const I=v=>new ort.Tensor('int64',BigInt64Array.of(BigInt(v)),[1,1]),N=32,out=[];
    const names=['out_rhythms','out_pitchs','out_lifts','out_positions','out_articulations','out_slurs'];
    let c=Array.from({length:N},()=>F(new Float32Array(0),[1,8,0,64])),t=[1,0,0,0,0,0];
    for(let step=0;step<608;step++){
      const f={rhythms:I(t[0]),pitchs:I(t[1]),lifts:I(t[2]),articulations:I(t[4]),slurs:I(t[5]),context:step?one:ctx,cache_len:new ort.Tensor('int64',BigInt64Array.of(BigInt(step)),[1])};
      c.forEach((x,i)=>f['cache_in'+i]=x);
      const o=await dec.run(f);
      t=names.map(n=>{const d=o[n].data,k=o[n].dims.at(-1),s=d.length-k;let b=0;for(let i=1;i<k;i++)if(d[s+i]>d[s+b])b=i;return b});
      if(t[0]===2)break;
      out.push([...t,Number(o.attention.data[0]),Number(o.attention.data[1])]);
      c=c.map((_,i)=>o['cache_out'+i]);
    }
    return out;
  }};
async function boot(){
  index=await (await fetch('models/index.json')).json();all=Object.values(index).reduce((a,[,s])=>a+s,0);
  say('boot',0,1);
  py=await loadPyodide({indexURL:new URL('py/',location.href).href});
  await py.loadPackage(['numpy','opencv-python','pillow','typing-extensions'],{messageCallback(){},errorCallback:console.warn});
  py.setStderr({batched(){}});
  py.unpackArchive(await (await fetch('py/homr.zip')).arrayBuffer(),'zip',{extractDir:'/lib/homr'});
  const src=await (await fetch('py/driver.py')).text();
  py.FS.writeFile('/lib/homr/driver.py',src);
  await py.runPythonAsync("import sys\nsys.path.insert(0,'/lib/homr')\nimport driver");
  read=py.pyimport('driver').read_page;
}
let ready=null;
onmessage=async e=>{
  const {id,png,first}=e.data;
  try{
    await (ready=ready||boot());
    py.FS.writeFile('/page.png',new Uint8Array(png));
    postMessage({type:'done',id,...JSON.parse(await read('/page.png',js,first))});
  }catch(err){const m=String(err?.message||err);console.error(m);postMessage({type:'error',id,none:/NoStaffDetected/.test(m),message:m.trim().split('\n').pop()})}
};
}
