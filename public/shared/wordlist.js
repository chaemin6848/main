/* 단어장 공통 목록: 네 퀴즈 첫 화면(/japanese, /korean, /en/japanese, /en/korean)의 단어장 탭 (예전 /wordbook·/tangocho·/en/wordbook 페이지).
   단원(20개씩·주제별 접이식 묶음) 카드, 내 단어장, 검색, 학습 완료 체크, ★ 내 단어장 넣고 빼기를 한곳에서 그린다.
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
     score() → number,                     // 위쪽 점수 (없으면 생략)
     steps?: NDSteps.create(...),          // 단원 학습 단계(/shared/unitsteps.js). 있으면 단원 창에 외우기→사지선다→뜻 맞추기→입력 순서가 나오고,
                                           //   세 테스트를 다 통과한 단원만 済(완벽)로 칠한다. 없으면 예전처럼 "외웠어요" 체크 기준
     stepLink?(level, i, mode) → href      // 단원 창의 테스트 단계 "풀기" 주소
     root?: Element                        // 이 안의 #search·#list-count·#vocabulary-list·.level-btn 만 쓴다 (퀴즈 첫 화면의 단어장 탭처럼 다른 급수 버튼이 있는 페이지)
   }
   저장은 매번 저장소를 다시 읽고 고친 뒤 쓴다: 다른 탭·퀴즈·계정 동기화가 그 사이 쓴 값을 덮어쓰지 않도록. */
