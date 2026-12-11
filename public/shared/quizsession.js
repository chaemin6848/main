/* 퀴즈 공통 (단어 한 장 /japanese, 単語一枚 /korean, Wordcard /en/japanese·/en/korean).
   1) 단원 학습:  ?level=N5&lesson=3&quiz=type|pick|meaning
      단원(짝 단어장과 같은 정의 /japanese/lessons.js)의 단어를 그 방식으로 10문제 라운드씩 낸다(기준을 넘을 때까지). 결과에 따라 다음 단계(사지선다 → 뜻 맞추기 → 입력)로 이끌고,
      세 방식을 다 통과하면 단원이 완벽(済)해진다. 기록은 /shared/unitsteps.js (cfg.steps). quiz 가 없는 예전 주소는 첫 테스트(사지선다).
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

   4) 레벨 테스트: N5~N1 급수마다 단어 5개씩 뜻을 고른다(쉬운 급수부터, "모르겠어요" 보기 있음). 한 급수에서 2개 이하면 거기서 멈춘다.
      4개 이상 맞힌 급수가 N5부터 이어지는 데까지가 "내 단어 수준", 그 다음 급수가 시작 추천. 결과는 이 기기에 (keys.prefs + "_placement").
      모르는 단어 목록·단원 진도에는 넣지 않는다. 처음 온 사람(결과도, 연 단원도 없음)에게는 레벨 테스트 화면을 먼저 보인다.

   화면 (.app-shell 의 data-view). 위쪽 탭(#home-tabs)으로 앞의 넷을 오간다:
     home   학습 진도: 이어서 하기(#path-card) · 급수별 진도(#level-progress)        주소 없음
     quiz   따로 테스트: 급수·방식·문제 수와 시작 버튼(#test-controls)              ?tab=quiz
     words  단어장: 검색, 급수·단원을 골라 단어만 훑어보기(#words-card)            ?tab=words
     level  레벨 테스트: 안내 또는 지난 결과(#place-card)                          ?tab=level
     unit   단원 학습: 단계 줄(#unit-bar) + 퀴즈 카드                              ?level=&lesson=&quiz=
     test   따로 테스트·모아서 풀기·레벨 테스트 푸는 중: 테스트 줄(#test-bar) + 퀴즈 카드   ?level=N3, ?mode=wrong|saved
   #home-tabs·#place-card·#level-progress·#test-bar·시작 버튼은 없으면 여기서 만든다 (페이지 HTML은 그대로 둬도 된다) */
