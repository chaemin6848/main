/* 단어 한 장 교재 추천 칸 (window.NDBooks). 쿠팡 파트너스 링크로 급수에 맞는 교재를 보여 준다. /japanese/ 에서만 불러온다.
   - 언제 보이나: 웹 무료 단계(NDPlus.tier() === "web")에서만. 플러스(웹 멤버십·앱 구독)는 "광고 없음" 혜택이라 안 보이고,
     앱(WebView)에서도 안 보인다(앱은 AdMob 광고와 광고 제거 상품이 따로 있어서). 도중에 플러스가 되면("nd:plus-changed") 걷어 낸다.
   - 켜는 법: 쿠팡 파트너스(partners.coupang.com) → 링크 생성 → 상품 주소를 넣어 만든 "단축 URL"(https://link.coupang.com/a/…)을
     아래 BOOKS 의 link 에 붙여 넣는다. link 가 빈 책은 보이지 않고, 그 급수에 link 있는 책이 하나도 없으면 칸 자체를 만들지 않는다.
     img(선택): 쿠팡 상품 이미지 주소(…coupangcdn.com). 비우면 글자만 나온다.
   - 대가성 문구(공정위·쿠팡 파트너스 규정): 칸 맨 위, 책 목록보다 먼저 보이게 둔다. 문구를 줄이거나 아래로 옮기지 말 것.
   - 자리: 단원·테스트 결과 아래(quizsession.js showResult, 결과의 급수), 레벨 테스트 결과 아래(시작 추천 급수),
     단어장 탭 목록 아래(wordlist.js, 보고 있는 급수). 한 화면에 칸은 하나, 책은 최대 2권.
   NDBooks.slot(부모 요소, 급수) → 부모 끝에 칸을 붙이고 돌려준다(안 보일 때는 null). 급수: N5~N1, HIRA·KATA(가나 단원) */
(function () {
  const NOTICE = "이 칸은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.";
  const KANA = [
    { title: "해커스 일본어 첫걸음", pub: "해커스어학연구소", link: "https://link.coupang.com/a/jyZTHSxkUm", img: "" },
    { title: "NEW 가장 쉬운 독학 일본어 첫걸음", pub: "동양북스", link: "", img: "" },
    { title: "GO! 독학 일본어 첫걸음", pub: "시원스쿨닷컴", link: "", img: "" },
  ];
  const BOOKS = {
    HIRA: KANA,
    KATA: KANA,
    N5: [
      { title: "해커스 일본어 첫걸음", pub: "해커스어학연구소", link: "https://link.coupang.com/a/jyZTHSxkUm", img: "" },
      { title: "JLPT 한권으로 끝내기 N5", pub: "다락원", link: "", img: "" },
      { title: "해커스 일본어 JLPT N5 한 권으로 합격", pub: "해커스어학연구소", link: "", img: "" },
    ],
    N4: [
      { title: "JLPT 한권으로 끝내기 N4", pub: "다락원", link: "", img: "" },
      { title: "해커스 일본어 JLPT N4 한 권으로 합격", pub: "해커스어학연구소", link: "", img: "" },
    ],
    N3: [
      { title: "JLPT 한권으로 끝내기 N3", pub: "다락원", link: "", img: "" },
      { title: "해커스 JLPT N3 한권합격", pub: "해커스어학연구소", link: "", img: "" },
    ],
    N2: [
      { title: "JLPT 한권으로 끝내기 N2", pub: "다락원", link: "", img: "" },
      { title: "JLPT 한권으로 끝내기 보카 N5~N1", pub: "다락원", link: "", img: "" },
    ],
    N1: [
      { title: "JLPT 한권으로 끝내기 N1", pub: "다락원", link: "", img: "" },
      { title: "JLPT 한권으로 끝내기 보카 N5~N1", pub: "다락원", link: "", img: "" },
    ],
  };
  const LABEL = { HIRA: "히라가나", KATA: "가타카나" };
  // 쿠팡 파트너스 주소만 쓴다(다른 주소가 잘못 들어가도 칸에 나오지 않게)
  const okLink = (u) => /^https:\/\/(link\.coupang\.com|coupa\.ng)\//.test(u || "");
  const okImg = (u) => /^https:\/\/[a-z0-9.-]*coupangcdn\.com\//.test(u || "");
  const show = () => !!(window.NDPlus && window.NDPlus.tier() === "web");
  const books = (level) => (BOOKS[level] || []).filter((b) => okLink(b.link)).slice(0, 2);
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function slot(parent, level) {
    if (!parent || !show()) return null;
    const list = books(level);
    if (!list.length) return null;
    const box = el("aside", "nd-books");
    box.setAttribute("aria-label", "교재 추천 광고");
    const head = el("p", "nd-books-head");
    head.append(el("span", "nd-books-tag", "광고"), document.createTextNode(` ${LABEL[level] || level} 교재 추천`));
    box.append(head, el("p", "nd-books-notice", NOTICE));
    const ul = el("ul", "nd-books-list");
    list.forEach((b) => {
      const li = el("li"), a = el("a", "nd-books-item");
      a.href = b.link; a.target = "_blank"; a.rel = "sponsored nofollow noopener";
      if (okImg(b.img)) { const im = el("img"); im.src = b.img; im.alt = ""; im.loading = "lazy"; im.width = 56; im.height = 56; a.append(im); }
      const t = el("span", "nd-books-text");
      t.append(el("strong", "", b.title), el("span", "nd-books-pub", `${b.pub} · 쿠팡에서 보기`));
      a.append(t); li.append(a); ul.append(li);
    });
    box.append(ul); parent.append(box);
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
      + ".nd-books-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}"
      + ".nd-books-item{display:flex;gap:10px;align-items:center;padding:8px 10px;border-radius:10px;background:var(--soft,rgba(127,127,127,.08));color:inherit;text-decoration:none}"
      + ".nd-books-item img{width:56px;height:56px;object-fit:contain;border-radius:6px;background:#fff;flex:none}"
      + ".nd-books-text{display:flex;flex-direction:column;gap:2px;min-width:0}"
      + ".nd-books-text strong{font-size:14px;line-height:1.35}"
      + ".nd-books-pub{font-size:12px;opacity:.75}";
    document.head.append(st);
  }
  window.NDBooks = { NOTICE, BOOKS, show, books, slot, clear };
})();
