---
name: kfondo-add-course-points
description: K-Fondo 대회 안내 페이지 URL이나 캡처 이미지에서 보급소, 코스 분기·합류, 컷오프, 화장실, KOM, 계측 구간을 뽑아 관리자 코스 편집 화면의 가져오기 JSON으로 만들어 넣고, 코스에 GPX가 없으면 대회 GPX도 올린다. 값은 코스 이미지를 그대로 따른다. "보급소 정보 넣기", "코스 정보 추출", "코스 지점 추가", "GPX만 올려줘" 같은 요청에 쓴다.
---

# 코스 보급소·지점 정보 추가

대회 안내 페이지(또는 사용자가 준 캡처 이미지)에서 보급소, 분기·합류, 컷오프, KOM 같은 코스 정보를 뽑아
관리자 코스 편집 화면의 **가져오기** 칸 형식(JSON)으로 만들어 넣는다. 코스에 GPX가 없으면 대회 GPX도 함께 올린다.
대회·에디션·코스 행 만들기는 이 스킬 범위 밖이다 (`docs/events/supabase-prep.md`).

## 시작 시 확인할 것

1. **대회 안내 URL** 또는 캡처 이미지. URL이면 GPX로 맞춰 볼 수 있어 더 좋다.
2. **대상 대회와 연도** — 사용자가 말하지 않았으면 DB에서 찾아 확인받는다 (3단계의 조회).
3. **어느 어드민으로 넣을지** — 반드시 묻는다.
   - 개발 중 시험: 로컬 `http://localhost:3003/admin` (개발 서버가 떠 있어야 한다)
   - 평소: 배포된 `https://admin.kfondo.cc/admin`
   - 둘 다 같은 Supabase·Blob에 쓴다면 들어가는 곳은 같고, 차이는 어느 쪽 코드로 저장하느냐다.
     `.env.local`의 `NEXT_PUBLIC_SUPABASE_URL`이 운영 프로젝트인지 확인해 그렇다고 알린다.
4. **할 일 범위** — 지금 상태를 조회해(3단계) 빠진 것만 한다.
   - 지점·구간이 이미 있고 GPX만 없으면, 또는 사용자가 "GPX만"이라고 하면 1단계에서 GPX만 받고 2·3단계의 지점 뽑기는 건너뛰어 4단계의 GPX 올리기만 한다.
   - GPX는 있고 지점이 없으면 GPX 올리기는 건너뛴다.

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

1. 코스별 JSON과 요약(지점·구간 목록), 이미지와 GPX가 다른 곳 표, 넣지 않은 항목,
   그리고 GPX를 올릴 코스와 파일 이름(트랙 길이 포함)을 보여 주고 확인을 받는다.
2. 넣는 방법은 둘 중 사용자가 고른다.
   - 사용자가 직접: 코스 편집 화면에서 GPX 파일을 고르고, **가져오기** 칸에 붙여 넣고 저장한다.
     이때 내려받은 GPX와 JSON 파일의 전체 경로를 알려 준다.
   - Claude가 에고 브라우저로: 사용자가 고른 어드민(시작 시 3번)에 사용자가 로그인해 둔 상태에서 넣는다.
     로그인은 대신 하지 않는다. 로그인 화면이 나오면 멈추고 로그인을 부탁한다.
3. 에고 브라우저로 넣을 때 코스마다 순서:
   1. 코스 편집 화면 `<어드민>/admin/events/<event id>/courses/<course id>`를 연다.
   2. **GPX 올리기** (GPX가 없을 때만): GPX 칸의 파일 입력(`input[type=file]`)에 그 코스의 GPX를 `setInputFiles`로 넣고,
      "GPX를 올렸습니다" 알림이 뜰 때까지 기다린다. 올리는 동안은 저장 단추가 막혀 있다.
      코스와 GPX 짝은 이름(그란폰도·메디오폰도 등)과 트랙 길이로 맞추고, 헷갈리면 묻는다.
      거리·상승고도는 코스 이미지 값을 쓰므로 "GPX 값으로 채우기"는 누르지 않는다.
   3. **지점 넣기** (할 일에 있을 때만): 가져오기 칸에 JSON을 붙여 넣고 적용한다.
      기존 지점이 있으면 가져오기가 목록을 바꾸므로 먼저 알린다.
   4. 프로필·지도에 지점이 제대로 놓였는지 화면을 캡처해 보여 주고 확인을 받은 뒤 **저장**을 누른다.
   5. 저장 뒤 공개 조회(3단계)로 `gpx_blob_url`과 지점·구간 수가 들어갔는지 확인해 알린다.
4. 서버 키(service_role)로 DB에 바로 쓰지 않는다. 그 역할에는 코스 지점 테이블 쓰기 권한을 주지 않았다.
   GPX도 어드민 화면으로만 올린다(Blob 토큰으로 직접 올리지 않는다).