(function () {
  const TEXT = {
    ko: { lesson: (lv, i, t) => `${lv} · ${i}단원${t ? ` ${t}` : ""}`, wrong: "모르는 단어", saved: "내 단어장", again: "다시",
      score: (c, n) => (c === n ? "모두 맞혔어요!" : `${n}문제 중 ${c}개 맞혔어요`), missed: (n) => `다시 볼 단어 ${n}개 · 모르는 단어에 모아 뒀어요`,
      retry: (n) => `틀린 ${n}개 다시 풀기`, nextLesson: "다음 단원 →", wordbook: "단어장에서 보기", random: "따로 테스트로",
      next: "다음 단어 ", result: "결과 보기 ", emptyWrong: "모르는 단어가 아직 없어요. 틀린 단어가 여기에 모여요.", emptySaved: "내 단어장이 비어 있어요.",
      count: (n) => (n ? `${n}문제` : "계속"), test: (lv) => `${lv} 테스트`, newTest: "새 테스트", backUnit: "단원으로 돌아가기",
      nextStep: (s) => `다음 단계: ${s} →`, redo: "이 방식 처음부터 다시", round: (n) => `${n}라운드`,
      roundNeed: (need, n) => `${n}문제 중 ${need}개 이상 맞히면 통과예요. 아직 못 맞힌 단어부터 다시 내요.`, roundNext: (n) => `다음 라운드 ${n}문제 →`, perfect: "이 단원을 완벽하게 익혔어요!", studyNext: "다음 단원 외우기 →",
      passed: (s) => `${s} 통과!`, pathTitle: "단원 학습", pathLead: "단원마다 단어를 외우고, 세 가지 테스트로 완벽하게 익혀요.",
      pathResume: "이어서 하기", pathStart: (lv) => `${lv} 1단원부터 시작해요`, pathStudy: "단어 외우기 →", pathList: "단원 목록 →",
      pathDone: "완벽", unitNow: "단원 학습 중", stepsLabel: "학습 순서",
      progressTitle: "급수별 진도", progressRow: (p, n) => `${n}단원 중 ${p}단원 완벽`, progressNext: (i) => `다음 ${i}단원`,
      testLead: "단원 진도와 상관없이 급수·방식·문제 수를 골라 바로 풀어요.", testStart: "테스트 시작 →", home: "← 따로 테스트",
      testName: "따로 테스트", savedLink: (n) => `내 단어장 ${n}개 풀기 →`,
      tabsLabel: "학습 화면", tabHome: "학습 진도", tabTest: "따로 테스트", tabLevel: "레벨 테스트", tabWords: "단어장",
      wordsLead: "단어를 찾거나, 급수와 단원별로 단어만 쭉 훑어봐요. 외우기·테스트는 없어요.", wordsLevel: "급수", wordsUnit: "단원", wordsAll: (n) => `전체 (${n}개)`,
      wordsUnitName: (i, t, n) => `${i}단원${t ? ` ${t}` : ""} (${n}개)`, wordsStudy: "이 단원 외우기 →",
      wordsFind: "단어·읽기·뜻으로 찾기", wordsHits: (n) => `모든 급수에서 ${n}개 찾았어요`, wordsNone: (q) => `‘${q}’에 맞는 단어가 없어요`,
      wordsMore: (n) => `앞의 ${n}개만 보여요. 더 길게 써 보세요.`, wordsWhere: (lv, i) => `${lv} · ${i}단원`, wordsPrev: "이전 단원", wordsNext: "다음 단원",
      placeTitle: "레벨 테스트", placeLead: (a, b) => `${a}부터 ${b}까지 급수마다 단어 5개씩 뜻을 골라요. 지금 내 단어 수준과 어느 단원부터 시작하면 좋을지 알려줘요.`,
      placeNote: "최대 25문제 · 모르는 단어는 '모르겠어요'를 고르세요", placeStart: "레벨 테스트 시작 →", placeSkip: (a) => `건너뛰고 ${a}부터 시작`,
      placeLast: (d) => `지난 결과 · ${d}`, placeLevel: (lv) => `내 단어 수준: ${lv}`, placeNone: (lv) => `${lv} 단어부터 차근차근 익혀요`,
      placeRec: (lv) => `${lv} 단원부터 시작하면 좋아요.`, placeTop: (lv) => `${lv} 단어까지 잘 알고 있어요. ${lv} 단원으로 빈틈을 채워요.`,
      placeGo: (lv, i) => `${lv} ${i}단원부터 시작 →`, placeRetry: "다시 보기", placeToHome: "학습 진도 보기",
      placeMiss: "괜찮아요. 정답을 보고 다음 단어로 넘어가요.", dunno: "모르겠어요", placeBack: "← 레벨 테스트",
      placeWhat: (a, b) => `${a}~${b} 단어 뜻 고르기`, placeNotTested: "안 봄", locale: "ko-KR" },
    ja: { lesson: (lv, i, t) => `${lv} · 第${i}課${t ? ` ${t}` : ""}`, wrong: "わからない単語", saved: "マイ単語帳", again: "もう一度",
      score: (c, n) => (c === n ? "全問正解です！" : `${n}問中 ${c}問正解`), missed: (n) => `見直す単語 ${n}語 · わからない単語に集めました`,
      retry: (n) => `間違えた${n}語をもう一度`, nextLesson: "次の課 →", wordbook: "単語帳で見る", random: "テストだけ解く",
      next: "次の単語 ", result: "結果を見る ", emptyWrong: "わからない単語はまだありません。間違えた単語がここに集まります。", emptySaved: "マイ単語帳は空です。",
      count: (n) => (n ? `${n}問` : "続ける"), test: (lv) => `${lv} テスト`, newTest: "新しいテスト", backUnit: "課に戻る",
      nextStep: (s) => `次の段階：${s} →`, redo: "この方式を最初から", round: (n) => `${n}回目`,
      roundNeed: (need, n) => `${n}問中${need}問以上で合格です。まだ正解していない単語から出します。`, roundNext: (n) => `次のラウンド ${n}問 →`, perfect: "この課は完璧です！", studyNext: "次の課を覚える →",
      passed: (s) => `${s} 合格！`, pathTitle: "課で学ぶ", pathLead: "課ごとに単語を覚えて、3つのテストで完璧にしましょう。",
      pathResume: "続きから", pathStart: (lv) => `${lv} 第1課から始めましょう`, pathStudy: "単語を覚える →", pathList: "課の一覧 →",
      pathDone: "完璧", unitNow: "課で学習中", stepsLabel: "学習の順番",
      progressTitle: "レベル別の進み具合", progressRow: (p, n) => `${n}課中 ${p}課 完璧`, progressNext: (i) => `次は第${i}課`,
      testLead: "課の進み具合とは別に、レベル・方式・問題数を選んですぐ解けます。", testStart: "テストを始める →", home: "← 戻る",
      testName: "テストだけ解く", savedLink: (n) => `マイ単語帳 ${n}語を解く →`,
      tabsLabel: "学習の画面", tabHome: "進み具合", tabTest: "テスト", tabLevel: "レベルテスト", tabWords: "単語帳",
      wordsLead: "単語を探したり、レベルと課ごとにざっと見たりできます。覚える・テストはありません。", wordsLevel: "レベル", wordsUnit: "課", wordsAll: (n) => `すべて（${n}語）`,
      wordsUnitName: (i, t, n) => `第${i}課${t ? ` ${t}` : ""}（${n}語）`, wordsStudy: "この課を覚える →",
      wordsFind: "単語・読み・意味で探す", wordsHits: (n) => `全レベルで${n}語見つかりました`, wordsNone: (q) => `「${q}」に合う単語がありません`,
      wordsMore: (n) => `最初の${n}語だけ表示しています。もう少し詳しく入力してください。`, wordsWhere: (lv, i) => `${lv}・第${i}課`, wordsPrev: "前の課", wordsNext: "次の課",
      placeTitle: "レベルテスト", placeLead: (a, b) => `${a}から${b}まで、レベルごとに5語ずつ意味を選びます。今の単語レベルと、どの課から始めればよいかがわかります。`,
      placeNote: "最大25問 · わからない単語は「わからない」を選んでください", placeStart: "レベルテストを始める →", placeSkip: (a) => `スキップして${a}から始める`,
      placeLast: (d) => `前回の結果 · ${d}`, placeLevel: (lv) => `今の単語レベル：${lv}`, placeNone: (lv) => `${lv}の単語から少しずつ覚えましょう`,
      placeRec: (lv) => `${lv}の課から始めるのがおすすめです。`, placeTop: (lv) => `${lv}の単語までよく知っています。${lv}の課で仕上げましょう。`,
      placeGo: (lv, i) => `${lv} 第${i}課から始める →`, placeRetry: "もう一度受ける", placeToHome: "進み具合を見る",
      placeMiss: "大丈夫です。正解を見て次の単語へ進みましょう。", dunno: "わからない", placeBack: "← レベルテスト",
      placeWhat: (a, b) => `${a}〜${b}の単語の意味を選ぶ`, placeNotTested: "未受験", locale: "ja-JP" },
    en: { lesson: (lv, i, t) => `${lv} · Lesson ${i}${t ? `: ${t}` : ""}`, wrong: "Missed words", saved: "My words", again: "again",
      score: (c, n) => (c === n ? "All correct!" : `You got ${c} of ${n}`), missed: (n) => `${n} to review · added to Missed words`,
      retry: (n) => `Retry ${n} missed`, nextLesson: "Next lesson →", wordbook: "See in word list", random: "Just take a test",
      next: "Next word ", result: "See results ", emptyWrong: "No missed words yet. Words you get wrong are collected here.", emptySaved: "My words is empty.",
      count: (n) => (n ? `${n} questions` : "Endless"), test: (lv) => `${lv} test`, newTest: "New test", backUnit: "Back to the lesson",
      nextStep: (s) => `Next step: ${s} →`, redo: "Redo this step", round: (n) => `Round ${n}`,
      roundNeed: (need, n) => `Get ${need} of ${n} right to pass. Words you haven't got yet come first.`, roundNext: (n) => `Next round: ${n} words →`, perfect: "You've mastered this lesson!", studyNext: "Study the next lesson →",
      passed: (s) => `${s} passed!`, pathTitle: "Learn by lesson", pathLead: "Study each lesson's words, then master them with three kinds of test.",
      pathResume: "Pick up where you left off", pathStart: (lv) => `Start with ${lv} lesson 1`, pathStudy: "Study the words →", pathList: "All lessons →",
      pathDone: "Mastered", unitNow: "Lesson in progress", stepsLabel: "Steps",
      progressTitle: "Progress by level", progressRow: (p, n) => `${p} of ${n} lessons mastered`, progressNext: (i) => `Next: lesson ${i}`,
      testLead: "Pick a level, a mode and how many questions. Tests don't change your lesson progress.", testStart: "Start the test →", home: "← Test settings",
      testName: "Test", savedLink: (n) => `Practice ${n} saved words →`,
      tabsLabel: "Screens", tabHome: "Progress", tabTest: "Test", tabLevel: "Level test", tabWords: "Word list",
      wordsLead: "Search for a word, or browse by level and lesson. No studying or tests here.", wordsLevel: "Level", wordsUnit: "Lesson", wordsAll: (n) => `All (${n} words)`,
      wordsUnitName: (i, t, n) => `Lesson ${i}${t ? `: ${t}` : ""} (${n})`, wordsStudy: "Study this lesson →",
      wordsFind: "Search by word, reading or meaning", wordsHits: (n) => `${n} found across all levels`, wordsNone: (q) => `No words match “${q}”`,
      wordsMore: (n) => `Showing the first ${n}. Try a longer search.`, wordsWhere: (lv, i) => `${lv} · Lesson ${i}`, wordsPrev: "Previous lesson", wordsNext: "Next lesson",
      placeTitle: "Level test", placeLead: (a, b) => `Pick the meaning of 5 words from each level, ${a} to ${b}. You'll see your vocabulary level and which lessons to start with.`,
      placeNote: "Up to 25 questions · Choose \"I don't know\" for words you don't know", placeStart: "Start the level test →", placeSkip: (a) => `Skip and start at ${a}`,
      placeLast: (d) => `Last result · ${d}`, placeLevel: (lv) => `Your vocabulary level: ${lv}`, placeNone: (lv) => `Start with ${lv} words`,
      placeRec: (lv) => `Start with the ${lv} lessons.`, placeTop: (lv) => `You know words up to ${lv}. Use the ${lv} lessons to fill the gaps.`,
      placeGo: (lv, i) => `Start ${lv} lesson ${i} →`, placeRetry: "Take it again", placeToHome: "See progress",
      placeMiss: "That's fine. Check the answer and move on.", dunno: "I don't know", placeBack: "← Level test",
      placeWhat: (a, b) => `Meanings of ${a}–${b} words`, placeNotTested: "—", locale: "en-US" }
  };
  const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
  const MODES = ["pick", "meaning", "type"], COUNTS = [10, 20, 50, 0];
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, text = "") => { const n = document.createElement(tag); Object.assign(n, props); if (text) n.textContent = text; return n; };
  function shuffle(list) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  function create(cfg) {
    const T = TEXT[cfg.lang] || TEXT.en;
    const ST = cfg.steps ? cfg.steps.text : null;
    const modeName = (m) => (ST ? ST[m] : m);
    let session = null;
    let view = "home";   // home | words | quiz | level | unit | test (위 설명)
    const TABS = { home: "", words: "?tab=words", quiz: "?tab=quiz", level: "?tab=level" };
    const isTab = (v) => Object.prototype.hasOwnProperty.call(TABS, v);
    const urlTab = () => { const t = new URLSearchParams(location.search).get("tab"); return t && t !== "home" && isTab(t) ? t : ""; };
    // 레벨 테스트 결과 (이 기기에만): { known: "N4"|"", start: "N3", at, scores: { N5: [맞힌 수, 문제 수], ... } } 또는 건너뛰면 { skipped: true }
    const PLACE_N = 5;
    const placeKey = cfg.keys.placement || `${cfg.keys.prefs}_placement`;
    const readPlace = () => { try { const p = JSON.parse(localStorage.getItem(placeKey) || "null"); return p && typeof p === "object" ? p : null; } catch (e) { return null; } };
    const savePlace = (p) => { try { localStorage.setItem(placeKey, JSON.stringify(p)); } catch (e) {} };
    const passes = (c, n) => c >= Math.ceil(n * 0.8);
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
      const queue = s.ordered ? [...s.words] : shuffle(s.words);
      if (!queue.length) return false;
      session = { ...s, queue, index: -1, correct: 0, missed: [], place: {}, shown: 0 };
      view = s.unit ? "unit" : "test";
      if (s.mode) setMode(s.mode, false);
      showResult(false);
      paintChrome();
      cfg.onStart(session);
      next();
      return true;
    }
    // 단원 학습은 라운드로 낸다 (/shared/unitsteps.js): 10문제씩, 그 방식으로 아직 못 맞힌 단어부터. 주소에 방식이 없으면 첫 테스트(사지선다)
    function startLesson(level, i, m, roundNo) {
      const L = lessonOf(level, i);
      if (!L) return false;
      const unit = !!cfg.steps, md = MODES.includes(m) ? m : unit ? NDSteps.MODES[0] : "type", no = roundNo || 1;
      if (!unit) return start({ kind: "lesson", unit, mode: md, level, lesson: i, title: lessonTitle(level, i), words: L.words });
      cfg.steps.setLast(level, i);
      return start({ kind: "lesson", unit, round: no, mode: md, level, lesson: i, title: `${lessonTitle(level, i)} · ${modeName(md)} · ${T.round(no)}`, words: cfg.steps.round(md, L.words) });
    }
    function goLesson(level, i, m, roundNo) { history.replaceState(history.state, "", lessonHref(level, i, m)); return startLesson(level, i, m, roundNo); }
    // 따로 테스트: 그 급수에서 문제 수만큼 뽑는다. 문제 수가 "계속"(0)이면 false → 페이지가 끝없이 랜덤으로 낸다
    function startTest(level) {
      view = "test";
      if (LEVELS.includes(level) && prefs.level !== level) { prefs.level = level; savePrefs(); }
      if (new URLSearchParams(location.search).get("level") !== level || /lesson|mode/.test(location.search)) history.replaceState(history.state, "", `?level=${level}`);
      if (!prefs.count) { if (session) leave(); paintChrome(); return false; }
      const pool = cfg.words.filter((w) => w.level === level);
      return start({ kind: "test", level, mode, title: `${T.test(cfg.levelName(level))} · ${modeName(mode)}`, words: shuffle(pool).slice(0, prefs.count) });
    }
    // 레벨 테스트: 쉬운 급수부터 5개씩, 뜻 맞추기로
    function startPlacement() {
      const words = [];
      LEVELS.forEach((lv) => words.push(...shuffle(cfg.words.filter((w) => w.level === lv)).slice(0, PLACE_N)));
      note("");
      try { if (history.state && history.state.ndTest) history.replaceState({ ndTest: true }, "", "?tab=level"); else history.pushState({ ndTest: true }, "", "?tab=level"); } catch (e) {}
      const ok = start({ kind: "placement", mode: "meaning", ordered: true, title: T.placeTitle, words });
      window.scrollTo({ top: 0 });
      return ok;
    }
    // 처음 온 사람: 레벨 테스트를 보거나 건너뛴 적도, 연 단원도 없다
    const firstVisit = () => !readPlace() && !(cfg.steps && cfg.steps.last());
    // 주소로 시작. 시작했으면 true. ?mode=wrong 인데 비어 있으면 안내만 남기고 false
    function fromUrl() {
      const p = new URLSearchParams(location.search);
      const level = LEVELS.includes(p.get("level")) ? p.get("level") : "";
      const lesson = p.get("lesson") || "", kind = p.get("mode");
      if (level && /^\d{1,3}$/.test(lesson) && startLesson(level, Number(lesson), p.get("quiz"))) return true;
      if (kind === "wrong" && start({ kind: "wrong", mode, title: T.wrong, words: byKeys(readSet("wrong")) })) return true;
      if (kind === "saved" && start({ kind: "saved", mode, title: T.saved, words: byKeys(readSet("saved")) })) return true;
      if (kind === "wrong" || kind === "saved") {
        note(kind === "wrong" ? T.emptyWrong : T.emptySaved);
        history.replaceState(history.state, "", location.pathname + TABS.quiz); view = "quiz"; paintChrome(); return false;
      }
      if (urlLevel()) view = "test";
      else {
        view = urlTab() || (firstVisit() ? "level" : "home");
        if (view === "level" && !urlTab()) history.replaceState(history.state, "", location.pathname + TABS.level);
      }
      paintChrome();
      return false;
    }
    const urlLevel = () => { const lv = new URLSearchParams(location.search).get("level"); return LEVELS.includes(lv) ? lv : ""; };
    function leave() {
      session = null; setMode(prefs.mode, false); showResult(false); nextLabel(T.next); paintChrome();
    }
    // 탭 화면으로 (학습 진도·따로 테스트·레벨 테스트): 퀴즈 카드를 숨긴다
    function showTab(tab) {
      if (!isTab(tab)) tab = "home";
      session = null; view = tab;
      setMode(prefs.mode, false); showResult(false); nextLabel(T.next); pickLevel(prefs.level);
      const url = location.pathname + TABS[tab];
      if (location.pathname + location.search !== url) history.replaceState(null, "", url);
      paintChrome();
      window.scrollTo({ top: 0 });
    }
    function home() { showTab("home"); }
    // 테스트 줄의 돌아가기: 레벨 테스트면 레벨 테스트 화면, 나머지는 따로 테스트 화면
    function goHome() {
      const back = session && session.kind === "placement" ? "level" : "quiz";
      if (history.state && history.state.ndTest) history.back(); else showTab(back);
    }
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
      if (session.index >= session.queue.length) { session.shown = session.queue.length; showResult(true); return null; }
      // 레벨 테스트: 한 급수를 다 풀었는데 많이 틀렸으면 더 어려운 급수는 보지 않는다
      if (session.kind === "placement" && session.index > 0) {
        const prev = session.queue[session.index - 1].level;
        if (session.queue[session.index].level !== prev) {
          const n = session.queue.filter((w) => w.level === prev).length;
          if ((session.place[prev] || 0) <= Math.floor(n * 0.4)) { session.shown = session.index; showResult(true); return null; }
        }
      }
      const word = session.queue[session.index];
      $("level-badge").textContent = session.title;
      $("word-count").textContent = `${session.index + 1} / ${session.queue.length}`;
      nextLabel(session.index + 1 === session.queue.length ? T.result : T.next);
      cfg.show(word);
      return word;
    }
    // 답 확인 결과: 틀리면 모르는 단어에 넣고, 맞히면 뺀다 (따로 테스트에서도). 단원 학습이면 그 방식의 통과 기록도 남긴다
    function record(word, correct) {
      if (session && session.kind === "placement") {
        if (correct) { session.correct += 1; session.place[word.level] = (session.place[word.level] || 0) + 1; }
        else if (!session.missed.includes(word)) session.missed.push(word);
        return;
      }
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
          if (w !== word) placeMiss();
        });
        return b;
      }));
      // 레벨 테스트: 찍지 않도록 "모르겠어요" 보기 (숫자 5)
      if (session && session.kind === "placement") {
        const d = el("button", { type: "button", className: "choice choice-dunno" });
        const n = el("span", { className: "choice-no" }, String(box.children.length + 1)); n.setAttribute("aria-hidden", "true");
        d.append(n, document.createTextNode(T.dunno));
        d.addEventListener("click", () => {
          if (box.dataset.done) return;
          box.dataset.done = "1";
          box.querySelectorAll(".choice").forEach((x) => { x.disabled = true; if (x.dataset.right) x.classList.add("is-right"); });
          onPick(false); placeMiss();
        });
        box.append(d);
      }
      delete box.dataset.done;
      box.hidden = false;
    }
    function placeMiss() { if (session && session.kind === "placement") { const f = $("feedback"); if (f) f.textContent = T.placeMiss; } }
    // 보기는 숫자 1~4로도 고른다 (입력칸에 쓰는 중이면 무시)
    document.addEventListener("keydown", (event) => {
      const box = $("choices");
      if (!box || box.hidden || box.dataset.done || event.altKey || event.ctrlKey || event.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
      const b = box.querySelectorAll(".choice")[Number(event.key) - 1];
      if (b) { event.preventDefault(); b.click(); }
    });

    /* ---------- 화면 틀: 단원 학습 중이면 단계 줄, 아니면 단원 학습 안내 + 따로 테스트 설정 ---------- */
    // 외우기 → 사지선다 → 뜻 맞추기 → 입력 단계 칩. 외우기는 단어장으로, 테스트는 그 방식으로 바로 시작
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
      const path = $("path-card"), tc = $("test-controls"), card = $("quiz-card"), anchor = path || tc;
      if (anchor && !$("home-tabs")) {
        const nav = el("nav", { id: "home-tabs", className: "home-tabs" });
        nav.setAttribute("aria-label", T.tabsLabel);
        [["home", T.tabHome], ["words", T.tabWords], ["quiz", T.tabTest], ["level", T.tabLevel]].forEach(([tab, text]) => {
          const a = el("a", { className: "home-tab", href: location.pathname + TABS[tab] }, text);
          a.dataset.tab = tab;
          a.addEventListener("click", (e) => { e.preventDefault(); note(""); showTab(tab); });
          nav.append(a);
        });
        anchor.before(nav);
      }
      if (anchor && !$("words-card")) {
        const wc = el("section", { id: "words-card", className: "path-card words-card" });
        wc.setAttribute("aria-label", T.tabWords); wc.hidden = true;
        anchor.before(wc);
      }
      if (anchor && !$("place-card")) {
        const pc = el("section", { id: "place-card", className: "path-card place-card" });
        pc.setAttribute("aria-label", T.placeTitle); pc.hidden = true;
        anchor.before(pc);
      }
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
    window.addEventListener("popstate", () => {
      const p = new URLSearchParams(location.search);
      if (p.has("level") || p.has("lesson") || p.has("mode")) return;
      const tab = urlTab() || "home";
      if (session || view !== tab) showTab(tab);
    });
    function paintChrome() {
      const unit = !!(session && session.unit);
      if (unit) view = "unit"; else if (session) view = "test";
      const atTab = isTab(view), atHome = view === "home";
      if (shell) shell.dataset.view = view;
      const bar = $("unit-bar"), tc = $("test-controls"), path = $("path-card"), prog = $("level-progress"), tb = $("test-bar"), card = $("quiz-card");
      const tabs = $("home-tabs"), pc = $("place-card"), wc = $("words-card");
      document.querySelectorAll(".app-shell > .hero").forEach((h) => { h.hidden = !atTab; });
      if (tabs) {
        tabs.hidden = !atTab;
        tabs.querySelectorAll("[data-tab]").forEach((a) => { const on = a.dataset.tab === view; a.classList.toggle("is-on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
      }
      if (tc) tc.hidden = view !== "quiz";
      if (card) card.hidden = atTab;
      if (pc) { pc.hidden = view !== "level"; if (!pc.hidden) paintPlace(); }
      if (wc) { wc.hidden = view !== "words"; if (!wc.hidden) paintWords(); }
      if (path) { path.hidden = !atHome || !cfg.steps; if (!path.hidden) paintPath(); }
      if (prog) { prog.hidden = !atHome || !cfg.steps; if (!prog.hidden) paintProgress(); }
      if (atTab) updateLink();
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
      if (session && session.kind === "placement") {
        const back = el("button", { type: "button", className: "unit-bar-back test-bar-home" }, T.placeBack);
        back.addEventListener("click", goHome);
        const top = el("div", { className: "unit-bar-top" });
        top.append(el("span", { className: "unit-bar-label" }, T.placeTitle), back);
        tb.replaceChildren(top, el("strong", { className: "unit-bar-title" }, T.placeWhat(cfg.levelName(LEVELS[0]), cfg.levelName(LEVELS[LEVELS.length - 1]))));
        return;
      }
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
          const m = cfg.steps.summary(L.all || L.words);
          if (m.perfect) perfect += 1; else if (!nextNo) nextNo = idx + 1;
          part += m.ratio;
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
    /* ---------- 단어장 탭: 급수·단원을 골라 단어만 훑어본다 (외우기 체크·테스트 없음, 진도에 넣지 않음) ----------
       위: 검색칸 (모든 급수에서 단어·읽기·뜻으로 찾는다). 검색어가 있으면 결과만, 없으면
       급수 버튼 → 단원 줄(‹ 지금 단원 ›, 누르면 단원 목록이 펼쳐진다) → 그 단원 단어 목록.
       고른 급수·단원은 이 기기에만 기억 ({ level, lesson }, lesson 0 = 그 급수 전체). 처음엔 마지막으로 연 단원.
       단어 수·단원은 늘 cfg.lessons() 에서 읽는다 (단어 데이터가 바뀌어도 그대로 맞는다) */
    const wordsKey = `${cfg.keys.prefs}_words`;
    const WORDS_MAX = 100;
    const ws = { query: "", open: false, index: null };
    function wordsPlace() {
      let w = null;
      try { w = JSON.parse(localStorage.getItem(wordsKey) || "null"); } catch (e) {}
      if (!w || !LEVELS.includes(w.level)) { const last = cfg.steps && cfg.steps.last(); w = last ? { level: last.level, lesson: last.lesson } : { level: prefs.level, lesson: 1 }; }
      const ls = cfg.lessons(w.level) || [];
      if (!(w.lesson >= 0 && w.lesson <= ls.length)) w.lesson = ls.length ? 1 : 0;
      return w;
    }
    const saveWords = (w) => { try { localStorage.setItem(wordsKey, JSON.stringify({ level: w.level, lesson: w.lesson })); } catch (e) {} };
    // 검색용 글자 맞추기: 전각·반각, 대소문자, 가타카나 → 히라가나, 띄어쓰기·물결·점 무시
    const fold = (t) => String(t || "").normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/[\s~～・·.,、;；()（）\-]/g, "");
    function wordIndex() {
      if (ws.index) return ws.index;
      const list = [];
      LEVELS.forEach((level) => (cfg.lessons(level) || []).forEach((L, idx) => (L.all || L.words).forEach((w) => {
        const mm = cfg.missed(w);
        const keys = [w.word, w.reading, mm.head].map(fold).filter(Boolean);
        const meaning = [w.korean, w.english, mm.sub].filter(Boolean).join("; ");
        const means = meaning.split(/[,;、，/]/).map((t) => fold(t.replace(/^\s*(to|a|an|the)\s+/i, ""))).filter(Boolean);
        const text = fold([w.word, w.reading, meaning, mm.head].join("|"));
        list.push({ w, mm, level, lesson: idx + 1, keys, means, raw: meaning.toLowerCase(), text });
      })));
      return (ws.index = list);
    }
    function searchWords(q) {
      const f = fold(q);
      if (!f) return [];
      // 0 단어·읽기 그대로 → 1 뜻 하나와 똑같음 → 2 단어·읽기로 시작 → 3 뜻 속 낱말로 시작 → 4 어딘가에 들어 있음
      const raw = String(q).trim().toLowerCase();
      const edge = /^[a-z]/.test(raw) ? new RegExp("(^|[^a-z])" + raw.replace(/[^a-z0-9 ]/g, "")) : null;
      const rank = (x) => (x.keys.includes(f) ? 0 : x.means.includes(f) ? 1 : x.keys.some((k) => k.startsWith(f)) ? 2 : edge && edge.test(x.raw) ? 3 : 4);
      return wordIndex().filter((x) => x.text.includes(f)).map((x) => [rank(x), x]).sort((a, b) => a[0] - b[0]).map((a) => a[1]);
    }
    const wordRow = (mm, tag) => {
      const li = el("li");
      li.append(el("strong", { lang: mm.headLang || "" }, mm.head), el("span", {}, mm.sub || ""));
      if (tag) li.append(tag);
      return li;
    };
    function paintWords() {
      const box = $("words-card");
      if (!box.dataset.ready) {
        box.dataset.ready = "1";
        const head = el("div", { className: "path-head" });
        head.append(el("h2", {}, T.tabWords));
        const form = el("form", { className: "words-search", role: "search" });
        const input = el("input", { type: "search", id: "words-q", className: "words-q", placeholder: T.wordsFind, autocomplete: "off", enterKeyHint: "search" });
        input.setAttribute("aria-label", T.wordsFind);
        input.setAttribute("autocapitalize", "off"); input.setAttribute("spellcheck", "false");
        let timer = 0;
        input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { ws.query = input.value; paintWordsBody(); }, 120); });
        form.addEventListener("submit", (e) => { e.preventDefault(); ws.query = input.value; paintWordsBody(); input.blur(); });
        form.append(input);
        box.replaceChildren(head, el("p", { className: "path-lead" }, T.wordsLead), form, el("div", { id: "words-body" }));
      }
      paintWordsBody();
    }
    function paintWordsBody() {
      const body = $("words-body");
      if (!body) return;
      // 검색 결과
      if (fold(ws.query)) {
        const hits = searchWords(ws.query);
        const parts = [el("p", { className: "words-count", role: "status" }, hits.length ? T.wordsHits(hits.length) : T.wordsNone(ws.query.trim()))];
        if (hits.length) {
          const list = el("ol", { className: "missed-list words-list" });
          hits.slice(0, WORDS_MAX).forEach((x) => {
            const tag = el("button", { type: "button", className: "words-tag" }, T.wordsWhere(cfg.levelName(x.level), x.lesson));
            tag.addEventListener("click", () => {
              const w = { level: x.level, lesson: x.lesson }; saveWords(w);
              ws.query = ""; ws.open = false; const q = $("words-q"); if (q) q.value = "";
              paintWordsBody(); $("words-card").scrollIntoView({ block: "start" });
            });
            list.append(wordRow(x.mm, tag));
          });
          parts.push(list);
          if (hits.length > WORDS_MAX) parts.push(el("p", { className: "words-count" }, T.wordsMore(WORDS_MAX)));
        }
        body.replaceChildren(...parts);
        return;
      }
      const w = wordsPlace(), ls = cfg.lessons(w.level) || [];
      const go = (next, keepOpen) => { saveWords(next); ws.open = !!keepOpen; paintWordsBody(); };
      // 급수
      const levels = el("div", { className: "words-levels" });
      levels.setAttribute("role", "group"); levels.setAttribute("aria-label", T.wordsLevel);
      LEVELS.forEach((lv) => {
        if (!(cfg.lessons(lv) || []).length) return;
        const b = el("button", { type: "button", className: "level-btn" + (lv === w.level ? " active" : "") }, cfg.levelName(lv));
        b.setAttribute("aria-pressed", String(lv === w.level));
        b.addEventListener("click", () => { if (lv !== w.level) go({ level: lv, lesson: 1 }, true); });
        levels.append(b);
      });
      // 단원 줄: ‹ 지금 단원 ›
      const all = ls.reduce((list, L) => list.concat(L.all || L.words), []);
      const name = (i) => (i ? T.wordsUnitName(i, ls[i - 1].title, (ls[i - 1].all || ls[i - 1].words).length) : T.wordsAll(all.length));
      const nav = el("div", { className: "words-nav" });
      const prev = el("button", { type: "button", className: "words-step" }, "‹");
      prev.setAttribute("aria-label", T.wordsPrev); prev.disabled = w.lesson <= 1;
      prev.addEventListener("click", () => go({ level: w.level, lesson: w.lesson - 1 }));
      const cur = el("button", { type: "button", className: "words-current", id: "words-current" });
      cur.append(el("span", {}, name(w.lesson)), el("small", { className: "words-caret" }, ws.open ? "▲" : "▼"));
      cur.setAttribute("aria-expanded", String(ws.open)); cur.setAttribute("aria-controls", "words-units");
      cur.addEventListener("click", () => { ws.open = !ws.open; paintWordsBody(); });
      const nextB = el("button", { type: "button", className: "words-step" }, "›");
      nextB.setAttribute("aria-label", T.wordsNext); nextB.disabled = !w.lesson || w.lesson >= ls.length;
      nextB.addEventListener("click", () => go({ level: w.level, lesson: w.lesson + 1 }));
      nav.append(prev, cur, nextB);
      const parts = [levels, nav];
      // 단원 목록 (펼쳤을 때): 번호와 제목을 한눈에, 누르면 그 단원
      if (ws.open) {
        const units = el("ol", { className: "words-units", id: "words-units" });
        ls.forEach((L, idx) => {
          const b = el("button", { type: "button", className: "words-unit-btn" + (idx + 1 === w.lesson ? " is-on" : "") });
          b.append(el("b", {}, String(idx + 1)), el("span", {}, L.title || T.wordsUnitName(idx + 1, "", (L.all || L.words).length)), el("small", {}, String((L.all || L.words).length)));
          if (idx + 1 === w.lesson) b.setAttribute("aria-current", "true");
          b.addEventListener("click", () => go({ level: w.level, lesson: idx + 1 }));
          const li = el("li"); li.append(b); units.append(li);
        });
        const allB = el("button", { type: "button", className: "words-unit-btn words-unit-all" + (!w.lesson ? " is-on" : "") }, T.wordsAll(all.length));
        allB.addEventListener("click", () => go({ level: w.level, lesson: 0 }));
        const li = el("li"); li.append(allB); units.append(li);
        parts.push(units);
      }
      const words = w.lesson ? (ls[w.lesson - 1] ? ls[w.lesson - 1].all || ls[w.lesson - 1].words : []) : all;
      const list = el("ol", { className: "missed-list words-list" });
      words.forEach((x) => list.append(wordRow(cfg.missed(x))));
      parts.push(list);
      if (w.lesson && cfg.steps) parts.push(el("a", { className: "path-go words-study", href: studyHref(w.level, w.lesson) }, T.wordsStudy));
      body.replaceChildren(...parts);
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
        // 레벨 테스트를 봤으면 추천 급수부터
        const r = readPlace(), lv = r && LEVELS.includes(r.start) && lessonOf(r.start, 1) ? r.start : "N5";
        body.push(el("p", { className: "path-lead" }, r && r.scores ? (r.known === r.start ? T.placeTop(cfg.levelName(lv)) : T.placeRec(cfg.levelName(lv))) : T.pathLead));
        row.append(el("strong", { className: "path-title" }, T.pathStart(cfg.levelName(lv))));
        if (lessonOf(lv, 1)) row.append(el("a", { className: "path-go", href: studyHref(lv, 1) }, T.pathStudy));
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

    /* ---------- 레벨 테스트 결과 ---------- */
    function placeResult(s) {
      const shown = s.queue.slice(0, s.shown || s.queue.length), scores = {};
      let known = "", streak = true;
      LEVELS.forEach((lv) => {
        const n = shown.filter((w) => w.level === lv).length;
        if (!n) { streak = false; return; }
        const c = s.place[lv] || 0;
        scores[lv] = [c, n];
        if (streak && passes(c, n)) known = lv; else streak = false;
      });
      const i = LEVELS.indexOf(known);
      let startLv = known ? LEVELS[Math.min(i + 1, LEVELS.length - 1)] : "N5";
      if (!lessonOf(startLv, 1)) startLv = known || "N5";
      return { known, start: startLv, at: Date.now(), scores };
    }
    // 그 급수에서 아직 완벽하지 않은 첫 단원
    function firstOpen(level) {
      const ls = cfg.lessons(level) || [];
      if (!cfg.steps) return 1;
      const k = ls.findIndex((L) => !cfg.steps.summary(L.all || L.words).perfect);
      return k < 0 ? 1 : k + 1;
    }
    function placeSummary(r) {
      const out = [el("h2", { className: "place-level" }, r.known ? T.placeLevel(cfg.levelName(r.known)) : T.placeNone(cfg.levelName(r.start)))];
      if (r.known) out.push(el("p", { className: "place-rec" }, r.known === r.start ? T.placeTop(cfg.levelName(r.known)) : T.placeRec(cfg.levelName(r.start))));
      const rows = el("ol", { className: "place-rows" });
      LEVELS.forEach((lv) => {
        const sc = r.scores && r.scores[lv];
        const li = el("li", { className: sc ? (passes(sc[0], sc[1]) ? "is-pass" : "is-miss") : "is-skip" });
        li.append(el("strong", {}, cfg.levelName(lv)), el("span", {}, sc ? `${sc[0]} / ${sc[1]}` : T.placeNotTested));
        rows.append(li);
      });
      out.push(rows);
      return out;
    }
    const fmtDate = (at) => { try { return new Date(at).toLocaleDateString(T.locale, { month: "long", day: "numeric" }); } catch (e) { return ""; } };
    // 레벨 테스트 화면: 처음이면 안내(+건너뛰기), 봤으면 지난 결과와 다시 보기
    function paintPlace() {
      const box = $("place-card"), r = readPlace();
      const lo = cfg.levelName(LEVELS[0]), hi = cfg.levelName(LEVELS[LEVELS.length - 1]);
      const head = el("div", { className: "path-head" });
      head.append(el("h2", {}, T.placeTitle));
      const body = [head], row = el("div", { className: "place-actions" });
      if (r && r.scores) {
        const lesson = firstOpen(r.start);
        body.push(el("p", { className: "path-lead" }, T.placeLast(fmtDate(r.at))), ...placeSummary(r));
        const again = el("button", { type: "button", className: "result-button" }, T.placeRetry);
        again.addEventListener("click", startPlacement);
        row.append(el("a", { className: "path-go", href: studyHref(r.start, lesson) }, T.placeGo(cfg.levelName(r.start), lesson)), again);
      } else {
        body.push(el("p", { className: "path-lead" }, T.placeLead(lo, hi)), el("p", { className: "place-note" }, T.placeNote));
        const go = el("button", { type: "button", className: "path-go place-start" }, T.placeStart);
        go.addEventListener("click", startPlacement);
        row.append(go);
        if (!r) {
          const skip = el("button", { type: "button", className: "result-button place-skip" }, T.placeSkip(lo));
          skip.addEventListener("click", () => { savePlace({ skipped: true, at: Date.now() }); showTab("home"); });
          row.append(skip);
        }
      }
      body.push(row);
      box.replaceChildren(...body);
    }

    function showResult(show) {
      const card = $("quiz-card"), box = $("session-result");
      card.classList.toggle("is-done", show); box.hidden = !show;
      if (!show) { box.replaceChildren(); return; }
      const s = session, total = s.queue.length;
      if (s.kind === "placement") {
        const r = placeResult(s), lesson = firstOpen(r.start);
        savePlace(r); prefs.level = r.start; savePrefs(); pickLevel(r.start);
        box.replaceChildren(el("p", { className: "reveal-label" }, T.placeTitle), ...placeSummary(r));
        const actions = el("div", { className: "result-actions" });
        const go = el("a", { className: "next-button", href: studyHref(r.start, lesson) }, T.placeGo(cfg.levelName(r.start), lesson));
        const again = el("button", { type: "button", className: "result-button" }, T.placeRetry);
        again.addEventListener("click", startPlacement);
        const toHome = el("button", { type: "button", className: "result-button" }, T.placeToHome);
        toHome.addEventListener("click", () => showTab("home"));
        actions.append(go, again, toHome); box.append(actions); go.focus();
        return;
      }
      box.replaceChildren(el("p", { className: "reveal-label" }, s.title), el("h2", {}, T.score(s.correct, total)));
      let m = null, ok = false;
      if (s.unit) {
        // 단원 학습: 라운드 기준을 넘었으면 그 단계 통과. 단계 줄을 새 기록으로 다시 그리고, 결과에 맞게 다음 라운드·다음 단계로 이끈다
        const need = cfg.steps.need(total);
        ok = s.correct >= need;
        if (ok) cfg.steps.passRound(s.mode, unitWords(s.level, s.lesson));
        paintChrome();
        const chips = stepChips(s.level, s.lesson, s.mode);
        m = chips.summary;
        if (m.perfect) {
          const p = el("p", { className: "unit-perfect" }, T.perfect);
          const stamp = el("span", { className: "done-badge" }, "済"); stamp.setAttribute("aria-hidden", "true");
          p.append(stamp); box.append(p);
        } else if (ok) box.append(el("p", { className: "unit-passed" }, T.passed(ST[s.mode])));
        else box.append(el("p", { className: "unit-round" }, T.roundNeed(need, total)));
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
      // 틀린 것만 다시 풀기는 따로 테스트·모아서 풀기에서만. 단원 학습은 다음 라운드가 못 맞힌 단어부터 다시 낸다
      if (s.missed.length && !s.unit) first = button(T.retry(s.missed.length), true, () => start({ ...s, title: `${s.title} · ${T.again}`, words: s.missed }));
      if (s.unit) {
        if (!ok) {
          const n = cfg.steps.round(s.mode, unitWords(s.level, s.lesson)).length;
          const b = button(T.roundNext(n), true, () => { goLesson(s.level, s.lesson, s.mode, s.round + 1); window.scrollTo({ top: 0 }); }); first = b;
        } else if (m.perfect) {
          if (lessonOf(s.level, s.lesson + 1)) { const a = link(T.studyNext, true, studyHref(s.level, s.lesson + 1)); first = a; }
        } else if (m.next && m.next !== "study" && m.next !== s.mode) {
          const b = button(T.nextStep(ST[m.next]), true, () => { goLesson(s.level, s.lesson, m.next); window.scrollTo({ top: 0 }); }); first = b;
        } else {
          const b = button(T.redo, true, () => goLesson(s.level, s.lesson, s.mode)); first = b;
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
      get count() { return prefs.count; }, get atHome() { return isTab(view); }, get level() { return prefs.level; }, get view() { return view; },
      fromUrl, urlLevel, next, record, skip, leave, home, showTab, startPlacement, pickLevel, updateLink, startTest, choices, controls, paintChrome
    };
  }

  window.NDQuizSession = { create };
})();
