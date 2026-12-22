// nihongodic.com 공통 구글 태그: 태그 관리자 GTM-MD665QRK(Google Analytics)와 GTM-P3SN6LDX(Google Ads).
// - 동의 창이 없으므로 유럽(EEA·영국·스위스 등) 시간대에서는 아무것도 불러오지 않는다. 시간대를 알 수 없을 때도 불러오지 않는다.
//   시간대는 다른데 Google 이 접속 위치를 유럽으로 보는 경우에는 통계·광고 저장을 기본 거부로 둔다.
// - 단어 한 장 앱(window.JDAndroid)과 점검용 주소(localhost)에서도 불러오지 않는다. 앱 빌드(android/tango/build.gradle)에서도 뺀다.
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
  ['gtm.js?id=GTM-MD665QRK', 'gtag/js?id=GTM-P3SN6LDX'].forEach(function (path) {
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/' + path;
    document.head.appendChild(s);
  });
})();
