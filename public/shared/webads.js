/* 단어 한 장 웹 광고 (window.NDAds). /japanese/ 에서만 불러온다. 앱(WebView)에서는 아무것도 하지 않는다.
   - 광고는 웹 무료 단계(NDPlus.tier() === "web")에서만. 플러스(웹 멤버십·앱 구독)면 AdSense 스크립트를 아예 부르지 않는다.
     그래서 예전처럼 index.html <head> 에 adsbygoogle.js 를 박지 않고 여기서 필요할 때만 넣는다.
   - 자동 광고: AdSense 사이트 설정에서 켜면 이 스크립트만으로 나온다(코드 할 일 없음).
   - 광고 칸: SLOTS 에 AdSense 에서 만든 디스플레이 광고 단위 번호(data-ad-slot)를 넣으면 그 자리에 나온다. 비어 있으면 칸을 만들지 않는다.
       result   단원·테스트 결과 화면 아래 (quizsession.js showResult)
       wordbook 단어장 탭 목록 아래 (wordlist.js)
       sticky   화면 맨 아래 고정 배너(페이지마다 하나). 폰 320×50, 넓은 화면 728×90, × 로 닫으면 이 탭(세션)에서는 다시 안 띄움.
                구글 고정 광고 규칙: 한 화면에 하나, 화면 높이 30% 넘지 않기, 콘텐츠 가리지 않기(body 아래 여백을 그만큼 둠).
     NDAds.slot(부모 요소, 이름) → 부모 끝에 칸을 붙인다.
   - 도중에 플러스가 되면("nd:plus-changed") 이미 붙은 광고(칸·자동 광고)를 걷어 낸다. */
(function () {
  const CLIENT = "ca-pub-4141948233538670";
  const SLOTS = { result: "8959334366", wordbook: "6545244816", sticky: "7283611411" };
  let loaded = false;
  const show = () => !!(window.NDPlus && window.NDPlus.tier() === "web");
  function load() {
    if (loaded || !show()) return;
    loaded = true;
    const s = document.createElement("script");
    s.async = true; s.crossOrigin = "anonymous";
    s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`;
    document.head.append(s);
  }
  function slot(parent, name) {
    if (!parent || !show() || !SLOTS[name]) return null;
    load();
    const box = document.createElement("div"); box.className = "nd-ad";
    const label = document.createElement("p"); label.className = "nd-ad-label"; label.textContent = "광고";
    const ins = document.createElement("ins");
    ins.className = "adsbygoogle"; ins.style.display = "block";
    ins.setAttribute("data-ad-client", CLIENT); ins.setAttribute("data-ad-slot", SLOTS[name]);
    ins.setAttribute("data-ad-format", "auto"); ins.setAttribute("data-full-width-responsive", "true");
    box.append(label, ins); parent.append(box);
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    return box;
  }
  const STICKY_OFF = "nd_sticky_closed";
  function sticky() {
    if (!show() || !SLOTS.sticky || !document.body || document.getElementById("nd-sticky")) return null;
    try { if (sessionStorage.getItem(STICKY_OFF)) return null; } catch (e) {}
    load();
    const bar = document.createElement("div"); bar.id = "nd-sticky"; bar.className = "nd-sticky";
    const top = document.createElement("div"); top.className = "nd-sticky-top";
    const label = document.createElement("span"); label.textContent = "광고";
    const x = document.createElement("button"); x.type = "button"; x.className = "nd-sticky-x"; x.textContent = "×"; x.setAttribute("aria-label", "광고 닫기");
    x.addEventListener("click", () => {
      try { sessionStorage.setItem(STICKY_OFF, "1"); } catch (e) {}
      bar.remove(); document.documentElement.classList.remove("nd-has-sticky");
    });
    top.append(label, x);
    const ins = document.createElement("ins");
    ins.className = "adsbygoogle";
    ins.setAttribute("data-ad-client", CLIENT); ins.setAttribute("data-ad-slot", SLOTS.sticky);
    bar.append(top, ins); document.body.append(bar);
    document.documentElement.classList.add("nd-has-sticky");
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    return bar;
  }
  function clear() {
    if (show()) return;
    document.querySelectorAll(".nd-ad, .nd-sticky, ins.adsbygoogle, .google-auto-placed, .adsbygoogle-noablate").forEach((n) => n.remove());
    document.documentElement.classList.remove("nd-has-sticky");
  }
  window.addEventListener("nd:plus-changed", clear);
  if (!document.getElementById("nd-ad-style")) {
    const st = document.createElement("style"); st.id = "nd-ad-style";
    st.textContent = ".nd-ad{margin:18px 0 4px;min-height:60px}.nd-ad-label{margin:0 0 4px;font-size:11px;color:var(--muted,#888);text-align:center}"
      + ".nd-sticky{position:fixed;left:0;right:0;bottom:0;z-index:900;display:flex;flex-direction:column;align-items:center;padding:0 0 calc(4px + env(safe-area-inset-bottom));background:var(--bar,var(--bg,#fff));border-top:1px solid var(--line,#ddd)}"
      + ".nd-sticky-top{width:100%;max-width:728px;height:18px;display:flex;justify-content:space-between;align-items:center;padding:0 6px;box-sizing:border-box;font-size:10px;color:var(--muted,#888)}"
      + ".nd-sticky-x{border:0;background:none;color:inherit;font-size:16px;line-height:18px;padding:0 4px;cursor:pointer}"
      + ".nd-sticky ins.adsbygoogle{display:inline-block;width:320px;height:50px}"
      + "html.nd-has-sticky body{padding-bottom:calc(74px + env(safe-area-inset-bottom))}"
      + "html.nd-has-sticky .nd-reward-toast{bottom:calc(84px + env(safe-area-inset-bottom))}"
      + "@media (min-width:768px){.nd-sticky ins.adsbygoogle{width:728px;height:90px}html.nd-has-sticky body{padding-bottom:calc(114px + env(safe-area-inset-bottom))}html.nd-has-sticky .nd-reward-toast{bottom:calc(124px + env(safe-area-inset-bottom))}}";
    document.head.append(st);
  }
  window.NDAds = { CLIENT, SLOTS, show, load, slot, sticky, clear };
  const start = () => { load(); sticky(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
