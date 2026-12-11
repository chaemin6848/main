/* 일본어 단어장(/wordbook) — 일본어 표제어 + 한국어 뜻. 단어 한 장 퀴즈와 같은 저장 키를 쓴다.
   목록 그리기·검색·★ 내 단어장은 /shared/wordlist.js 가 맡는다 */
const CHECKED_WORDS_KEY = "nihongodic_checked_words";
const SAVED_WORDS_KEY = "nihongodic_my_words";
const WRONG_WORDS_KEY = "nihongodic_wrong_words";   // 퀴즈에서 틀린 단어 (/japanese/app.js가 쌓고, 맞히면 뺀다)
const STEPS_KEY = "nihongodic_unit_steps";          // 단원 학습 테스트 통과 기록 (/shared/unitsteps.js, 퀴즈와 같은 키)
const LAST_LESSON_KEY = "nihongodic_unit_last";      // 마지막으로 연 단원 (퀴즈 첫 화면의 "이어서 하기")
const STORAGE_MAX_AGE = 60 * 60 * 24 * 365;
function readCookie(name) { return document.cookie.split("; ").find((item) => item.startsWith(`${name}=`))?.slice(name.length + 1) || ""; }
function parseStoredList(value) {
  if (!value) return [];
  try {
    const list = JSON.parse(value);
    return Array.isArray(list) ? list : [];
  } catch (error) {
    try {
      const list = JSON.parse(decodeURIComponent(value));
      return Array.isArray(list) ? list : [];
    } catch (decodeError) { return []; }
  }
}
// 쿠키는 4KB 한도라 단어 50여 개에서 저장이 멈춥니다. localStorage에 저장하고, 예전 쿠키는 합친 뒤 지웁니다.
function readStoredSet(name) {
  let stored = null;
  try { stored = localStorage.getItem(name); } catch (error) {}
  const cookieValue = readCookie(name);
  const values = new Set([...parseStoredList(stored), ...parseStoredList(cookieValue)]);
  if (cookieValue) saveStoredSet(name, values);
  return values;
}
function saveStoredSet(name, values) {
  const value = JSON.stringify([...values]);
  try {
    localStorage.setItem(name, value);
    document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax`;
  } catch (error) { document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${STORAGE_MAX_AGE}; Path=/; SameSite=Lax`; }
}
const meaningParts = (value = "") => value.split(/[,，、/;；]/).map((m) => m.trim()).filter(Boolean);
const displayMeaning = (value) => meaningParts(value)[0] || "뜻 정보 없음";
const wordKey = (w) => `${w.level}:${w.word}:${w.reading || ""}`;
// 한국어 뜻이 없는 단어는 퀴즈에 나오지 않으므로 단원 테스트 통과 계산에서도 뺀다 (/japanese/app.js 와 같은 기준)
const hasKoreanMeaning = (w) => typeof w.korean === "string" && /[가-힣]/.test(w.korean);

NDWordList.mount({
  lang: "ko",
  words: window.JLPT_VOCABULARY || [],
  levels: ["N5", "N4", "N3", "N2", "N1"],
  levelLabel: (level) => level,
  keys: { saved: SAVED_WORDS_KEY, checked: CHECKED_WORDS_KEY, wrong: WRONG_WORDS_KEY },
  defaultLevel: "N5",
  searchAllLevels: true,
  // 단원은 퀴즈와 같은 정의(/japanese/lessons.js)를 써야 "이 단원 문제 풀기"가 같은 단어로 이어진다
  lessons: (level, list) => (/^N[1-5]$/.test(level) ? NDLessons.build(level, list) : null),
  lessonLink: (level, i) => ({ href: `/japanese/?level=${level}&lesson=${i}`, text: "이 단원 문제 풀기 →" }),
  // 단원 학습: 외우기 → 일본어 입력 → 사지선다 → 뜻 맞추기
  steps: NDSteps.create({ lang: "ko", target: "ja", keys: { steps: STEPS_KEY, checked: CHECKED_WORDS_KEY, last: LAST_LESSON_KEY },
    store: { read: readStoredSet, save: saveStoredSet }, wordKey, quizzable: hasKoreanMeaning }),
  stepLink: (level, i, mode) => `/japanese/?level=${level}&lesson=${i}&quiz=${mode}`,
  collectionLink: (kind, list) => (kind === "wrong"
    ? { href: "/japanese/?mode=wrong", text: `모르는 단어 ${list.length}개 모아서 풀기 →` }
    : { href: "/japanese/?mode=saved", text: `내 단어장 ${list.length}개 모아서 풀기 →` }),
  store: { read: readStoredSet, save: saveStoredSet },
  search: (w) => ({ exact: [w.word, w.reading, ...meaningParts(w.korean)], contains: [w.word, w.reading, w.korean], extra: [w.english, w.example, w.exampleKorean] }),
  row: (w) => ({
    head: w.word, headLang: "ja",
    sub: w.reading, subLang: "ja",
    meaning: displayMeaning(w.korean),
    small: w.english || "",
    examples: w.example ? [{ text: w.example, lang: "ja" }, { text: w.exampleKorean || "" }] : []
  })
});