(function () {
  const TEXT = {
    ko: { words: (n) => `${n}개 단어`, lesson: (i) => `${i}단원`, pick: "단원을 선택하세요", none: "검색 결과가 없어요.",
      emptySaved: "내 단어장에 저장된 단어가 없어요. 단어 옆 ☆ 버튼이나 퀴즈의 저장 버튼으로 추가할 수 있어요.",
      results: (n) => `검색 결과 ${n}개`, more: (n) => `더 보기 (+${n})`, save: (w) => `${w} 내 단어장에 저장`,
      emptyWrong: "모르는 단어가 없어요. 퀴즈에서 틀린 단어가 여기에 자동으로 모여요.",
      back: "단원 목록", prev: "이전 단원", next: "다음 단원", learnedOf: (a, b) => `외운 단어 ${a} / ${b}`, done: "다 외웠어요", cardMeta: (n, a) => `${n}단어${a ? ` · ${a}개 외움` : ""}`,
      learned: "외웠어요", lessons: "단어 단원", topicMeta: (k, n, a) => `${k}개 단원 · ${n}단어${a ? ` · ${a}개 외움` : ""}`, range: (a, b) => ` (${a}-${b})`, dash: "-",
      stepsOf: (k) => `${k}/4단계`, passedOf: (a, b) => `통과 ${a}/${b}`, go: "풀기", again: "다시 풀기", perfect: "이 단원을 완벽하게 익혔어요", perfectShort: "완벽",
      topicSteps: (k, n, p) => `${k}개 단원 · ${n}단어${p ? ` · ${p}개 완벽` : ""}`, studyHint: "아래 단어부터", stepsTitle: "학습 순서",
      levelDone: (p, n) => `${n}단원 중 ${p}단원 완벽`, resume: "이어서", startHere: "여기서 시작", allPerfect: "모든 단원을 완벽하게 익혔어요",
      ctaStudy: "아래 단어를 보고, 외운 단어는 ‘외웠어요’를 체크해요. 다 외웠으면 테스트로 넘어가요.", skipTo: (s) => `바로 ${s} 풀기 →`,
      ctaNext: (k, s) => `${k}단계 · ${s} 풀기 →`, afterStudy: (s) => `다 외웠어요 · ${s} 풀기 →`, perfectLead: "세 가지 테스트를 모두 통과했어요.", nextUnit: "다음 단원 →", current: "지금 단원" },
    ja: { words: (n) => `${n}語`, lesson: (i) => `第${i}課`, pick: "課を選んでください", none: "検索結果がありません。",
      emptySaved: "マイ単語帳に保存された単語はありません。単語の横の☆ボタンか、クイズの保存ボタンで追加できます。",
      results: (n) => `検索結果 ${n}件`, more: (n) => `もっと見る（+${n}）`, save: (w) => `${w}をマイ単語帳に保存`,
      emptyWrong: "わからない単語はありません。クイズで間違えた単語がここに自動で集まります。",
      back: "課の一覧", prev: "前の課", next: "次の課", learnedOf: (a, b) => `覚えた単語 ${a} / ${b}`, done: "全部覚えた", cardMeta: (n, a) => `${n}語${a ? ` · ${a}語覚えた` : ""}`,
      learned: "覚えた", lessons: "単語の課", topicMeta: (k, n, a) => `${k}課 · ${n}語${a ? ` · ${a}語覚えた` : ""}`, range: (a, b) => `（${a}-${b}）`, dash: "-",
      stepsOf: (k) => `${k}/4段階`, passedOf: (a, b) => `合格 ${a}/${b}`, go: "解く", again: "もう一度", perfect: "この課は完璧です", perfectShort: "完璧",
      topicSteps: (k, n, p) => `${k}課 · ${n}語${p ? ` · ${p}課完璧` : ""}`, studyHint: "下の単語から", stepsTitle: "学習の順番",
      levelDone: (p, n) => `${n}課中 ${p}課 完璧`, resume: "続きから", startHere: "ここから始める", allPerfect: "すべての課を完璧に覚えました",
      ctaStudy: "下の単語を見て、覚えた単語は「覚えた」をチェックしましょう。覚えたらテストへ進みます。", skipTo: (s) => `すぐ${s}を解く →`,
      ctaNext: (k, s) => `${k}段階目・${s}を解く →`, afterStudy: (s) => `覚えた！${s}を解く →`, perfectLead: "3つのテストすべてに合格しました。", nextUnit: "次の課 →", current: "今の課" },
    en: { words: (n) => `${n} ${n === "1" ? "word" : "words"}`, lesson: (i) => `Lesson ${i}`, pick: "pick a lesson", none: "No matches.",
      emptySaved: "No saved words yet. Tap ☆ next to a word, or save words you miss in the quiz.",
      results: (n) => `${n} ${n === "1" ? "result" : "results"}`, more: (n) => `Show more (+${n})`, save: (w) => `Save ${w} to My words`,
      emptyWrong: "No missed words. Words you get wrong in the quiz are collected here.",
      back: "All lessons", prev: "Previous", next: "Next", learnedOf: (a, b) => `Learned ${a} / ${b}`, done: "All learned", cardMeta: (n, a) => `${n} words${a ? ` · ${a} learned` : ""}`,
      learned: "Learned", lessons: "Lessons", topicMeta: (k, n, a) => `${k} ${k === "1" ? "lesson" : "lessons"} · ${n} words${a ? ` · ${a} learned` : ""}`, range: (a, b) => ` (${a}–${b})`, dash: "–",
      stepsOf: (k) => `${k}/4 steps`, passedOf: (a, b) => `Passed ${a}/${b}`, go: "Start", again: "Redo", perfect: "You've mastered this lesson", perfectShort: "Mastered",
      topicSteps: (k, n, p) => `${k} ${k === "1" ? "lesson" : "lessons"} · ${n} words${p ? ` · ${p} mastered` : ""}`, studyHint: "Words below", stepsTitle: "Steps",
      levelDone: (p, n) => `${p} of ${n} lessons mastered`, resume: "Continue", startHere: "Start here", allPerfect: "You've mastered every lesson",
      ctaStudy: "Go through the words below and tick the ones you know. Then move on to the tests.", skipTo: (s) => `Skip to ${s} →`,
      ctaNext: (k, s) => `Step ${k}: ${s} →`, afterStudy: (s) => `Done studying: ${s} →`, perfectLead: "You passed all three tests.", nextUnit: "Next lesson →", current: "Current lesson" }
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
    const root = cfg.root || document;
    const $ = (id) => (cfg.root && cfg.root.querySelector(`#${id}`)) || document.getElementById(id);
    const listEl = $("vocabulary-list"), count = $("list-count"), search = $("search");
    const buttons = [...root.querySelectorAll(".level-btn")];
    const DEFAULT = cfg.defaultLevel || "all";
    const LEVEL_SET = new Set([DEFAULT, ...buttons.map((b) => b.dataset.level)]);   // 화면에 있는 탭만 받는다
    const KINDS = ["saved", "checked", "wrong"].filter((k) => cfg.keys[k]);
    const COLLECTIONS = ["saved", "wrong"].filter((k) => cfg.keys[k]);           // 단어 모음 보기 (급수별로 묶어 보인다)
    const sets = {};
    KINDS.forEach((k) => { sets[k] = cfg.store.read(cfg.keys[k]); });
    const state = { level: DEFAULT, query: "", lesson: 0, savedLevel: "", shown: MORE, topics: new Set() };   // topics: 펼친 주제 묶음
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
      box.addEventListener("change", () => { toggle("checked", key, box.checked); li.classList.toggle("is-checked", box.checked); paintProgress(); });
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
    let paintProgress = () => {};   // 열린 단원 창의 "외운 단어" 막대를 다시 그린다 (renderLessons가 정한다)
    function clearViews() { paintProgress = () => {}; $("lesson-list")?.remove(); $("lesson-view")?.remove(); $("level-summary")?.remove(); $("saved-level-list")?.remove(); $("search-more")?.remove(); }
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
      lastAddress = `${state.level}|${state.lesson}|${state.query.trim()}|${state.savedLevel}`;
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
    /* 단원: 목록에서는 카드(주제·단어 수·외운 만큼 막대), 하나를 누르면 그 단원만 보이는 창으로 바뀐다.
       창 위: ← 단원 목록 · n / 전체 · 제목 · 외운 단어 막대 · 문제 풀기 / 창 아래: 이전·다음 단원.
       단원을 열 때는 주소 기록을 하나 쌓아서(pushState) 휴대폰 뒤로 가기로 목록에 돌아오게 한다 */
    function renderLessons(list) {
      listEl.hidden = false;
      const lessons = splitLessons(list), n = lessons.length;
      if (state.lesson > n) state.lesson = 0;
      const range = (i) => { const start = lessons.slice(0, i - 1).reduce((sum, x) => sum + x.words.length, 0); return [start + 1, start + lessons[i - 1].words.length]; };
      const learnedIn = (L) => L.words.filter((w) => sets.checked.has(wordKey(w))).length;
      // 단원 학습 단계가 있으면: 막대 = summary().ratio (외운 단어 + 세 테스트 진도), 済 = 세 테스트 모두 통과
      const S = cfg.steps;
      const sumOf = (L) => S.summary(L.words);
      const ratio = (m) => m.ratio;
      const cur = state.lesson > 0 ? lessons[state.lesson - 1] : null;
      const curText = !cur ? T.pick : cur.title ? `${T.lesson(state.lesson)} · ${cur.title} (${fmt(cur.words.length)})` : `${T.lesson(state.lesson)}${T.range(...range(state.lesson))}`;
      count.textContent = list.length ? `${T.words(fmt(list.length))} · ${curText}` : T.words(0);
      if (!list.length) { listEl.append(el("li", { className: "empty-list" }, T.none)); count.after(listEl); return; }
      const bar = (a, b) => { const track = el("span", { className: "lesson-bar" }); const fill = el("i"); fill.style.width = `${b ? Math.round((a / b) * 100) : 0}%`; track.append(fill); return track; };
      // 다 외운 단원·주제: 색을 바꾸고(.is-done) 오른쪽 위에 ✓ 표시. 글로는 meta의 "다 외웠어요"가 알린다
      const doneBadge = () => { const b = el("span", { className: "done-badge" }, "✓"); b.setAttribute("aria-hidden", "true"); return b; };
      // 단계 점 4개 (외우기·사지선다·뜻 맞추기·입력). 글로는 meta 의 "n/4단계"가 알린다
      const dots = (m) => { const d = el("span", { className: "step-dots" }); d.setAttribute("aria-hidden", "true"); NDSteps.STEPS.forEach((k) => d.append(el("i", { className: m.done[k] ? "is-on" : "" }))); return d; };
      // 지금 할 단원: 이 급수에서 마지막으로 연 단원이 아직 완벽하지 않으면 그것, 아니면 완벽하지 않은 첫 단원
      let currentNo = 0;
      if (S && !isCollection(state.level)) {
        const last = S.last(), sums = lessons.map(sumOf);
        if (last && last.level === state.level && lessons[last.lesson - 1] && !sums[last.lesson - 1].perfect) currentNo = last.lesson;
        else currentNo = sums.findIndex((m) => !m.perfect) + 1;
        var levelSums = sums;
      }
      const lessonCard = (L, i) => {
        const a = learnedIn(L), m = S && sumOf(L), done = m ? m.perfect : a === L.words.length;
        const card = el("button", { type: "button", className: "lesson-card" + (done ? " is-done" : "") + (i === currentNo ? " is-current" : "") });
        card.dataset.lesson = String(i);
        card.setAttribute("role", "listitem");
        if (done) card.append(doneBadge());
        const meta = m ? `${T.cardMeta(fmt(L.words.length), 0)} · ${done ? T.perfectShort : T.stepsOf(m.count)}`
          : done ? `${T.cardMeta(fmt(L.words.length), 0)} · ${T.done}` : T.cardMeta(fmt(L.words.length), a);
        card.append(el("span", { className: "lesson-no" }, T.lesson(i)), el("strong", { className: "lesson-title" }, L.title || range(i).join(T.dash)),
          el("span", { className: "lesson-meta" }, meta), m ? bar(Math.round(ratio(m) * 100), 100) : bar(a, L.words.length));
        if (m) card.querySelector(".lesson-meta").append(dots(m));
        if (i === currentNo) card.querySelector(".lesson-no").append(el("span", { className: "current-tag" }, T.current));
        card.addEventListener("click", () => openLesson(i, true));
        return card;
      };
      if (cur && cur.topic) state.topics.add(cur.topic);   // 단원 창에서 목록으로 돌아오면 그 주제가 펼쳐져 있게
      // 주제가 있는 단원(lessons.js의 topic): 주제 줄 목록. 단원이 여럿인 주제는 눌러서 펼치면 단원 카드가 나오고, 하나뿐이면 바로 그 단원을 연다
      if (!cur && lessons.some((L) => L.topic)) {
        const box = el("div", { id: "lesson-list", className: "topic-list" });
        box.setAttribute("aria-label", T.lessons);
        const groups = [];
        lessons.forEach((L, idx) => {
          const last = groups[groups.length - 1], name = L.topic || L.title || "";
          if (last && last.name === name) last.items.push(idx + 1); else groups.push({ name, items: [idx + 1] });
        });
        groups.forEach((g, gi) => {
          const ls = g.items.map((i) => lessons[i - 1]);
          const total = ls.reduce((s, L) => s + L.words.length, 0);
          const ms = S ? ls.map(sumOf) : null, perfectN = ms ? ms.filter((m) => m.perfect).length : 0;
          const a = ms ? Math.round(ms.reduce((s, m) => s + ratio(m) * m.words, 0)) : ls.reduce((s, L) => s + learnedIn(L), 0);
          const done = ms ? perfectN === ls.length : a === total;
          const single = g.items.length === 1, open = !single && state.topics.has(g.name);
          const section = el("section", { className: "topic-group" + (open ? " is-open" : "") });
          const head = el("button", { type: "button", className: "topic-row" + (done ? " is-done" : "") + (g.items.includes(currentNo) ? " is-current" : "") });
          const text = el("span", { className: "topic-text" });
          const title = el("strong", { className: "topic-title" }, g.name || T.lesson(g.items[0]));
          if (done) title.append(doneBadge());
          const metaText = ms
            ? (single ? `${T.lesson(g.items[0])} · ${T.cardMeta(fmt(total), 0)} · ${done ? T.perfectShort : T.stepsOf(ms[0].count)}` : T.topicSteps(fmt(g.items.length), fmt(total), perfectN ? fmt(perfectN) : 0))
            : (single ? `${T.lesson(g.items[0])} · ${T.cardMeta(fmt(total), done ? 0 : a)}` : T.topicMeta(fmt(g.items.length), fmt(total), done ? 0 : a)) + (done ? ` · ${T.done}` : "");
          text.append(title, el("span", { className: "lesson-meta" }, metaText));
          if (ms && single) text.lastChild.append(dots(ms[0]));
          if (g.items.includes(currentNo)) title.append(el("span", { className: "current-tag" }, T.current));
          const mark = el("span", { className: "topic-mark" }, single ? "→" : open ? "−" : "+");
          mark.setAttribute("aria-hidden", "true");
          head.append(text, mark, bar(a, total));
          if (single) {
            head.dataset.lesson = String(g.items[0]);
            head.addEventListener("click", () => openLesson(g.items[0], true));
          } else {
            const panelId = `topic-panel-${gi}`;
            head.dataset.topic = String(gi);
            head.setAttribute("aria-expanded", String(open));
            head.setAttribute("aria-controls", panelId);
            head.addEventListener("click", () => {
              if (state.topics.has(g.name)) state.topics.delete(g.name); else state.topics.add(g.name);
              focusAfter = `.topic-row[data-topic="${gi}"]`;
              render();
            });
          }
          section.append(head);
          if (open) {
            const cards = el("div", { id: `topic-panel-${gi}`, className: "lesson-cards" });
            cards.setAttribute("role", "list");
            g.items.forEach((i) => cards.append(lessonCard(lessons[i - 1], i)));
            section.append(cards);
          }
          box.append(section);
        });
        count.after(box);
        if (S) box.before(levelSummary(lessons, levelSums, currentNo));
        return;
      }
      if (!cur) {
        const box = el("div", { id: "lesson-list", className: "lesson-cards" });
        box.setAttribute("role", "list");
        box.setAttribute("aria-label", T.lessons);
        lessons.forEach((L, idx) => box.append(lessonCard(L, idx + 1)));
        count.after(box);
        if (S) box.before(levelSummary(lessons, levelSums, currentNo));
        return;
      }
      const i = state.lesson;
      const view = el("section", { id: "lesson-view", className: "lesson-view" });
      const top = el("div", { className: "lesson-topbar" });
      const back = el("button", { type: "button", className: "lesson-back" }, `← ${T.back}`);
      back.addEventListener("click", closeLesson);
      top.append(back, el("span", { className: "lesson-pos" }, `${i} / ${n}`));
      const head = el("div", { className: "lesson-head" });
      const h = el("h2", { id: "lesson-heading", tabIndex: -1 }, cur.title || T.lesson(i));
      head.append(el("p", { className: "lesson-no" }, `${cfg.levelLabel(state.level)} · ${cur.title ? T.lesson(i) : range(i).join(T.dash)}`), h);
      if (S) {
        // 단원 학습 단계: 1 외우기(아래 단어 체크) → 2·3·4 테스트. 체크할 때마다 단계판을 다시 그린다
        S.setLast(state.level, i);
        let panel = null;
        let after = null;
        paintProgress = () => {
          const next = stepsPanel(cur, i, n), foot = afterList(cur, i, n);
          if (panel) panel.replaceWith(next); else head.append(next);
          if (after) after.replaceWith(foot); else listEl.after(foot);
          panel = next; after = foot;
        };
      } else {
        const progress = el("p", { className: "lesson-meta" }), track = bar(0, 1);
        paintProgress = () => {
          const a = learnedIn(cur), b = cur.words.length;
          progress.textContent = a === b ? `${T.learnedOf(fmt(a), fmt(b))} · ${T.done}` : T.learnedOf(fmt(a), fmt(b));
          track.firstChild.style.width = `${Math.round((a / b) * 100)}%`;
        };
        paintProgress();
        head.append(progress, track);
        const link = cfg.lessonLink && cfg.lessonLink(state.level, i, cur);
        if (link) head.append(el("a", { className: "lesson-quiz", href: link.href }, link.text));
      }
      cur.words.forEach((w) => listEl.append(row(w)));
      listEl.setAttribute("aria-labelledby", "lesson-heading");
      const pager = el("div", { className: "lesson-pager" });
      const step = (to, label, cls) => {
        if (to < 1 || to > n) { pager.append(el("span")); return; }
        const L = lessons[to - 1], b = el("button", { type: "button", className: "lesson-step " + cls });
        b.append(el("small", null, label), el("strong", null, L.title || `${T.lesson(to)}`));
        b.addEventListener("click", () => openLesson(to, false));
        pager.append(b);
      };
      step(i - 1, `← ${T.prev}`, "prev");
      step(i + 1, `${T.next} →`, "next");
      view.append(top, head, listEl, pager);
      count.after(view);
      if (S) paintProgress();
    }
    /* 급수 요약: 몇 단원을 완벽하게 했는지 + 지금 할 단원 바로 열기 */
    function levelSummary(lessons, sums, currentNo) {
      const perfect = sums.filter((m) => m.perfect).length, box = el("div", { id: "level-summary", className: "level-summary" });
      const track = el("span", { className: "lesson-bar" }), fill = el("i");
      fill.style.width = `${lessons.length ? Math.round((perfect / lessons.length) * 100) : 0}%`; track.append(fill);
      const text = el("div", { className: "level-summary-text" });
      text.append(el("strong", null, cfg.levelLabel(state.level)), el("span", null, T.levelDone(fmt(perfect), fmt(lessons.length))));
      box.append(text, track);
      if (currentNo) {
        const L = lessons[currentNo - 1], m = sums[currentNo - 1], started = m.count > 0 || m.learned > 0;
        const go = el("button", { type: "button", className: "level-summary-go" });
        go.append(el("small", null, started ? T.resume : T.startHere), el("strong", null, `${T.lesson(currentNo)}${L.title ? ` · ${L.title}` : ""}`), el("span", { className: "level-summary-arrow" }, "→"));
        go.lastChild.setAttribute("aria-hidden", "true");
        go.addEventListener("click", () => openLesson(currentNo, true));
        box.append(go);
      } else box.append(el("p", { className: "unit-perfect" }, T.allPerfect));
      return box;
    }
    /* 단원 창의 단어 목록 아래: 다음 할 일 하나 (외우기 다음이면 첫 테스트, 완벽하면 다음 단원) */
    function afterList(cur, i, n) {
      const S = cfg.steps, t = S.text, m = S.summary(cur.words), box = el("div", { className: "unit-after" });
      if (m.perfect) {
        if (i < n) { const b = el("button", { type: "button", className: "unit-cta-go" }, T.nextUnit); b.addEventListener("click", () => openLesson(i + 1, false)); box.append(b); }
        return box;
      }
      const k = NDSteps.MODES.find((x) => !m.done[x]);
      if (k && cfg.stepLink && m.total) box.append(el("a", { className: "unit-cta-go", href: cfg.stepLink(state.level, i, k) }, m.next === "study" ? T.afterStudy(t[k]) : T.ctaNext(NDSteps.STEPS.indexOf(k) + 1, t[k])));
      return box;
    }
    /* 단원 창의 단계판: ① 외우기 ② 사지선다 ③ 뜻 맞추기 ④ 입력 을 가로 한 줄로, 그 아래 지금 할 일 하나.
       테스트 단계는 눌러서 바로 풀고(다 한 단계도 다시 풀 수 있다), 세 테스트를 다 통과하면 済 */
    function stepsPanel(cur, i, n) {
      const S = cfg.steps, t = S.text, m = S.summary(cur.words);
      const box = el("div", { className: "unit-panel" + (m.perfect ? " is-perfect" : "") });
      const ol = el("ol", { className: "unit-track" });
      ol.setAttribute("aria-label", T.stepsTitle);
      NDSteps.STEPS.forEach((k, idx) => {
        const done = m.done[k], next = m.next === k;
        const li = el("li", { className: "unit-track-step" + (done ? " is-done" : "") + (next ? " is-next" : "") });
        const status = k === "study" ? `${fmt(m.learned)}/${fmt(m.words)}` : `${fmt(m.passed[k])}/${fmt(m.total)}`;
        const label = k === "study" ? T.learnedOf(fmt(m.learned), fmt(m.words)) : T.passedOf(fmt(m.passed[k]), fmt(m.total));
        const inner = k !== "study" && cfg.stepLink && m.total ? el("a", { href: cfg.stepLink(state.level, i, k) }) : el("span");
        const no = el("span", { className: "unit-track-no" }, done ? "✓" : String(idx + 1)); no.setAttribute("aria-hidden", "true");
        inner.append(no, el("strong", null, t[k]), el("small", null, status));
        inner.setAttribute("aria-label", `${idx + 1}. ${t[k]} · ${label}${inner.tagName === "A" ? ` · ${done ? T.again : T.go}` : ""}`);
        if (next) inner.setAttribute("aria-current", "step");
        li.append(inner); ol.append(li);
      });
      box.append(ol);
      const cta = el("div", { className: "unit-cta" });
      if (m.perfect) {
        const p = el("p", { className: "unit-perfect" });
        const stamp = el("span", { className: "done-badge" }, "済"); stamp.setAttribute("aria-hidden", "true");
        p.append(stamp, document.createTextNode(T.perfect));
        cta.append(p, el("p", { className: "unit-cta-lead" }, T.perfectLead));
        if (i < n) { const b = el("button", { type: "button", className: "unit-cta-go" }, T.nextUnit); b.addEventListener("click", () => openLesson(i + 1, false)); cta.append(b); }
      } else if (m.next === "study") {
        cta.append(el("p", { className: "unit-cta-lead" }, T.ctaStudy));
        if (cfg.stepLink && m.total) cta.append(el("a", { className: "unit-cta-skip", href: cfg.stepLink(state.level, i, NDSteps.MODES[0]) }, T.skipTo(t[NDSteps.MODES[0]])));
      } else if (m.next) {
        const k = m.next;
        cta.append(el("p", { className: "unit-cta-lead" }, `${t[k + "Desc"]}`));
        if (cfg.stepLink && m.total) cta.append(el("a", { className: "unit-cta-go", href: cfg.stepLink(state.level, i, k) }, T.ctaNext(NDSteps.STEPS.indexOf(k) + 1, t[k])));
      }
      box.append(cta);
      return box;
    }
    function openLesson(i, push) {
      state.lesson = i;
      pushNext = push;
      focusAfter = "#lesson-heading";
      render();
      scrollToOpen();
    }
    function closeLesson() {
      const was = state.lesson;
      // 이 페이지에서 쌓은 기록이면 뒤로 가기와 똑같이 (기록이 남지 않게), 아니면 바로 목록으로
      if (history.state && history.state.ndLesson) { history.back(); return; }
      state.lesson = 0; focusAfter = `#lesson-list [data-lesson="${was}"]`; render(); scrollToCard(was);
    }
    function scrollToCard(i) {
      const card = document.querySelector(`#lesson-list [data-lesson="${i}"]`);
      if (card) card.scrollIntoView({ block: "center" });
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
      const b = document.getElementById("lesson-view") || document.querySelector(".lesson-button.active");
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
      if (pushNext) {
        pushNext = false;
        try { history.pushState({ ndLesson: true }, "", location.pathname + location.search + "#" + s); } catch (e) {}
        return;
      }
      // 검색창에 칠 때마다 쓰면 Safari의 replaceState 횟수 제한(30초 100회)에 걸리므로 잠깐 모았다가 쓴다
      hashTimer = setTimeout(() => {
        const url = location.pathname + location.search + (s ? "#" + s : "");
        if (url === location.pathname + location.search + location.hash) return;
        try { history.replaceState(history.state, "", url); } catch (e) { /* 제한에 걸려도 목록은 그대로 동작 */ }
      }, 300);
    }
    let hashTimer = 0, pushNext = false;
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
      b.addEventListener("click", () => { if (state.level !== b.dataset.level) state.topics.clear(); state.level = b.dataset.level; state.lesson = 0; state.savedLevel = ""; state.shown = MORE; render(); });
    });
    search.addEventListener("input", () => { state.query = search.value; state.lesson = 0; state.savedLevel = ""; state.shown = MORE; render(); });
    const showScore = () => { if (cfg.score && $("score")) $("score").textContent = cfg.score(); };
    // 다른 탭(퀴즈 등)이나 로그인한 계정(/shared/sync.js)에서 바뀐 저장값을 다시 읽어 그린다
    window.addEventListener("storage", (e) => { if (e.key === null || KINDS.some((k) => cfg.keys[k] === e.key)) { reload(); render(); } });
    window.addEventListener("nd:synced", () => { reload(); showScore(); render(); });

    // 주소의 # 부분만 바뀌면(직접 고치거나 링크로 이동) 새로 불러오지 않으므로 여기서 다시 읽는다. replaceState는 이 이벤트를 내지 않는다
    function fromAddress() {
      if (location.hash && !ownHash()) return;
      const was = state.lesson, level = state.level;
      Object.assign(state, { level: DEFAULT, query: "", lesson: 0, savedLevel: "", shown: MORE });
      readHash();
      if (state.level !== level) state.topics.clear();
      const key = `${state.level}|${state.lesson}|${state.query}|${state.savedLevel}`;
      if (key === lastAddress) return;   // 뒤로 가기는 popstate와 hashchange를 함께 낼 수 있다: 한 번만 그린다
      if (state.lesson > 0) focusAfter = "#lesson-heading";
      else if (was > 0 && state.level === level) focusAfter = `#lesson-list [data-lesson="${was}"]`;
      render();
      if (state.lesson > 0 || state.savedLevel) scrollToOpen();
      else if (was > 0 && state.level === level) scrollToCard(was);
    }
    let lastAddress = "";
    window.addEventListener("hashchange", fromAddress);
    window.addEventListener("popstate", fromAddress);

    readHash();
    showScore();
    render();
    if (state.lesson > 0 || state.savedLevel) scrollToOpen();
    return { render, refresh: () => { reload(); render(); } };
  }

  window.NDWordList = { mount, norm, wordKey };
})();
