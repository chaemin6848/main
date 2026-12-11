/* 퀴즈 공통 (단어 한 장 /japanese, 単語一枚 /korean, Wordcard /en/japanese·/en/korean).
   1) 단원 학습:  ?level=N5&lesson=3&quiz=type|pick|meaning
      단원(짝 단어장과 같은 정의 /japanese/lessons.js)의 단어를 그 방식으로 한 번씩 낸다. 결과에 따라 다음 단계(입력 → 사지선다 → 뜻 맞추기)로 이끌고,
      세 방식을 다 통과하면 단원이 완벽(済)해진다. 기록은 /shared/unitsteps.js (cfg.steps). quiz 가 없는 예전 주소는 입력 방식.
   2) 따로 테스트: 급수·방식·문제 수(10·20·50·계속)를 골라 푼다. 단원 진도에는 넣지 않는다. "계속"이면 끝없이 랜덤(페이지가 낸다).
   3) 모아서 풀기: ?mode=wrong (모르는 단어: 틀리면 넣고 맞히면 뺀다), ?mode=saved (내 단어장). 고른 방식으로 푼다.
   정해진 단어를 섞어 한 번씩 내고, 다 풀면 결과(맞힌 수·다시 볼 단어)와 다음 행동 버튼을 보여 준다.

   const S = NDQuizSession.create({
     lang: "ko" | "ja" | "en", words, levelName(level),
     lessons(level) → [{ title, words, all? }],      // words: 문제로 낼 단어, all: 단어장 단원의 전체 단어(진도 계산)
     wordKey(word), keys: { saved, wrong, prefs }, store: { read(key) → Set, save(key, Set) },
     wordbook: "/wordbook/",                      // 결과의 "단어장에서 보기", 단원 학습의 외우기 단계
     steps: NDSteps.create(...),                    // 단원 학습 단계 기록 (/shared/unitsteps.js)
     missed(word) → { head, headLang, sub },        // 결과의 다시 볼 단어 한 줄
     onStart(session),                              // 급수 버튼 표시 등
     show(word),                                    // 문제 하나를 화면에 (뱃지·진행 글자는 여기서 쓴다). 방식은 S.mode
     onMode(),                                      // 방식을 바꿨을 때: 지금 문제를 새 방식으로 다시 보인다
     random(level)                                  // 따로 테스트로 (문제 수가 정해져 있으면 새 테스트, 계속이면 랜덤)
   });
   페이지는 S.active 일 때 다음 문제를 S.next()로 받고, 답을 확인하면 S.record(word, correct)를 부른다.
   사지선다·뜻 맞추기 보기는 S.choices(word, label(word) → 글자, lang, onPick(correct))로 #choices 에 그린다.
   필요한 칸: #quiz-card, #session-result, #level-badge, #word-count, #next-button(첫 글자 칸), #feedback, #choices
   있으면 쓰는 칸: #mode-buttons, #count-buttons, #test-controls, #path-card, #unit-bar, #wrong-link·#wrong-count

   화면은 셋 중 하나 (.app-shell 의 data-view):
     home  학습 홈: 이어서 하기(#path-card) · 급수별 진도(#level-progress) · 따로 테스트 설정과 시작 버튼(#test-controls). 퀴즈 카드는 숨긴다
     unit  단원 학습: 단계 줄(#unit-bar) + 퀴즈 카드
     test  따로 테스트·모아서 풀기: 테스트 줄(#test-bar, ← 학습 홈) + 퀴즈 카드
   주소: 아무것도 없으면 home, ?level=N3 은 그 급수 따로 테스트, ?level=&lesson=&quiz= 는 단원, ?mode=wrong|saved 는 모아서 풀기.
   #level-progress·#test-bar·시작 버튼은 없으면 여기서 만든다 (페이지 HTML은 그대로 둬도 된다) */
