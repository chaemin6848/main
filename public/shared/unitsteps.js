/* 단원 학습 단계 (단어 한 장·単語一枚·Wordcard 공통). 단어장(/shared/wordlist.js)과 퀴즈(/shared/quizsession.js)가 함께 쓴다.
   한 단원은 네 단계로 익힌다:
     study   외우기      단어를 보고 "외웠어요" 체크 (checked 저장 키)
     type    입력        뜻을 보고 배우는 말로 직접 쓰기
     pick    사지선다    뜻을 보고 배우는 말 4개 중 고르기
     meaning 뜻 맞추기   배우는 말을 보고 뜻 4개 중 고르기
   세 테스트는 단어마다 "그 방식으로 마지막에 맞혔는지"를 기록한다(steps 저장 키, "t:"·"p:"·"m:" + 단어 키).
   단원의 모든 단어를 세 방식 모두 맞히면 그 단원은 완벽(済). 세 방식을 다 맞힌 단어는 "외웠어요"도 자동으로 체크한다.
   테스트 기록은 단원 학습에서 푼 것만 쌓는다(따로 푸는 테스트는 단원 진도를 바꾸지 않는다).

   const S = NDSteps.create({ lang, target, keys: { steps, checked, last }, store: { read(key) → Set, save(key, Set) }, wordKey, quizzable?(word) });
   S.record(mode, word, correct)   S.summary(words) → { total, learned, passed: {type,pick,meaning}, done: {study,type,pick,meaning}, count, perfect, next }
   S.last() → { level, lesson } | null    S.setLast(level, lesson)
   NDSteps.text(lang, target) → 단계 이름·설명 */
(function () {
  const MODES = ["type", "pick", "meaning"];
  const STEPS = ["study", ...MODES];
  const PREFIX = { type: "t:", pick: "p:", meaning: "m:" };

  const TEXT = {
    ko: {
      ja: { study: "외우기", type: "일본어 입력", pick: "사지선다", meaning: "뜻 맞추기",
        studyDesc: "단어를 보고 외웠으면 체크", typeDesc: "뜻을 보고 일본어로 쓰기", pickDesc: "뜻을 보고 일본어 고르기", meaningDesc: "일본어를 보고 뜻 고르기" }
    },
    ja: {
      ko: { study: "覚える", type: "韓国語入力", pick: "四択", meaning: "意味当て",
        studyDesc: "単語を見て覚えたらチェック", typeDesc: "日本語を見てハングルで書く", pickDesc: "日本語を見て韓国語を選ぶ", meaningDesc: "韓国語を見て意味を選ぶ" }
    },
    en: {
      ja: { study: "Study", type: "Type Japanese", pick: "Multiple choice", meaning: "Match the meaning",
        studyDesc: "Tick each word once you know it", typeDesc: "See the meaning, type the Japanese", pickDesc: "See the meaning, pick the Japanese", meaningDesc: "See the Japanese, pick the meaning" },
      ko: { study: "Study", type: "Type Korean", pick: "Multiple choice", meaning: "Match the meaning",
        studyDesc: "Tick each word once you know it", typeDesc: "See the meaning, type the Korean", pickDesc: "See the meaning, pick the Korean", meaningDesc: "See the Korean, pick the meaning" }
    }
  };
  const text = (lang, target) => (TEXT[lang] && (TEXT[lang][target] || Object.values(TEXT[lang])[0])) || TEXT.en.ja;

  function create(cfg) {
    const quizzable = cfg.quizzable || (() => true);
    const read = (k) => cfg.store.read(cfg.keys[k]);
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
    function summary(words) {
      const s = read("steps"), c = read("checked");
      const quiz = words.filter(quizzable), total = quiz.length;
      const learned = words.filter((w) => c.has(cfg.wordKey(w))).length;
      const passed = {};
      MODES.forEach((m) => { passed[m] = quiz.filter((w) => s.has(PREFIX[m] + cfg.wordKey(w))).length; });
      const done = { study: learned >= words.length && words.length > 0 };
      MODES.forEach((m) => { done[m] = total > 0 && passed[m] >= total; });
      const perfect = MODES.every((m) => done[m]);
      if (perfect) done.study = true;   // 세 테스트를 다 통과했으면 외우기도 끝난 것으로 본다
      const count = STEPS.filter((k) => done[k]).length;
      // 다음에 할 단계: 아직 아무 테스트도 안 했고 다 외우지 않았으면 외우기, 아니면 통과하지 못한 첫 테스트
      const started = MODES.some((m) => passed[m] > 0);
      const next = perfect ? null : (!done.study && !started ? "study" : MODES.find((m) => !done[m]));
      return { total, words: words.length, learned, passed, done, count, perfect, next };
    }
    function last() {
      try {
        const v = localStorage.getItem(cfg.keys.last) || "";
        const m = /^(N[1-5]):(\d{1,4})$/.exec(v);
        return m ? { level: m[1], lesson: Number(m[2]) } : null;
      } catch (e) { return null; }
    }
    function setLast(level, lesson) { try { localStorage.setItem(cfg.keys.last, `${level}:${lesson}`); } catch (e) {} }
    return { record, summary, last, setLast, text: text(cfg.lang, cfg.target) };
  }

  window.NDSteps = { create, text, MODES, STEPS };
})();
