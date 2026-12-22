/* 단어 한 장 웹 멤버십 설정 (window.NDPay). 
   ※ 결제 대행을 페이앱으로 바꾸기로 하고 화면 글은 고쳤지만(12월 23일), 결제 코드(plus.js·worker/index.js)는 아직 토스페이먼츠용이다.
     페이앱용으로 고치기 전에는 clientKey 를 넣지 말 것.
   토스페이먼츠 가입·자동결제 계약 뒤 clientKey 를 넣으면 웹 결제가 켜진다.
   clientKey: 토스페이먼츠 상점 관리자 → 개발 정보 → API 키 → "API 개별 연동 키"의 클라이언트 키 (live_ck_… 또는 시험용 test_ck_…).
     비어 있으면 웹 안내 창·멤버십 화면에서 가입 버튼이 "준비 중"으로 잠긴다. 시크릿 키는 여기 넣지 말고 Worker 비밀 값(TOSS_SECRET_KEY)에.
   가격은 서버(worker/index.js PLANS)가 정한다. 여기 값은 화면에 보이는 글자일 뿐이니 바꿀 때는 두 곳을 함께.
   api: 앱(WebView, 주소가 appassets…)에서도 부를 수 있게 사이트 주소를 적는다. */
window.NDPay = {
  clientKey: "",
  api: "https://nihongodic.com/api/pay",
  plans: {
    monthly: { label: "월간", price: "₩2,500", every: "매달", amount: 2500 },
    yearly: { label: "연간", price: "₩16,900", every: "1년마다", amount: 16900, note: "월 약 ₩1,400" },
  },
  app: { monthly: "₩2,900", yearly: "₩19,900" },   // 앱(Google Play) 가격. 웹을 싸게 두기로 정함(12월 23일). Play Console·refund.html 과 같아야 한다
  ready() { return !!this.clientKey; },
};
