/* 단원 학습 단계 (단어 한 장·単語一枚·Wordcard 공통). 단어장(/shared/wordlist.js)과 퀴즈(/shared/quizsession.js)가 함께 쓴다.
   한 단원은 네 단계로 익힌다 (이 순서대로):
     study   외우기      플래시카드로 넘기며 "알아요"면 외웠어요로 저장 (checked 저장 키, 단어장 탭의 체크와 같다)
     pick    사지선다    뜻을 보고 배우는 말 4개 중 고르기
     meaning 뜻 맞추기   배우는 말을 보고 뜻 4개 중 고르기
     type    입력        뜻을 보고 배우는 말로 직접 쓰기
   테스트는 라운드로 낸다: 한 라운드 ROUND(10)문제, 그 방식으로 아직 못 맞힌 단어부터. 단원의 모든 단어를 그 방식으로
   한 번씩 맞혀야 그 단계 통과다 (12월 13일부터. 단원은 대부분 13~25단어라 10문제 한 라운드로는 다 나오지 않는다).
   못 맞힌 단어가 남아 있으면 다음 라운드가 그 단어부터 낸다. PASS(9/10)는 이제 라운드 점수 안내에만 쓴다.
   기록 (steps 저장 키, 동기화된다):
     단어마다 "그 방식으로 마지막에 맞혔는지"   "t:"·"p:"·"m:" + 단어 키
     (예전 기록) 단원마다 "그 방식 라운드를 통과했는지"  "r:" + "t:"·"p:"·"m:" + 단원 키. 12월 13일 전에 남은 것은 그대로 통과로 친다
   세 테스트를 다 통과하면 그 단원은 완벽(済). 세 방식을 다 맞힌 단어는 "외웠어요"도 자동으로 체크한다.
   테스트 기록은 단원 학습에서 푼 것만 쌓는다(따로 푸는 테스트는 단원 진도를 바꾸지 않는다).
   오늘 복습 (간격 반복, review 저장 키 = steps 키의 unit_steps 를 review 로 바꾼 것, 동기화된다):
     "외웠어요"인 단어마다 "단계|다음 복습 날|단어 키". 맞히면 다음 간격(1·3·7·14·30·60일)으로, 틀리면 1단계로 내일 다시.
     외웠어요가 된 단어는 내일부터 나온다. 기록이 없던 예전 외운 단어는 2주에 나눠 넣는다. 외웠어요를 끄면 빠진다.
     날은 이 기기 시각의 날짜 번호(1970-01-01부터 센 날). 앱 알림(android/tango Reminder)도 같은 번호로 센다.

   const S = NDSteps.create({ lang, target, keys: { steps, checked, last }, store: { read(key) → Set, save(key, Set) }, wordKey, quizzable?(word) });
   S.record(mode, word, correct)      S.learn(word, known) → 외우기 카드의 알아요(켬)·아직이에요(끔)   S.isLearned(word)
   S.round(mode, words) → 이번 라운드 단어(최대 ROUND개)     S.need(n) → n문제 라운드의 통과 기준     S.passRound(mode, words)
   S.summary(words) → { total, learned, passed: {pick,meaning,type}, done: {study,pick,meaning,type}, count, perfect, next, ratio }
   S.reviewDue(words) → 오늘 복습할 단어(오래 밀린 것부터)   S.reviewCount(words) → { due, total }   S.reviewAnswer(word, correct)
   S.reviewDays(words) → { 날 번호: 단어 수 } (앱 알림용)   NDSteps.today() → 오늘 날 번호
   S.last() → { level, lesson } | null    S.setLast(level, lesson)
   NDSteps.text(lang, target) → 단계 이름·설명 */
/* 단어 한 장 안드로이드 앱의 플러스 구독 (window.NDPlus). 앱이 window.JDAndroid.plus 를 열 때만 무언가를 잠근다.
   사이트·다른 앱(JDAndroid.plus 가 없으면)에서는 아무것도 잠그지 않고 설정도 기본값 그대로다.
   - N3~N1 단원 학습(외우기·단원 테스트)은 플러스.  NDPlus.locked(level) → 잠겼는지
   - 오늘 복습은 하루 FREE_REVIEW(20)개까지 무료. 푼(또는 넘긴) 수를 이 기기에 날마다 센다(nd_review_free = "날|개수")
     NDPlus.reviewBatch(기본) → 이번에 풀 수 있는 수(0이면 잠김)   NDPlus.usedReview() → 한 개 셈
   - 복습 설정(플러스만, nd_review_prefs): 한 번에 풀 수(batch 10·20·30·50)와 간격(pace normal·short·long)
   - 잠긴 것을 누르면 NDPlus.ask(이유) → "nd:plus" 이벤트. 앱 스크립트(tango.js)가 구독 창을 띄운다.
     tango.js 가 아직 안 돌았으면 NDPlus.pending 에 남겨 두었다가 띄운다 */
