---
name: kfondo-add-course-points
description: K-Fondo 대회 안내 페이지 URL이나 캡처 이미지에서 보급소, 코스 분기·합류, 컷오프, 화장실, KOM, 계측 구간을 뽑아 관리자 코스 편집 화면의 가져오기 JSON으로 만들고 넣는다. 값은 코스 이미지를 그대로 따른다. "보급소 정보 넣기", "코스 정보 추출", "코스 지점 추가" 같은 요청에 쓴다.
---

# 코스 보급소·지점 정보 추가

대회 안내 페이지(또는 사용자가 준 캡처 이미지)에서 보급소, 분기·합류, 컷오프, KOM 같은 코스 정보를 뽑아
관리자 코스 편집 화면의 **가져오기** 칸 형식(JSON)으로 만든다.
대회·에디션·코스 행 만들기는 이 스킬 범위 밖이다 (`docs/events/supabase-prep.md`).

## 시작 시 확인할 것

1. **대회 안내 URL** 또는 캡처 이미지. URL이면 GPX로 맞춰 볼 수 있어 더 좋다.
2. **대상 대회와 연도** — 사용자가 말하지 않았으면 DB에서 찾아 확인받는다 (아래 조회).

## 1단계 — 자료 모으기

작업 파일은 모두 세션 임시 폴더(scratchpad)에 둔다. 내려받은 파일은 그 안의 별도 폴더에 둔다.

- 안내 페이지는 대개 글자가 거의 없고 내용이 긴 이미지다. 페이지 HTML에서 탭 링크를 찾고,
  각 탭의 본문 이미지(`<img>`)와 GPX 링크(`.gpx`, `download_gpx`)를 모은다.
  - 스피드에이전시(speedagency.kr): `more.html`(대회 안내) · `more2.html`(대회코스, 코스 이미지와 GPX) ·
    `more3.html`(대회규정) · `more4.html`(기념품) · `more5.html`(주차). 본문 이미지는 `./up_file/` 아래,
    `./upload/bn…` 은 후원사 배너라 무시한다. 파일 이름이 한글이므로 URL 인코딩해서 받는다.
- 코스 이미지는 4000×11000px처럼 길어서 그대로 읽을 수 없다. ffmpeg로 줄이고 잘라서 읽는다
  (PIL·ImageMagick은 없을 수 있다):

  ```bash
  # 높이 H = 원본높이 * 1400 / 원본너비, y를 1800씩 늘리며 반복
  ffmpeg -loglevel error -y -i 코스.png -vf "scale=1400:-1,crop=1400:1800:0:$y" -q:v 3 course_$i.jpg
  ```

- GPX가 있으면 트랙 길이와 웨이포인트(`<wpt>`)의 km 위치를 계산한다
  (각 웨이포인트에서 가장 가까운 트랙점까지의 누적 거리). DB에 올라간 GPX와 같은 파일인지도 해시로 비교한다.

## 2단계 — 코스 이미지 기준으로 뽑기

**원칙: 모든 값은 코스 이미지를 그대로 따른다.** 지명과 km는 이미지에 적힌 그대로 쓴다.
GPX 웨이포인트나 다른 탭과 다르면 이미지를 따르고, 다른 점은 사용자에게 표로만 알린다 (JSON에 넣지 않는다).
이미지에 없는 값은 지어내지 않는다.

이미지 표기를 종류에 맞추는 규칙:

| 이미지 표기 | JSON |
|---|---|
| N보급소 + 지명 + km | `points` `kind: "aid"`, `name`에 지명만 (번호는 화면이 붙인다) |
| 코스분기점 / 컷오프 HH:MM | `kind: "split"`, `cutoff: "HH:MM"` (컷오프가 따로 있는 지점만이면 `kind: "cutoff"`) |
| 코스합류지점 | `kind: "merge"` |
| 화장실 | `kind: "toilet"` |
| 위험 지점 (위치가 있을 때만) | `kind: "danger"` |
| KOM 시작 / KOM 종료 | `segments` `kind: "kom"`, `from_km`·`to_km` |
| 계측 시작·종료 (예: MCT 계측 종료 21km) | `segments` `kind: "timing"`, 이름과 대상 부문은 `name`·`note` |
| 출발 / 도착 | 넣지 않는다 (GPX로 자동 처리) |

- `aid_kind`(water·snack·meal): 이미지나 대회 규정에 근거가 있을 때만 넣는다.
  "음료 및 간식 제공"이면 `snack`, 식사를 준다고 적혀 있으면 `meal`.
- 지명은 이미지 표기 그대로 쓰고, 코스마다 같은 지점이면 같은 이름을 쓴다.
- `source_url`에는 코스 이미지가 있는 페이지 주소를 넣는다.
- `course`에는 이미지의 거리·상승고도와 `course_page_url`(코스 이미지 페이지)을 넣는다.
- 요약 칸에 개수만 있고 위치가 없는 항목(예: 위험 1)은 넣지 않고 사용자에게 알린다.

형식은 `app/admin/(dashboard)/events/course-points.ts`의 `ImportSchema`와 `IMPORT_EXAMPLE`을 따른다.

## 3단계 — 검증

가져오기 검사 코드로 JSON을 확인한다. 임시 폴더에 아래 스크립트를 두고 앱 폴더에서 실행한다.

```ts
import { readFileSync } from "node:fs";
import { parseImport } from "<앱 절대경로>/app/admin/(dashboard)/events/course-points";
for (const f of process.argv.slice(2)) {
  const r = parseImport(readFileSync(f, "utf8"));
  console.log(f, r.ok ? `OK 지점 ${r.points?.length ?? 0} 구간 ${r.segments?.length ?? 0}` : r.errors);
}
```

```bash
bun <임시폴더>/validate.ts <임시폴더>/granfondo.json <임시폴더>/mediofondo.json
```

대상 코스 id와 현재 지점은 공개 읽기(anon 키)로 조회할 수 있다:

```bash
set -a && . ./.env.local && set +a
curl -sG "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/events" \
  --data-urlencode "select=slug,name,event_editions(year,courses(id,name,distance,elevation,gpx_blob_url,course_points(kind,km,name),course_segments(kind,from_km,to_km)))" \
  --data-urlencode "slug=eq.<slug>" -H "apikey: $NEXT_PUBLIC_SUPABASE_ANON_KEY"
```

## 4단계 — 보고와 넣기

1. 코스별 JSON과 요약(지점·구간 목록), 이미지와 GPX가 다른 곳 표, 넣지 않은 항목을 보여 주고 확인을 받는다.
2. 넣는 방법은 둘 중 사용자가 고른다.
   - 사용자가 관리자 코스 편집 화면의 **가져오기** 칸에 붙여 넣고 저장한다.
   - 사용자가 로그인해 둔 에고 브라우저에서 Claude가 붙여 넣고, 화면을 확인받은 뒤 저장한다.
     기존 지점이 있으면 가져오기가 목록을 바꾸므로 먼저 알린다. 로그인은 대신 하지 않는다.
3. 서버 키(service_role)로 DB에 바로 쓰지 않는다. 그 역할에는 코스 지점 테이블 쓰기 권한을 주지 않았다.
