# 도트룸 DotRoom 🕹️

> 나만의 2000년대 감성 미니홈피 — 미니룸 꾸미기 · 다이어리 · 사진첩 · 일촌평/방명록 · 레트로 BGM 주크박스

2000년대 미니홈피의 감성을 오마주해 **파일 하나(`index.html`)로 완결**되게 만든 개인 프로젝트입니다.
빌드 도구 없이 `file://`로 열어도, GitHub Pages에 올려도 그대로 동작하고, 같은 데이터 구조를
**웹과 향후 모바일 앱(React Native)이 함께 쓰도록 Supabase 스키마**를 함께 넣었습니다.

- 배포 주소(예정): <https://monpick.github.io/retro-minihome/>
- 문의: monpick.contact@gmail.com

![데스크톱 미리보기](preview-desktop.png)
![모바일 미리보기](preview-mobile.png)

---

## 1. 바로 쓰기

### 로컬에서
```bash
# 방법 1: 파일을 그냥 연다 (설치 없음)
open index.html            # macOS
xdg-open index.html        # Linux
# Windows: index.html 더블 클릭

# 방법 2: 로컬 서버로 연다 (PWA/캐시 확인에 좋음)
python3 -m http.server 8000
# → http://localhost:8000/
```

### GitHub Pages 배포
```bash
git init
git add .
git commit -m "도트룸: 레트로 미니홈피 프로토타입"
git branch -M main
git remote add origin https://github.com/<계정>/retro-minihome.git
git push -u origin main
```
저장소 → **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `/ (root)`** → Save.
1~2분 뒤 `https://<계정>.github.io/retro-minihome/` 에서 열립니다.
(저장소 이름을 `retro-minihome`으로 두면 `index.html`의 canonical/OG URL과 그대로 맞습니다.)

### 홈 화면에 추가 (PWA)
- Android/Chrome: 주소창 오른쪽 ⋮ → **앱 설치 / 홈 화면에 추가**
- iPhone/Safari: 공유 → **홈 화면에 추가**
- 매니페스트는 별도 파일 없이 **인라인(Blob URL)으로 주입**됩니다. `file://`에서는 브라우저 정책상 설치가 안 되고,
  https 배포 주소에서 동작합니다. 32×32/180×180 아이콘은 메타 태그에 데이터 URI로 들어 있습니다.

---

## 2. 파일 구성

```
retro-minihome/
├─ index.html                # 웹앱 전체 (CSS·JS·SVG 인라인, 외부 요청 0)
├─ og-cover.png              # OG/Twitter 카드 이미지 (1200×630)
├─ preview-desktop.png       # 1440px 전체 화면 미리보기
├─ preview-mobile.png        # 390px 전체 화면 미리보기
├─ robots.txt
├─ sitemap.xml
├─ supabase/
│  ├─ schema.sql             # 웹 + 앱 공용 PostgreSQL 스키마 (테이블·제약·RLS·시드·뷰)
│  └─ adapter.js             # Supabase REST 어댑터 (URL/Key 없으면 로컬 모드)
└─ tests/
   ├─ core-tests.js          # 코어 로직 단위 테스트 시나리오 (브라우저에서 실행)
   ├─ logic.test.py          # 단위 테스트 실행기 (Playwright Chromium)
   ├─ e2e.test.py            # E2E·반응형·접근성·시각 검증 + 스크린샷 생성
   ├─ og-cover.html          # OG 커버 렌더 소스
   └─ artifacts/             # 해상도별 스크린샷, 업로드 테스트용 이미지
```

`index.html`은 **외부 폰트·스크립트·이미지를 하나도 불러오지 않습니다.** CDN이 막힌 환경에서도 동일하게 보입니다.

---

## 3. 기능

### 3-1. 미니룸 직접 꾸미기 (차별화 ①)
- 방 안에 **14종 가구·소품**(소파, 침대, 책상·PC, 브라운관 TV, 책장, 화분, 스탠드, 하트 액자, 벽시계, 미니미, 고양이, 오디오, 하트 풍선, 케이크)을 놓고 옮깁니다.
- 모든 가구는 **1px 검은 외곽선 + 명암 + 하이라이트를 가진 2000년대식 도트 아트**입니다. 스프라이트는 24~48px 격자에 픽셀 단위로 찍고, 화면에서는 `shape-rendering="crispEdges"`로 확대해 그립니다(가구별 색상 팔레트 + RLE 데이터, 외부 이미지 0).
- **미니미 4종**(남학생·여학생·고양이후드·선글라스)을 프로필에서 골라 바로 바꿀 수 있고, 바꾼 스타일은 미니룸·프로필·가구 서랍에 함께 반영됩니다. 머리·피부·옷 색에서 명암을 자동으로 만들어 냅니다.
- 미니룸은 **2.5D**: 소실점으로 모이는 마루 널, 벽지·걸레받이, 커튼과 햇살이 드는 창문, 원형 러그, 하트 가랜드와 벽 선반까지 한 장의 SVG 배경으로 그렸습니다.
- **끌어서 이동**(마우스·터치 공통, Pointer Events), **두 번 눌러 빼기**, 선택 후 `빼기` 버튼/`Delete` 키.
- 좌표는 방 크기 대비 백분율(0~100)로 저장해 **화면 크기가 달라도 같은 배치**가 유지됩니다.
- 방 배경 4종(크림·민트·하늘·밤), 가구 최대 24개, `비우기`는 **되돌리기** 지원.
- 기본 방은 소파·스탠드·화분·미니미·고양이·액자·벽시계가 놓인 상태로 시작합니다.

