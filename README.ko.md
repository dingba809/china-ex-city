# 중국 도시 레벨

<p align="center"><a href="README.md">简体中文</a> · <a href="README.en.md">English</a> · <a href="README.ja.md">日本語</a> · <b>한국어</b></p>

가 본 중국 도시를 모두 표시하고 나만의 여행 지도를 만들어 보세요.

**온라인에서 사용하기: [china.loveyou.moe/ko/](https://china.loveyou.moe/ko/)**

<p align="center"><img src="docs/readme/ko/country.jpg" alt="전국 화면: 가 본 도시가 등급별로 칠해져 있고, 왼쪽 아래에 레벨과 등급별 개수가 표시되어 있다" width="720"></p>

## 기능

### 전국 ⇄ 성, 2단계 지도

전국 화면에서 성을 클릭하면 지도가 그 성으로 부드럽게 확대되고, 도시마다 등급을 매길 수 있습니다. 이웃한 성을 클릭하면 바로 넘어갑니다. 바다를 클릭하거나, 뒤로 가기·Esc 키를 누르거나, 최소 배율에서 한 번 더 축소하면 전국 화면으로 돌아옵니다. 마우스 휠, 트랙패드, 두 손가락 확대·축소를 지원합니다.

<p align="center"><img src="docs/readme/ko/province.jpg" alt="성 화면: 저장성의 도시들이 등급별로 칠해져 있고, 오른쪽에 붓과 도시 목록이 있다" width="600"></p>

### 5단계 등급

등급의 이름과 기준은 일본 여행 지도의 고전인 [JapanEx(制県レベル)](https://zhung.com.tw/japanex/)를 따릅니다:

| 등급 | 의미 | 점수 |
|---|---|---|
| 거주 | 살았음 | 5 |
| 숙박 | 묵었음 | 4 |
| 방문 | 구경했음 | 3 |
| 하차 | 내려 봤음(휴식, 환승 등) | 2 |
| 통과 | 지나갔음 | 1 |

도시는 등급에 따라 칠해지고, 모든 도시의 점수를 더한 값이 내 **레벨**이 됩니다. 성 화면에서 ‘붓’으로 등급을 골라 두면 도시를 연달아 누르기만 해도 성 하나를 금방 칠할 수 있습니다.

### 공유용 이미지

- **전국 화면**: 레벨과 등급별 개수가 들어간 전국 여행 지도를 저장합니다.
- **성 화면**: 모든 도시 이름이 들어간 세로형 ‘○○ 정복’ 이미지를 저장합니다. 성의 모든 도시를 칠하면 ‘완전 정복’ 도장이 찍힙니다.

<table align="center">
  <tr>
    <td align="center"><img src="docs/readme/ko/export-country.jpg" alt="전국 지도" width="340"></td>
    <td align="center"><img src="docs/readme/ko/export-province.jpg" alt="성 지도: 저장성의 모든 도시가 칠해지고 완전 정복 도장이 찍혀 있다" width="240"></td>
  </tr>
  <tr>
    <td align="center">전국 지도</td>
    <td align="center">성 지도</td>
  </tr>
</table>

### 업적

오른쪽 위의 트로피 버튼을 누르면 업적 페이지가 열립니다. 업적 50개가 6개 분류로 나뉘어 브론즈·실버·골드·레전드 4단계 희귀도의 카드로 표시됩니다. 도시를 표시하면 자동으로 달성되고, 새로 달성한 카드에는 NEW 표시가 붙습니다. 카드를 누르면 크게 볼 수 있습니다.

<p align="center"><img src="docs/readme/ko/achievements.jpg" alt="업적 페이지: 달성한 카드에는 희귀도가 붙고, 미달성 카드에는 진행도가 표시된다" width="600"></p>

### 링크로 공유

오른쪽 위의 공유 버튼으로 닉네임을 넣은 링크를 만들 수 있습니다. 복사해서 친구에게 보내기만 하면 됩니다. 휴대폰에서는 시스템 공유 메뉴가 바로 열립니다.

링크를 연 친구는 **보기 모드**에서 내 지도, 레벨, 등급별 개수, 업적을 볼 수 있고 각 성을 열어 볼 수도 있습니다. 보기 모드는 읽기 전용이라 친구 자신의 표시는 바뀌지 않습니다. 아래 버튼을 누르면 자기 지도를 만들기 시작할 수 있습니다.

<table align="center">
  <tr>
    <td align="center"><img src="docs/readme/ko/share.jpg" alt="공유 창: 닉네임을 입력하고 링크를 복사한다" width="220"></td>
    <td align="center"><img src="docs/readme/ko/view.jpg" alt="보기 모드: 친구가 링크를 열었을 때 보이는 화면" width="220"></td>
  </tr>
  <tr>
    <td align="center">공유 링크 만들기</td>
    <td align="center">친구가 보는 보기 모드</td>
  </tr>
</table>

### 이동 기록 가져오기

다른 사이트나 앱에 이동 기록이 있다면 통계 패널의 ‘가져오기’에서 내보낸 파일을 고르거나 끌어다 놓으세요. 도시마다 묵은 밤의 수와 머문 시간으로 등급을 자동으로 정합니다:

- 경로 파일: GPX, KML / KMZ, TCX, FIT, GeoJSON, NMEA, IGC, 위치 기록 앱의 CSV
- Google 지도 타임라인(휴대폰의 Timeline.json, Google Takeout 위치 기록), Fog of World(.fwss 스냅샷이나 Sync 폴더)
- 압축 파일(.zip, .gz)과 여러 파일도 한 번에 가져올 수 있습니다
- **Immich 사진 라이브러리**: 직접 운영하는 Immich 서버에서 사진 GPS와 촬영 시각을 바로 불러오거나, 오프라인 스크립트로 내보낸 JSON을 끌어다 놓아 가져올 수 있습니다

가져오기 전에 미리보기에서 판정 기준(느슨하게 / 표준 / 엄격하게) 전환, 도시별 등급 변경, ‘세부 설정’에서 기준값과 좌표계 조정을 한 뒤 합치기나 바꾸기를 고릅니다. 경로는 브라우저 안에서만 계산하고 업로드하지 않으며, 도시와 등급만 저장합니다.

### Immich 사진 연동

- **API 가져오기 및 사진 모드**: ‘가져오기 → Immich에서 가져오기’에서 서버 주소와 API 키(`asset.read` 권장, 미리보기는 `asset.view` 선택, 좌표만 빠르게 가져오려면 `map.read`도 가능)를 입력합니다. 3단계 자동 전환(월별 타임라인 → 메타데이터 검색 → 지도 마커)으로 위치 정보가 있는 사진을 불러오며, 날짜 범위·보관함·파트너 공유 필터와 띄엄띄엄 찍힌 사진에 맞춘 ‘사진 모드’ 기준(촬영 일수, 날짜 범위, 하루 체류 폭)으로 도시 등급을 계산합니다.
- **지도에서 사진 바로 보기**: 가져오기 후에는 성 화면 상단 버튼, 도시 목록의 사진 표시 점, 도시 선택 창에서 해당 성·도시의 사진 창을 열 수 있으며, 3단계로 자동 대응합니다:
  1. 실제 수집한 `city`/`state` 태그(없으면 영문 지명으로 대체) 기반의 Immich 검색 링크(`/search?query=...`);
  2. `asset.view` 권한이 있는 API 키가 저장되어 있고 연결 가능하면 지연 로딩 썸네일 그리드 표시;
  3. 키 미저장·권한 부족·CORS 차단 시 촬영 날짜별 `/photos/{id}` 원문 직링크 목록으로 자동 전환.
- **오프라인 내보내기 스크립트(CORS 설정 불필요)**: 외부 의존성이 없는 스크립트(Node.js 22+)로 좌표와 사진 인덱스를 JSON으로 저장해 웹 페이지에 끌어다 놓을 수 있습니다:

```bash
IMMICH_URL="http://192.168.1.10:2283" IMMICH_API_KEY="YOUR_KEY" \
  node scripts/immich-export.mjs -o immich-footprint.json
```

- **로컬 격리**: Immich 서버 주소, 선택적으로 기억하는 API 키, 도시별 사진 인덱스는 이 브라우저의 `localStorage`와 `IndexedDB`에만 저장됩니다. 공유 링크나 JSON 백업에 포함되지 않고 보기 모드에도 노출되지 않으며, 가져오기 화면에서 한 번에 지울 수 있습니다.

### 데이터 저장

표시한 데이터는 내 브라우저에만 저장되고 서버로 전송되지 않습니다. 기기를 바꾸거나 브라우저 데이터를 지우기 전에 JSON 파일로 내보내 두면, 나중에 가져와서 복원할 수 있습니다. 중국어·영어·일본어·한국어 네 가지 버전은 데이터, 링크, 백업이 모두 같습니다. Immich 설정과 사진 인덱스도 이 브라우저에만 저장되며 공유 링크나 백업 파일로 내보내지지 않습니다.

## 370개 도시를 세는 방법

여기서 말하는 ‘도시’는 **지급 행정구역**과, 그와 마찬가지로 하나의 지역으로 보는 단위입니다. 중국의 행정구역 구분에 따라 모두 370개입니다:

| 종류 | 개수 | 설명 |
|---|---|---|
| 지급시 | 293 | 항저우, 쑤저우, 싼사 등 |
| 자치주 | 30 | 옌볜, 다리, 이리 등 |
| 지구 | 7 | 다싱안링, 아리, 아커쑤, 카스, 허톈, 타청, 아러타이 |
| 맹 | 3 | 싱안맹, 시린궈러맹, 아라산맹 |
| **여기까지 합계: 지급 행정구역** | **333** | |
| 성 직할 현급 단위 | 30 | 어느 지급시에도 속하지 않아 따로 셉니다: 허난성 지위안, 후베이성 셴타오·첸장·톈먼·선눙자 임구, 하이난성 충하이·원창 등 시와 현 15곳, 신장 생산건설병단 스허쯔 등 10개 시 |
| 직할시·특별행정구·대만 | 7 | 베이징, 톈진, 상하이, 충칭, 홍콩, 마카오, 대만은 각각 하나로 세고 구·현으로 나누지 않습니다 |
| **합계** | **370** | |

참고:

- **현급시는 따로 세지 않습니다**: 쿤산, 이우, 장자강은 각각 쑤저우, 진화, 쑤저우에 속하므로 그 도시를 표시하면 됩니다.
- **직할시는 구·현으로 나누지 않습니다**: 베이징의 어느 구에 갔든 베이징에 간 것으로 칩니다.
- **이름은 한국어에서 익숙한 표기를 따릅니다**: 목록은 중국의 행정구역 구분을 따르지만, 표기는 한국어 관습에 맞췄습니다(티베트, 내몽골 등). 표준 표기(시짱), 한자음(북경·상해·장가계 등), 중국어 간체자와 병음으로도 검색할 수 있습니다.
- **행정구역은 데이터 수집 시점 기준입니다**: 경계 데이터는 Alibaba DataV GeoAtlas에서 가져왔으며, 이후 바뀐 내용은 다음 업데이트에 반영합니다.

## 로컬에서 실행하기

정적 사이트라서 Node.js 22.12 이상만 있으면 됩니다:

```bash
npm ci
npm run dev                  # http://localhost:5173/ko/
node tests/immich.test.mjs   # Immich 연동 및 다국어 누락 테스트 실행
npm run build                # 중국어판과 모든 언어판을 빌드
```

`npm run dev`에는 개발 환경에서만 동작하는 로컬 프록시(`/__immich_proxy`, 배포 `dist/`에는 포함되지 않음)가 내장되어 있어 CORS나 내부망 HTTP 제약 없이 Immich 연동을 테스트할 수 있습니다.

언어마다 별도 폴더(`/en/`, `/ja/`, `/ko/`)로 따로 빌드되며, 글꼴과 지명 배치도 언어별로 따로 맞춰져 있습니다. 번역은 `i18n/<언어>/`에 있습니다.

## 자체 호스팅 배포 (Docker / Nginx)

[`.github/workflows/release-dist.yml`](.github/workflows/release-dist.yml)이 `main` 푸시, `v*` 태그, 수동 실행 시 자동으로 테스트와 4개 언어 빌드를 수행하고 `china-ex-city-dist.tar.gz`와 `.sha256`을 GitHub Releases(`releases/latest`)에 배포합니다.

서버에 Node.js를 설치할 필요 없이 [`deploy/install.sh`](deploy/install.sh)로 한 번에 배포·업데이트할 수 있습니다:

```bash
# Docker 모드(권장: nginx:alpine 컨테이너 실행) + 동일 출처 Immich 리버스 프록시(CORS 불필요)
curl -fsSL https://raw.githubusercontent.com/dingba809/china-ex-city/main/deploy/install.sh \
  | bash -s -- --docker -p 9000 --immich http://192.168.1.10:2283

# 호스트 Nginx 모드(미설치 시 자동 설치 및 설정)
curl -fsSL https://raw.githubusercontent.com/dingba809/china-ex-city/main/deploy/install.sh \
  | bash -s -- -p 9000 --immich http://192.168.1.10:2283
```

`--immich` 옵션을 주면 Nginx가 `/immich-api/api/` 요청을 지정한 고정 Immich 서버로만 전달하고 `/immich-proxy.json`을 제공합니다. 프런트엔드가 열릴 때 자동으로 감지해 사용하므로 Immich 설정을 바꾸거나 오픈 프록시를 열 필요가 없습니다. 같은 명령을 다시 실행하면 `dist/`가 최신 릴리스로 원자적으로 갱신됩니다.

| 옵션 | 설명 |
|---|---|
| `-p, --port <포트>` | 리스닝 포트(기본값 `8088`) |
| `-d, --dir <경로>` | 설치 경로(기본값 `/opt/china-ex-city`) |
| `--docker` | `nginx:alpine` 컨테이너로 제공(`--image` / `--name` 지원) |
| `--immich <주소>` | 고정 업스트림 동일 출처 Immich 리버스 프록시 설정(CORS 불필요) |
| `--mirror <접두사>` | GitHub 다운로드 미러 접두사 |
| `--tarball <파일>` | 로컬 `china-ex-city-dist.tar.gz` 파일로 오프라인 설치 |
| `--no-nginx` / `--force-nginx` / `--uninstall` | 정적 파일만 배포 / 기존 Nginx 설정 덮어쓰기 / 제거 |

## 크레딧

[itorr/china-ex](https://github.com/itorr/china-ex)에서 영감을 받았습니다. 등급의 이름과 기준은 [JapanEx](https://zhung.com.tw/japanex/)를 따릅니다. 코드는 [MIT](LICENSE) 라이선스로 공개되어 있으며, 글꼴과 지도 데이터의 라이선스는 [NOTICE](NOTICE)를 참고하세요.
