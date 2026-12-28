# 악보 오르간

악보 사진을 올리면 음표를 읽어 오르간 소리로 들려주는 사이트입니다. 서버, API 키, 토큰이 필요 없고 사진은 보는 사람의 기기 안에서만 처리됩니다.

## 깃허브에 올리기

1. 압축을 풉니다. **압축 파일째로 올리면 사이트가 되지 않습니다.**
2. GitHub에서 새 저장소를 **Public**으로 만듭니다.
3. 저장소에서 **Add file > Upload files**를 누르고, 압축을 푼 폴더 **안에 있는 것 전부**(index.html, models, py 등)를 끌어다 놓은 뒤 **Commit changes**를 누릅니다. `index.html`이 저장소 맨 위에 보여야 합니다. 업로드가 멈추면 `models`, `py`, 나머지 순서로 나눠 올리세요.
4. **Settings > Pages**에서 Source를 **Deploy from a branch**, Branch를 **main**, 폴더를 **/(root)**로 고르고 **Save**를 누릅니다.
5. 몇 분 뒤 `https://내아이디.github.io/저장소이름/` 에서 열립니다.

파일마다 25MB보다 작게 나눠 두어 웹 화면으로도 올릴 수 있습니다. `.nojekyll`은 숨김 파일이라 안 보일 수 있는데, 없어도 됩니다.
index.html을 두 번 눌러 바로 열면 사진 읽기는 되지 않습니다. 반드시 웹 주소로 여세요.

## 홈 화면에 추가하기

- 아이폰: 사파리로 사이트를 열고 공유 버튼 > 홈 화면에 추가
- 안드로이드: 크롬으로 사이트를 열고 메뉴(⋮) > 홈 화면에 추가 또는 앱 설치

저장한 악보는 그 기기의 그 브라우저(또는 홈 화면 앱) 안에만 있습니다. 브라우저의 사이트 데이터를 지우면 함께 지워집니다.

## 라이선스

- 악보 인식: Uses homr (https://github.com/liebharc/homr), licensed under AGPL-3.0. 소스는 `py/homr.zip`에 고치지 않은 채로 들어 있고, 연결 코드는 `py/driver.py`입니다.
- 인식 모델(`models/`): homr의 가중치, CC BY-SA 4.0. segnet, encoder, numbers는 큰 가중치를 16비트로 바꾸고, 모든 모델을 조각으로 나눴습니다.
- 이 저장소의 `py/driver.py`, `reader.js`, `index.html`도 AGPL-3.0으로 공개합니다.
- 그 밖에 Pyodide(MPL-2.0), ONNX Runtime(MIT), OpenCV(Apache-2.0), NumPy(BSD-3-Clause), Pillow(MIT-CMU), VexFlow(MIT)를 담고 있습니다.