### 3-2. 실제로 연주되는 레트로 BGM (차별화 ②)
- **Web Audio API로 실시간 합성**합니다. MP3 파일이 없으므로 저작권 문제가 없습니다.
- 3트랙: `새벽별빛 타자기`(84BPM, 트라이앵글) · `오후 두 시의 소풍`(110BPM, 스퀘어+하이햇) · `비 오는 창가`(68BPM, 사인+빗소리 노이즈).
- 멜로디·베이스·하이햇을 스케줄러로 예약 재생하고, 딜레이로 옛날 신디사이저 느낌을 더했습니다.
- **자동재생 없음**(브라우저 정책). 재생/일시정지/이어서/정지·트랙 전환·볼륨, 실제 소리 크기로 움직이는 스펙트럼.
- 프로필 아래 미니 플레이어에서 어느 탭에서든 바로 재생할 수 있습니다.

### 3-3. 일촌평·방명록 + 2000년대 문체 변환기 (차별화 ③)
- **일촌평**(40자)과 **방명록**(200자)을 한 폼에서 종류만 바꿔 씁니다. 일촌 수는 서로 다른 닉네임 수로 셉니다.
- 그 시절 문구 **추천 칩**(“퍼가요~♡”, “어여쁜 방이네요 하긔”…)을 눌러 바로 넣을 수 있습니다.
- **말투 변환기** 토글: `안녕하세요! 좋아요 ㅋㅋㅋㅋ` → `안녕하세여! 조아여 ㅋㅋㅋ`
  (`습니다→네여`, `입니다→이에여`, `~요→~여`, `ㅋㅋㅋㅋ→ㅋㅋㅋ` 등 16개 규칙)
- 방명록·일촌평·다이어리·사진·가구 삭제는 모두 **되돌리기(Undo) 토스트**와 함께 동작합니다.

### 3-1-1. 2000년대 미니홈피 감성 디테일
- 좌측 프로필과 본문 사이에 **은색 링 바인더 고리 5개**와 점선 철심을 그려 종이를 묶은 느낌을 냈습니다(1001px 이상).
- `TODAY 4 · TOTAL 129`는 **빨강·파랑 3×5 도트 숫자**(직접 만든 픽셀 폰트 SVG)로 표시합니다.
- 프로필에는 **픽셀 기분 아이콘 7종**, `일촌 N명`, `HISTORY`, `도토리 0 · 무료` 배지, 일촌맺기 버튼이 옛날 밀도로 들어갑니다.
- 창·패널·구분선·푸터에 **1px 점선/대시**를 쓰고, 편집 안내는 점선 알약으로 띄웁니다.

### 그 밖에
| 기능 | 설명 |
|---|---|
| 스킨 4종 | 오렌지 클래식 · 소라색 파스텔 · 체리블로썸 · 나이트 네온 (첫 페인트 전 적용, 깜빡임 없음) |
| 다이어리 | 제목·내용·기분·비밀글, 줄바꿈 유지, 비밀글은 “보기”를 눌러야 열림 |
| 사진첩 | 폴라로이드 프레임, 업로드 시 **브라우저에서 720px JPEG로 축소** 후 저장 |
| 프로필 | 닉네임·아이디·상태메시지·기분·스킨, **데이터 전체 지우기**(2단계 확인) |
| 개인정보 | 방침 모달 + `<noscript>` 요약, 수집·저장 위치·보관·문의 명시 |
| 접근성 | 건너뛰기 링크, 모든 버튼 접근성 이름, `aria-pressed`/`aria-current`, `prefers-reduced-motion`, 키보드 Delete/Esc |
| 오프라인 | 외부 요청이 없어 한 번 열면 네트워크 없이도 동작 (로컬 저장) |

---

## 4. 데이터는 어디에 저장되나요

**기본값은 “이 브라우저”입니다.**

