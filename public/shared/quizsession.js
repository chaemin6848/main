/* 퀴즈 "모아서 풀기" 공통 (단어 한 장 /japanese, 単語一枚 /korean, Wordcard /en/japanese·/en/korean).
   - 단원:      ?level=N5&lesson=3  (단원은 짝 단어장과 같은 정의 /japanese/lessons.js)
   - 모르는 단어: ?mode=wrong       (퀴즈에서 틀리면 넣고, 맞히면 뺀다)
   - 내 단어장:  ?mode=saved
   정해진 단어를 섞어 한 번씩 내고, 다 풀면 결과(맞힌 수·다시 볼 단어)와 다음 행동 버튼을 보여 준다.

   const S = NDQuizSession.create({
     lang: "ko" | "ja" | "en", words, levelName(level),
     lessons(level) → [{ title, words }],
     wordKey(word), keys: { saved, wrong }, store: { read(key) → Set, save(key, Set) },
     wordbook: "/wordbook/",                      // 결과의 "단어장에서 보기"
     missed(word) → { head, headLang, sub },        // 결과의 다시 볼 단어 한 줄
     onStart(session),                              // 급수 버튼 표시 등
     show(word),                                    // 문제 하나를 화면에 (뱃지·진행 글자는 여기서 쓴다)
     random(level)                                  // "랜덤 퀴즈로": 모아서 풀기를 끝내고 보통 퀴즈로
   });
   페이지는 S.active 일 때 다음 문제를 S.next()로 받고, 답을 확인하면 S.record(word, correct)를 부른다.
   필요한 칸: #quiz-card, #session-result, #level-badge, #word-count, #next-button(첫 글자 칸), #feedback, #wrong-link·#wrong-count(선택) */
