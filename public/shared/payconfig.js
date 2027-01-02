/* 단어 한 장 웹 멤버십 설정 (window.NDPay). 결제 대행은 페이앱(월간은 정기결제, 연간은 한 번 결제), 결제 코드는 worker/index.js.
   open 과 worker/index.js 의 PAY_OPEN 을 함께 true 로 바꾸면 웹 결제가 열린다(플러스 화면·비교 창·환불 정책 문구가 함께 바뀜). 그전에 할 일:
     1. Worker 비밀 값 PAYAPP_USERID · PAYAPP_LINKKEY · PAYAPP_LINKVAL · PAYAPP_REQUESTKEY 넣기 (여기에는 어떤 키도 적지 않는다)
     2. refund.html 에 통신판매업 신고번호 넣기
     3. PAY_TESTERS 에 넣은 계정으로 실제 카드 결제와 취소를 한 번 해 보기
   가격은 서버(worker/index.js PLANS)가 정한다. 여기 값은 화면에 보이는 글자일 뿐이니 바꿀 때는 두 곳을 함께.
   api: 앱(WebView, 주소가 appassets…)에서도 부를 수 있게 사이트 주소를 적는다. */
window.NDPay = {
  open: true,
  // 한국 시간 기준. worker/index.js의 LAUNCH_AT, PROMO_END와 일치해야 한다.
  launchAt: Date.parse("2027-01-02T00:00:00+09:00"),
  promoEnd: Date.parse("2027-02-01T00:00:00+09:00"),
  promotion() { return this.launched() && Date.now() < this.promoEnd; },
  launched() { return this.launchAt > 0 && Date.now() >= this.launchAt; },
  api: "https://nihongodic.com/api/pay",
  plans: {
    monthly: { label: "월간", price: "₩2,500", pay: "매달 자동 결제", amount: 2500 },
    yearly: { label: "연간", price: "₩16,900", pay: "한 번 결제하고 1년 이용", amount: 16900, note: "월 약 ₩1,400" },
  },
  app: { monthly: "₩2,900", yearly: "₩19,900" },   // 앱(Google Play) 가격. 웹을 싸게 두기로 정함(12월 23일). Play Console·refund.html 과 같아야 한다
  ready() { return this.open; },
};
