/* 단어장 공통 목록 (/wordbook, /tangocho, /en/wordbook/japanese, /en/wordbook/korean).
   단원(20개씩) 아코디언, 내 단어장, 검색, 학습 완료 체크, ★ 내 단어장 넣고 빼기를 한곳에서 그린다.
   페이지는 단어 배열·저장 방식·행에 보일 글자만 정해서 NDWordList.mount(cfg)를 부른다.

   cfg = {
     lang: "ko" | "ja" | "en",            // 화면 문구 언어
     words: [...],                         // 이미 거른 단어 배열 (JLPT_VOCABULARY 항목)
     levels: ["N5", ...], levelLabel(lv),  // 내 단어장 묶음·행 꼬리표 이름
     keys: { saved, checked, wrong? },     // 저장 키 (짝 퀴즈와 같은 키, 바꾸지 말 것). wrong이 있으면 "모르는 단어" 보기(data-level="wrong")
     defaultLevel?: "N5",                  // 처음 보일 급수 (없으면 "all" = 전체)
     searchAllLevels?: true,               // 급수 탭을 보고 있어도 검색은 모든 급수에서
     lessons?(level, list) → [{ title, words }],   // 단원 나누기 (없으면 20개씩)
     lessonLink?(level, i, lesson) → { href, text },   // 열린 단원 위 "이 단원 문제 풀기" 링크
     collectionLink?(kind, list) → { href, text },     // 내 단어장·모르는 단어 위 "모아서 풀기" 링크
     store: { read(key) → Set, save(key, Set) },
     search(word) → { exact: [], contains: [], extra: [] },   // 검색 대상 (순위: 표제어 일치 > 일치 > 앞부분 > 포함 > 기타). exact[0]은 행에 보이는 표제어
     row(word) → { head, headLang, sub, subLang, meaning, meaningLang, small, examples: [{ text, lang }] },
     score() → number                      // 위쪽 점수 (없으면 생략)
   }
   저장은 매번 저장소를 다시 읽고 고친 뒤 쓴다: 다른 탭·퀴즈·계정 동기화가 그 사이 쓴 값을 덮어쓰지 않도록. */
