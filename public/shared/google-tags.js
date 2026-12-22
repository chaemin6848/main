// nihongodic.com 공통 구글 태그: 태그 관리자 GTM-MD665QRK(Google Analytics)와 GTM-P3SN6LDX(Google Ads).
// - 동의 창이 없으므로 유럽(EEA·영국·스위스 등) 시간대에서는 아무것도 불러오지 않는다. 시간대를 알 수 없을 때도 불러오지 않는다.
//   시간대는 다른데 Google 이 접속 위치를 유럽으로 보는 경우에는 통계·광고 저장을 기본 거부로 둔다.
// - 단어 한 장 앱(window.JDAndroid)과 점검용 주소(localhost)에서도 불러오지 않는다. 앱 빌드(android/tango/build.gradle)에서도 뺀다.
// - 학습·가입·앱 받기·결제 이벤트는 Google Analytics 로만 보낸다(send_to). Google Ads 의 전환 기준은 페이지 열기 그대로다.
//   퀴즈: quiz_start·quiz_complete, 외우기 카드: card_start·card_complete, 가입: sign_up, 앱 받기: store_click, 결제: begin_checkout·purchase
//   단어·입력한 글·계정·이메일은 보내지 않는다.
// - 바꾸면 개인정보처리방침(privacy.html) 3번도 함께 맞춘다.
(function () {
  if (window.JDAndroid || location.protocol !== 'https:' || !/(^|\.)nihongodic\.com$/.test(location.hostname)) return;
  var tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  // 이름이 Europe/ 로 시작하지 않는 유럽 시간대: 섬, 키프로스, 스페인령 세우타, 프랑스 해외 영토
  var EU_TZ = /^(Europe\/.*|Arctic\/Longyearbyen|Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe|Faeroe|Jan_Mayen)|Asia\/(Nicosia|Famagusta)|Africa\/Ceuta|America\/(Guadeloupe|Martinique|Cayenne|Marigot)|Indian\/(Reunion|Mayotte)|WET|CET|MET|EET|GB|GB-Eire|Eire|Iceland|Poland|Portugal)$/;
  if (!tz || EU_TZ.test(tz)) return;
  var EEA = ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH'];
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;
  gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied', region: EEA });
  gtag('js', new Date());
  gtag('config', 'GTM-P3SN6LDX');

  function send(name, params) { params.send_to = 'G-QYY9Q6G2E1'; gtag('event', name, params); }
  function on(type, fn) { window.addEventListener(type, function (e) { try { fn(e.detail || {}); } catch (x) {} }); }
  // 학습 시작·끝(/shared/quizsession.js). kind 가 flash 면 외우기 카드, 나머지(lesson·test·placement·review·wrong·saved)는 퀴즈
  function study(d) { return { study_kind: String(d.kind || ''), jlpt_level: String(d.level || ''), study_mode: String(d.mode || '') }; }
  on('nd:session-start', function (d) {
    var p = study(d); p.question_count = d.count || 0;
    send(d.kind === 'flash' ? 'card_start' : 'quiz_start', p);
  });
  on('nd:session-done', function (d) {
    var p = study(d); p.question_count = d.total || 0; p.correct_count = d.correct || 0;
    send(d.kind === 'flash' ? 'card_complete' : 'quiz_complete', p);
  });
  on('nd:sign-up', function (d) { send('sign_up', { method: d.method }); });   // /shared/account.js, 새 계정일 때만
  // 웹 멤버십(/japanese/plus/plus.js). 결제가 열리기 전에는 나오지 않는다
  function order(d) { return { currency: 'KRW', value: d.amount, items: [{ item_id: 'plus_' + d.plan, item_name: '플러스 ' + d.plan, price: d.amount, quantity: 1 }] }; }
  on('nd:checkout', function (d) { send('begin_checkout', order(d)); });
  on('nd:purchase', function (d) { var p = order(d); p.transaction_id = d.id; send('purchase', p); });
  // Play 스토어 링크를 누름. 앱이 나와 링크가 생기면 저절로 잡힌다
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href^="https://play.google.com/store/apps/"]');
    if (a) send('store_click', { app_id: new URL(a.href).searchParams.get('id') || '', page: location.pathname });
  }, true);

  function load() {
    ['gtm.js?id=GTM-MD665QRK', 'gtag/js?id=GTM-P3SN6LDX'].forEach(function (path) {
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/' + path;
      document.head.appendChild(s);
    });
  }
  // 카드 등록에서 돌아온 주소의 authKey·customerKey 는 태그가 읽지 못하게, plus.js 가 주소에서 지운 뒤에 불러온다
  var secret = /[?&](authKey|customerKey)=/;
  if (!secret.test(location.search)) load();
  else var wait = setInterval(function () { if (!secret.test(location.search)) { clearInterval(wait); load(); } }, 200);
})();
