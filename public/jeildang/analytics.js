// 제1당 웹판 이용 통계: Google Analytics(Firebase 프로젝트 nihongodic 의 웹 스트림, firebase-config.js 의 measurementId).
// - 안드로이드 앱(window.JDAndroid)은 앱 안의 Firebase Analytics SDK 가 따로 세므로 여기서는 아무것도 하지 않는다.
//   데스크톱판(app://), localhost(점검 스크립트)도 뺀다.
// - 동의 창이 없으므로 유럽 시간대(Europe/*)에서는 불러오지 않는다. 그 밖에서도 Google 이 EEA·영국·스위스로 보는 곳은 기본 거부.
// - 자동 페이지 조회·세션만 센다. 사용자 ID 를 보내지 않고, Google 신호·광고 맞춤 신호는 끈다.
// - 바깥 스크립트(googletagmanager.com)를 쓰므로 CSP(lumipomi/jeildang/site/_headers, public/_headers)에 주소가 들어가 있어야 한다.
(function () {
  if (window.JDAndroid || (window.steamBridge && window.steamBridge.desktop)) return;
  if (location.protocol !== 'https:' || /^(localhost|127\.|appassets\.)/.test(location.hostname)) return;
  var tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  if (/^Europe\//.test(tz) || /^Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe)$/.test(tz)) return;
  var ID = 'G-TW0XKYZWML';
  var EEA = ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH'];
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied', region: EEA });
  gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
  gtag('js', new Date());
  gtag('config', ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
  document.head.appendChild(s);
})();