| 키 | 내용 |
|---|---|
| `dotroom:state:v1` | 프로필·미니룸 배치·다이어리·사진·방명록·방문 카운터·BGM 설정 전체 (JSON) |
| `dotroom:skin` | 마지막 스킨 (첫 페인트 전 깜빡임 방지용) |

- 방문자 수(TODAY/TOTAL)는 **이 기기에서 센 숫자**입니다. 서버 집계가 아닙니다.
- 저장 실패(용량 초과 등) 시 토스트로 알리고, 손상된 JSON은 기본값으로 복구한 뒤 안내합니다.
- “프로필 · 데이터 관리 → 내 데이터 모두 지우기”로 즉시 삭제할 수 있습니다.

### 상태 구조 (웹 ↔ 앱 공통)
```jsonc
{
  "v": 1,
  "profile": { "nick": "도트유현", "handle": "dotroom_yuhyeon", "status": "...", "mood": "happy",
               "skin": "orange", "avatar": { "hair": "#3a2a1f", "skin": "#f6d3b4", "top": "#f07d2a", "bottom": "#3b4a6b" } },
  "room": { "wall": "cream", "items": [ { "id": "it_x1", "type": "sofa", "x": 31, "y": 93 } ] },
  "diary": [ { "id": "d_x1", "title": "...", "body": "...", "mood": "love", "isPrivate": false, "createdAt": "ISO" } ],
  "photos": [ { "id": "p_x1", "caption": "...", "src": "data:image/jpeg;...", "createdAt": "ISO" } ],
  "guests": [ { "id": "g_x1", "nick": "...", "text": "...", "mood": "happy", "kind": "guest", "createdAt": "ISO" } ],
  "visits": { "total": 128, "today": 3, "date": "2026-11-30" },
  "music": { "volume": 55, "track": 0 }
}
```

---

## 5. Supabase 연동 (웹 + 앱이 같은 데이터)

### 5-1. 준비
1. <https://supabase.com> 에서 프로젝트를 만들고 **Settings → API** 에서 `Project URL`과 `anon public` 키를 복사합니다.
2. **SQL Editor** 에서 [`supabase/schema.sql`](supabase/schema.sql) 전체를 실행합니다.
   테이블 5개(`profiles`, `guestbook`, `diary`, `photos`, `miniroom_items`) + 제약 + RLS + 시드 + 요약 뷰가 만들어집니다.
3. [`supabase/adapter.js`](supabase/adapter.js) 맨 위 `CONFIG`를 채웁니다.
```js
var CONFIG = {
  url: 'https://abcdefghijk.supabase.co',
  anonKey: 'eyJhbGciOi...',   // anon public 키 (service_role 키를 넣으면 안 됩니다)
  siteKey: 'public-demo',     // 홈피 하나를 구분하는 키
  ...
};
```
4. 저장하면 `index.html`이 자동으로 **동기화 모드**로 뜁니다(푸터에 `저장 위치: Supabase · 동기화됨`).
   값이 비어 있으면 지금처럼 로컬 모드로 동작합니다. 네트워크가 끊기면 이 브라우저 저장소로 계속 쓰고,
   푸터에 실패 상태를 표시합니다.

### 5-2. 역할 분담
| 파일 | 역할 |
|---|---|
| `supabase/schema.sql` | 테이블·제약·인덱스·RLS·시드. 웹과 앱이 함께 쓰는 단일 진실 |
| `supabase/adapter.js` | `DotRoomAdapter.create()` → `{ mode, ready(), load(), save(state) }` REST 어댑터 |
| `index.html` | `DotRoomAdapter.isConfigured()`가 true일 때만 어댑터 사용, 아니면 로컬 저장 |

### 5-3. 앱(React Native)에서 같은 데이터 쓰기
```ts
// 예: Expo + @supabase/supabase-js
const supabase = createClient(URL, ANON_KEY);
const { data: items } = await supabase.from('miniroom_items').select('*')
  .eq('site_key', 'public-demo').order('y');
const { data: guests } = await supabase.from('guestbook').select('*')
  .eq('site_key', 'public-demo').order('created_at', { ascending: false }).limit(50);
```
- 좌표(`x`,`y`)가 백분율이라 화면 크기가 달라도 배치가 같습니다.
- `kind`(`guest`/`ilchon`), `is_private` 같은 규칙도 스키마 제약으로 동일하게 강제됩니다.

### 5-4. 운영 전에 꼭 바꿀 것
- 스키마의 **7-a) 공개 정책**은 로그인 없이 쓰는 프로토타입용입니다(익명 쓰기 허용).
  실제 서비스에서는 **Supabase Anonymous Sign-in 또는 Auth**를 켜고 **7-b) `owner_id = auth.uid()` 정책**으로 바꾸세요.