(function () {
  const TEXT = {
    ko: { lesson: (lv, i, t) => `${lv} · ${i}단원${t ? ` ${t}` : ""}`, wrong: "모르는 단어", saved: "내 단어장", again: "다시",
      score: (c, n) => (c === n ? "모두 맞혔어요!" : `${n}문제 중 ${c}개 맞혔어요`), missed: (n) => `다시 볼 단어 ${n}개 · 모르는 단어에 모아 뒀어요`,
      retry: (n) => `틀린 ${n}개 다시 풀기`, nextLesson: "다음 단원 →", wordbook: "단어장에서 보기", random: "따로 테스트로",
      next: "다음 단어 ", result: "결과 보기 ", emptyWrong: "모르는 단어가 아직 없어요. 틀린 단어가 여기에 모여요.", emptySaved: "내 단어장이 비어 있어요.",
      count: (n) => (n ? `${n}문제` : "계속"), test: (lv) => `${lv} 테스트`, newTest: "새 테스트", backUnit: "단원으로 돌아가기",
      nextStep: (s) => `다음 단계: ${s} →`, redo: "이 방식 처음부터 다시", perfect: "이 단원을 완벽하게 익혔어요!", studyNext: "다음 단원 외우기 →",
      passed: (s) => `${s} 통과!`, pathTitle: "단원 학습", pathLead: "단원마다 단어를 외우고, 세 가지 테스트로 완벽하게 익혀요.",
      pathResume: "이어서 하기", pathStart: (lv) => `${lv} 1단원부터 시작해요`, pathStudy: "단어 외우기 →", pathList: "단원 목록 →",
      pathDone: "완벽", unitNow: "단원 학습 중", stepsLabel: "학습 순서",
      progressTitle: "급수별 진도", progressRow: (p, n) => `${n}단원 중 ${p}단원 완벽`, progressNext: (i) => `다음 ${i}단원`,
      testLead: "단원 진도와 상관없이 급수·방식·문제 수를 골라 바로 풀어요.", testStart: "테스트 시작 →", home: "← 학습 홈",
      testName: "따로 테스트", savedLink: (n) => `내 단어장 ${n}개 풀기 →` },
    ja: { lesson: (lv, i, t) => `${lv} · 第${i}課${t ? ` ${t}` : ""}`, wrong: "わからない単語", saved: "マイ単語帳", again: "もう一度",
      score: (c, n) => (c === n ? "全問正解です！" : `${n}問中 ${c}問正解`), missed: (n) => `見直す単語 ${n}語 · わからない単語に集めました`,
      retry: (n) => `間違えた${n}語をもう一度`, nextLesson: "次の課 →", wordbook: "単語帳で見る", random: "テストだけ解く",
      next: "次の単語 ", result: "結果を見る ", emptyWrong: "わからない単語はまだありません。間違えた単語がここに集まります。", emptySaved: "マイ単語帳は空です。",
      count: (n) => (n ? `${n}問` : "続ける"), test: (lv) => `${lv} テスト`, newTest: "新しいテスト", backUnit: "課に戻る",
      nextStep: (s) => `次の段階：${s} →`, redo: "この方式を最初から", perfect: "この課は完璧です！", studyNext: "次の課を覚える →",
      passed: (s) => `${s} 合格！`, pathTitle: "課で学ぶ", pathLead: "課ごとに単語を覚えて、3つのテストで完璧にしましょう。",
      pathResume: "続きから", pathStart: (lv) => `${lv} 第1課から始めましょう`, pathStudy: "単語を覚える →", pathList: "課の一覧 →",
      pathDone: "完璧", unitNow: "課で学習中", stepsLabel: "学習の順番",
      progressTitle: "レベル別の進み具合", progressRow: (p, n) => `${n}課中 ${p}課 完璧`, progressNext: (i) => `次は第${i}課`,
      testLead: "課の進み具合とは別に、レベル・方式・問題数を選んですぐ解けます。", testStart: "テストを始める →", home: "← ホーム",
      testName: "テストだけ解く", savedLink: (n) => `マイ単語帳 ${n}語を解く →` },
    en: { lesson: (lv, i, t) => `${lv} · Lesson ${i}${t ? `: ${t}` : ""}`, wrong: "Missed words", saved: "My words", again: "again",
      score: (c, n) => (c === n ? "All correct!" : `You got ${c} of ${n}`), missed: (n) => `${n} to review · added to Missed words`,
      retry: (n) => `Retry ${n} missed`, nextLesson: "Next lesson →", wordbook: "See in word list", random: "Just take a test",
      next: "Next word ", result: "See results ", emptyWrong: "No missed words yet. Words you get wrong are collected here.", emptySaved: "My words is empty.",
      count: (n) => (n ? `${n} questions` : "Endless"), test: (lv) => `${lv} test`, newTest: "New test", backUnit: "Back to the lesson",
      nextStep: (s) => `Next step: ${s} →`, redo: "Redo this step", perfect: "You've mastered this lesson!", studyNext: "Study the next lesson →",
      passed: (s) => `${s} passed!`, pathTitle: "Learn by lesson", pathLead: "Study each lesson's words, then master them with three kinds of test.",
      pathResume: "Pick up where you left off", pathStart: (lv) => `Start with ${lv} lesson 1`, pathStudy: "Study the words →", pathList: "All lessons →",
      pathDone: "Mastered", unitNow: "Lesson in progress", stepsLabel: "Steps",
      progressTitle: "Progress by level", progressRow: (p, n) => `${p} of ${n} lessons mastered`, progressNext: (i) => `Next: lesson ${i}`,
      testLead: "Pick a level, a mode and how many questions. Tests don't change your lesson progress.", testStart: "Start the test →", home: "← Home",
      testName: "Test", savedLink: (n) => `Practice ${n} saved words →` }
  };
  const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
  const MODES = ["type", "pick", "meaning"], COUNTS = [10, 20, 50, 0];
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, text = "") => { const n = document.createElement(tag); Object.assign(n, props); if (text) n.textContent = text; return n; };
  function shuffle(list) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  function create(cfg) {
    const T = TEXT[cfg.lang] || TEXT.en;
    const ST = cfg.steps ? cfg.steps.text : null;
    const modeName = (m) => (ST ? ST[m] : m);
    let session = null;
    let view = "home";   // home | unit | test (위 설명)
    const readSet = (kind) => cfg.store.read(cfg.keys[kind]);
    const byKeys = (keys) => cfg.words.filter((w) => keys.has(cfg.wordKey(w)));
    const nextLabel = (text) => { const b = $("next-button"); if (b && b.firstChild) b.firstChild.textContent = text; };
    const lessonOf = (level, i) => cfg.lessons(level)[i - 1];
    // 단원 진도는 단어장과 같은 단어 목록으로 센다 (퀴즈에 안 나오는 단어까지: lessons()가 all 을 주면 그것)
    const unitWords = (level, i) => { const L = lessonOf(level, i); return L ? L.all || L.words : []; };
    const lessonTitle = (level, i) => { const L = lessonOf(level, i); return T.lesson(cfg.levelName(level), i, L && L.title); };
    const lessonHref = (level, i, mode) => `?level=${level}&lesson=${i}&quiz=${mode}`;
    const studyHref = (level, i) => `${cfg.wordbook}#level=${level}&lesson=${i}`;

    /* ---------- 방식·문제 수 (이 기기에만 기억) ---------- */
    const prefs = (() => {
      try {
        const p = JSON.parse(localStorage.getItem(cfg.keys.prefs) || "{}");
        return { mode: MODES.includes(p.mode) ? p.mode : "type", count: COUNTS.includes(p.count) ? p.count : 20, level: LEVELS.includes(p.level) ? p.level : "N5" };
      } catch (e) { return { mode: "type", count: 20, level: "N5" }; }
    })();
    let mode = prefs.mode;
    const savePrefs = () => { try { localStorage.setItem(cfg.keys.prefs, JSON.stringify(prefs)); } catch (e) {} };
    function setMode(m, remember) {
      if (!MODES.includes(m)) return;
      mode = m;
      if (remember) { prefs.mode = m; savePrefs(); }
      document.querySelectorAll("#mode-buttons [data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
    }
    // 따로 테스트 설정 버튼. onCount: 문제 수를 바꿨을 때 (페이지가 새 테스트를 시작)
    function controls(onCount) {
      const mb = $("mode-buttons"), cb = $("count-buttons");
      if (mb && ST) {
        mb.replaceChildren(...MODES.map((m) => {
          const b = el("button", { type: "button", className: "mode-btn", title: ST[m + "Desc"] }, ST[m]);
          b.dataset.mode = m; b.setAttribute("aria-pressed", String(m === mode));
          b.addEventListener("click", () => {
            if (m === mode) return;
            setMode(m, true);
            if (session && session.kind === "test") { session.mode = m; session.title = `${T.test(cfg.levelName(session.level))} · ${modeName(m)}`; $("level-badge").textContent = session.title; }
            cfg.onMode();
          });
          return b;
        }));
      }
      if (cb) {
        cb.replaceChildren(...COUNTS.map((n) => {
          const b = el("button", { type: "button", className: "count-btn" }, T.count(n));
          b.dataset.count = String(n); b.setAttribute("aria-pressed", String(n === prefs.count));
          b.addEventListener("click", () => {
            if (n === prefs.count) return;
            prefs.count = n; savePrefs();
            cb.querySelectorAll("[data-count]").forEach((x) => x.setAttribute("aria-pressed", String(Number(x.dataset.count) === n)));
            onCount();
          });
          return b;
        }));
      }
    }

    function start(s) {
      const queue = shuffle(s.words);
      if (!queue.length) return false;
      session = { ...s, queue, index: -1, correct: 0, missed: [] };
      view = s.unit ? "unit" : "test";
      if (s.mode) setMode(s.mode, false);
      showResult(false);
      paintChrome();
      cfg.onStart(session);
      next();
      return true;
    }
    function startLesson(level, i, m) {
      const L = lessonOf(level, i);
      if (!L) return false;
      const unit = !!cfg.steps, md = MODES.includes(m) ? m : "type";
      if (unit) cfg.steps.setLast(level, i);
      return start({ kind: "lesson", unit, mode: md, level, lesson: i, title: unit ? `${lessonTitle(level, i)} · ${modeName(md)}` : lessonTitle(level, i), words: L.words });
    }
    function goLesson(level, i, m) { history.replaceState(history.state, "", lessonHref(level, i, m)); return startLesson(level, i, m); }
    // 따로 테스트: 그 급수에서 문제 수만큼 뽑는다. 문제 수가 "계속"(0)이면 false → 페이지가 끝없이 랜덤으로 낸다
    function startTest(level) {
      view = "test";
      if (LEVELS.includes(level) && prefs.level !== level) { prefs.level = level; savePrefs(); }
      if (new URLSearchParams(location.search).get("level") !== level || /lesson|mode/.test(location.search)) history.replaceState(history.state, "", `?level=${level}`);
      if (!prefs.count) { if (session) leave(); paintChrome(); return false; }
      const pool = cfg.words.filter((w) => w.level === level);
      return start({ kind: "test", level, mode, title: `${T.test(cfg.levelName(level))} · ${modeName(mode)}`, words: shuffle(pool).slice(0, prefs.count) });
    }
    // 주소로 시작. 시작했으면 true. ?mode=wrong 인데 비어 있으면 안내만 남기고 false
    function fromUrl() {
      const p = new URLSearchParams(location.search);
      const level = LEVELS.includes(p.get("level")) ? p.get("level") : "";
      const lesson = p.get("lesson") || "", kind = p.get("mode");
      if (level && /^\d{1,3}$/.test(lesson) && startLesson(level, Number(lesson), p.get("quiz"))) return true;
      if (kind === "wrong" && start({ kind: "wrong", mode, title: T.wrong, words: byKeys(readSet("wrong")) })) return true;
      if (kind === "saved" && start({ kind: "saved", mode, title: T.saved, words: byKeys(readSet("saved")) })) return true;
      if (kind === "wrong" || kind === "saved") { note(kind === "wrong" ? T.emptyWrong : T.emptySaved); history.replaceState(history.state, "", location.pathname); }
      view = urlLevel() ? "test" : "home";
      paintChrome();
      return false;
    }
    const urlLevel = () => { const lv = new URLSearchParams(location.search).get("level"); return LEVELS.includes(lv) ? lv : ""; };
    function leave() {
      session = null; setMode(prefs.mode, false); showResult(false); nextLabel(T.next); paintChrome();
    }
    // 학습 홈으로: 퀴즈 카드를 숨기고 이어서 하기·진도·따로 테스트 설정을 보인다
    function home() {
      session = null; view = "home";
      setMode(prefs.mode, false); showResult(false); nextLabel(T.next);
      if (location.search) history.replaceState(history.state, "", location.pathname);
      paintChrome();
      window.scrollTo({ top: 0 });
    }
    function goHome() { if (history.state && history.state.ndTest) history.back(); else home(); }
    // 홈에서 고른 급수 (테스트는 시작 버튼을 눌러야 시작)
    function pickLevel(level) {
      if (!LEVELS.includes(level)) return;
      prefs.level = level; savePrefs();
      document.querySelectorAll("#level-buttons .level-btn").forEach((b) => { const on = b.dataset.level === level; b.classList.toggle("active", on); b.setAttribute("aria-pressed", String(on)); });
    }
    function note(text) { const n = ensureNote(); n.textContent = text; n.hidden = !text; }
    function ensureNote() {
      let n = $("home-note");
      if (!n) { n = el("p", { id: "home-note", className: "home-note" }); n.hidden = true; const tc = $("test-controls"); if (tc) tc.append(n); }
      return n;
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
    // 답 확인 결과: 틀리면 모르는 단어에 넣고, 맞히면 뺀다 (따로 테스트에서도). 단원 학습이면 그 방식의 통과 기록도 남긴다
    function record(word, correct) {
      const set = readSet("wrong"), key = cfg.wordKey(word);
      if (correct === set.has(key)) { if (correct) set.delete(key); else set.add(key); cfg.store.save(cfg.keys.wrong, set); }
      if (session) {
        if (correct) session.correct += 1; else if (!session.missed.includes(word)) session.missed.push(word);
        if (session.unit) cfg.steps.record(session.mode, word, correct);
      }
      updateLink();
    }
    // 답하지 않고 넘김: 이번 결과의 다시 볼 단어에만 넣는다. 단원 학습이면 그 방식은 아직 통과하지 못한 것으로
    function skip(word) {
      if (!session || !word) return;
      if (!session.missed.includes(word)) session.missed.push(word);
      if (session.unit) cfg.steps.record(session.mode, word, false);
    }
    function updateLink() {
      const link = $("wrong-link"); if (!link) return;
      const n = byKeys(readSet("wrong")).length;
      link.hidden = !n; $("wrong-count").textContent = n;
      let saved = $("saved-link");
      if (!saved && link.parentNode) { saved = el("a", { id: "saved-link", href: "?mode=saved" }); link.parentNode.append(saved); }
      if (saved) { const k = byKeys(readSet("saved")).length; saved.hidden = !k; saved.textContent = T.savedLink(k); }
    }

    /* ---------- 사지선다·뜻 맞추기 보기 ---------- */
    // 오답 셋: 이번에 함께 나온 단어 → 같은 급수 → 전체 순서로 찾는다. 보기 글자가 서로 겹치지 않게
    function choices(word, label, lang, onPick) {
      const box = $("choices"), right = label(word), used = new Set([right]), wrong = [];
      const pools = [session ? shuffle(session.queue) : [], shuffle(cfg.words.filter((w) => w.level === word.level)), shuffle(cfg.words)];
      for (const pool of pools) {
        for (const w of pool) {
          if (wrong.length >= 3) break;
          const t = label(w);
          if (w !== word && t && !used.has(t)) { used.add(t); wrong.push(w); }
        }
        if (wrong.length >= 3) break;
      }
      box.replaceChildren(...shuffle([word, ...wrong]).map((w, i) => {
        const b = el("button", { type: "button", className: "choice", lang });
        const n = el("span", { className: "choice-no" }, String(i + 1)); n.setAttribute("aria-hidden", "true");
        b.append(n, document.createTextNode(label(w)));
        if (w === word) b.dataset.right = "1";
        b.addEventListener("click", () => {
          if (box.dataset.done) return;
          box.dataset.done = "1";
          box.querySelectorAll(".choice").forEach((x) => { x.disabled = true; if (x.dataset.right) x.classList.add("is-right"); });
          if (w !== word) b.classList.add("is-wrong");
          onPick(w === word);
        });
        return b;
      }));
      delete box.dataset.done;
      box.hidden = false;
    }
    // 보기는 숫자 1~4로도 고른다 (입력칸에 쓰는 중이면 무시)
    document.addEventListener("keydown", (event) => {
      const box = $("choices");
      if (!box || box.hidden || box.dataset.done || event.altKey || event.ctrlKey || event.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
      const b = box.querySelectorAll(".choice")[Number(event.key) - 1];
      if (b) { event.preventDefault(); b.click(); }
    });

    /* ---------- 화면 틀: 단원 학습 중이면 단계 줄, 아니면 단원 학습 안내 + 따로 테스트 설정 ---------- */
    // 외우기 → 입력 → 사지선다 → 뜻 맞추기 단계 칩. 외우기는 단어장으로, 테스트는 그 방식으로 바로 시작
    function stepChips(level, i, current) {
      const m = cfg.steps.summary(unitWords(level, i));
      const ol = el("ol", { className: "unit-chips" });
      ol.setAttribute("aria-label", T.stepsLabel);
      NDSteps.STEPS.forEach((k, idx) => {
        const text = `${m.done[k] ? "✓" : idx + 1} ${ST[k]}`;
        const a = el("a", { className: "unit-chip", href: k === "study" ? studyHref(level, i) : lessonHref(level, i, k) }, text);
        if (k !== "study") a.addEventListener("click", (e) => { e.preventDefault(); goLesson(level, i, k); window.scrollTo({ top: 0 }); });
        if (m.done[k]) a.classList.add("is-done");
        if (k === current) a.setAttribute("aria-current", "step");
        const li = el("li"); li.append(a); ol.append(li);
      });
      return { ol, summary: m };
    }
    // 없는 칸은 만든다: 급수별 진도(이어서 하기 카드 뒤), 테스트 줄(퀴즈 카드 앞), 시작 버튼(따로 테스트 설정 안)
    const shell = document.querySelector(".app-shell");
    function setupLayout() {
      const path = $("path-card"), tc = $("test-controls"), card = $("quiz-card");
      if (cfg.steps && !$("level-progress") && (path || tc)) {
        const box = el("section", { id: "level-progress", className: "level-progress" });
        box.setAttribute("aria-label", T.progressTitle); box.hidden = true;
        if (path) path.after(box); else tc.before(box);
      }
      if (!$("test-bar") && card) { const bar = el("section", { id: "test-bar", className: "test-bar" }); bar.hidden = true; card.before(bar); }
      if (tc && !$("test-start")) {
        const title = tc.querySelector(".controls-title");
        if (title && !tc.querySelector(".controls-lead")) title.after(el("p", { className: "controls-lead" }, T.testLead));
        const row = el("div", { className: "test-start-row" });
        const go = el("button", { type: "button", id: "test-start", className: "path-go test-start" }, T.testStart);
        go.addEventListener("click", () => {
          const level = prefs.level;
          note("");
          try { history.pushState({ ndTest: true }, "", `?level=${level}`); } catch (e) {}
          cfg.random(level);
          window.scrollTo({ top: 0 });
        });
        row.append(go);
        const links = tc.querySelector(".session-links");
        if (links) links.before(row); else tc.append(row);
      }
      pickLevel(prefs.level);
    }
    // 뒤로 가기로 주소가 비면 학습 홈으로 (시작 버튼이 기록을 하나 쌓는다)
    window.addEventListener("popstate", () => { if (!location.search && view !== "home") home(); });
    function paintChrome() {
      const unit = !!(session && session.unit);
      if (unit) view = "unit"; else if (session) view = "test";
      const atHome = view === "home";
      if (shell) shell.dataset.view = view;
      const bar = $("unit-bar"), tc = $("test-controls"), path = $("path-card"), prog = $("level-progress"), tb = $("test-bar"), card = $("quiz-card");
      document.querySelectorAll(".app-shell > .hero").forEach((h) => { h.hidden = !atHome; });
      if (tc) tc.hidden = !atHome;
      if (card) card.hidden = atHome;
      if (path) { path.hidden = !atHome || !cfg.steps; if (!path.hidden) paintPath(); }
      if (prog) { prog.hidden = !atHome || !cfg.steps; if (!prog.hidden) paintProgress(); }
      if (atHome) updateLink();
      if (tb) { tb.hidden = view !== "test"; if (!tb.hidden) paintTestBar(); }
      if (!bar) return;
      bar.hidden = !unit;
      if (!unit) { bar.replaceChildren(); return; }
      const top = el("div", { className: "unit-bar-top" });
      top.append(el("span", { className: "unit-bar-label" }, T.unitNow), el("a", { className: "unit-bar-back", href: studyHref(session.level, session.lesson) }, `← ${T.backUnit}`));
      bar.replaceChildren(top, el("strong", { className: "unit-bar-title" }, lessonTitle(session.level, session.lesson)), stepChips(session.level, session.lesson, session.mode).ol);
    }
    // 따로 테스트 중 위쪽 줄: 무엇을 푸는지 + 학습 홈으로
    function paintTestBar() {
      const tb = $("test-bar");
      const what = session && session.kind !== "test" ? `${session.kind === "wrong" ? T.wrong : T.saved} · ${modeName(mode)}`
        : `${cfg.levelName(session ? session.level : prefs.level)} · ${modeName(mode)} · ${T.count(prefs.count)}`;
      const back = el("button", { type: "button", className: "unit-bar-back test-bar-home" }, T.home);
      back.addEventListener("click", goHome);
      const top = el("div", { className: "unit-bar-top" });
      top.append(el("span", { className: "unit-bar-label" }, T.testName), back);
      tb.replaceChildren(top, el("strong", { className: "unit-bar-title" }, what));
    }
    // 급수별 진도: 단원 몇 개를 완벽하게 했는지 + 단계까지 센 막대. 누르면 단어장의 그 급수 단원 목록
    function paintProgress() {
      const box = $("level-progress");
      const rows = [];
      LEVELS.forEach((level) => {
        const ls = cfg.lessons(level) || [];
        if (!ls.length) return;
        let perfect = 0, part = 0, nextNo = 0;
        ls.forEach((L, idx) => {
          const m = cfg.steps.summary(L.all || L.words), all = m.words + m.total * 3;
          if (m.perfect) perfect += 1; else if (!nextNo) nextNo = idx + 1;
          part += all ? (m.learned + m.passed.type + m.passed.pick + m.passed.meaning) / all : 0;
        });
        const a = el("a", { className: "level-row" + (perfect === ls.length ? " is-done" : ""), href: `${cfg.wordbook}#level=${level}` });
        const track = el("span", { className: "lesson-bar" }), fill = el("i");
        fill.style.width = `${Math.round((part / ls.length) * 100)}%`; track.append(fill);
        const text = el("span", { className: "level-row-text" });
        text.append(el("strong", {}, cfg.levelName(level)), el("span", { className: "level-row-meta" }, T.progressRow(perfect, ls.length) + (nextNo && perfect ? ` · ${T.progressNext(nextNo)}` : "")));
        a.append(text, el("span", { className: "topic-mark" }, "→"), track);
        a.lastChild.previousSibling.setAttribute("aria-hidden", "true");
        rows.push(a);
      });
      const head = el("div", { className: "path-head" });
      head.append(el("h2", {}, T.progressTitle));
      const list = el("div", { className: "level-rows" });
      list.append(...rows);
      box.replaceChildren(head, list);
    }
    // 단원 학습 안내 카드: 마지막으로 연 단원의 다음 단계로 바로 가거나, 처음이면 N5 1단원부터
    function paintPath() {
      const box = $("path-card");
      const head = el("div", { className: "path-head" });
      head.append(el("h2", {}, T.pathTitle), el("a", { className: "path-list", href: cfg.wordbook }, T.pathList));
      const body = [head];
      let last = cfg.steps.last();
      if (last && !lessonOf(last.level, last.lesson)) last = null;
      const row = el("div", { className: "path-row" });
      if (!last) {
        body.push(el("p", { className: "path-lead" }, T.pathLead));
        row.append(el("strong", { className: "path-title" }, T.pathStart(cfg.levelName("N5"))));
        if (lessonOf("N5", 1)) row.append(el("a", { className: "path-go", href: studyHref("N5", 1) }, T.pathStudy));
        body.push(row);
      } else {
        let { level, lesson } = last;
        let m = cfg.steps.summary(unitWords(level, lesson));
        // 다 끝낸 단원이면 다음 단원으로 안내한다
        if (m.perfect && lessonOf(level, lesson + 1)) { lesson += 1; m = cfg.steps.summary(unitWords(level, lesson)); }
        body.push(el("p", { className: "path-lead" }, T.pathResume));
        row.append(el("strong", { className: "path-title" }, lessonTitle(level, lesson)));
        if (m.perfect) row.append(el("span", { className: "path-done" }, T.pathDone));
        else if (m.next === "study") row.append(el("a", { className: "path-go", href: studyHref(level, lesson) }, T.pathStudy));
        else {
          const go = el("a", { className: "path-go", href: lessonHref(level, lesson, m.next) }, `${ST[m.next]} →`);
          go.addEventListener("click", (e) => { e.preventDefault(); goLesson(level, lesson, m.next); window.scrollTo({ top: 0 }); });
          row.append(go);
        }
        body.push(row, stepChips(level, lesson, m.next).ol);
      }
      box.replaceChildren(...body);
    }

    function showResult(show) {
      const card = $("quiz-card"), box = $("session-result");
      card.classList.toggle("is-done", show); box.hidden = !show;
      if (!show) { box.replaceChildren(); return; }
      const s = session, total = s.queue.length;
      box.replaceChildren(el("p", { className: "reveal-label" }, s.title), el("h2", {}, T.score(s.correct, total)));
      let m = null;
      if (s.unit) {
        // 단원 학습: 단계 줄을 새 기록으로 다시 그리고, 결과에 맞게 다음 단계로 이끈다
        paintChrome();
        const chips = stepChips(s.level, s.lesson, s.mode);
        m = chips.summary;
        if (m.perfect) {
          const p = el("p", { className: "unit-perfect" }, T.perfect);
          const stamp = el("span", { className: "done-badge" }, "済"); stamp.setAttribute("aria-hidden", "true");
          p.append(stamp); box.append(p);
        } else if (m.done[s.mode]) box.append(el("p", { className: "unit-passed" }, T.passed(ST[s.mode])));
        box.append(chips.ol);
      }
      if (s.missed.length) {
        const ul = el("ul", { className: "missed-list" });
        s.missed.forEach((w) => { const mm = cfg.missed(w), li = el("li"); li.append(el("strong", { lang: mm.headLang || "" }, mm.head), el("span", {}, mm.sub || "")); ul.append(li); });
        box.append(el("p", { className: "missed-title" }, T.missed(s.missed.length)), ul);
      }
      const actions = el("div", { className: "result-actions" });
      const button = (text, primary, onClick) => { const b = el("button", { type: "button", className: primary ? "next-button" : "result-button" }, text); b.addEventListener("click", onClick); actions.append(b); return b; };
      const link = (text, primary, href) => { const a = el("a", { className: primary ? "next-button" : "result-button", href }, text); actions.append(a); return a; };
      let first = null;
      if (s.missed.length) first = button(T.retry(s.missed.length), true, () => start({ ...s, title: `${s.title} · ${T.again}`, words: s.missed }));
      if (s.unit) {
        if (m.perfect) {
          if (lessonOf(s.level, s.lesson + 1)) { const a = link(T.studyNext, !first, studyHref(s.level, s.lesson + 1)); first = first || a; }
        } else if (m.next && m.next !== "study" && m.next !== s.mode) {
          const b = button(T.nextStep(ST[m.next]), !first, () => goLesson(s.level, s.lesson, m.next)); first = first || b;
        } else if (!s.missed.length) {
          const b = button(T.redo, !first, () => goLesson(s.level, s.lesson, s.mode)); first = first || b;
        }
        const back = link(T.backUnit, false, studyHref(s.level, s.lesson));
        first = first || back;
        button(T.random, false, () => { const level = s.level; leave(); cfg.random(level); });
      } else {
        if (s.kind === "lesson" && lessonOf(s.level, s.lesson + 1)) {
          const b = button(T.nextLesson, !first, () => { history.replaceState(history.state, "", `?level=${s.level}&lesson=${s.lesson + 1}`); startLesson(s.level, s.lesson + 1, s.mode); });
          first = first || b;
        }
        if (s.kind === "test") { const b = button(T.newTest, !first, () => { if (!startTest(s.level)) cfg.random(s.level); }); first = first || b; }
        const hash = s.kind === "lesson" ? `#level=${s.level}&lesson=${s.lesson}` : s.kind === "test" ? `#level=${s.level}` : `#level=${s.kind}`;
        const back = link(T.wordbook, false, cfg.wordbook + hash);
        first = first || back;
        if (s.kind !== "test") button(T.random, false, () => { const level = s.level || urlLevel() || "N5"; leave(); cfg.random(level); });
      }
      box.append(actions);
      first.focus();
    }
    setupLayout();
    return {
      get active() { return !!session; }, get mode() { return mode; }, get kind() { return session ? session.kind : ""; },
      get count() { return prefs.count; }, get atHome() { return view === "home"; }, get level() { return prefs.level; },
      fromUrl, urlLevel, next, record, skip, leave, home, pickLevel, updateLink, startTest, choices, controls, paintChrome
    };
  }

  window.NDQuizSession = { create };
})();