(function () {
  const LEVELS = ["N3", "N2", "N1"], FREE_REVIEW = 20, COUNT_KEY = "nd_review_free", PREFS_KEY = "nd_review_prefs";
  const PACES = { normal: [1, 3, 7, 14, 30, 60], short: [1, 2, 4, 7, 14, 30], long: [2, 5, 10, 21, 45, 90] };
  const BATCHES = [10, 20, 30, 50];
  const day = () => { const t = Date.now(); return Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000); };
  const app = () => !!(window.JDAndroid && typeof window.JDAndroid.plus === "function");
  const on = () => { try { return app() && !!window.JDAndroid.plus(); } catch (e) { return false; } };
  const free = () => app() && !on();
  function used() {
    try { const m = /^(\d+)\|(\d+)$/.exec(localStorage.getItem(COUNT_KEY) || ""); return m && Number(m[1]) === day() ? Number(m[2]) : 0; } catch (e) { return 0; }
  }
  function prefs() {
    const d = { batch: 20, pace: "normal" };
    if (!on()) return d;
    try {
      const p = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
      return { batch: BATCHES.includes(p.batch) ? p.batch : d.batch, pace: PACES[p.pace] ? p.pace : d.pace };
    } catch (e) { return d; }
  }
  window.NDPlus = {
    LEVELS, FREE_REVIEW, PACES, BATCHES, app, on, free, prefs,
    setPrefs(p) { try { localStorage.setItem(PREFS_KEY, JSON.stringify(Object.assign(prefs(), p || {}))); } catch (e) {} },
    locked: (level) => free() && LEVELS.includes(level),
    reviewLeft: () => (free() ? Math.max(0, FREE_REVIEW - used()) : Infinity),
    reviewBatch(base) { const n = on() ? prefs().batch : base; return free() ? Math.min(n, Math.max(0, FREE_REVIEW - used())) : n; },
    usedReview() { if (!free()) return; try { localStorage.setItem(COUNT_KEY, `${day()}|${used() + 1}`); } catch (e) {} },
    intervals: (base) => (on() ? PACES[prefs().pace] : base),
    pending: "",
    ask(reason) {
      window.NDPlus.pending = reason || "plus";
      try { window.dispatchEvent(new CustomEvent("nd:plus", { detail: { reason: reason || "plus" } })); } catch (e) {}
    }
  };
})();
(function () {
  const MODES = ["pick", "meaning", "type"];
  const ROUND = 10, PASS = 9;   // 라운드 문제 수와 통과 기준 (10문제 중 9개). 기준을 바꾸려면 PASS만 고치면 된다
  const STEPS = ["study", ...MODES];
  const PREFIX = { type: "t:", pick: "p:", meaning: "m:" };
  const INTERVALS = [1, 3, 7, 14, 30, 60];   // 오늘 복습 간격(일). 단계 0부터 (앱 플러스의 복습 설정이면 NDPlus.intervals 가 바꾼다)
  const gap = (stage) => window.NDPlus.intervals(INTERVALS)[stage];
  const SPREAD = 14;                         // 예전에 외운 단어를 처음 복습에 넣을 때 나누는 날 수
  const today = () => { const t = Date.now(); return Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000); };

  const TEXT = {
    ko: {
      ja: { study: "외우기", type: "일본어 입력", pick: "사지선다", meaning: "뜻 맞추기",
        studyDesc: "카드를 넘기며 알아요·아직이에요로 나누기", typeDesc: "뜻을 보고 일본어로 쓰기", pickDesc: "뜻을 보고 일본어 고르기", meaningDesc: "일본어를 보고 뜻 고르기" }
    },
    ja: {
      ko: { study: "覚える", type: "韓国語入力", pick: "四択", meaning: "意味当て",
        studyDesc: "カードをめくって覚えた・まだに分ける", typeDesc: "日本語を見てハングルで書く", pickDesc: "日本語を見て韓国語を選ぶ", meaningDesc: "韓国語を見て意味を選ぶ" }
    },
    en: {
      ja: { study: "Study", type: "Type Japanese", pick: "Multiple choice", meaning: "Match the meaning",
        studyDesc: "Flip through cards: know it or still learning", typeDesc: "See the meaning, type the Japanese", pickDesc: "See the meaning, pick the Japanese", meaningDesc: "See the Japanese, pick the meaning" },
      ko: { study: "Study", type: "Type Korean", pick: "Multiple choice", meaning: "Match the meaning",
        studyDesc: "Flip through cards: know it or still learning", typeDesc: "See the meaning, type the Korean", pickDesc: "See the meaning, pick the Korean", meaningDesc: "See the Korean, pick the meaning" }
    }
  };
  const text = (lang, target) => (TEXT[lang] && (TEXT[lang][target] || Object.values(TEXT[lang])[0])) || TEXT.en.ja;

  const need = (n) => Math.max(1, Math.min(n, Math.round((n * PASS) / ROUND)));
  function shuffle(list) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  // 단원 키: 그 단원 퀴즈 단어 키를 정렬해 만든 짧은 해시 (단어장·퀴즈가 같은 단원이면 같은 키)
  function hash(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

  function create(cfg) {
    const quizzable = cfg.quizzable || (() => true);
    // 같은 작업(한 번 그리기) 안에서는 저장된 목록을 한 번만 읽는다. 학습 진도 탭은 단원 473개마다 summary 를 불러
    // 매번 큰 목록을 JSON 으로 다시 읽으면 기록이 쌓일수록 느려졌다 (2만 4천 개에서 2.8초). 다음 작업에서는 다시 읽는다
    const memo = new Map();let memoClear = false;
    const store = {
      read(key) {
        if (!memo.has(key)) {
          memo.set(key, cfg.store.read(key));
          if (!memoClear) { memoClear = true; Promise.resolve().then(() => { memo.clear(); memoClear = false; }); }
        }
        return memo.get(key);
      },
      save(key, set) { memo.delete(key); cfg.store.save(key, set); },
    };
    const read = (k) => store.read(cfg.keys[k]);
    const unitKey = (quiz) => hash(quiz.map(cfg.wordKey).sort().join("\n"));
    const roundMark = (mode, quiz) => "r:" + PREFIX[mode] + unitKey(quiz);
    function record(mode, word, correct) {
      if (!PREFIX[mode] || !quizzable(word)) return;
      const key = cfg.wordKey(word), s = read("steps"), item = PREFIX[mode] + key;
      if (correct === s.has(item)) return;
      if (correct) s.add(item); else s.delete(item);
      store.save(cfg.keys.steps, s);
      // 세 방식을 모두 맞힌 단어는 단어장의 "외웠어요"도 켠다 (끄는 것은 사람이 직접)
      if (correct && MODES.every((m) => s.has(PREFIX[m] + key))) {
        const c = read("checked");
        if (!c.has(key)) { c.add(key); store.save(cfg.keys.checked, c); schedule(key); }
      }
    }
    // 외우기 카드: 알아요 → 외웠어요 켬, 아직이에요 → 끔.  isLearned(word): 외웠어요인지
    const isLearned = (word) => read("checked").has(cfg.wordKey(word));
    function learn(word, known) {
      const key = cfg.wordKey(word), c = read("checked");
      if (known === c.has(key)) return;
      if (known) c.add(key); else c.delete(key);
      store.save(cfg.keys.checked, c);
      if (known) schedule(key); else unschedule(key);
    }
    /* ---------- 오늘 복습 ---------- */
    const reviewKey = cfg.keys.review || String(cfg.keys.steps).replace(/unit_steps$/, "review");
    // 저장 칸 → Map(단어 키 → { stage, due }). 기기 사이 합치다 같은 단어가 둘이면 다음 복습 날이 늦은 쪽
    function readReview() {
      const map = new Map();
      store.read(reviewKey).forEach((item) => {
        const m = /^(\d)\|(\d{1,6})\|(.+)$/.exec(item);
        if (!m) return;
        const v = { stage: Math.min(Number(m[1]), INTERVALS.length - 1), due: Number(m[2]) }, prev = map.get(m[3]);
        if (!prev || v.due > prev.due) map.set(m[3], v);
      });
      return map;
    }
    function saveReview(map) { store.save(reviewKey, new Set([...map].map(([k, v]) => `${v.stage}|${v.due}|${k}`))); }
    function schedule(key) { const map = readReview(); if (map.has(key)) return; map.set(key, { stage: 0, due: today() + gap(0) }); saveReview(map); }
    function unschedule(key) { const map = readReview(); if (map.delete(key)) saveReview(map); }
    // 외웠어요인 단어와 복습 기록을 맞춘다: 기록 없는 외운 단어는 2주에 나눠 넣고, 외웠어요가 꺼진 단어는 뺀다
    function reviewMap(words) {
      const map = readReview(), c = read("checked"), now = today();
      let changed = false;
      words.filter(quizzable).forEach((w) => {
        const key = cfg.wordKey(w);
        if (c.has(key) && !map.has(key)) { map.set(key, { stage: 0, due: now + 1 + (parseInt(hash(key), 36) % SPREAD) }); changed = true; }
      });
      map.forEach((v, key) => { if (!c.has(key)) { map.delete(key); changed = true; } });
      if (changed) saveReview(map);
      return map;
    }
    function reviewDue(words) {
      const map = reviewMap(words), now = today();
      return words.filter((w) => { const v = map.get(cfg.wordKey(w)); return v && v.due <= now; })
        .sort((a, b) => map.get(cfg.wordKey(a)).due - map.get(cfg.wordKey(b)).due);
    }
    function reviewCount(words) {
      const map = reviewMap(words), now = today();
      let due = 0; map.forEach((v) => { if (v.due <= now) due += 1; });
      return { due, total: map.size };
    }
    function reviewDays(words) {
      const out = {};
      reviewMap(words).forEach((v) => { out[v.due] = (out[v.due] || 0) + 1; });
      return out;
    }
    // 복습 기록이 있는 단어를 풀었을 때 (어느 퀴즈에서든): 복습 날이 된 단어를 맞히면 다음 간격으로, 틀리면 1단계로 내일
    function reviewAnswer(word, correct) {
      if (!quizzable(word)) return;
      const key = cfg.wordKey(word), map = readReview(), v = map.get(key), now = today();
      if (!v) return;
      if (correct) {
        if (v.due > now) return;
        const stage = Math.min(v.stage + 1, INTERVALS.length - 1);
        map.set(key, { stage, due: now + gap(stage) });
      } else {
        if (v.stage === 0 && v.due === now + gap(0)) return;
        map.set(key, { stage: 0, due: now + gap(0) });
      }
      saveReview(map);
    }
    // 이번 라운드: 그 방식으로 아직 못 맞힌 단어를 먼저(섞어서), 모자라면 맞힌 단어로 채운다
    function round(mode, words) {
      const s = read("steps"), quiz = words.filter(quizzable);
      const has = (w) => s.has(PREFIX[mode] + cfg.wordKey(w));
      return [...shuffle(quiz.filter((w) => !has(w))), ...shuffle(quiz.filter(has))].slice(0, ROUND);
    }
    // 예전에는 라운드를 통과하면 단계 통과 표시를 남겼다. 이제는 단원 단어를 다 맞혀야 통과라 아무것도 남기지 않는다 (예전 표시는 summary 가 그대로 읽는다)
    function passRound() {}
    function summary(words) {
      const s = read("steps"), c = read("checked");
      const quiz = words.filter(quizzable), total = quiz.length;
      const learned = words.filter((w) => c.has(cfg.wordKey(w))).length;
      const passed = {};
      MODES.forEach((m) => { passed[m] = quiz.filter((w) => s.has(PREFIX[m] + cfg.wordKey(w))).length; });
      const done = { study: learned >= words.length && words.length > 0 };
      MODES.forEach((m) => { done[m] = total > 0 && (passed[m] >= total || s.has(roundMark(m, quiz))); });
      const perfect = MODES.every((m) => done[m]);
      if (perfect) done.study = true;   // 세 테스트를 다 통과했으면 외우기도 끝난 것으로 본다
      const count = STEPS.filter((k) => done[k]).length;
      // 다음에 할 단계: 아직 아무 테스트도 안 했고 다 외우지 않았으면 외우기, 아니면 통과하지 못한 첫 테스트
      const started = MODES.some((m) => passed[m] > 0);
      const next = perfect ? null : (!done.study && !started ? "study" : MODES.find((m) => !done[m]));
      // 진도 막대: (외운 단어 + 단계마다 맞힌 단어, 통과한 단계는 전부) / (단어 수 + 퀴즈 단어 수 × 3)
      const all = words.length + total * MODES.length;
      const ratio = all ? (learned + MODES.reduce((sum, m) => sum + (done[m] ? total : passed[m]), 0)) / all : 0;
      return { total, words: words.length, learned, passed, done, count, perfect, next, ratio };
    }
    function last() {
      try {
        const v = localStorage.getItem(cfg.keys.last) || "";
        const m = /^(N[1-5]):(\d{1,4})$/.exec(v);
        return m ? { level: m[1], lesson: Number(m[2]) } : null;
      } catch (e) { return null; }
    }
    function setLast(level, lesson) { try { localStorage.setItem(cfg.keys.last, `${level}:${lesson}`); } catch (e) {} }
    return { record, learn, isLearned, round, need, passRound, summary, last, setLast, reviewDue, reviewCount, reviewDays, reviewAnswer, text: text(cfg.lang, cfg.target) };
  }

  window.NDSteps = { create, text, today, MODES, STEPS, ROUND, PASS, INTERVALS };
})();