(function () {
  const TEXT = {
    ko: { words: (n) => `${n}개 단어`, lesson: (i) => `${i}단원`, pick: "단원을 선택하세요", none: "검색 결과가 없어요.",
      emptySaved: "내 단어장에 저장된 단어가 없어요. 단어 옆 ☆ 버튼이나 퀴즈의 저장 버튼으로 추가할 수 있어요.",
      results: (n) => `검색 결과 ${n}개`, more: (n) => `더 보기 (+${n})`, save: (w) => `${w} 내 단어장에 저장`,
      emptyWrong: "모르는 단어가 없어요. 퀴즈에서 틀린 단어가 여기에 자동으로 모여요.",
      learned: "외웠어요", lessons: "단어 단원", range: (a, b) => ` (${a}-${b})`, dash: "-" },
    ja: { words: (n) => `${n}語`, lesson: (i) => `第${i}課`, pick: "課を選んでください", none: "検索結果がありません。",
      emptySaved: "マイ単語帳に保存された単語はありません。単語の横の☆ボタンか、クイズの保存ボタンで追加できます。",
      results: (n) => `検索結果 ${n}件`, more: (n) => `もっと見る（+${n}）`, save: (w) => `${w}をマイ単語帳に保存`,
      emptyWrong: "わからない単語はありません。クイズで間違えた単語がここに自動で集まります。",
      learned: "覚えた", lessons: "単語の課", range: (a, b) => `（${a}-${b}）`, dash: "-" },
    en: { words: (n) => `${n} ${n === "1" ? "word" : "words"}`, lesson: (i) => `Lesson ${i}`, pick: "pick a lesson", none: "No matches.",
      emptySaved: "No saved words yet. Tap ☆ next to a word, or save words you miss in the quiz.",
      results: (n) => `${n} ${n === "1" ? "result" : "results"}`, more: (n) => `Show more (+${n})`, save: (w) => `Save ${w} to My words`,
      emptyWrong: "No missed words. Words you get wrong in the quiz are collected here.",
      learned: "Learned", lessons: "Lessons", range: (a, b) => ` (${a}–${b})`, dash: "–" }
  };
  const PAGE = 20, MORE = 50;
  // 검색용 정규화: 전각·반각 통일(NFKC), 소문자, 가타카나 → 히라가나
  const norm = (s) => String(s || "").normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)).trim();
  const wordKey = (w) => `${w.level}:${w.word}:${w.reading || ""}`;
  function el(tag, props, text) { const n = document.createElement(tag); if (props) Object.assign(n, props); if (text != null && text !== "") n.textContent = text; return n; }

  function mount(cfg) {
    const T = TEXT[cfg.lang] || TEXT.en;
    const fmt = (n) => n.toLocaleString(cfg.lang);
    const words = cfg.words;
    const $ = (id) => document.getElementById(id);
    const listEl = $("vocabulary-list"), count = $("list-count"), search = $("search");
    const buttons = [...document.querySelectorAll(".level-btn")];
    const DEFAULT = cfg.defaultLevel || "all";
    const LEVEL_SET = new Set([DEFAULT, ...buttons.map((b) => b.dataset.level)]);   // 화면에 있는 탭만 받는다
    const KINDS = ["saved", "checked", "wrong"].filter((k) => cfg.keys[k]);
    const COLLECTIONS = ["saved", "wrong"].filter((k) => cfg.keys[k]);           // 단어 모음 보기 (급수별로 묶어 보인다)
    const sets = {};
    KINDS.forEach((k) => { sets[k] = cfg.store.read(cfg.keys[k]); });
    const state = { level: DEFAULT, query: "", lesson: 0, savedLevel: "", shown: MORE };
    let focusAfter = null;   // 다시 그린 뒤 포커스를 돌려줄 버튼 선택자

    count.setAttribute("aria-live", "polite");

    /* ---------- 검색 색인 (처음 검색할 때 한 번만 만든다: 첫 화면에는 필요 없다) ---------- */
    let index = null;
    const buildIndex = () => words.map((w) => {
      const s = cfg.search(w);
      return { exact: (s.exact || []).map(norm).filter(Boolean), contains: (s.contains || []).map(norm).filter(Boolean), extra: (s.extra || []).map(norm).filter(Boolean) };
    });
    function rank(i, q) {
      const x = index[i];
      if (x.exact[0] === q) return 0;                       // 표제어(첫 항목) 그대로
      if (x.exact.some((v) => v === q)) return 1;           // 읽기·다른 뜻 그대로
      if (x.exact.some((v) => v.startsWith(q))) return 2;   // 앞부분
      if (x.contains.some((v) => v.includes(q))) return 3;  // 어딘가 포함
      if (x.extra.some((v) => v.includes(q))) return 4;     // 영어·예문 등
      return -1;
    }
    const isCollection = (lv) => COLLECTIONS.includes(lv);
    const levelOk = (w) => state.level === "all" || (isCollection(state.level) ? sets[state.level].has(wordKey(w))
      : (cfg.searchAllLevels && state.query.trim()) || w.level === state.level);
    function filtered() {
      const q = norm(state.query);
      if (!q) return words.filter(levelOk);
      index = index || buildIndex();
      const hits = [];
      for (let i = 0; i < words.length; i++) { if (!levelOk(words[i])) continue; const r = rank(i, q); if (r >= 0) hits.push([r, i]); }
      hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      return hits.map((h) => words[h[1]]);
    }

    /* ---------- 저장: 다시 읽고 → 고치고 → 쓴다 ---------- */
    function toggle(kind, key, on) {
      const s = cfg.store.read(cfg.keys[kind]);
      if (on) s.add(key); else s.delete(key);
      cfg.store.save(cfg.keys[kind], s);
      sets[kind] = s;
    }
    function reload() { KINDS.forEach((k) => { sets[k] = cfg.store.read(cfg.keys[k]); }); }

    /* ---------- 행 ---------- */
    function row(w) {
      const li = el("li"), key = wordKey(w), p = cfg.row(w);
      const actions = el("div", { className: "list-actions" });
      const learned = el("label", { className: "learned-toggle" });
      const box = el("input", { type: "checkbox", className: "word-check", checked: sets.checked.has(key) });
      box.addEventListener("change", () => { toggle("checked", key, box.checked); li.classList.toggle("is-checked", box.checked); });
      box.setAttribute("aria-label", `${p.head} ${T.learned}`);
      box.dataset.key = key;
      learned.append(box, el("span", null, T.learned));
      // 이름은 고정하고 켜짐/꺼짐은 aria-pressed로만 알린다 (이름까지 바꾸면 화면 낭독기가 "빼기, 눌림"처럼 모순되게 읽는다)
      const star = el("button", { type: "button", className: "save-toggle", title: T.save(p.head) });
      star.setAttribute("aria-label", T.save(p.head));
      star.dataset.key = key;
      const paint = () => { const on = sets.saved.has(key); star.textContent = on ? "★" : "☆"; star.setAttribute("aria-pressed", String(on)); };
      // 내 단어장 화면에서 빼도 행은 바로 지우지 않는다 (잘못 눌렀으면 다시 눌러 되돌릴 수 있게). 다음에 그릴 때 빠진다
      star.addEventListener("click", () => { toggle("saved", key, !sets.saved.has(key)); paint(); });
      paint();
      actions.append(learned, star);
      const block = el("div", { className: "list-word-block" }), text = el("div");
      text.append(el("strong", { className: "list-word", lang: p.headLang || "" }, p.head));
      text.append(el("span", { className: "list-reading", lang: p.subLang || "" }, p.sub || "—"));
      block.append(text, el("span", { className: "list-level" }, cfg.levelLabel(w.level)));
      const meaning = el("span", { className: "list-meaning", lang: p.meaningLang || "" }, p.meaning);
      if (p.small) meaning.append(el("small", null, p.small));
      li.append(actions, block, meaning);
      if (p.examples && p.examples.length) {
        const ex = el("div", { className: "list-example" });
        p.examples.forEach((e) => ex.append(el("p", { lang: e.lang || "" }, e.text)));
        li.append(ex);
      }
      li.classList.toggle("is-checked", box.checked);
      return li;
    }

    /* ---------- 그리기 ---------- */
    function clearViews() { $("lesson-list")?.remove(); $("saved-level-list")?.remove(); $("search-more")?.remove(); }
    function render() {
      // 행 안의 체크·★에 포커스가 있었다면(동기화로 다시 그릴 때 등) 같은 단어의 같은 버튼으로 돌려준다
      const a = document.activeElement;
      if (!focusAfter && a && a.dataset && a.dataset.key && a.closest(".vocabulary-list")) focusAfter = `.${a.classList.contains("save-toggle") ? "save-toggle" : "word-check"}[data-key="${CSS.escape(a.dataset.key)}"]`;
      const list = filtered();
      clearViews();
      listEl.replaceChildren();
      buttons.forEach((b) => { const on = b.dataset.level === state.level; b.classList.toggle("active", on); b.setAttribute("aria-pressed", String(on)); });
      if (state.query.trim()) renderSearch(list);
      else if (isCollection(state.level)) renderCollection(state.level, list);
      else renderLessons(list);
      writeHash();
      restoreFocus();
    }
    function renderSearch(list) {
      listEl.hidden = false;
      count.textContent = T.results(fmt(list.length));
      count.after(listEl);
      if (!list.length) { listEl.append(el("li", { className: "empty-list" }, T.none)); return; }
      list.slice(0, state.shown).forEach((w) => listEl.append(row(w)));
      if (list.length > state.shown) {
        const more = el("button", { type: "button", id: "search-more", className: "lesson-button search-more" }, T.more(fmt(Math.min(MORE, list.length - state.shown))));
        more.addEventListener("click", () => {
          const first = state.shown;
          state.shown += MORE; render();
          listEl.children[first]?.querySelector(".save-toggle")?.focus();   // 새로 나온 첫 단어로
        });
        listEl.after(more);
      }
    }
    // 단원 나누기: 페이지가 정한 방식(N5 주제별 등)이 있으면 그것, 없으면 20개씩. 제목이 없는 단원은 번호 범위를 보여 준다
    function splitLessons(list) {
      const custom = cfg.lessons && cfg.lessons(state.level, list);
      if (custom) return custom;
      const out = [];
      for (let i = 0; i < list.length; i += PAGE) out.push({ title: "", words: list.slice(i, i + PAGE) });
      return out;
    }
    function renderLessons(list) {
      listEl.hidden = false;
      const lessons = splitLessons(list), n = lessons.length;
      if (state.lesson > n) state.lesson = 0;
      const range = (i) => { const start = lessons.slice(0, i - 1).reduce((sum, x) => sum + x.words.length, 0); return [start + 1, start + lessons[i - 1].words.length]; };
      const lessonLabel = (i) => lessons[i - 1].title || range(i).join(T.dash);
      const cur = state.lesson > 0 ? lessons[state.lesson - 1] : null;
      const curText = !cur ? T.pick : cur.title ? `${T.lesson(state.lesson)} · ${cur.title} (${fmt(cur.words.length)})` : `${T.lesson(state.lesson)}${T.range(...range(state.lesson))}`;
      count.textContent = list.length ? `${T.words(fmt(list.length))} · ${curText}` : T.words(0);
      if (!list.length) { listEl.append(el("li", { className: "empty-list" }, T.none)); count.after(listEl); return; }
      const box = el("div", { id: "lesson-list", className: "lesson-list" });
      box.setAttribute("aria-label", T.lessons);
      for (let i = 1; i <= n; i++) {
        const open = state.lesson === i;
        const group = el("section", { className: "lesson-group" + (open ? " is-active" : "") });
        const b = el("button", { type: "button", className: "lesson-button" + (open ? " active" : "") });
        b.dataset.lesson = String(i);
        b.append(el("strong", null, T.lesson(i)), el("small", null, lessonLabel(i)));
        b.setAttribute("aria-expanded", String(open));
        if (open) b.setAttribute("aria-controls", listEl.id);
        b.addEventListener("click", () => { state.lesson = open ? 0 : i; focusAfter = `.lesson-button[data-lesson="${i}"]`; render(); if (!open) scrollToOpen(); });
        group.append(b);
        if (open) {
          const link = cfg.lessonLink && cfg.lessonLink(state.level, i, lessons[i - 1]);
          if (link) group.append(el("a", { className: "lesson-quiz", href: link.href }, link.text));
          lessons[i - 1].words.forEach((w) => listEl.append(row(w)));
          group.append(listEl);
        }
        box.append(group);
      }
      count.after(box);
    }
    function renderCollection(kind, list) {
      listEl.hidden = true;
      count.after(listEl);
      count.textContent = T.words(fmt(list.length));
      const groups = el("div", { id: "saved-level-list", className: "saved-level-list" });
      const link = list.length && cfg.collectionLink && cfg.collectionLink(kind, list);
      if (link) groups.append(el("a", { className: "lesson-quiz collection-quiz", href: link.href }, link.text));
      cfg.levels.forEach((level) => {
        const lw = list.filter((w) => w.level === level);
        if (!lw.length) return;
        const open = state.savedLevel === level;
        const section = el("section", { className: "saved-level-group" });
        const head = el("button", { type: "button", className: "lesson-button saved-level-button" + (open ? " active" : "") });
        head.dataset.savedLevel = level;
        head.append(el("strong", null, cfg.levelLabel(level)), el("small", null, T.words(fmt(lw.length))));
        head.setAttribute("aria-expanded", String(open));
        head.addEventListener("click", () => { state.savedLevel = open ? "" : level; focusAfter = `.saved-level-button[data-saved-level="${level}"]`; render(); });
        section.append(head);
        if (open) { const ul = el("ul", { className: "vocabulary-list" }); lw.forEach((w) => ul.append(row(w))); section.append(ul); }
        groups.append(section);
      });
      if (!list.length) groups.append(el("p", { className: "empty-list" }, kind === "wrong" ? T.emptyWrong : T.emptySaved));
      count.after(groups);
    }
    function restoreFocus() {
      if (!focusAfter) return;
      const target = document.querySelector(focusAfter);
      focusAfter = null;
      if (target) target.focus({ preventScroll: true });
    }
    function scrollToOpen() {
      const b = document.querySelector(".lesson-button.active");
      if (!b) return;
      const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      b.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
    }

    /* ---------- 주소 해시에 상태 남기기: #level=N3&lesson=5, #level=saved&open=N4, #q=… ---------- */
    function writeHash() {
      const h = new URLSearchParams();
      if (state.level !== DEFAULT) h.set("level", state.level);
      if (state.query.trim()) h.set("q", state.query.trim());
      else if (isCollection(state.level) && state.savedLevel) h.set("open", state.savedLevel);
      else if (state.lesson > 0) h.set("lesson", String(state.lesson));
      const s = h.toString();
      if (!s && location.hash && !ownHash()) return;   // 다른 용도의 # (본문 바로가기 등)는 지우지 않는다
      clearTimeout(hashTimer);
      // 검색창에 칠 때마다 쓰면 Safari의 replaceState 횟수 제한(30초 100회)에 걸리므로 잠깐 모았다가 쓴다
      hashTimer = setTimeout(() => {
        const url = location.pathname + location.search + (s ? "#" + s : "");
        if (url === location.pathname + location.search + location.hash) return;
        try { history.replaceState(history.state, "", url); } catch (e) { /* 제한에 걸려도 목록은 그대로 동작 */ }
      }, 300);
    }
    let hashTimer = 0;
    const HASH_KEYS = ["level", "q", "lesson", "open"];
    function ownHash() { try { const h = new URLSearchParams(location.hash.slice(1)); return HASH_KEYS.some((k) => h.has(k)); } catch (e) { return false; } }
    function readHash() {
      let h;
      try { h = new URLSearchParams(location.hash.slice(1)); } catch (e) { return; }
      const level = h.get("level");
      if (level && LEVEL_SET.has(level)) state.level = level;
      const q = (h.get("q") || "").trim().slice(0, 100);
      state.query = q;
      search.value = q;   // 브라우저가 되살린 예전 검색어가 목록과 어긋나지 않도록 해시 기준으로 맞춘다
      const lesson = h.get("lesson") || "";
      if (/^\d{1,5}$/.test(lesson) && Number(lesson) > 0) state.lesson = Number(lesson);   // 범위 밖이면 render가 0으로 되돌린다
      const open = h.get("open");
      if (open && cfg.levels.includes(open)) state.savedLevel = open;
    }

    /* ---------- 이벤트 ---------- */
    buttons.forEach((b) => {
      b.type = "button";
      b.addEventListener("click", () => { state.level = b.dataset.level; state.lesson = 0; state.savedLevel = ""; state.shown = MORE; render(); });
    });
    search.addEventListener("input", () => { state.query = search.value; state.lesson = 0; state.savedLevel = ""; state.shown = MORE; render(); });
    const showScore = () => { if (cfg.score && $("score")) $("score").textContent = cfg.score(); };
    // 다른 탭(퀴즈 등)이나 로그인한 계정(/shared/sync.js)에서 바뀐 저장값을 다시 읽어 그린다
    window.addEventListener("storage", (e) => { if (e.key === null || KINDS.some((k) => cfg.keys[k] === e.key)) { reload(); render(); } });
    window.addEventListener("nd:synced", () => { reload(); showScore(); render(); });

    // 주소의 # 부분만 바뀌면(직접 고치거나 링크로 이동) 새로 불러오지 않으므로 여기서 다시 읽는다. replaceState는 이 이벤트를 내지 않는다
    window.addEventListener("hashchange", () => {
      if (location.hash && !ownHash()) return;
      Object.assign(state, { level: DEFAULT, query: "", lesson: 0, savedLevel: "", shown: MORE });
      readHash(); render();
      if (state.lesson > 0 || state.savedLevel) scrollToOpen();
    });

    readHash();
    showScore();
    render();
    if (state.lesson > 0 || state.savedLevel) scrollToOpen();
    return { render };
  }

  window.NDWordList = { mount, norm, wordKey };
})();
