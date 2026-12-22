# nihongodic 안드로이드 앱 (Play 스토어)

이 Gradle 프로젝트에는 앱이 있다: `app/` = 제1당, `tango/` = 단어 한 장(맨 아래). 아래 '빌드'·'Play Console' 안내는 두 앱에 똑같이 쓴다(모듈 이름만 바꾼다).

## 제1당 (`app/` 모듈)

게임 파일을 **앱 안에 넣고** WebView로 띄우는 앱이다(1.1.0부터. 1.0.x는 사이트를 크롬으로 띄우는 TWA였다).

- 패키지 이름: `com.nihongodic.jeildang` (1.0.x와 같다. 같은 업로드 키로 서명하면 그대로 업데이트된다)
- 앱 안에 들어가는 것: `public/jeildang/`(`play/`, `sw.js` 제외), `public/shared/`(`og/` 제외), `public/privacy.html`.
  빌드할 때 `app/build.gradle`의 `copySite`가 복사한다. **사이트에 배포해도 앱은 바뀌지 않는다.** 게임을 고쳤으면 `versionCode`를 올려 다시 빌드·업로드한다.
- 화면 주소는 `https://appassets.androidplatform.net/jeildang/`(앱 안 파일). 앱 안에 없는 주소(마이페이지 등)와 바깥 링크는 휴대폰 브라우저로 연다.
- 페이지에 `window.JDAndroid`가 열린다. 게임(`index.html`, `nav.js`, `account.js`)은 이걸 보고
  사이트 메뉴 없음, 체험판 제한 없음, 서비스 워커 안 씀, 게임 화면에서만 광고 배너로 돈다.
- 혼자 하기는 인터넷 없이 된다. 멀티플레이·로그인은 인터넷이 필요하다(Firebase는 사이트와 같은 프로젝트).

## 운영자가 채울 값 (`app/build.gradle` 위쪽)

| 값 | 어디서 | 비어 있으면 |
|---|---|---|
| `ADMOB_APP_ID` | AdMob → 앱 → 앱 설정의 앱 ID (`ca-app-pub-…~…`) | 지금은 Google **시험용** ID. 시험 광고만 나오고 수익 없음 |
| `ADMOB_BANNER_ID` | AdMob → 앱 → 광고 단위 → 배너 (`ca-app-pub-…/…`) | 위와 같음 |
| `ADMOB_INTERSTITIAL_ID` | AdMob → 앱 → 광고 단위 → 전면 광고 | 실제 ID로 채워 둠(`…/8178102717`) |
| `ADMOB_REWARDED_ID` | AdMob → 앱 → 광고 단위 → 보상형 광고 | 실제 ID로 채워 둠(`…/5472048326`) |
| `GOOGLE_WEB_CLIENT_ID` | Firebase 콘솔 → Authentication → 로그인 방법 → Google → 웹 SDK 구성의 웹 클라이언트 ID | 앱에서는 이메일 로그인만 보인다 |

Google 로그인을 켤 때는 Firebase 콘솔 → 프로젝트 설정 → 내 앱에 **Android 앱**(`com.nihongodic.jeildang`)을 추가하고
업로드 키와 Play 앱 서명 키의 **SHA-1** 지문을 넣는다(`keytool -list -v -keystore jeildang-upload.keystore -alias upload`, Play Console → 앱 무결성).

광고 세 가지(1.1.16부터, 1.1.15는 시험 광고 단위): 게임 화면 하단 배너, 전면 광고(1.1.24부터 개표 화면을 닫은 직후와 끝난 판의 결과 화면을 떠날 때.
앱을 연 뒤·지난 광고 뒤 3분 안에는 안 나오고, 튜토리얼 중과 제한 시간 있는 멀티 판 진행 중에도 안 나옴), 혼자 하기 '긴급 후원' 보상형 광고(분기마다 한 번, 끝까지 보면 후원금 모금 수입의 절반).
광고 제거를 산 사람은 배너·전면 광고가 안 나오고 긴급 후원은 광고 없이 바로 받는다.

이용 통계 이벤트(1.1.24부터, Firebase Analytics): 정당 이름·대화 같은 입력한 글은 보내지 않는다. 값(괄호)을 보고서에서 나눠 보려면 Analytics → 관리 → 맞춤 정의에 등록한다.