- 사진은 지금 `photos.src`에 data URL로 들어갑니다. 장수가 늘면 **Storage 버킷**에 올리고 공개 URL만 저장하는 편이 좋습니다.
- `anon` 키는 공개 키지만, RLS가 열려 있으면 누구나 쓸 수 있다는 점을 항상 기억하세요.

---

## 6. 검증 결과

```bash
python3 tests/logic.test.py     # 코어 로직 단위 테스트 (38 시나리오)
python3 tests/e2e.test.py       # 반응형·상호작용·접근성 (84 검사) + 스크린샷 재생성
```
> 실행 환경에 Chromium 라이브러리 경로가 필요하면
> `LD_LIBRARY_PATH=/workspace/tmp/local-libs/usr/lib/x86_64-linux-gnu python3 tests/e2e.test.py`

**최종 결과**

| 구분 | 결과 |
|---|---|
| 코어 단위 테스트 | **43 / 43 통과** (XSS 이스케이프, 손상 JSON 복구, 좌표 클램프, 상한·검증, 문체 변환, 카운터, 음악 데이터, 미니미 스타일·도트 스프라이트 등) |
| Playwright E2E | **88 / 88 통과** |
| 콘솔 에러 · 페이지 에러 | **0 · 0** |
| 반응형 | 1920 / 1440 / 768 / 390 / 360px 모두 **가로 오버플로우 0**, 화면 밖 요소 0 · 좁은 폭에서는 5개 탭·가구 서랍·대화상자까지 전부 확인 |
| 접근성 | 버튼 접근성 이름 누락 0, 이미지 alt 누락 0, `h1` 1개 (전 해상도) |
| 상호작용 | 탭·가구 추가/드래그/삭제/배경/비우기·미니미 4종 전환·다이어리·사진 업로드/삭제·방명록/말투 변환/삭제·스킨 4종·재생/일시정지/정지/볼륨·프로필 저장·새로고침 유지·손상 복구·전체 지우기·대화상자 |

---

## 7. 법적·수익화 관련

- 브랜드명은 **도트룸(DotRoom)** 이며, 특정 기존 서비스의 이름·로고·화면·음원을 사용하지 않았습니다. 기능과 분위기만 새로 구현한 오마주입니다.
- 운영자는 **비사업자 개인**이고, 이 프로젝트는 체험용입니다. `개인정보처리방침`과 `서비스 소개 & 면책`을 푸터에서 열 수 있습니다(모달 + `<noscript>` 요약).
- **광고 슬롯**: 화면 왼쪽의 `AD` 배너는 **예시 자리**입니다. 실제 송출 코드는 없습니다.
  광고를 붙일 경우 금융상품 권유·수익/원금 보장·“확정 수익” 같은 **금소법 위반 소지 문구는 넣지 않습니다.**
- 음악은 브라우저가 합성하므로 음원 저작권 이슈가 없습니다. 사용자가 올린 사진·글의 책임은 올린 사람에게 있습니다.

---

## 8. 알려진 한계 / 다음 단계

**지금 되는 것**
- 브라우저 로컬 저장(기본), Supabase 연동(설정 시), 웹·앱 공용 스키마, PWA 홈 화면 추가, 완전 오프라인 동작.

**한계**
- 로그인/다중 사용자가 없습니다. 한 사이트 = 한 홈피(또는 `siteKey` 단위) 구조입니다.
- 사진은 data URL이라 localStorage 용량(약 5MB)을 공유합니다. 24장 상한과 720px 축소로 완화했지만, 많이 올리면 Storage 이전이 필요합니다.
- 방문자 수는 실제 서버 집계가 아닙니다.
- 일촌 맺기는 “일촌평 남기기”로 단순화했습니다(수락/이웃 목록 없음).
- 프로토타입이라 **방명록·일촌평 삭제는 누구나 가능**합니다(작성자 비밀번호 없음). 실서비스에서는 작성 시 비밀번호나 로그인을 붙여야 합니다.

**다음 단계 제안**
1. Supabase Auth(익명 → 이메일 연결) + `owner_id` RLS로 다중 사용자화
2. 사진을 Supabase Storage로 이전, 썸네일 생성
3. React Native(Expo) 앱: `supabase/schema.sql` 그대로 사용, 미니룸은 `react-native-svg` + `PanResponder`
4. 방명록 답글·좋아요, 다이어리 검색·태그, 스킨 추가
5. 실제 방문 집계(엣지 함수 + 익명 해시), 신고/차단

---

## 9. 라이선스·문의

- 코드: 개인 프로젝트용으로 공개합니다. 사용 전에 문의해 주세요.
- 폰트: 시스템 폰트만 사용(외부 로드 없음).
- 문의: **monpick.contact@gmail.com**
