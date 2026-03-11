# 서울 대중교통 유동인구 지도

서울시 전체를 대상으로 버스정류장과 지하철역의 시간대별 승하차 인원을 한 지도에서 탐색하는 Vite + React 웹앱입니다.  
Leaflet 지도에서 확대/축소/이동을 하면 현재 화면(viewport) 안에 보이는 지점만 다시 계산해서 TOP 랭킹을 보여줍니다.

기본 포함 데이터는 `sample` 키로 생성한 실제 공공데이터 기반 결과입니다.  
중요한 차이는, 전처리 시 **유동량이 있는 지점만 남기지 않고 서울 전체 실제 정류장/역 좌표를 모두 유지한 뒤** 월별 승하차 값을 합치는 구조라는 점입니다.

## 주요 기능

- 서울 전체 지도 기본 범위
- 버스 / 지하철 / 통합 보기 토글
- 시간대 선택
- 랭킹 기준 3종
  - 현재 화면 기준
  - 자치구 기준
  - 서울 전체 기준
- 자치구 필터
- 마커 클릭 / 랭킹 클릭 상세 패널
- 시간대별 추이 차트
- 현재 화면 안의 버스 / 지하철 / 전체 지점 수 요약
- 현재 화면 안의 실제 지점 수와 현재 지도에 표시 중인 클러스터 수 분리 표시
- 저줌에서는 자치구 집계, 중간 줌에서는 클러스터, 고줌에서는 개별 지점 표시
- 데이터 없음 / JSON 로딩 실패 안내 메시지
- 개발 모드 디버그 패널

## 기술 스택

- React
- Vite
- JavaScript
- Leaflet
- Recharts
- react-leaflet-cluster

## 데이터 출처

핵심 승하차 데이터와 좌표 파일은 아래 공공데이터를 사용합니다.

