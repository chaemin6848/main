/* 일본어 단어장(/wordbook) — 일본어 표제어 + 한국어 뜻. 단어 한 장 퀴즈와 같은 저장 키를 쓴다.
   목록 그리기·검색·★ 내 단어장은 /shared/wordlist.js 가 맡는다 */
const CHECKED_WORDS_KEY = "nihongodic_checked_words";
const SAVED_WORDS_KEY = "nihongodic_my_words";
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
function readScore() { const n = Number.parseInt(readCookie("nihongodic_correct_answers"), 10); return Number.isSafeInteger(n) && n >= 0 ? n : 0; }

NDWordList.mount({
  lang: "ko",
  words: window.JLPT_VOCABULARY || [],
  levels: ["N5", "N4", "N3", "N2", "N1"],
  levelLabel: (level) => level,
  keys: { saved: SAVED_WORDS_KEY, checked: CHECKED_WORDS_KEY },
  store: { read: readStoredSet, save: saveStoredSet },
  search: (w) => ({ exact: [w.word, w.reading, ...meaningParts(w.korean)], contains: [w.word, w.reading, w.korean], extra: [w.english, w.example, w.exampleKorean] }),
  row: (w) => ({
    head: w.word, headLang: "ja",
    sub: w.reading, subLang: "ja",
    meaning: displayMeaning(w.korean),
    small: w.english || "",
    examples: w.example ? [{ text: w.example, lang: "ja" }, { text: w.exampleKorean || "" }] : []
  }),
  score: readScore
});
