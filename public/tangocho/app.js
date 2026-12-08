/* 韓国語単語帳(/tangocho) — 한국어 표제어 + 일본어 뜻. 単語一枚 퀴즈와 같은 저장 키를 쓴다.
   목록 그리기·검색·★ 마이 단어장은 /shared/wordlist.js 가 맡는다 */
NDWordList.mount({
  lang: "ja",
  words: (window.JLPT_VOCABULARY || []).filter(KO.hasKorean),
  levels: KO.LEVELS,
  levelLabel: KO.levelName,
  keys: { saved: KO.SAVED_KEY, checked: KO.CHECKED_KEY },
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
  },
  score: KO.readScore
});
