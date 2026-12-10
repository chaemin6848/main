# nihongodic 안드로이드 앱 (Play 스토어)

이 Gradle 프로젝트에는 앱이 둘 있다: `app/` = 제1당, `japanworld/` = EJU 종합과목(아래쪽).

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
| `GOOGLE_WEB_CLIENT_ID` | Firebase 콘솔 → Authentication → 로그인 방법 → Google → 웹 SDK 구성의 웹 클라이언트 ID | 앱에서는 이메일 로그인만 보인다 |

Google 로그인을 켤 때는 Firebase 콘솔 → 프로젝트 설정 → 내 앱에 **Android 앱**(`com.nihongodic.jeildang`)을 추가하고
업로드 키와 Play 앱 서명 키의 **SHA-1** 지문을 넣는다(`keytool -list -v -keystore jeildang-upload.keystore -alias upload`, Play Console → 앱 무결성).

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

## Play Console

1. 앱 콘텐츠 → **광고**: '광고 포함'
2. 앱 콘텐츠 → **데이터 보안**: 기기 또는 기타 ID(광고 ID)·대략적 위치(IP)를 '광고 또는 마케팅'·'분석' 목적으로 수집, 제3자(Google AdMob)와 공유. 로그인 이메일·이름, 게임 기록(Firebase)은 기존대로
3. 개인정보처리방침: https://nihongodic.com/privacy.html (AdMob 항목 있음)
4. 새 개인 계정은 테스터 12명 이상이 14일 동안 비공개 테스트를 해야 프로덕션 출시를 신청할 수 있다
5. 스토어 이미지: `store/play-icon-512.png`, `store/feature-1024x500.png`

## 아이콘

`node tools/jeildang/app/icons.js` → 스토어용은 `android/store/`. 앱 아이콘(mipmap)은 1.0.x 때 만든 것을 그대로 쓴다.

## 지금 상태 (2026-11-26)

- 1.1.0(versionCode 12): 앱 안에 게임을 넣은 첫 버전(AdMob 시험용 ID)
- 1.1.1(versionCode 13): 실제 AdMob 앱 ID·배너 단위. Google 로그인은 아직 꺼짐(이메일만)
- 1.1.2(versionCode 14): 계정 상자에 '계정 삭제'(Play 계정 삭제 정책). 웹 안내 주소 https://nihongodic.com/account/delete/
- 1.1.3(versionCode 15): 태블릿 등 넓은 화면에서 오른쪽 위 언어·로그인 버튼이 게임 '나가기' 버튼을 가리던 문제
- 1.1.4(versionCode 16): 게임 앱 화면(남색·금색, 아래 탭 바, 위 자원 표시줄, 떠 있는 제출 버튼), 연맹·후보 양보 의석 이동 수정과 나라별 목표 재조정
- 1.1.5(versionCode 17): AI 판세 읽기(통과될 법안·접전 지역·선거 직전 집중·거대 정당 견제), 연속 입법 체감, 가상 공화국 판별 목표, 행동별 예상 의석, 분기 한 줄 요약, 노선 균형과 나라별 목표 재조정
- 1.1.9(versionCode 21): 게임 내용은 1.1.5와 같다. 버전 번호만 1.1.9로 올렸다(운영자 요청)
- 웹(`/jeildang/`)은 체험판, 1.0.x(TWA)용 앱 화면 `/jeildang/play/`는 업데이트하지 않은 테스터를 위해 당분간 둔다

---

# EJU 종합과목 안드로이드 앱 (`japanworld/` 모듈)

같은 Gradle 프로젝트의 두 번째 앱이다. 종합과목 페이지(`public/japanworld/`)를 앱 안에 넣고 WebView로 띄운다. 구조는 제1당 앱과 같다.

- 패키지 이름: `com.nihongodic.japanworld` (새 앱. Play Console에서 앱을 새로 만든다)
- 앱 안에 들어가는 것: `public/japanworld/`, `public/shared/`(`og/` 제외), `public/privacy.html`. **사이트에 배포해도 앱은 바뀌지 않는다.** 페이지를 고쳤으면 `japanworld/build.gradle`의 `versionCode`를 올려 다시 빌드·업로드한다.
- 화면 주소는 `https://appassets.androidplatform.net/japanworld/`. 앱 안에 없는 주소(과외 신청 등)는 휴대폰 브라우저로 연다.
- 페이지에 제1당 앱과 같은 `window.JDAndroid`가 열린다. `nav.js`가 이걸 보고 사이트 메뉴 없이 언어·로그인 버튼만 띄운다.
- 풀이 기록은 사이트와 같이 이 기기(localStorage)에만 저장된다. 인터넷 없이 된다(글꼴만 기본 글꼴로 바뀐다).
- 휴대폰 밝은/다크 모드를 따른다(`values`·`values-night`).
- 광고: AdMob 하단 배너가 처음부터 보인다. **지금은 Google 시험용 ID다.** AdMob에서 앱을 새로 추가하고 배너 단위를 만든 뒤 `japanworld/build.gradle` 위쪽 `ADMOB_APP_ID`·`ADMOB_BANNER_ID`를 바꾼다(`app-ads.txt`는 같은 게시자라 그대로).
- Google 로그인은 제1당과 같이 `GOOGLE_WEB_CLIENT_ID`가 비어 있으면 꺼진다. 켤 때는 Firebase에 Android 앱(`com.nihongodic.japanworld`)과 SHA-1을 추가한다.

## 빌드

```bash
cd android
./gradlew :japanworld:bundleRelease :japanworld:assembleRelease
```

결과물(서명 전): `japanworld/build/outputs/bundle/release/japanworld-release.aab`, `japanworld/build/outputs/apk/release/japanworld-release-unsigned.apk`.
서명은 위 제1당과 같은 방법. 새 앱이므로 업로드 키는 새로 만들어도 되고 제1당 키를 써도 된다(`keytool -genkeypair -v -keystore japanworld-upload.keystore -alias upload -keyalg RSA -keysize 2048 -validity 10000`). 키 파일은 저장소에 넣지 않는다.

`./gradlew bundleRelease`처럼 모듈 없이 부르면 두 앱을 모두 빌드한다. 제1당만 빌드할 때는 `:app:bundleRelease`.

## 아이콘·스토어 이미지

`node tools/japanworld/app/icons.js` → 앱 아이콘(`japanworld/src/main/res/mipmap-*`), 스토어용(`japanworld/store/play-icon-512.png`, `feature-1024x500.png`).

## Play Console (새 앱)

1. 앱 만들기: 이름 'EJU 종합과목', 무료, 앱. 카테고리 '교육'
2. 앱 콘텐츠: 광고 '광고 포함', 데이터 보안은 제1당과 같이(광고 ID·대략적 위치를 AdMob과 공유. 로그인하면 이메일·이름). 개인정보처리방침 https://nihongodic.com/privacy.html
3. 새 개인 계정이면 테스터 12명 이상 14일 비공개 테스트 후 프로덕션 신청

## 지금 상태 (2026-12-10)

- 1.0.0(versionCode 1): 첫 버전. AdMob 시험용 ID, Google 로그인 꺼짐(이메일만)
