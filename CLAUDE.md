# nihongodic.com

Cloudflare Workers(정적 자산)로 배포되는 사이트. `main`에 올라가면 바로 배포된다.
빌드 단계는 없다. `public/` 폴더가 그대로 사이트다(`wrangler.jsonc`).

## 폴더
- `public/index.html`: 메인. 분류는 **01 단어 / 02 EJU · 유학 / 03 게임** 세 개
- `public/words/`, `public/eju/`, `public/games/`: 분류별 묶음 페이지(위쪽 메뉴의 세 아이콘이 여기로 온다)
- `public/<도구>/`: 각 도구 (japanese, korean, en/*, japanworld, alarm, politics, jeildang, pokemon)
- 단어장(단어 사전 + 내 단어장)은 네 퀴즈 첫 화면의 단어장 탭(`?tab=words`, `shared/wordlist.js`)에 합쳐져 있다. 예전 주소 `wordbook`·`tangocho`·`en/wordbook/japanese`·`en/wordbook/korean`은 그 탭으로 보내는 페이지와 `_redirects`만 남아 있다
- `public/tutoring/`: 과외 신청서 하나에 EJU·유학(`track: "exam"`)과 취미·회화(`track: "hobby"`, 예전 `/kaiwa`는 `?track=hobby`로 301)를 함께 받는다(Firestore `tutoringRequests`). 신청서 확인·상태 변경은 `/admin/`
- `public/jeildang/`: 제1당 웹 체험판. `public/jeildang/play/`는 안드로이드 앱이 여는 전체판으로 **생성물**(`tools/jeildang/app/build_play.py`). `jeildang/index.html`을 고치면 다시 돌린다
- `public/shared/nav.js`: 모든 페이지 위쪽 공통 메뉴 + 한/일/영 번역 엔진 + 로그인 버튼
- `public/shared/join.js`: 단어 한 장의 가입 안내(퀴즈 결과·외우기 완료·단어장·토큰 창)와 사전가입 혜택. **앱을 출시할 때** `shared/payconfig.js`의 `launchAt`과 `worker/index.js`의 `LAUNCH_AT`에 같은 출시 시각을 넣으면, 그전에 가입한 계정에 플러스 30일이 켜지고 혜택 문구가 사라진다
- LUMI ai(일본어 AI 선생님, 12월 24일까지 이름은 "단어 한 장 AI"): 화면은 `lumipomi/site/ai/`(lumipomi.com/ai)와 단어 한 장의 질문 창 `public/shared/ask.js`, 서버는 `worker/index.js`의 `/api/ask`. 이름은 언제나 "LUMI ai"로 쓰고, 메뉴와 메인에서 다른 서비스와 같은 급으로 둔다(광고로 표시하지 않는다). 로고는 눈송이 기호 `public/shared/lumi-ai.png`(`build.py`가 복사)와 글자 로고(`lumipomi/site/ai/index.html`의 `.wordmark`, 질문 창은 `shared/ask.js`의 `WORDMARK`)이고, 강아지 lumi 로고는 회사(LUMI company) 것이다. 색과 메뉴는 nihongodic 것 그대로다(`lumipomi/build.py`가 `shared/site.css`와 `nav.js`를 복사). 단어 카드는 단어 한 장의 단어장 전체다(`build.py`가 `japanese/vocab-core.js`·`vocab-detail.js`로 급수별 `/ai/words/N5.json` 등을 만든다)
- `public/shared/askshare.js`: LUMI ai의 "내 질문을 AI 개선에 쓰기" 동의(질문 창과 lumipomi.com/ai 공용. 로그인한 사람이 처음 열 때 한 번 묻고, 그 뒤에는 설정의 스위치로 바꾼다: 단어 한 장은 `nav.js` 설정 창의 LUMI ai 칸, lumipomi.com/ai는 그 화면의 설정. 답하기 전에는 꺼짐). 동의한 사람의 질문 글·급수·날짜만 서버가 계정 없이 `askShares`에 1년 두고(`worker/index.js`의 `shareText`·`shareKeep`), 관리 페이지의 학습 자료 → 이용자 질문에서 본다. 모으는 것·쓰는 곳·기간을 바꾸면 `SHARE_V`(서버는 `SHARE_VERSIONS`)를 올려 다시 동의를 받고 `privacy.html` 세 언어와 Play 데이터 보안을 함께 고친다. 모은 질문은 저장소에 올리지 않는다
- `public/shared/tour.js`: 처음 온 사람의 따라 하기 튜토리얼(네 단어장). 첫 화면은 처음이든 다시 왔든 같은 구성이고, 말풍선만 더 붙는다. 첫 말풍선 글과 1단원 이름은 `japanese/index.html`이 자료보다 먼저 그리므로 함께 고친다(`tools/check/early.js`가 확인)
- `public/shared/site.css`: 메인·유학·과외·마이페이지·안내 문서가 함께 쓰는 색과 목록 모양(단어 한 장 계열은 `public/japanese/style.css`에 같은 색이 있다. 색을 바꾸면 둘 다 고친다)
- `public/shared/i18n-home.js`: 메인과 묶음 페이지 번역(키는 한국어 원문)
- `public/shared/og/`: 공유 미리보기 이미지(카톡 링크 그림). **생성물**(`tools/og/build.js`, LUMI ai 것은 `lumipomi/site/shared/og/lumi-ai.png`)
- `public/japanese/kanji/`: 한자 써 보기(`shared/kanjiwrite.js`)의 획 자료 k00~k31.json. **생성물**(`tools/kanji/build.js`, KanjiVG CC BY-SA 3.0, `LICENSE.txt` 유지). 단어 자료에 새 한자가 들어오면 다시 돌린다. 가나 단원 글자 쓰기용 `kana.json`도 여기(`tools/kanji/kana.js`)
- `public/japanese/kana.js`: 히라가나·가타카나 단원(급수 자리 `HIRA`·`KATA`, 행별 9단원씩). 단원 학습 흐름은 단어 단원과 같다(`quizsession.js`의 `cfg.unitLevels`)
- `public/japanese/travel.js`: 여행 일본어 단원(급수 자리 `TRIP`, 상황별 10단원). 단어·문장은 여기에만 있고 `vocabulary.js`에는 없다
- `public/japanese/grammar.js`: 문법 단원(급수 자리 `G5`~`G1` = N5~N1 문법, 29단원 232개). 줄마다 뜻·붙는 형태·예문 빈칸·오답 셋이 있고 문제는 그 줄에 적힌 것만 낸다. 고치면 `node tools/check/grammar.js`
- `public/_headers`: 보안 헤더와 도구별 CSP. 외부 스크립트를 새로 쓰면 해당 경로 CSP에 추가해야 한다
- `public/_redirects`: 예전 주소와 끝 `/` 붙이기. 주소를 옮기면 반드시 여기에 301을 남긴다
- `firestore.rules`: Firestore 보안 규칙. 저장소에서 고친 뒤 Firebase 콘솔에 붙여 넣어 게시해야 적용된다
- `desktop/`: 제1당 스팀용 데스크톱판(Electron)
- `android/`: 제1당 Play 스토어용 안드로이드 앱(게임 파일을 앱 안에 넣은 WebView 앱 + AdMob). 빌드·등록 방법은 `android/README.md`. **사이트 배포로는 앱이 안 바뀐다**: 제1당을 고치면 앱도 다시 빌드한다
- `android/tango/`: 단어 한 장 앱(퀴즈 `japanese/` + 단어장 `wordbook/`을 앱 안에 넣음, 읽어주기·매일 복습 알림은 앱 쪽 `assets/site/app/tango.js`와 자바 코드). 퀴즈·단어장을 고쳐도 앱은 다시 빌드해야 바뀐다
- `public/admin/`: 관리 페이지(나가타초 노트 관리자만, 권한은 서버와 firestore.rules 가 지킨다). 탭마다 파일 하나: `tokens.js` 사용자 토큰 확인·추가, `plus.js` 플러스 가입자(주기·거두기·자동 결제 멈춤, 서버는 `/api/admin/plus`), `tutoring.js` 과외 신청, `tutor.js` 선생님 모델의 학습 자료 확인(초안은 생성물 `tutor-drafts.json`, `tools/tutor-model/README.md`)과 동의받은 이용자 질문(`tutor-questions.js`). 관리자로 로그인하면 마이페이지에 들어가는 버튼이 보인다. 새 관리 기능은 여기에 탭으로 넣는다. 로그인한 사람의 토큰은 계정에 하나(`shared/tokensync.js`, 규칙은 `worker/index.js`와 `shared/unitsteps.js`의 `<토큰 규칙>` 두 곳에 똑같이). 메뉴·사이트맵에 넣지 않는다
- `public/judge/`: 개인용 페이지(검색 제외). 메뉴·사이트맵에 넣지 않는다

## 공통 파일은 여러 작업이 함께 고친다
`nav.js`, `i18n-home.js`, `index.html`, `_headers`, `_redirects`, `sitemap.xml`은 동시에 여러 작업이 고치다가
덮어쓰는 일이 실제로 있었다.
- 작업 시작 전과 푸시 직전에 `git pull --rebase origin main`
- 파일 전체를 다시 쓰지 말고 필요한 줄만 고친다
- 커밋은 작게, 하나의 목적만

## 도구를 새로 넣을 때 체크리스트
1. 메인 `index.html`의 알맞은 분류와 그 분류의 묶음 페이지에 카드 추가
2. `nav.js`의 `GROUPS[].tools`와 `TOOLS`(지원 언어)에 경로 추가
3. 새 글자는 `i18n-home.js`에 일·영 번역 추가
4. `sitemap.xml`에 주소 추가, `_redirects`에 `/<도구>  /<도구>/  301`
5. 페이지 `<head>`: description, canonical, og:title/description/url/image
   (이미지는 `tools/og/images.json`에 항목을 넣고 다시 생성)
6. `<body>` 바로 안에 `<script src="/shared/nav.js" data-langs="ko"></script>`(지원 언어에 맞게)

## 점검 (푸시 전에 돌리고, GitHub Actions도 같은 것을 돌린다)
```bash
python3 tools/check/links.py     # 사이트 안 깨진 링크. --live 는 배포된 사이트를 열어 본다(매일 .github/workflows/links.yml)
python3 tools/check/sitemap.py   # sitemap.xml 날짜를 고친 날에 맞춤(고쳐지면 함께 커밋). Actions 는 --check
node tools/check/pay.mjs         # 웹 멤버십 결제(worker/index.js)와 플러스 가입자 관리(/api/admin/plus)를 가짜 페이앱으로 시험. 그 코드를 고쳤을 때
node tools/check/tokens.mjs      # 사용자 토큰(worker/index.js 의 /api/tokens·/api/admin/tokens, 토큰 지갑). 그 코드를 고쳤을 때
node tools/check/member.mjs      # 사전가입 혜택·메일 수신 동의(worker/index.js 의 /api/member). 그 코드를 고쳤거나 출시 시각을 넣었을 때
node tools/check/ask.mjs         # 질문 AI 서버(worker/index.js 의 /api/ask)와 동의한 질문 모으기. 그 코드를 고쳤을 때. 답의 품질은 tools/ask-eval/README.md
node tools/check/grammar.js      # 문법 단원 자료(japanese/grammar.js)의 빈칸·오답·겹치는 뜻. smoke.js 도 함께 돌린다
node tools/check/smoke.js        # 모든 페이지를 360px로 열어 JS 오류·가로 넘침·메뉴 확인
```

## 생성기
```bash
node tools/og/build.js <글꼴 폴더>            # 공유 이미지. 글꼴은 npm @fontsource/noto-sans-kr·noto-sans-jp·zen-maru-gothic을 풀어 둔 폴더
python3 tools/i18n-build.py <번역표.tsv>      # 번역표 → ND.add JS
python3 tools/jeildang/app/build_play.py      # 제1당 index.html 을 고친 뒤: 앱 화면(jeildang/play/)
node tools/kanji/build.js <KanjiVG kanji 폴더> # 한자 획 자료. KanjiVG 릴리스 main zip을 풀어 둔 kanji/ 폴더
node tools/vocab/build.js                     # 단어 자료(japanese/vocabulary.js)를 고친 뒤: /japanese/ 가 여는 vocab-core.js·vocab-detail.js
node tools/kanji/similar.js                   # 헷갈리는 한자 표(similar.json). build.js 를 돌렸거나 kanjiwrite.js 채점 폭을 바꾼 뒤
node tools/kanji/kana.js <KanjiVG 폴더>        # 가나 획 자료(kana.json). npm @madcat/kanjivg 의 dist/main 도 된다
python3 tools/pokedex/build.py <PokéAPI csv 폴더> # 도감 도우미 data.js (FRLG·RS·BW·B2W2 빼고 전부. 설정은 tools/pokedex/games.py, ORAS·BDSP 는 rs·dp/data.js 를 바탕으로)
```

## 정기적으로 갱신해야 하는 내용
- 일유알리미(`/alarm/`): 입학 연도별 출원 일정. 다음 연도 모집요강이 나오면 갱신
- 나가타초 노트(`/politics/`): 지지율·의석 데이터 기준일
- 갱신하면 화면의 "데이터 기준일"도 함께 바꾼다
