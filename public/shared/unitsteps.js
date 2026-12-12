/* 단원 학습 단계 (단어 한 장·単語一枚·Wordcard 공통). 단어장(/shared/wordlist.js)과 퀴즈(/shared/quizsession.js)가 함께 쓴다.
   한 단원은 네 단계로 익힌다 (이 순서대로):
     study   외우기      플래시카드로 넘기며 "알아요"면 외웠어요로 저장 (checked 저장 키, 단어장 탭의 체크와 같다)
     pick    사지선다    뜻을 보고 배우는 말 4개 중 고르기
     meaning 뜻 맞추기   배우는 말을 보고 뜻 4개 중 고르기
     type    입력        뜻을 보고 배우는 말로 직접 쓰기
   테스트는 라운드로 낸다: 한 라운드 ROUND(10)문제, 그 방식으로 아직 못 맞힌 단어부터. PASS(9)개 이상 맞히면 그 단계 통과,
   못 넘으면 다음 라운드를 다시 낸다. 단원 단어가 10개보다 적으면 단어 수만큼 내고 기준도 같은 비율(9/10)로 줄인다.
   기록 두 가지 (steps 저장 키, 동기화된다):
     단어마다 "그 방식으로 마지막에 맞혔는지"   "t:"·"p:"·"m:" + 단어 키
     단원마다 "그 방식 라운드를 통과했는지"     "r:" + "t:"·"p:"·"m:" + 단원 키(그 단원 퀴즈 단어 키로 만든 짧은 해시)
   단계 통과 = 라운드 통과 또는 (예전 기록) 단원의 모든 단어를 그 방식으로 맞힘. 세 테스트를 다 통과하면 그 단원은 완벽(済).
   세 방식을 다 맞힌 단어는 "외웠어요"도 자동으로 체크한다.
   테스트 기록은 단원 학습에서 푼 것만 쌓는다(따로 푸는 테스트는 단원 진도를 바꾸지 않는다).

   const S = NDSteps.create({ lang, target, keys: { steps, checked, last }, store: { read(key) → Set, save(key, Set) }, wordKey, quizzable?(word) });
   S.record(mode, word, correct)      S.learn(word, known) → 외우기 카드의 알아요(켬)·아직이에요(끔)   S.isLearned(word)
   S.round(mode, words) → 이번 라운드 단어(최대 ROUND개)     S.need(n) → n문제 라운드의 통과 기준     S.passRound(mode, words)
   S.summary(words) → { total, learned, passed: {pick,meaning,type}, done: {study,pick,meaning,type}, count, perfect, next, ratio }
   S.last() → { level, lesson } | null    S.setLast(level, lesson)
   NDSteps.text(lang, target) → 단계 이름·설명 */
(function () {
  const MODES = ["pick", "meaning", "type"];
  const ROUND = 10, PASS = 9;   // 라운드 문제 수와 통과 기준 (10문제 중 9개). 기준을 바꾸려면 PASS만 고치면 된다
  const STEPS = ["study", ...MODES];
  const PREFIX = { type: "t:", pick: "p:", meaning: "m:" };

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
    const read = (k) => cfg.store.read(cfg.keys[k]);
    const unitKey = (quiz) => hash(quiz.map(cfg.wordKey).sort().join("\n"));
    const roundMark = (mode, quiz) => "r:" + PREFIX[mode] + unitKey(quiz);
    function record(mode, word, correct) {
      if (!PREFIX[mode] || !quizzable(word)) return;
      const key = cfg.wordKey(word), s = read("steps"), item = PREFIX[mode] + key;
      if (correct === s.has(item)) return;
      if (correct) s.add(item); else s.delete(item);
      cfg.store.save(cfg.keys.steps, s);
      // 세 방식을 모두 맞힌 단어는 단어장의 "외웠어요"도 켠다 (끄는 것은 사람이 직접)
      if (correct && MODES.every((m) => s.has(PREFIX[m] + key))) {
        const c = read("checked");
        if (!c.has(key)) { c.add(key); cfg.store.save(cfg.keys.checked, c); }
      }
    }
    // 외우기 카드: 알아요 → 외웠어요 켬, 아직이에요 → 끔.  isLearned(word): 외웠어요인지
    const isLearned = (word) => read("checked").has(cfg.wordKey(word));
    function learn(word, known) {
      const key = cfg.wordKey(word), c = read("checked");
      if (known === c.has(key)) return;
      if (known) c.add(key); else c.delete(key);
      cfg.store.save(cfg.keys.checked, c);
    }
    // 이번 라운드: 그 방식으로 아직 못 맞힌 단어를 먼저(섞어서), 모자라면 맞힌 단어로 채운다
    function round(mode, words) {
      const s = read("steps"), quiz = words.filter(quizzable);
      const has = (w) => s.has(PREFIX[mode] + cfg.wordKey(w));
      return [...shuffle(quiz.filter((w) => !has(w))), ...shuffle(quiz.filter(has))].slice(0, ROUND);
    }
    function passRound(mode, words) {
      const quiz = words.filter(quizzable);
      if (!PREFIX[mode] || !quiz.length) return;
      const s = read("steps"), mark = roundMark(mode, quiz);
      if (!s.has(mark)) { s.add(mark); cfg.store.save(cfg.keys.steps, s); }
    }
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
    return { record, learn, isLearned, round, need, passRound, summary, last, setLast, text: text(cfg.lang, cfg.target) };
  }

  window.NDSteps = { create, text, MODES, STEPS, ROUND, PASS };
})();