| 이벤트 | 언제 |
|---|---|
| `tutorial_begin` · `tutorial_complete` · `tutorial_quit`(step) | 튜토리얼 시작 · 끝까지 봄 · 도중에 끝냄 |
| `game_start` · `game_continue` · `game_over`(mode, country, rounds, scenario. 시작은 tutorial, 끝은 win) | 판 시작 · 한 임기 더 · 판 끝 |
| `gift_offer`(round) · `gift_tap` · `gift_reward`(free) · `gift_cancel` · `gift_load_fail`(code) | 긴급 후원 버튼이 뜬 분기 · 누름 · 받음 · 못 받음 · 보상형 광고 못 받아 옴 |
| `fullad_shown` · `fullad_skip`(reason: gap, not_loaded, not_ready) · `fullad_load_fail`(code) | 전면 광고 나옴 · 부탁했지만 건너뜀 · 못 받아 옴 |
| `adfree_offer` · `adfree_tap`(from: home, gift, offer) · `adfree_bought` · `adfree_unavailable`(issue) | 광고 제거 권유 창 · 구매 버튼 누름 · 구매 · 결제 창을 못 엶 |
| `webview_gone`(crash) | 게임 화면 프로세스가 종료돼 다시 띄움 |

AdMob을 쓰면 사이트 루트에 `app-ads.txt`가 있어야 한다(AdMob 게시자 ID 한 줄). Play 스토어 등록 정보의 웹사이트는 `https://nihongodic.com`.

## 빌드

준비물: JDK 17, Android SDK(platforms;android-36, build-tools 35). `local.properties`에 `sdk.dir=…`

```bash
cd android
./gradlew bundleRelease assembleRelease
```

결과물(서명 전):
- `app/build/outputs/bundle/release/app-release.aab`: Play에 올리는 파일
- `app/build/outputs/apk/release/app-release-unsigned.apk`: 휴대폰 시험용(아래처럼 서명)

서명 (업로드 키 `jeildang-upload.keystore`, 별칭 `upload`. **저장소에는 없다.** 운영자가 따로 보관):

```bash
jarsigner -keystore jeildang-upload.keystore -sigalg SHA256withRSA -digestalg SHA-256 app/build/outputs/bundle/release/app-release.aab upload
zipalign -f -p 4 app/build/outputs/apk/release/app-release-unsigned.apk aligned.apk
apksigner sign --ks jeildang-upload.keystore --ks-key-alias upload --out jeildang-test.apk aligned.apk
```

## 업로드 키 재설정 (2026-12-08)

1.0.x 때 만든 원래 업로드 키(SHA-1 `04:07:8B:BC:37:7D:D0:FD:3B:E6:47:5C:AB:B1:9C:94:38:81:55:A3`,
SHA-256 `E6:6B:E8:B3:C5:62:0D:DE:27:DE:EF:73:89:FE:6B:90:40:92:9B:FE:52:18:BC:B2:05:D2:61:D2:C7:92:FE:5A`) 파일을 잃어버려
Play 콘솔에서 업로드 키 재설정을 요청했다. 새 업로드 키(`jeildang-upload.keystore`, 별칭 `upload`)는 운영자가 보관한다.

- 새 업로드 키 SHA-1 `AD:B5:6C:C7:EE:D0:99:9A:1D:F3:B8:02:73:52:57:DC:B4:A1:3D:0F`
- 새 업로드 키 SHA-256 `66:14:3F:A5:EF:71:E9:6B:A3:C2:42:47:86:B0:97:34:2D:5F:E1:CF:8F:56:D5:29:C7:87:9F:5E:C3:38:98:07`
- 승인 전에는 새 키로 서명한 번들이 '잘못된 키'로 거절된다. 승인 뒤 업로드 키 칸 지문이 위 값으로 바뀐다
- 앱 서명 키(Google 보관)는 그대로다. 사용자 기기의 앱은 계속 업데이트를 받는다
- Google 로그인을 켤 때 Firebase에 넣을 SHA-1은 앱 서명 키 값과 이 새 업로드 키 값이다

