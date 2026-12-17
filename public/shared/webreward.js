/* 단어 한 장 웹 보상형 광고 (window.NDWebReward). /japanese/ 에서만 불러온다. 앱(WebView)에서는 아무것도 하지 않는다(앱은 AdMob, Ads.java).
   - 언제: 웹 무료 단계(NDPlus.tier() === "web")에서 토큰 창(단원 열기)이나 오늘 복습 한도 안내 창이 열렸을 때,
     "광고 보고 토큰 2개 받기"(토큰 창) 또는 "복습 +10"(복습 한도 창) 버튼을 보여 준다. 하루 NDPlus.REWARD_MAX(3)번까지, 앱과 같은 덤(nd_bonus).
     플러스(웹 멤버십·앱 구독)는 광고 없음이라 버튼도, 광고 스크립트도 없다.
   - 켜는 법: Google Ad Manager 에서 보상형(Rewarded) 웹 광고 단위를 만들고 그 경로("/네트워크코드/단위코드")를 아래 UNIT 에 넣는다.
     UNIT 이 비어 있으면 버튼을 만들지 않고 광고 스크립트(gpt.js)도 부르지 않는다.
     구글 시험용 단위 "/22639388115/rewarded_web_example" 로 동작을 볼 수 있다(실제 사이트에 넣지 말 것).
   - 흐름(Google Publisher Tag): 창이 열리면 광고를 미리 요청 → rewardedSlotReady 가 오면 버튼을 켬 → 누르면 makeRewardedVisible()
     → 끝까지 보면 rewardedSlotGranted → 닫히면(rewardedSlotClosed) 슬롯을 없애고, 본 경우에만 NDPlus.reward(종류)로 오늘 덤을 준다.
     광고가 없으면(slotRenderEnded isEmpty, 또는 이 페이지에서 슬롯을 못 만들면) 버튼을 숨긴다.
   - 정책(보상형 광고): 보기 전에 무엇을 받는지 알리고, 사용자가 눌러야만 보여 주며, 안 봐도 사이트는 그대로 쓸 수 있다.
   NDWebReward.on() → 버튼을 보여 줄 수 있는지   NDWebReward.button(부모, 종류, 닫기함수) → 부모 끝에 버튼을 붙인다 */
