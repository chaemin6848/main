/* 韓国語単語帳(/tangocho) — 한국어 표제어 + 일본어 뜻. 単語一枚 퀴즈와 같은 저장 키를 쓴다.
   목록 그리기·검색·★ 마이 단어장은 /shared/wordlist.js 가 맡는다 */
const words = (window.JLPT_VOCABULARY || []).filter(KO.hasKorean);
NDWordList.mount({
  lang: "ja",
  words,
  levels: KO.LEVELS,
  levelLabel: KO.levelName,
  keys: { saved: KO.SAVED_KEY, checked: KO.CHECKED_KEY, wrong: KO.WRONG_KEY },
  defaultLevel: "N5",
  searchAllLevels: true,
  // 課はクイズ(/korean)と同じ定義(/japanese/lessons.js)・同じ単語リストで作る
  lessons: (level, list) => (KO.LEVELS.includes(level) ? NDLessons.build(level, list, { lang: "ja", target: "ko" }) : null),
  lessonLink: (level, i) => ({ href: `/korean/?level=${level}&lesson=${i}`, text: "この課の問題を解く →" }),
  // 課で学ぶ: 覚える → 韓国語入力 → 四択 → 意味当て (クイズ /korean と同じ記録)
  steps: NDSteps.create({ lang: "ja", target: "ko", keys: { steps: "nihongodic_ko_unit_steps", checked: KO.CHECKED_KEY, last: "nihongodic_ko_unit_last" },
    store: { read: KO.readSet, save: KO.saveSet }, wordKey: KO.wordKey }),
  stepLink: (level, i, mode) => `/korean/?level=${level}&lesson=${i}&quiz=${mode}`,
  collectionLink: (kind, list) => (kind === "wrong"
    ? { href: "/korean/?mode=wrong", text: `わからない単語 ${list.length}語をまとめて解く →` }
    : { href: "/korean/?mode=saved", text: `マイ単語帳 ${list.length}語をまとめて解く →` }),
  store: { read: KO.readSet, save: KO.saveSet },
  search: (w) => ({ exact: [...KO.meanings(w.korean), w.word, w.reading], contains: [w.korean, w.word, w.reading], extra: [w.english] }),
  row: (w) => {
    const others = KO.meanings(w.korean).slice(1);
    return {
      head: KO.firstMeaning(w.korean), headLang: "ko",
      sub: others.join(", "), subLang: "ko",
      meaning: w.reading && w.reading !== w.word ? `${w.word}（${w.reading}）` : w.word, meaningLang: "ja",
      small: w.english || ""
    };
  }
});
