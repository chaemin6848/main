/* 단어 한 장 교재 추천 칸 (window.NDBooks). 쿠팡 파트너스 배너(iframe)로 급수에 맞는 교재를 보여 준다. /japanese/ 에서만 불러온다.
   - 언제 보이나: 웹 무료 단계(NDPlus.tier() === "web")에서만. 플러스(웹 멤버십·앱 구독)는 "광고 없음" 혜택이라 안 보이고,
     앱(WebView)에서도 안 보인다(앱은 AdMob 광고와 광고 제거 상품이 따로 있어서). 도중에 플러스가 되면("nd:plus-changed") 걷어 낸다.
   - 배너 바꾸는 법: 쿠팡 파트너스(partners.coupang.com)에서 만든 배너 코드 <iframe src="https://coupa.ng/…"> 의 src 주소만
     아래 FRAMES 의 해당 급수 src 에 넣고 title 에 책 이름을 적는다. 비어 있는 급수는 칸 자체를 만들지 않는다. coupa.ng 주소만 통과시킨다.
     (2026-12-18 사용자가 준 배너 6개: 가나 단원 = 해커스 일본어 첫걸음, N5~N1 = JLPT 한권으로 끝내기 급수별)
   - 대가성 문구(공정위·쿠팡 파트너스 규정): 칸 맨 위, 배너보다 먼저 보이게 둔다. 문구를 줄이거나 아래로 옮기지 말 것.
   - 자리: 단원·테스트 결과 아래(quizsession.js showResult, 결과의 급수), 레벨 테스트 결과 아래(시작 추천 급수),
     단어장 탭 목록 아래(wordlist.js, 보고 있는 급수). 한 화면에 칸은 하나.
   NDBooks.slot(부모 요소, 급수) → 부모 끝에 칸을 붙이고 돌려준다(안 보일 때는 null). 급수: N5~N1, HIRA·KATA(가나 단원) */
(function () {
  const NOTICE = "이 칸은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.";
  const W = 120, H = 240;   // 쿠팡 파트너스 배너 크기(배너 코드의 width·height)
  const KANA = { title: "해커스 일본어 첫걸음", src: "https://coupa.ng/crZ53B" };
  const FRAMES = {
    HIRA: KANA,
    KATA: KANA,
    N5: { title: "JLPT 한권으로 끝내기 N5", src: "https://coupa.ng/crZ52G" },
    N4: { title: "JLPT 한권으로 끝내기 N4", src: "https://coupa.ng/crZ538" },
    N3: { title: "JLPT 한권으로 끝내기 N3", src: "https://coupa.ng/crZ54u" },
    N2: { title: "JLPT 한권으로 끝내기 N2", src: "https://coupa.ng/crZ540" },
    N1: { title: "JLPT 한권으로 끝내기 N1", src: "https://coupa.ng/crZ55p" },
  };
  const LABEL = { HIRA: "히라가나", KATA: "가타카나" };
  const ok = (u) => /^https:\/\/coupa\.ng\/[A-Za-z0-9]+$/.test(u || "");
  const show = () => !!(window.NDPlus && window.NDPlus.tier() === "web");
  const frame = (level) => (FRAMES[level] && ok(FRAMES[level].src) ? FRAMES[level] : null);
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function slot(parent, level) {
    if (!parent || !show()) return null;
    const fr = frame(level);
    if (!fr) return null;
    const box = el("aside", "nd-books");
    box.setAttribute("aria-label", "교재 추천 광고");
    const head = el("p", "nd-books-head");
    head.append(el("span", "nd-books-tag", "광고"), document.createTextNode(` ${LABEL[level] || level} 교재 추천`));
    const f = document.createElement("iframe");
    f.src = fr.src; f.width = W; f.height = H; f.title = `광고: ${fr.title} (쿠팡)`;
    f.loading = "lazy"; f.setAttribute("frameborder", "0"); f.setAttribute("scrolling", "no"); f.referrerPolicy = "unsafe-url";
    const wrap = el("div", "nd-books-frame"); wrap.append(f);
    box.append(head, el("p", "nd-books-notice", NOTICE), wrap); parent.append(box);
    return box;
  }
  function clear() { if (!show()) document.querySelectorAll(".nd-books").forEach((n) => n.remove()); }
  window.addEventListener("nd:plus-changed", clear);
  if (!document.getElementById("nd-books-style")) {
    const st = document.createElement("style"); st.id = "nd-books-style";
    st.textContent = ".nd-books{margin:18px 0 4px;padding:12px 14px;border:1px solid var(--line,#ddd);border-radius:12px;text-align:left}"
      + ".nd-books-head{margin:0;font-weight:700;font-size:14px}"
      + ".nd-books-tag{display:inline-block;padding:1px 6px;margin-right:2px;border:1px solid currentColor;border-radius:4px;font-size:11px;font-weight:700}"
      + ".nd-books-notice{margin:6px 0 10px;font-size:12.5px;line-height:1.45;color:inherit;opacity:.85}"
      + `.nd-books-frame{display:flex;justify-content:center}.nd-books-frame iframe{display:block;width:${W}px;height:${H}px;border:0;border-radius:6px;background:#fff;box-shadow:0 0 0 1px var(--line,#ddd)}`;
    document.head.append(st);
  }
  window.NDBooks = { NOTICE, FRAMES, show, frame, slot, clear };
})();