## GitHub Actions 로 빌드 (제1당)

Actions 탭 → **Jeildang app build** → Run workflow. 업로드 키가 단어 한 장과 같아서 시크릿 `TANGO_*` 4개로 서명하고,
지문이 위 새 업로드 키 SHA-1 과 다르면 실패한다. 결과물(`jeildang-<버전>.aab`, `.apk`)은 Artifacts 에 하루 보관.

## Play Console

1. 앱 콘텐츠 → **광고**: '광고 포함'
2. 앱 콘텐츠 → **데이터 보안**: 기기 또는 기타 ID(광고 ID)·대략적 위치(IP)를 '광고 또는 마케팅'·'분석' 목적으로 수집, 제3자(Google AdMob)와 공유. 로그인 이메일·이름, 게임 기록(Firebase)은 기존대로
3. 개인정보처리방침: https://nihongodic.com/privacy.html (AdMob 항목 있음)
4. 새 개인 계정은 테스터 12명 이상이 14일 동안 비공개 테스트를 해야 프로덕션 출시를 신청할 수 있다
5. 스토어 이미지: `store/play-icon-512.png`, `store/feature-1024x500.png`

## 스토어 스크린샷

`android/store/screenshots/{ko,ja,en}/`: 휴대폰 1080×1920(9:16) 7장씩. 한국어는 한국 모드, 일본어는 일본 모드, 영어는 영국 모드로 찍었다.
1 첫 화면 · 2 국회(의석) · 3 결과 보고 · 4 이번 분기 사건 · 5 행동(예상 의석) · 6 국가 상태 · 7 재보궐 개표 결과.
게임 화면을 바꾸면 `tools/jeildang/app/screenshots.js`로 다시 찍는다(파일 위쪽 사용법).

## 아이콘

`node tools/jeildang/app/icons.js` → 스토어용은 `android/store/`. 앱 아이콘(mipmap)은 1.0.x 때 만든 것을 그대로 쓴다.

## 지금 상태 (2026-11-26)