- [서울시 버스노선별 정류장별 시간대별 승하차 인원 정보](https://data.seoul.go.kr/dataList/OA-12913/S/1/datasetView.do)
- [서울시 지하철 호선별 역별 시간대별 승하차 인원 정보](https://data.seoul.go.kr/dataList/OA-12252/S/1/datasetView.do)
- [서울시 버스노선별 정류장별 승하차 인원 정보 / 좌표 파일 포함](https://data.seoul.go.kr/dataList/OA-12912/S/1/datasetView.do)
- [서울교통공사 1-8호선 역사 좌표(위경도) 정보](https://data.seoul.go.kr/dataList/OA-22534/F/1/datasetView.do)
- [서울교통공사 9호선 2_3단계 역사 좌표(위경도) 정보](https://data.seoul.go.kr/dataList/OA-22447/F/1/datasetView.do)

자치구 경계는 지도 필터링용 보조 데이터로 [southkorea/seoul-maps](https://github.com/southkorea/seoul-maps) GeoJSON을 사용합니다.

## 설치 방법

```bash
npm install
```

## .env 설정 방법

이 프로젝트는 **브라우저에서 API 키를 직접 쓰지 않습니다.**

- 권장 환경변수: `SEOUL_API_KEY`
- fallback 지원: `VITE_SEOUL_API_KEY`

이유:

- 승하차 원본 데이터 수집은 `scripts/` 아래 Node 스크립트에서 처리합니다.
- 프론트엔드는 전처리된 JSON만 읽습니다.
- 그래서 기본 설정은 `SEOUL_API_KEY`입니다.
- 다만 이미 `VITE_SEOUL_API_KEY`로 저장해 둔 경우, 데이터 스크립트는 그 값도 fallback으로 읽습니다.

`.env.example`을 복사해 `.env`를 만들고 값을 넣으세요.

```bash
cp .env.example .env
```

예시:

```env
SEOUL_API_KEY=발급받은_서울열린데이터_API_KEY
SEOUL_TARGET_MONTH=202602
```

`SEOUL_TARGET_MONTH`는 선택 사항입니다. 비워 두면 기본적으로 전월 데이터를 조회합니다.

## 실행 방법

```bash
npm run dev
```

브라우저에서 Vite가 표시한 주소를 열면 됩니다.

## 데이터 수집 및 전처리 실행 순서

### 1. 전체 데이터 수집 + 전처리 한 번에 실행

```bash
npm run data:all
```

이 명령은 아래 순서로 실행됩니다.

1. 자치구 경계 GeoJSON 다운로드
2. 버스 정류장 좌표 파일 다운로드
3. 지하철 역사 좌표 파일 다운로드
4. 버스 시간대별 승하차 데이터 조회
5. 지하철 시간대별 승하차 데이터 조회
6. 버스/지하철 공통 스키마로 정규화
7. 실제 모든 버스정류장 / 지하철역 좌표를 유지한 상태로 flow 병합
8. 자치구별 집계 생성
9. `public/data/processed`에 배포용 JSON 복사

버스 전처리 기준:

- 정류장 위치 마스터의 `NODE_ID(노드ID)`를 기본 키로 사용합니다.
- 버스 승하차 raw의 `STOPS_ID`를 우선 조인하고, 실패하면 `STOPS_ARS_NO -> STTN_NO`로 한 번 더 매칭합니다.
- 노선별 raw 행을 정류장 기준으로 다시 묶고, 각 시간대는 `승차 + 하차`로 합산합니다.

지하철 전처리 기준:

- raw 지하철 승하차 데이터에는 대체로 `stationCode`가 없어서, 기본 조인 키는 `호선 + 정규화된 역명`입니다.
- 역명 정규화에서는 공백 제거, `역` 접미어 제거, 괄호 부역명 제거를 적용합니다.
- 공식 위치 마스터에 바로 매칭되는 역만 우선 사용하고, 외부 지오코딩은 `SEOUL_ENABLE_SUBWAY_GEOCODE=1`일 때만 수행합니다.

### 2. 단계별로 따로 실행하고 싶을 때

```bash
npm run data:districts
npm run data:bus-stops
npm run data:subway-stations
npm run data:bus-flow
npm run data:subway-flow
npm run data:process
```

### 3. 샘플 모드로 빠르게 확인하고 싶을 때

서울열린데이터 API가 없어도, 공공 샘플키로 일부 실제 데이터를 받아 화면을 확인할 수 있습니다.

```bash
SEOUL_API_KEY=sample npm run data:all
```

현재 저장된 기본 `public/data/processed`도 이 샘플 모드로 생성되어 있습니다.

주의:

- `sample` 키는 버스 유동량 커버리지가 매우 낮습니다.
- 현재 기본 샘플 데이터는 버스정류장 11,005곳 중 23곳만 유동량을 포함합니다.
- 그래서 버스정류장을 클릭했을 때 0이 많이 보일 수 있습니다.
- 실제 서비스용 확인은 반드시 실 API 키로 `npm run data:all`을 다시 실행하세요.

## 원본(raw) / 결과(processed) 구조

```text
data/
  raw/
    bus/
      bus-stops.xlsx
      bus-flow-YYYYMM.json
    subway/
      subway-1-8.csv
      subway-9.csv
      subway-flow-YYYYMM.json
    support/
      seoul-districts.geojson
      subway-geocode-cache.json
  processed/
    all_points.json
    district_summary.json
    metadata.json
public/
  data/
    processed/
      all_points.json
      district_summary.json
      metadata.json
    support/
      seoul-districts.geojson
```

## 앱이 기대하는 JSON 구조

### `all_points.json`

```json
[
  {
    "id": "bus:100000001",
    "name": "종로2가사거리",
    "type": "bus",
    "district": "종로구",
    "lat": 37.5697641508,
    "lng": 126.9877861534,
    "flows": {
      "05-06": 123,
      "06-07": 456
    },
    "boarding": {
      "05-06": 70
    },
    "alighting": {
      "05-06": 53
    },
    "lines": ["100", "143"]
  }
]
```

시간대 키는 현재 아래 형식을 기본으로 사용합니다.

```json
{
  "flows": {
    "05-06": 120,
    "06-07": 340,
    "07-08": 510
  }
}
```

프론트에서는 `selectedHour`와 JSON 키가 조금 다르더라도 정규화해서 찾습니다.

- `07-08`
- `07:00-08:00`

둘 중 하나여도 같은 시간대로 처리되도록 `resolveFlowKey()`를 사용합니다.

### `district_summary.json`

```json
[
  {
    "district": "중구",
    "centroid": { "lat": 37.56, "lng": 126.99 },
    "pointCount": 120,
    "busCount": 80,
    "subwayCount": 40,
    "flows": {
      "all": { "08-09": 120000 },
      "bus": { "08-09": 50000 },
      "subway": { "08-09": 70000 }
    }
  }
]
```

## 버스 데이터 재집계 방식

버스 API 원본은 `노선별 + 정류장별` 구조입니다.  
전처리 단계에서 `STOPS_ID` 기준으로 묶고, 같은 정류장에 대해 시간대별 승차/하차를 모두 합산합니다.

현재 버스 전처리 기준은 아래와 같습니다.

- 위치 원본 기본 키: `NODE_ID(노드ID)`
- 버스 flow 원본 기본 키: `STOPS_ID`
- fallback 키: `STOPS_ARS_NO -> STTN_NO`
- 즉, 먼저 `NODE_ID === STOPS_ID`로 조인하고
- 안 맞는 경우 `정규화한 ARS-ID(STOPS_ARS_NO, STTN_NO)`로 한 번 더 조인합니다.
- 시간대별 최종 값은 `flows["08-09"] = boarding["08-09"] + alighting["08-09"]` 방식으로 저장합니다.
- 숫자 문자열이 `"1,234"` 형태여도 전처리에서 숫자로 변환합니다.

중요:

- **정류장명만으로 병합하지 않습니다.**
- 반드시 `STOPS_ID` 같은 정류장 고유 ID 기준으로 집계합니다.
- 상행/하행처럼 이름이 같아도 고유 ID가 다르면 다른 정류장으로 유지됩니다.
- flow가 없는 정류장도 raw 좌표 데이터에 존재하면 `all_points.json`에 남고 시간대별 값은 `0`이 됩니다.

즉, 최종 지도에는 노선별 마커가 아니라 **정류장 ID 기준의 실제 정류장 단위 마커**가 표시됩니다.

## currentFlow 계산 방식

랭킹과 상세 패널은 모두 같은 계산 함수를 사용합니다.

- 함수: `getCurrentFlow(point, selectedHour, mode)`
- 위치: [src/utils/format.js](/Users/sangwooklee/Documents/무제%20폴더%202/src/utils/format.js)

동작:

1. `selectedHour`에 맞는 실제 flow 키를 찾습니다.
2. 일반 지점이면 `point.flows[selectedHour]`에 해당하는 값을 읽습니다.
3. 자치구 집계면 `flows.all`, `flows.bus`, `flows.subway` 중 현재 모드에 맞는 버킷을 읽습니다.
4. 값이 없으면 `0`을 반환합니다.

같은 로직을 랭킹 목록, 지도 툴팁, 상세 패널이 공통으로 사용합니다.

## API 페이지네이션 처리 방식

서울열린데이터 Open API는 한 번에 일정 개수만 응답합니다.

- `scripts/utils.js`의 `fetchSeoulOpenApi()`가 `list_total_count`를 읽습니다.
- `sample` 키는 최대 5건 제한이 있으므로 샘플 모드에서는 5건 단위로 끝납니다.
- 실제 키를 쓰면 1000건 단위로 시작/끝 인덱스를 증가시키며 마지막 페이지까지 반복 요청합니다.
- 즉, 전체 버스/지하철 flow 데이터는 **첫 페이지만 읽지 않고 끝까지 수집**합니다.

이번 지하철 0값 이슈의 직접 원인도 여기였습니다.

- 이전 raw 지하철 파일이 45행뿐이라 5호선 일부 역이 원본에 없었습니다.
- 실제 키로 다시 수집하면 `subway-flow-202602.json`이 621행으로 늘어나고, `까치산/발산/우장산/화곡` raw 값이 포함됩니다.

## 현재 화면 내 실제 지점 수와 클러스터 수의 차이

지도에 클러스터가 20개 보이더라도, 실제 viewport 안의 버스정류장과 지하철역은 수백 개일 수 있습니다.

이 프로젝트는 두 값을 분리해서 다룹니다.

- 상단 카드의 `현재 화면 내 실제 버스 정류장`, `현재 화면 내 실제 지하철역`, `현재 화면 내 실제 전체 지점`은 실제 지점 배열 기준입니다.
- 지도 위의 클러스터 수는 렌더링 방식일 뿐 실제 지점 수가 아닙니다.
- 개발 모드에서는 디버그 패널에서 `현재 지도 표시 클러스터 수`와 `현재 viewport 실제 지점 수`를 동시에 확인할 수 있습니다.

## viewport ranking 기능 설명

- Leaflet의 현재 bounds를 상태로 저장합니다.
- `move` 이벤트마다 다시 계산하지 않고 `moveend`, `zoomend` 때만 갱신합니다.
- viewport 계산은 실제 지점 배열(`all_points.json`)을 기준으로 하고, 클러스터 배열을 기준으로 세지 않습니다.
- 내부적으로 `bounds.contains([lat, lng])` 방식으로 현재 화면 안의 실제 지점을 판정합니다.
- 현재 화면 안에 들어온 지점만 필터링해서 TOP 20을 다시 계산합니다.
- 상단 요약 카드도 같은 viewport 기준으로 갱신됩니다.

랭킹 계산은 전용 함수로 분리되어 있습니다.

- `getVisibleRankedPoints(points, bounds, selectedHour, mode)`

이 함수는 다음 순서로 동작합니다.

1. 실제 지점 배열을 viewport bounds로 필터링
2. 각 지점의 `currentFlow` 계산
3. `currentFlow` 내림차순 정렬
4. TOP 20 반환

## 자치구 필터 설명

- 기본값은 `서울 전체`
- 특정 자치구를 선택하면 지도, 랭킹, 상세 패널 후보군이 모두 해당 자치구 데이터로 좁혀집니다.
- 저줌 상태에서는 해당 자치구 경계만 남고, 고줌에서는 그 자치구 안의 개별 지점만 표시됩니다.

## 배포 방법

정적 배포 구조입니다.

```bash
npm run build
```

생성된 `dist/`를 Vercel, Netlify, GitHub Pages, Nginx 정적 호스팅 등에 배포하면 됩니다.

중요:

- 배포 전에 `npm run data:all`로 최신 JSON을 먼저 생성해야 합니다.
- 런타임에 API 키를 읽지 않으므로 서버 비밀값 설정은 필요 없습니다.

## 데이터가 안 보일 때 점검 방법

1. `.env`에 `SEOUL_API_KEY`가 들어 있는지 확인
2. `npm run data:all` 실행 로그에서 오류가 없는지 확인
3. `public/data/processed/all_points.json` 파일이 비어 있지 않은지 확인
4. 브라우저 개발자도구 Network 탭에서 `/data/processed/*.json`이 200으로 내려오는지 확인
5. 브라우저 Console 탭에서 JSON 파싱 오류가 없는지 확인
6. `SEOUL_TARGET_MONTH`를 너무 최근 값으로 지정해 아직 데이터가 없지 않은지 확인
7. 필터가 너무 좁아져서 현재 조건에 맞는 지점이 0개인지 확인

## 데이터가 실제보다 적게 나올 때 점검 항목

1. `public/data/processed/metadata.json`에서 `rawCounts`와 `processedCounts`를 비교합니다.
2. `processed 버스정류장 총 건수`가 `raw 버스정류장 총 건수`보다 지나치게 작으면 전처리 누락입니다.
3. `coordinateMapping.bus.flowMissingStopReference`가 크면 버스 flow와 좌표 파일 매칭을 점검합니다.
4. `coordinateMapping.subway.geocodeFailedRows`가 크면 지하철 좌표 보정 실패가 많다는 뜻입니다.
   `joinDiagnostics.subway.flowHasStationCode`가 `false`면 지하철 raw에는 역코드가 없으므로 `호선 + 역명` 조인을 보고 있어야 합니다.
5. 개발 모드 디버그 패널에서 `자치구 필터 적용 전 총 건수`, `적용 후 총 건수`, `현재 viewport 실제 전체 지점 수`를 비교합니다.
6. 저줌 상태에서 숫자가 작게 보이면, 클러스터 수를 실제 지점 수로 착각하고 있지 않은지 확인합니다.
7. `SEOUL_API_KEY=sample`로 생성한 데이터는 flow 원본 자체가 제한되므로, 실제 서비스용으로는 반드시 실 API 키로 다시 수집하세요.

## 랭킹 값이 0으로 나올 때 점검 방법

1. 개발 모드 디버그 패널에서 `selectedHour`와 `selectedMode`를 확인합니다.
2. `랭킹 1~5위 currentFlow`가 모두 0인지 확인합니다.
3. 브라우저 콘솔의 `flows sample`, `ranking sample` 로그에서
   - `flowKeys`
   - `resolvedFlowKey`
   - `currentFlow`
   값을 확인합니다.
4. `selectedHour`와 실제 JSON 키가 다르면 `resolveFlowKey()`가 올바르게 맞추는지 확인합니다.
5. 현재 viewport 안에 있는 지점들이 실제로 해당 월 데이터에 flow가 없는 지점인지 확인합니다.

## 클릭해도 상세 패널이 안 뜰 때 점검 방법

1. 개발 모드 디버그 패널에서 `selectedPoint 이름`, `selectedPoint flows 존재 여부`, `상세 패널 렌더링 여부`를 확인합니다.
2. 랭킹 클릭과 마커 클릭 모두 `openPointDetail(point)`를 타는지 확인합니다.
3. 콘솔에서 `selectedPoint`가 바뀌는데 화면이 안 보이면, 우측 패널이 스크롤 아래에 있는지 확인합니다.
4. 현재 구현은 상세가 열릴 때 우측 상세 패널 위치로 자동 스크롤합니다.
5. 클러스터 자체를 클릭한 경우에는 개별 정류장/역이 아니라 클러스터 동작이 우선될 수 있으므로, 개별 마커까지 줌인해서 확인합니다.

## 디버깅 팁

- 수집 스크립트 로그는 `[seoul-flow-map]` prefix로 출력됩니다.
- 지하철 좌표가 공식 파일에 없는 경우에는 `SEOUL_ENABLE_SUBWAY_GEOCODE=1`일 때만 Nominatim으로 보정하고 `data/raw/support/subway-geocode-cache.json`에 캐시합니다.
- `public/data/processed/metadata.json`에서 몇 개 지점이 생성됐는지 바로 확인할 수 있습니다.
- 개발 모드에서는 화면 우측의 `집계 검증 패널`에서 아래 값을 바로 볼 수 있습니다.
  - raw 버스정류장 총 건수
  - raw 지하철역 총 건수
  - processed 버스정류장 총 건수
  - processed 지하철역 총 건수
  - 좌표 매핑 성공/실패
  - 자치구 필터 적용 전/후 총 건수
  - 현재 viewport 실제 버스/지하철/전체 지점 수
  - 현재 지도에 렌더링된 클러스터 수
  - 현재 지도에 렌더링된 개별 마커 수
  - selectedHour
  - selectedMode
  - 랭킹 1~5위 currentFlow
  - selectedPoint 이름
  - selectedPoint의 flows 존재 여부
  - 상세 패널 렌더링 여부
- 개발 모드 콘솔에도 동일한 집계 요약이 출력됩니다.

## 좌표 매핑 검증 방법

1. `npm run data:process` 실행 후 로그를 확인합니다.
2. `raw 버스정류장 총 건수`와 `processed 버스정류장 총 건수`가 거의 같아야 합니다.
3. `raw 지하철역 총 건수`와 `processed 지하철역 총 건수`가 크게 다르면 공식 좌표 누락 또는 geocode 보정이 있었는지 확인합니다.
4. `metadata.json`의 `coordinateMapping`에서 성공/실패 건수를 확인합니다.
5. 지도에서 특정 자치구를 선택해 viewport 수치와 디버그 패널 수치가 일치하는지 비교합니다.

## selectedPoint 데이터 구조 예시

상세 패널은 아래 구조를 기대합니다.

```json
{
  "id": "subway:1호선:150",
  "stationId": "1호선:150",
  "name": "서울",
  "type": "subway",
  "district": "중구",
  "lat": 37.55315,
  "lng": 126.972533,
  "flows": {
    "08-09": 353554
  },
  "boarding": {
    "08-09": 144257
  },
  "alighting": {
    "08-09": 209297
  },
  "lines": ["1호선"],
  "currentFlow": 353554,
  "kind": "point"
}
```

상세 패널 열기 함수는 `openPointDetail(point)`이며, 다음을 함께 처리합니다.

1. `selectedPoint` 상태 설정
2. 상세 패널 열기 상태 갱신
3. 우측 상세 패널 위치로 스크롤
4. 필요하면 지도 이동

## 프로젝트 구조

```text
project-root/
  .env.example
  README.md
  public/
    data/
      processed/
      support/
  scripts/
    fetchBusStops.js
    fetchBusFlow.js
    fetchSubwayStations.js
    fetchSubwayFlow.js
    fetchDistricts.js
    processAllSeoulData.js
    fetchAllData.js
  src/
    components/
    hooks/
    utils/
    App.jsx
    main.jsx
```

## 현재 포함된 기본 데이터

현재 저장된 기본 JSON은 `sample` 키 기반 실제 공공데이터 + 서울 전체 좌표 원본을 결합한 결과입니다.

- 총 11,294개 지점
- 버스 11,005개
- 지하철 289개

서울열린데이터 API 키를 넣고 다시 실행하면 서울 전역 전체 데이터로 교체됩니다.