(function () {
  const TEXT = {
    ko: { lesson: (lv, i, t) => `${lv} · ${i}단원${t ? ` ${t}` : ""}`, wrong: "모르는 단어", saved: "내 단어장", again: "다시",
      score: (c, n) => (c === n ? "모두 맞혔어요!" : `${n}문제 중 ${c}개 맞혔어요`), missed: (n) => `다시 볼 단어 ${n}개 · 모르는 단어에 모아 뒀어요`,
      retry: (n) => `틀린 ${n}개 다시 풀기`, nextLesson: "다음 단원 →", wordbook: "단어장에서 보기", random: "랜덤 퀴즈로",
      next: "다음 단어 ", result: "결과 보기 ", emptyWrong: "모르는 단어가 아직 없어요. 틀린 단어가 여기에 모여요.", emptySaved: "내 단어장이 비어 있어요." },
    ja: { lesson: (lv, i, t) => `${lv} · 第${i}課${t ? ` ${t}` : ""}`, wrong: "わからない単語", saved: "マイ単語帳", again: "もう一度",
      score: (c, n) => (c === n ? "全問正解です！" : `${n}問中 ${c}問正解`), missed: (n) => `見直す単語 ${n}語 · わからない単語に集めました`,
      retry: (n) => `間違えた${n}語をもう一度`, nextLesson: "次の課 →", wordbook: "単語帳で見る", random: "ランダムクイズへ",
      next: "次の単語 ", result: "結果を見る ", emptyWrong: "わからない単語はまだありません。間違えた単語がここに集まります。", emptySaved: "マイ単語帳は空です。" },
    en: { lesson: (lv, i, t) => `${lv} · Lesson ${i}${t ? `: ${t}` : ""}`, wrong: "Missed words", saved: "My words", again: "again",
      score: (c, n) => (c === n ? "All correct!" : `You got ${c} of ${n}`), missed: (n) => `${n} to review · added to Missed words`,
      retry: (n) => `Retry ${n} missed`, nextLesson: "Next lesson →", wordbook: "See in word list", random: "Random quiz",
      next: "Next word ", result: "See results ", emptyWrong: "No missed words yet. Words you get wrong are collected here.", emptySaved: "My words is empty." }
  };
  const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, text = "") => { const n = document.createElement(tag); Object.assign(n, props); if (text) n.textContent = text; return n; };
  function shuffle(list) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  function create(cfg) {
    const T = TEXT[cfg.lang] || TEXT.en;
    let session = null;
    const readSet = (kind) => cfg.store.read(cfg.keys[kind]);
    const byKeys = (keys) => cfg.words.filter((w) => keys.has(cfg.wordKey(w)));
    const nextLabel = (text) => { const b = $("next-button"); if (b && b.firstChild) b.firstChild.textContent = text; };
    const lessonTitle = (level, i) => { const L = cfg.lessons(level)[i - 1]; return T.lesson(cfg.levelName(level), i, L && L.title); };

    function start(s) {
      const queue = shuffle(s.words);
      if (!queue.length) return false;
      session = { ...s, queue, index: -1, correct: 0, missed: [] };
      showResult(false);
      cfg.onStart(session);
      next();
      return true;
    }
    function startLesson(level, i) {
      const L = cfg.lessons(level)[i - 1];
      return !!L && start({ kind: "lesson", level, lesson: i, title: lessonTitle(level, i), words: L.words });
    }
    // 주소로 시작. 시작했으면 true. ?mode=wrong 인데 비어 있으면 안내만 남기고 false
    function fromUrl() {
      const p = new URLSearchParams(location.search);
      const level = LEVELS.includes(p.get("level")) ? p.get("level") : "";
      const lesson = p.get("lesson") || "", mode = p.get("mode");
      if (level && /^\d{1,3}$/.test(lesson) && startLesson(level, Number(lesson))) return true;
      if (mode === "wrong" && start({ kind: "wrong", title: T.wrong, words: byKeys(readSet("wrong")) })) return true;
      if (mode === "saved" && start({ kind: "saved", title: T.saved, words: byKeys(readSet("saved")) })) return true;
      if (mode === "wrong" || mode === "saved") setTimeout(() => { const f = $("feedback"); if (f) { f.textContent = mode === "wrong" ? T.emptyWrong : T.emptySaved; f.className = "feedback"; } });
      return false;
    }
    const urlLevel = () => { const lv = new URLSearchParams(location.search).get("level"); return LEVELS.includes(lv) ? lv : ""; };
    function leave() {
      session = null; showResult(false); nextLabel(T.next);
      if (location.search) history.replaceState(history.state, "", location.pathname);
    }
    // 다음 문제를 띄운다. 다 풀었으면 결과를 보이고 null
    function next() {
      session.index += 1;
      if (session.index >= session.queue.length) { showResult(true); return null; }
      const word = session.queue[session.index];
      $("level-badge").textContent = session.title;
      $("word-count").textContent = `${session.index + 1} / ${session.queue.length}`;
      nextLabel(session.index + 1 === session.queue.length ? T.result : T.next);
      cfg.show(word);
      return word;
    }
    // 답 확인 결과: 틀리면 모르는 단어에 넣고, 맞히면 뺀다 (보통 퀴즈에서도)
    function record(word, correct) {
      const set = readSet("wrong"), key = cfg.wordKey(word);
      if (correct === set.has(key)) { if (correct) set.delete(key); else set.add(key); cfg.store.save(cfg.keys.wrong, set); }
      if (session) { if (correct) session.correct += 1; else if (!session.missed.includes(word)) session.missed.push(word); }
      updateLink();
    }
    // 답하지 않고 넘김: 이번 결과의 다시 볼 단어에만 넣는다
    function skip(word) { if (session && word && !session.missed.includes(word)) session.missed.push(word); }
    function updateLink() {
      const link = $("wrong-link"); if (!link) return;
      const n = byKeys(readSet("wrong")).length;
      link.hidden = !n; $("wrong-count").textContent = n;
    }
    function showResult(show) {
      const card = $("quiz-card"), box = $("session-result");
      card.classList.toggle("is-done", show); box.hidden = !show;
      if (!show) { box.replaceChildren(); return; }
      const s = session, total = s.queue.length;
      box.replaceChildren(el("p", { className: "reveal-label" }, s.title), el("h2", {}, T.score(s.correct, total)));
      if (s.missed.length) {
        const ul = el("ul", { className: "missed-list" });
        s.missed.forEach((w) => { const m = cfg.missed(w), li = el("li"); li.append(el("strong", { lang: m.headLang || "" }, m.head), el("span", {}, m.sub || "")); ul.append(li); });
        box.append(el("p", { className: "missed-title" }, T.missed(s.missed.length)), ul);
      }
      const actions = el("div", { className: "result-actions" });
      const button = (text, primary, onClick) => { const b = el("button", { type: "button", className: primary ? "next-button" : "result-button" }, text); b.addEventListener("click", onClick); actions.append(b); return b; };
      let first = null;
      if (s.missed.length) first = button(T.retry(s.missed.length), true, () => start({ ...s, title: `${s.title} · ${T.again}`, words: s.missed }));
      if (s.kind === "lesson" && cfg.lessons(s.level)[s.lesson]) {
        const b = button(T.nextLesson, !first, () => { history.replaceState(history.state, "", `?level=${s.level}&lesson=${s.lesson + 1}`); startLesson(s.level, s.lesson + 1); });
        first = first || b;
      }
      const hash = s.kind === "lesson" ? `#level=${s.level}&lesson=${s.lesson}` : `#level=${s.kind}`;
      const back = el("a", { className: "result-button", href: cfg.wordbook + hash }, T.wordbook);
      actions.append(back);
      button(T.random, false, () => { const level = s.level || urlLevel() || "N5"; leave(); cfg.random(level); });
      box.append(actions);
      (first || back).focus();
    }
    return { get active() { return !!session; }, fromUrl, urlLevel, next, record, skip, leave, updateLink };
  }

  window.NDQuizSession = { create };
})();