- 1.1.0(versionCode 12): 앱 안에 게임을 넣은 첫 버전(AdMob 시험용 ID)
- 1.1.1(versionCode 13): 실제 AdMob 앱 ID·배너 단위. Google 로그인은 아직 꺼짐(이메일만)
- 1.1.2(versionCode 14): 계정 상자에 '계정 삭제'(Play 계정 삭제 정책). 웹 안내 주소 https://nihongodic.com/account/delete/
- 1.1.3(versionCode 15): 태블릿 등 넓은 화면에서 오른쪽 위 언어·로그인 버튼이 게임 '나가기' 버튼을 가리던 문제
- 1.1.4(versionCode 16): 게임 앱 화면(남색·금색, 아래 탭 바, 위 자원 표시줄, 떠 있는 제출 버튼), 연맹·후보 양보 의석 이동 수정과 나라별 목표 재조정
- 1.1.5(versionCode 17): AI 판세 읽기(통과될 법안·접전 지역·선거 직전 집중·거대 정당 견제), 연속 입법 체감, 가상 공화국 판별 목표, 행동별 예상 의석, 분기 한 줄 요약, 노선 균형과 나라별 목표 재조정
- 1.1.9(versionCode 21): 새 업로드 키로 서명한 첫 버전(재설정 승인 뒤). 권역 쏠림 완화(한국 모드 서울·경기)와 나라별 목표 재조정 포함
- 1.1.10(versionCode 22): 안드로이드 16에서 뒤로 가기가 앱을 바로 닫던 문제(단어 한 장 1.0.1과 같은 방식: API 33부터 OnBackInvokedCallback)
- 1.1.11(versionCode 23): 투표용지·개표 상황표 디자인, 폰·컴퓨터 설정을 따르는 다크 모드(앱 테마 밝게/어둡게 분리), 폰에서 고른 칸 글씨가 안 보이던 문제와 화면이 양옆으로 흔들리던 문제
- 1.1.12(versionCode 24): 첫 화면 아래 '광고 개인정보 설정'(동의가 필요한 지역만), 멀티 이용 규칙 동의·신고·대화 숨기기·방장 내보내기, 폰 뒤로 가기로 방에서 첫 화면으로, 상태 표시줄·시작 화면 색을 밝은 테마·다크 모드에 맞춤, 광고와 탭 사이 간격, 글 쓰는 동안 광고 숨김
- 1.1.13(versionCode 25): 광고 제거 결제(Play 일회성 상품 `remove_ads`, Play Billing 8.1). 첫 화면 아래 '광고 제거 (가격)' 버튼과 '구매 복원'. Play에 상품이 없거나 결제를 못 쓰면 버튼이 안 보인다. 산 기록은 앱을 열 때마다 Play에 다시 묻고(환불되면 광고가 돌아옴), 기기에는 빨리 열기 위한 표시만 둔다
- 1.1.14(versionCode 26): 1.1.13과 같은 내용, 버전만 올려 다시 빌드
- 1.1.17(versionCode 29): 광고 제거를 찾기 쉽게. 첫 화면에 '광고 없이 하기' 칸이 늘 보이고(산 사람 제외), Play에서 가격을 아직 못 받았으면 가격 없이 버튼만 보이며 누르면 다시 받아 와 바로 결제 창을 연다. 못 열면 까닭(상품 없음·결제 못 씀)을 알려 준다. 긴급 후원 옆 '광고 없이 받기', 전면 광고가 닫힌 뒤 가끔(두 번째 광고 뒤 처음, 그 뒤 사흘에 한 번까지) 광고 제거 권유 창
- 1.1.18(versionCode 30): 1.1.17과 같은 내용에 상품 ID를 Play Console에 만든 `no_ads`로 맞춤(1.1.13~1.1.17은 `remove_ads`를 찾아 가격을 못 받았다). 1.1.17은 올리지 않는다
- 1.1.19(versionCode 40): 1.1.18과 같은 내용. Play가 versionCode 30은 이미 쓰였다고 해서 넉넉히 40으로 올림. 다음은 41부터
- 1.1.20(versionCode 41): 좁은 화면에서 아래로 내려 위에 붙은 우리 당 줄은 당 이름만 보임. 다음은 42부터
- 1.1.24(versionCode 52): 전면 광고를 새 분기 화면 위가 아니라 개표 화면을 닫은 뒤와 끝난 판을 떠날 때로 옮김, 이용 통계 이벤트(위 표), 게임 화면 프로세스가 종료돼도 앱이 꺼지지 않고 화면을 다시 띄워 저장된 판을 이어 엶. 다음은 53부터
- 웹(`/jeildang/`)은 체험판, 1.0.x(TWA)용 앱 화면 `/jeildang/play/`는 업데이트하지 않은 테스터를 위해 당분간 둔다


## 단어 한 장 (`tango/` 모듈)

JLPT 단어 퀴즈(`public/japanese/`)와 단어장(`public/wordbook/`)을 **앱 안에 넣고** WebView로 띄우는 앱. 제1당 앱과 같은 구조다.

- 패키지 이름: `com.nihongodic.tango` (Play에 한 번 올리면 바꿀 수 없다), 앱 이름 '단어 한 장'
- 앱 안에 들어가는 것: `public/japanese/`, `public/wordbook/`, `public/shared/`(`og/` 제외), `public/privacy.html`. 단어 8,111개가 다 들어 있어 **인터넷 없이** 퀴즈·단어장이 된다(로그인·동기화만 인터넷 필요)
- **사이트 파일은 고치지 않는다.** 앱에만 있는 기능은 앱이 HTML 끝에 끼워 넣는 `tango/src/main/assets/site/app/tango.js`와 자바 코드에 있다
  - 일본어 읽어주기: 퀴즈 정답·예문, 단어장 단어·예문 옆 🔊 → 안드로이드 TTS(`JDAndroid.speak`). 휴대폰에 일본어 음성이 없으면 설치 화면을 한 번 띄운다
  - 매일 복습 알림: 머리줄 🔔 로 켜기·끄기·시간 바꾸기(처음 값 저녁 8시). 앱을 두 번째 열 때 한 번 물어본다. 그날 앱을 이미 열었으면 알리지 않는다.
    모르는 단어가 있으면 'N개가 기다리고 있어요' → 누르면 `/japanese/?mode=wrong`. 개수는 페이지가 `JDAndroid.setReviewCount`로 알려 준다
  - 페이지에 든 AdSense는 앱에서 막는다(WebView 안 AdSense는 정책 위반). 앱 광고는 AdMob 하단 배너
  - 광고 없애기(1.0.7부터): Google Play 일회성 상품 `remove_ads`(한 번 사면 평생, `Billing.java`). ⚙ 설정 '앱' 칸의 '광고 없애기'·'구매 복원'.
    산 기기에서는 배너와 광고 동의 창(UMP)을 띄우지 않는다. 서버 없이 기기에서만 확인하고, 앱을 열거나 돌아올 때 Play에 다시 물어 환불되면 광고를 되살린다.
    로그인했으면 uid를 SHA-256으로 바꿔 `obfuscatedAccountId`로 넘긴다(나중에 사이트 광고까지 끌 때 계정과 잇는 용도). 사이트(AdSense)는 아직 그대로