(function () {
  const UNIT = "";   // 예: "/1234567/nihongodic_rewarded" (Ad Manager > 광고 단위 > 보상형)
  const GPT = "https://securepagead2.googletagservices.com/tag/js/gpt.js";
  const ok = (u) => /^\/\d+(\/[A-Za-z0-9_.\-]+)+$/.test(u || "");
  const show = () => !!(window.NDPlus && window.NDPlus.tier() === "web");
  const on = () => ok(UNIT) && show() && !!window.NDPlus.canReward && window.NDPlus.canReward();
  let gptLoaded = false, listening = false, slot = null, state = "idle", readyEvent = null, kindNow = "", earned = false;
  const watchers = new Set();
  const paint = () => watchers.forEach((f) => { try { f(state); } catch (e) {} });
  const set = (s) => { state = s; paint(); };
  function loadGpt() {
    window.googletag = window.googletag || { cmd: [] };
    if (gptLoaded) return;
    gptLoaded = true;
    const s = document.createElement("script"); s.async = true; s.crossOrigin = "anonymous"; s.src = GPT;
    s.onerror = () => set("none");
    document.head.append(s);
  }
  function destroy() {
    const s = slot; slot = null; readyEvent = null;
    if (s) window.googletag.cmd.push(() => { try { window.googletag.destroySlots([s]); } catch (e) {} });
  }
  function listen(pubads) {
    if (listening) return;
    listening = true;
    pubads.addEventListener("rewardedSlotReady", (e) => { if (e.slot !== slot) return; readyEvent = e; set("ready"); });
    pubads.addEventListener("slotRenderEnded", (e) => { if (e.slot === slot && e.isEmpty) { destroy(); set("none"); } });
    pubads.addEventListener("rewardedSlotGranted", (e) => { if (e.slot === slot) earned = true; });
    pubads.addEventListener("rewardedSlotClosed", (e) => {
      if (e.slot !== slot) return;
      const kind = kindNow, got = earned;
      destroy(); earned = false; set("idle");
      if (got && window.NDPlus.reward(kind)) thanks(kind);
    });
  }
  // 광고를 미리 요청한다(창이 열릴 때). 이미 요청 중이거나 준비됐으면 그대로 둔다
  function request() {
    if (!on() || state === "loading" || state === "ready" || state === "showing") return;
    loadGpt(); set("loading");
    window.googletag.cmd.push(() => {
      const g = window.googletag;
      let s = null;
      try { s = g.defineOutOfPageSlot(UNIT, g.enums.OutOfPageFormat.REWARDED); } catch (e) {}
      if (!s) { set("none"); return; }   // 이 페이지·브라우저에서는 보상형 광고를 못 씀
      slot = s; s.addService(g.pubads()); listen(g.pubads());
      g.enableServices(); g.display(s);
    });
    setTimeout(() => { if (state === "loading") { destroy(); set("none"); } }, 15000);   // 15초 안에 안 오면 없는 것으로
  }
  function play(kind) {
    if (state !== "ready" || !readyEvent || !on()) return;
    kindNow = kind; earned = false; set("showing");
    try { readyEvent.makeRewardedVisible(); } catch (e) { destroy(); set("none"); }
  }
  function thanks(kind) {
    const t = document.createElement("div"); t.className = "nd-reward-toast"; t.setAttribute("role", "status");
    t.textContent = kind === "units" ? `고마워요! 토큰 ${window.NDPlus.REWARD.tokens}개를 받았어요. 열려던 단원을 다시 눌러 주세요.`
      : `고마워요! 오늘 복습을 ${window.NDPlus.REWARD.review}개 더 할 수 있어요.`;
    document.body.append(t);
    setTimeout(() => t.remove(), 6000);
  }
  // 안내 창 안의 버튼. kind: "units"(토큰 +2, 12월 18일부터) | "review". close: 광고를 띄우기 전에 창을 닫는 함수
  function button(parent, kind, close) {
    if (!parent || !on() || !(kind === "units" || kind === "review")) return null;
    const b = document.createElement("button"); b.type = "button"; b.className = "b nd-reward";
    const title = kind === "units" ? `광고 보고 토큰 ${window.NDPlus.REWARD.tokens}개 받기` : `광고 보고 복습 ${window.NDPlus.REWARD.review}개 더 하기`;
    const left = window.NDPlus.REWARD_MAX - (window.NDPlus.rewardSeen ? window.NDPlus.rewardSeen() : 0);
    const draw = (s) => {
      b.hidden = s === "none";
      b.disabled = s !== "ready";
      b.innerHTML = "";
      const strong = document.createElement("strong"); strong.textContent = title;
      const small = document.createElement("small");
      small.textContent = s === "ready" ? (kind === "units" ? `짧은 광고를 끝까지 보면 받아요 (오늘 ${left}번 남음)` : `짧은 광고를 끝까지 보면 오늘만 열려요 (오늘 ${left}번 남음)`) : "광고를 불러오는 중이에요";
      b.append(strong, document.createElement("br"), small);
    };
    watchers.add(draw);
    b.addEventListener("click", () => { if (typeof close === "function") close(); play(kind); });
    const gone = new MutationObserver(() => { if (!b.isConnected) { watchers.delete(draw); gone.disconnect(); } });
    gone.observe(document.body, { childList: true, subtree: true });
    draw(state === "idle" ? "loading" : state);
    parent.append(b);
    request();
    return b;
  }
  // 도중에 플러스가 되면 준비해 둔 광고를 버린다
  window.addEventListener("nd:plus-changed", () => { if (!show() && state !== "showing") { destroy(); set("idle"); } });
  if (!document.getElementById("nd-reward-style")) {
    const st = document.createElement("style"); st.id = "nd-reward-style";
    st.textContent = ".nd-reward small{font-weight:400;opacity:.8;font-size:12.5px}"
      + ".nd-reward-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:10000;max-width:min(92vw,420px);padding:12px 16px;border-radius:12px;background:var(--ink,#222);color:var(--card,#fff);box-shadow:0 4px 20px rgba(0,0,0,.25);font-size:14px;line-height:1.45;text-align:center}";
    document.head.append(st);
  }
  window.NDWebReward = { UNIT, on, button, request, get state() { return state; } };
})();