- 기록(내 단어장·모르는 단어·학습 완료)은 이 기기 localStorage. 사이트에서 쌓은 기록을 앱에서 보려면 같은 계정으로 로그인한다
- 퀴즈·단어장을 고쳤으면 `tango/build.gradle`의 `versionCode`를 올려 다시 빌드·업로드한다

### 운영자가 채울 값 (`tango/build.gradle` 위쪽)

| 값 | 어디서 | 비어 있으면 |
|---|---|---|
| `ADMOB_APP_ID` | AdMob → 앱(`com.nihongodic.tango`) → 앱 설정의 앱 ID | 실제 ID로 채워 둠(`…~1052806648`) |
| `ADMOB_BANNER_ID` | AdMob → 이 앱 → 광고 단위 → 배너 | 실제 ID로 채워 둠(`…/1075636184`) |
| `GOOGLE_WEB_CLIENT_ID` | Firebase 웹 클라이언트 ID | 채워 둠. 비우면 이메일 로그인만 보인다 |

Google 로그인을 켤 때는 Firebase 콘솔(**nihongodic** 프로젝트) → 내 앱에 Android 앱 `com.nihongodic.tango`를 추가하고 업로드 키·앱 서명 키 SHA-1을 넣는다.
`GOOGLE_WEB_CLIENT_ID`도 같은 nihongodic 프로젝트의 웹 클라이언트(`991679850537-…`)여야 한다. 따로 만든 nihongodic-tango 프로젝트(`838233679135-…`)의 ID를 넣었을 때 앱에서 auth/internal-error 가 났다.

### 빌드

```bash
cd android
./gradlew :tango:bundleRelease :tango:assembleRelease
```

결과물: `tango/build/outputs/bundle/release/tango-release.aab`(Play 업로드), `tango/build/outputs/apk/release/tango-release-unsigned.apk`(시험용). 서명은 위 제1당과 같은 방법(제1당과 같은 업로드 키로 서명한다).

### 아이콘·스토어 이미지

`node tools/tango/app/icons.js` → `tango/src/main/res/mipmap-*`, `tango/store/play-icon-512.png`, `tango/store/feature-1024x500.png`

### Play Console (새 앱)

- 앱 콘텐츠 → 광고: '광고 포함'. 데이터 보안은 제1당과 같게(광고 ID·대략적 위치를 AdMob과 공유, 로그인 시 이메일·학습 기록 Firebase)
- 권한 설명: 알림(복습 알림), 부팅 후 실행(재부팅 뒤 알림 예약 복구). 정확한 알람 권한은 쓰지 않는다
- 개인정보처리방침: https://nihongodic.com/privacy.html
- 개인 계정이면 테스터 12명 이상, 14일 비공개 테스트가 먼저 필요하다
- 광고 없애기: 수익 창출 → 일회성 상품에서 ID `remove_ads`로 만든다(ID는 바꿀 수 없다). 판매자 계정(결제 프로필)이 있어야 하고, 결제 라이브러리가 든 .aab를 한 번 올려야 상품을 만들 수 있다.
  시험은 설정 → 라이선스 테스트에 Gmail을 넣고 테스트 트랙에서 받은 앱으로 한다(실제 결제 안 됨). 데이터 보안에는 '구매 기록'을 더한다
