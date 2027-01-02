const state = { words: window.JLPT_VOCABULARY || [], level: "N5", current: null, seen: new Set(), score: 0, revealed: false };
const $ = (id) => document.getElementById(id);
const els = { buttons: document.querySelectorAll(".level-btn"), badge: $("level-badge"), count: $("word-count"), meaning: $("meaning"), gloss: $("english-gloss"), reading: $("part-of-speech"), form: $("answer-form"), answer: $("answer"), check: $("check-button"), feedback: $("feedback"), reveal: $("answer-reveal"), save: $("save-word-button"), hint: $("hint-button"), show: $("show-answer-button"), next: $("next-button"), score: $("score"), prompt: $("prompt-label"), choices: $("choices") };
const SCORE_COOKIE = "nihongodic_correct_answers";
const SCORE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const SAVED_WORDS_KEY = "nihongodic_my_words";
const SAVED_WORDS_MAX_AGE = 60 * 60 * 24 * 365;
// 모르는 단어: 틀리면 넣고 맞히면 뺀다. 단어장 탭의 "모르는 단어"과 계정 동기화(sync.js)가 같은 키를 쓴다
const WRONG_WORDS_KEY = "nihongodic_wrong_words";
const TUTORIAL_KEY = "nihongodic_tutorial_hidden";

function readScoreCookie() {
  const cookie = document.cookie.split("; ").find((item) => item.startsWith(`${SCORE_COOKIE}=`));
  const score = Number.parseInt(cookie?.split("=")[1], 10);
  return Number.isSafeInteger(score) && score >= 0 ? score : 0;
}
function saveScoreCookie() {
  document.cookie = `${SCORE_COOKIE}=${state.score}; Max-Age=${SCORE_COOKIE_MAX_AGE}; Path=/; SameSite=Lax`;
}
function wordKey(word) { return `${word.level}:${word.word}:${word.reading || ""}`; }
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
function savedWords() {
  let stored = null;
  try { stored = localStorage.getItem(SAVED_WORDS_KEY); } catch (error) {}
  const cookieValue = readCookie(SAVED_WORDS_KEY);
  const words = new Set([...parseStoredList(stored), ...parseStoredList(cookieValue)]);
  if (cookieValue) saveSavedWords(words);
  return words;
}
function saveSavedWords(words) {
  const value = JSON.stringify([...words]);
  try {
    localStorage.setItem(SAVED_WORDS_KEY, value);
    document.cookie = `${SAVED_WORDS_KEY}=; Max-Age=0; Path=/; SameSite=Lax`;
  } catch (error) { document.cookie = `${SAVED_WORDS_KEY}=${encodeURIComponent(value)}; Max-Age=${SAVED_WORDS_MAX_AGE}; Path=/; SameSite=Lax`; }
}
function readList(key) { try { return new Set(parseStoredList(localStorage.getItem(key))); } catch (error) { return new Set(); } }
function writeList(key, set) { try { localStorage.setItem(key, JSON.stringify([...set])); } catch (error) {} }
// 튜토리얼은 진짜 화면 위의 말풍선(/shared/tour.js)이 맡는다. 사용법 창은 설정의 "사용법 다시 보기"에서만 열린다
function closeTutorial() {
  const dialog = $("tutorial-dialog");
  if (!dialog) return;
  dialog.close();
}

// N1~N3의 일부 원본 항목은 korean 필드에 영어 뜻이 들어 있습니다.
// 문제 문구에는 실제 한국어 뜻을 가진 단어만 사용해 영어가 문제로
// 표시되는 일을 막습니다.
function hasKoreanMeaning(word) { return typeof word.korean === "string" && /[가-힣]/.test(word.korean); }
function pool() { return [...state.words, ...EXTRA_WORDS].filter((word) => word.level === state.level && hasKoreanMeaning(word)); }
// 히라가나·가타카나 단원 (kana.js). 글자 하나가 단어 하나({ word:"あ", reading:"a", korean:"아", kana:true }), 단원 학습 흐름은 단어 단원과 같다
const KANA = window.NDKana || null;
// 여행 일본어 단원 (travel.js). 단어 모양은 JLPT 단어와 같고 급수 자리만 "TRIP"
const TRAVEL = window.NDTravel || null;
// 문법 단원 (grammar.js). 급수 자리는 "G5"(N5 문법). 단어 모양에 붙는 형태(form)와 예문 빈칸(before·blank·after·wrong·alt)이 더 있다 ({ grammar: true })
const GRAMMAR = window.NDGrammar || null;
const EXTRAS = [KANA, TRAVEL, GRAMMAR].filter(Boolean), EXTRA_WORDS = EXTRAS.flatMap((x) => x.words());
const extraOf = (level) => EXTRAS.find((x) => x.is(level));
const levelName = (level) => (extraOf(level) ? extraOf(level).name(level) : level);
// 문법의 뜻은 "~와/과, ~하고"처럼 자르면 안 되므로 다 보여 준다
const meaningOf = (word) => (word.grammar ? word.korean : displayMeaning(word.korean));
const levelBadge = (level) => (extraOf(level) ? levelName(level) : `JLPT ${level}`);
// 가나 사지선다 보기는 같은 단원 글자부터 (요음 문제에 한 글자짜리 보기만 나오지 않게)
const kanaLessonOf = new Map();
if (KANA) KANA.LEVELS.forEach((lv) => KANA.lessons(lv).forEach((L) => L.words.forEach((w) => kanaLessonOf.set(w, L.words))));
function setEnabled(enabled) { [els.answer, els.check, els.hint, els.show, els.next].filter(Boolean).forEach((item) => { item.disabled = !enabled; }); }
function normalise(value = "") { return value.normalize("NFKC").trim().replace(/\s/g, ""); }
function answerCandidates(value = "") {
  // ～ 나 괄호가 붙은 표제어(ほんの～, ～丁目)는 기호 없이 입력해도 정답으로 인정합니다.
  return [...new Set(value.split(/[,，、/;；]/).flatMap((candidate) => {
    const form = normalise(candidate);
    return [form, form.replace(/[~()]/g, ""), form.replace(/\([^)]*\)/g, "").replace(/~/g, "")];
  }))].filter(Boolean);
}
function displayMeaning(value = "") { return value.split(/[,，、/;；]/).map((candidate) => candidate.trim()).filter(Boolean)[0] || "뜻 정보 없음"; }
function meaningCandidates(value = "") {
  return answerCandidates(value).flatMap((candidate) => {
    const withoutNote = candidate.replace(/\([^)]*\)/g, "").replace(/[~～]/g, "");
    return withoutNote && withoutNote !== candidate ? [candidate, withoutNote] : [candidate];
  });
}
/* ---------- 로마자 → 히라가나: 일본어 자판이 없어도 입력 방식을 풀 수 있게 (taberu → たべる, gakkou → がっこう, kon'ya → こんや) ---------- */
const ROMAJI = (() => {
  const t = { "-": "ー", a: "あ", i: "い", u: "う", e: "え", o: "お" };
  const rows = { k: "かきくけこ", s: "さしすせそ", t: "たちつてと", n: "なにぬねの", h: "はひふへほ", m: "まみむめも", r: "らりるれろ",
    g: "がぎぐげご", z: "ざじずぜぞ", d: "だぢづでど", b: "ばびぶべぼ", p: "ぱぴぷぺぽ" };
  Object.entries(rows).forEach(([c, ks]) => [..."aiueo"].forEach((v, i) => { t[c + v] = ks[i]; }));
  Object.assign(t, { ya: "や", yu: "ゆ", yo: "よ", ye: "いぇ", wa: "わ", wi: "うぃ", we: "うぇ", wo: "を",
    shi: "し", chi: "ち", tsu: "つ", fu: "ふ", ji: "じ", si: "し", ti: "ち", tu: "つ", hu: "ふ", zi: "じ", di: "ぢ", du: "づ",
    fa: "ふぁ", fi: "ふぃ", fe: "ふぇ", fo: "ふぉ", va: "ゔぁ", vi: "ゔぃ", vu: "ゔ", ve: "ゔぇ", vo: "ゔぉ", she: "しぇ", je: "じぇ", che: "ちぇ",
    thi: "てぃ", dhi: "でぃ", tyu: "ちゅ", dyu: "ぢゅ" });
  const small = { a: "ぁ", i: "ぃ", u: "ぅ", e: "ぇ", o: "ぉ", ya: "ゃ", yu: "ゅ", yo: "ょ", tu: "っ", tsu: "っ", wa: "ゎ" };
  Object.entries(small).forEach(([r, k]) => { t["x" + r] = k; t["l" + r] = k; });
  const yoon = { ky: "き", gy: "ぎ", sy: "し", zy: "じ", jy: "じ", ty: "ち", cy: "ち", dy: "ぢ", ny: "に", hy: "ひ", by: "び", py: "ぴ", my: "み", ry: "り" };
  const ya = { a: "ゃ", u: "ゅ", o: "ょ" };
  Object.entries(yoon).forEach(([c, k]) => Object.entries(ya).forEach(([v, y]) => { t[c + v] = k + y; }));
  Object.entries({ sh: "し", j: "じ", ch: "ち" }).forEach(([c, k]) => Object.entries(ya).forEach(([v, y]) => { t[c + v] = k + y; }));
  return t;
})();
function romajiToKana(input) {
  const s = input.toLowerCase().replace(/[’`]/g, "'");
  let out = "";
  for (let i = 0; i < s.length;) {
    const c = s[i], n = s[i + 1] || "", after = s[i + 2] || "";
    if (c === "n" && n === "'") { out += "ん"; i += 2; continue; }
    if (c === "n" && n === "n") { out += "ん"; i += /[aiueo]/.test(after) ? 1 : 2; continue; }   // onna → おんな, konnya → こんや
    if (c === "n" && !/[aiueoy]/.test(n)) { out += "ん"; i += 1; continue; }                     // kanji → かんじ, hon → ほん
    if (c === n && /[bcdfghjkmpqrstvwxyz]/.test(c)) { out += "っ"; i += 1; continue; }          // gakkou → がっこう
    if (c === "t" && n === "c" && after === "h") { out += "っ"; i += 1; continue; }             // matcha → まっちゃ
    let hit = false;
    for (let len = 4; len > 0 && !hit; len--) { const k = ROMAJI[s.slice(i, i + len)]; if (k) { out += k; i += len; hit = true; } }
    if (!hit) { out += c; i += 1; }
  }
  return out;
}
const hasLatin = (value) => /[a-z]/i.test(value);
// 가타카나는 히라가나로 맞춰 비교한다 (テレビ 를 てれび 로 써도 정답)
const foldKana = (value = "") => value.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
function hasJapanese(value) { return /[ぁ-ゖァ-ヺ一-龯々ー]/.test(value); }
function meaningForms(value) {
  const normalised = normalise(value).replace(/[~～.!?。]/g, "");
  const withoutParticles = normalised.replace(/(에서|으로|에게|부터|까지|을|를|이|가|은|는|도|에)$/, "");
  const stem = withoutParticles.replace(/(습니다|ㅂ니다|입니다|어요|아요|해요|한다|하는|하게|했고|하고|고|다|요)$/g, "");
  return [normalised, withoutParticles, stem].filter((form, index, forms) => form.length >= 2 && forms.indexOf(form) === index);
}
function translatedMeaningMatches(translated, meaning) {
  const translatedForms = new Set(meaningForms(translated));
  return meaningCandidates(meaning).some((candidate) => meaningForms(candidate).some((candidateForm) => translatedForms.has(candidateForm)));
}
// 사전(JLPT 단어 8천여 개)에 있는 말로 썼으면 번역 서비스 없이 뜻을 비교한다: 뜻이 하나라도 겹치면 정답(思う 자리에 考える 등).
// 사전에 있는데 뜻이 안 겹치면 오답. 사전에 없을 때만 번역 서비스에 묻는다 → { correct, word } 또는 null(사전에 없음)
let dictionaryIndex = null;
function dictionaryMatch(answer, meaning) {
  if (!dictionaryIndex) {
    dictionaryIndex = new Map();
    state.words.filter(hasKoreanMeaning).forEach((word) => {
      [word.word, word.reading].filter(Boolean).flatMap((value) => answerCandidates(value)).forEach((form) => {
        const key = foldKana(form), list = dictionaryIndex.get(key) || [];
        if (!list.includes(word)) list.push(word);
        dictionaryIndex.set(key, list);
      });
    });
  }
  const hits = dictionaryIndex.get(foldKana(answer));
  if (!hits) return null;
  // 뜻 하나하나를 괄호 설명과 본뜻으로 나눈다. 문제 뜻에 괄호 설명이 있으면 그 설명까지 같아야 한다(ご主人 "(남의) 남편"에 夫 "(자신의) 남편", 参る "(겸양어) 가다"에 行く는 오답).
  // 숲·말처럼 한 글자 뜻도 그대로 비교한다
  const parts = (value) => value.split(/[,，、/;；]/).map(normalise).filter(Boolean).map((candidate) => {
    const note = (candidate.match(/\(([^)]*)\)/) || [])[1] || "", base = candidate.replace(/\([^)]*\)/g, "").replace(/[~～]/g, "");
    return { note, forms: [base, ...meaningForms(base)] };
  });
  const target = parts(meaning);
  const fits = (part) => target.some((t) => (!t.note || t.note === part.note) && part.forms.some((form) => t.forms.includes(form)));
  const same = hits.find((word) => parts(word.korean).some(fits));
  return { correct: Boolean(same), word: same || hits[0] };
}
async function analyseMeaning(answer, meaning) {
  if (!hasJapanese(answer) || /[가-힣]/.test(answer)) return { exists: false, correct: false };
  const response = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(answer)}&langpair=ja|ko`);
  if (!response.ok) throw new Error("Translation request failed");
  const data = await response.json();
  const translated = data.responseData?.translatedText || "";
  const exists = Boolean(translated && normalise(translated) !== answer && data.responseStatus === 200);
  return { exists, correct: exists && translatedMeaningMatches(translated, meaning) };
}
function displayAnswer() {
  const word = state.current; if (!word) return;
  els.reveal.replaceChildren();
  const answer = document.createElement("div");
  answer.innerHTML = '<span class="reveal-label">정답</span>';
  const japanese = document.createElement("strong"); japanese.lang = "ja"; japanese.id = "japanese-word"; japanese.textContent = word.word;
  const reading = document.createElement("span"); reading.textContent = word.kana ? `소리 · ${KANA.label(word)}` : word.grammar ? word.korean : word.reading ? `읽기 · ${word.reading}` : "";
  answer.append(japanese, reading);
  if (word.grammar) { const form = document.createElement("span"); form.className = "grammar-form"; form.textContent = `붙는 형태 · ${word.form}`; answer.append(form); }
  els.reveal.append(answer);
  if (word.example) {
    const example = document.createElement("div"); example.className = "example";
    const label = document.createElement("span"); label.className = "reveal-label"; label.textContent = "예문";
    const japaneseExample = document.createElement("p"); japaneseExample.lang = "ja"; japaneseExample.textContent = word.example;
    const koreanExample = document.createElement("p"); koreanExample.textContent = word.exampleKorean || "";
    example.append(label, japaneseExample, koreanExample); els.reveal.append(example);
  }
  els.reveal.hidden = false;
}
// 단어장 탭의 ★과 같은 모양·동작: 누를 때마다 넣고 빼며, 상태는 ★/☆와 aria-pressed로만 알린다
function updateSaveButton() {
  const saved = savedWords().has(wordKey(state.current));
  els.save.hidden = false; els.save.setAttribute("aria-pressed", String(saved)); els.save.firstElementChild.textContent = saved ? "★" : "☆";
}
/* ---------- 단원 학습·따로 테스트·모아서 풀기: /shared/quizsession.js, 단원 단계 기록: /shared/unitsteps.js ---------- */
const STEPS_KEY = "nihongodic_unit_steps";          // 단원 학습 테스트 통과 기록 (단어장 탭과 같은 키, sync.js 가 동기화)
const CHECKED_WORDS_KEY = "nihongodic_checked_words"; // 단어장의 "외웠어요"
const LAST_LESSON_KEY = "nihongodic_unit_last";
const PREFS_KEY = "nihongodic_test_prefs";           // 따로 테스트의 방식·문제 수 (이 기기에만)
// 단어장 탭(/shared/wordlist.js)의 저장: 예전 단어장 페이지(/wordbook)처럼 옛 쿠키 값도 합쳐 읽고, 저장하면 쿠키를 지운다
function readStoredSet(key) {
  if (key === SAVED_WORDS_KEY) return savedWords();
  const cookieValue = readCookie(key), set = new Set([...readList(key), ...parseStoredList(cookieValue)]);
  if (cookieValue) saveStoredSet(key, set);
  return set;
}
function saveStoredSet(key, set) {
  if (key === SAVED_WORDS_KEY) { saveSavedWords(set); return; }
  writeList(key, set);
  if (readCookie(key)) document.cookie = `${key}=; Max-Age=0; Path=/; SameSite=Lax`;
}
const meaningParts = (value = "") => value.split(/[,，、/;；]/).map((m) => m.trim()).filter(Boolean);
const englishParts = (value = "") => meaningParts(value.toLowerCase().replace(/\([^)]*\)/g, "")).map((m) => m.replace(/^(to|a|an|the)\s+/, ""));
const steps = NDSteps.create({ lang: "ko", target: "ja", keys: { steps: STEPS_KEY, checked: CHECKED_WORDS_KEY, last: LAST_LESSON_KEY },
  store: { read: readList, save: writeList }, wordKey, quizzable: hasKoreanMeaning });
const session = NDQuizSession.create({
  lang: "ko",
  words: [...state.words.filter(hasKoreanMeaning), ...EXTRA_WORDS],
  levelName,
  unitLevels: [...[KANA, TRAVEL].filter(Boolean).flatMap((x) => x.LEVELS), "N5", ...(GRAMMAR ? GRAMMAR.LEVELS : []), "N4", "N3", "N2", "N1"],
  // 급수별 진도는 단어와 문법을 나눠 보인다 (12/24 채민)
  unitGroups: GRAMMAR ? [{ name: "단어", levels: [...[KANA, TRAVEL].filter(Boolean).flatMap((x) => x.LEVELS), "N5", "N4", "N3", "N2", "N1"] }, { name: "문법", levels: GRAMMAR.LEVELS }] : null,
  // 단원 테스트의 유형. 쉬운 풀기: 뜻 → 일본어 고르기, 일본어 → 뜻 고르기, 한자가 있는 단어는 읽기 고르기(여행 문장은 빼고)를 섞는다. 어려운 풀기: 뜻 → 직접 쓰기(8글자가 넘는 여행 문장만 고르기)
  // 문법은 쉬운 풀기에서 뜻·표현·예문 빈칸을 고르고, 어려운 풀기에서 예문 빈칸을 직접 쓴다(8글자가 넘으면 고르기)
  mixModes: (word, step) => word.grammar ? (step === "hard" ? [word.blank.length > 8 ? "fill" : "type"] : ["meaning", "fill", "pick"])
    : (step === "hard" ? [word.phrase && word.reading.length > 8 ? "pick" : "type"]
      : ["pick", "meaning", ...(!word.kana && !word.phrase && /[一-龯]/.test(word.word) && word.reading ? ["reading"] : [])]),
  similar: (word) => (word.kana ? kanaLessonOf.get(word) : TRAVEL && TRAVEL.is(word.level) ? TRAVEL.similar(word) : word.grammar ? GRAMMAR.similar(word) : null),
  // 단원은 단어장 탭과 같은 정의·같은 단어 목록으로 만들어야 같은 단원이 된다
  lessons: (level) => (extraOf(level) ? extraOf(level).lessons(level) : NDLessons.build(level, state.words.filter((word) => word.level === level)).map((L) => ({ ...L, all: L.words, words: L.words.filter(hasKoreanMeaning) }))),
  wordKey,
  keys: { saved: SAVED_WORDS_KEY, wrong: WRONG_WORDS_KEY, prefs: PREFS_KEY },
  store: { read: (key) => (key === SAVED_WORDS_KEY ? savedWords() : readList(key)), save: (key, set) => (key === SAVED_WORDS_KEY ? saveSavedWords(set) : writeList(key, set)) },
  wordbook: "/japanese/?tab=words",
  steps,
  // 단어장 탭: 예전 /wordbook 페이지와 같은 목록 (단원·외우기 체크·★·모르는 단어·검색)
  wordList: () => ({
    lang: "ko",
    words: [...state.words, ...EXTRA_WORDS],
    levels: ["N5", "N4", "N3", "N2", "N1", ...(GRAMMAR ? GRAMMAR.LEVELS : []), ...(TRAVEL ? TRAVEL.LEVELS : []), ...(KANA ? KANA.LEVELS : [])],
    levelLabel: levelName,
    keys: { saved: SAVED_WORDS_KEY, checked: CHECKED_WORDS_KEY, wrong: WRONG_WORDS_KEY },
    defaultLevel: "N5",
    searchAllLevels: true,
    placeholder: "단어·읽기·뜻으로 검색", searchLabel: "단어 검색",
    lessons: (level, list) => (/^N[1-5]$/.test(level) ? NDLessons.build(level, list) : extraOf(level) ? extraOf(level).lessons(level) : null),
    steps,
    collectionLink: (kind, list) => (kind === "wrong"
      ? { href: "/japanese/?mode=wrong", text: `모르는 단어 ${list.length}개 모아서 풀기 →` }
      : { href: "/japanese/?mode=saved", text: `내 단어장 ${list.length}개 모아서 풀기 →` }),
    store: { read: readStoredSet, save: saveStoredSet },
    search: (w) => (w.kana ? { exact: [w.word, w.reading, w.korean], contains: [], extra: [] } : { exact: [w.word, w.reading, ...meaningParts(w.korean), ...englishParts(w.english)], contains: [w.word, w.reading, w.korean], extra: [w.english, w.example, w.exampleKorean] }),
    row: (w) => (w.kana ? { head: w.word, headLang: "ja", sub: "", meaning: KANA.label(w), small: "", examples: [], kana: true } : {
      head: w.word, headLang: "ja",
      sub: w.reading, subLang: "ja",
      meaning: meaningOf(w),
      small: w.grammar ? w.form : w.english || "", cardExample: !!w.grammar,
      examples: w.example ? [{ text: w.example, lang: "ja" }, { text: w.exampleKorean || "" }] : []
    })
  }),
  missed: (word) => ({ head: word.word, headLang: "ja", sub: word.kana ? KANA.label(word) : `${word.reading && word.reading !== word.word ? `${word.reading} · ` : ""}${meaningOf(word)}` }),
  tour: TUTORIAL_KEY,
  onStart: (s) => { if (s.level) state.level = s.level; els.buttons.forEach((button) => button.classList.toggle("active", button.dataset.level === s.level)); },
  show: (word) => { state.current = word; state.revealed = false; showQuestion(); },
  onMode: () => { if (state.current && !state.revealed) showQuestion(); },
  random: (level) => selectLevel(level)
});

function pickWord() {
  if (session.active) { session.next(); return; }
  const choices = pool(); els.count.textContent = choices.length ? `${choices.length.toLocaleString()}개 중 랜덤` : "단어 데이터 미등록";
  if (!choices.length) {
    state.current = null; els.badge.textContent = levelBadge(state.level); els.meaning.textContent = `${state.level} 한국어 뜻 단어를 찾을 수 없어요.`; els.gloss.textContent = "한국어 뜻이 있는 단어 데이터가 연결되면 퀴즈가 시작됩니다."; els.reading.textContent = ""; els.reveal.hidden = true; els.save.hidden = true; els.feedback.textContent = ""; setEnabled(false); return;
  }
  let candidates = choices.filter((word) => !state.seen.has(`${word.level}:${word.word}`));
  if (!candidates.length) { state.seen.clear(); candidates = choices; }
  state.current = candidates[Math.floor(Math.random() * candidates.length)]; state.seen.add(`${state.current.level}:${state.current.word}`); state.revealed = false;
  els.badge.textContent = levelBadge(state.level);
  showQuestion();
}
// 입력 문제의 입력 방법: ⌨ 키보드 / ✍ 한자 쓰기(가이드 없이 빈칸에 써서 채점, /shared/kanjiwrite.js). 사용자 요청 12/17
const typeIn = window.NDKanjiWrite ? NDKanjiWrite.typeSwitch({ lang: "ko", form: els.form,
  onAnswer: (ok) => { if (state.current && !state.revealed) finish(state.current, ok); },
  canSwitch: () => !!state.current && !state.revealed && session.mode === "type", focus: () => els.answer.focus() }) : null;
// 방식마다 문제: 입력(뜻 → 일본어 쓰기), 사지선다(뜻 → 일본어 고르기), 뜻 맞추기(일본어 → 뜻 고르기)
const PROMPTS = { type: "이 뜻의 일본어는 무엇일까요?", pick: "이 뜻의 일본어를 골라요", meaning: "이 일본어의 뜻을 골라요", reading: "이 단어의 읽기를 골라요" };
// 가나 단원: 소리(아 · a) → 글자 쓰기·고르기, 글자 → 소리 고르기
const KANA_PROMPTS = { type: "이 소리의 글자를 써 보세요", pick: "이 소리의 글자를 골라요", meaning: "이 글자의 소리를 골라요" };
// 문법 단원: 빈칸 문제(fill 고르기, type 쓰기)는 카드에서 본 예문에 뜻을 붙여 보여 준다
const GRAMMAR_PROMPTS = { type: "빈칸에 들어갈 말을 써 보세요", fill: "빈칸에 들어갈 말을 골라요", pick: "이 뜻의 문법을 골라요", meaning: "이 문법의 뜻을 골라요" };
function showQuestion() {
  const word = state.current, mode = session.mode, typing = mode === "type", blank = !!word.grammar && (typing || mode === "fill");
  els.prompt.textContent = (word.kana ? KANA_PROMPTS : word.grammar ? GRAMMAR_PROMPTS : PROMPTS)[mode];
  els.meaning.classList.toggle("is-sentence", blank);
  if (word.kana) {
    const glyph = mode === "meaning";
    els.meaning.textContent = glyph ? word.word : KANA.label(word);
    if (glyph) els.meaning.lang = "ja"; else els.meaning.removeAttribute("lang");
    els.gloss.textContent = glyph ? "" : levelBadge(word.level);
  } else if (blank) {
    els.meaning.textContent = `${word.before}＿＿${word.after}`; els.meaning.lang = "ja"; els.gloss.textContent = word.exampleKorean;
  } else if (mode === "reading") {
    els.meaning.textContent = word.word; els.meaning.lang = "ja"; els.gloss.textContent = displayMeaning(word.korean);
  } else if (mode === "meaning") {
    els.meaning.textContent = word.word; els.meaning.lang = "ja";
    els.gloss.textContent = word.reading && word.reading !== word.word ? word.reading : "";
  } else {
    els.meaning.textContent = meaningOf(word); els.meaning.removeAttribute("lang");
    els.gloss.textContent = word.english ? `EN · ${word.english}` : "";
  }
  els.reading.textContent = ""; els.answer.value = ""; els.answer.placeholder = word.kana ? `${KANA.name(word.level)}로 입력하세요` : "히라가나·한자 또는 로마자로 입력하세요"; els.feedback.textContent = ""; els.feedback.className = "feedback"; els.reveal.hidden = true; els.save.hidden = true; setEnabled(true);
  els.form.hidden = !typing; els.hint.hidden = !typing || !!word.kana; if (els.show) els.show.hidden = !typing;
  if (typeIn && (!typing || word.grammar)) typeIn.hide();
  if (typing) { els.choices.hidden = true; els.choices.replaceChildren(); if (typeIn && !word.grammar) typeIn.show(word); else els.answer.focus(); }
  else if (mode === "fill") session.choices(word, (w) => w.blank, "ja", (correct) => finish(word, correct), word.wrong.map((blank) => ({ blank })));
  else if (mode === "pick") session.choices(word, (w) => w.word, "ja", (correct) => finish(word, correct));
  // 읽기 보기는 한자가 있는 단어의 읽기만 (가타카나 단어는 보기만 봐도 아닌 줄 안다)
  else if (mode === "reading") session.choices(word, (w) => (/[一-龯]/.test(w.word) ? w.reading : ""), "ja", (correct) => finish(word, correct));
  else session.choices(word, (w) => (w.kana ? KANA.label(w) : meaningOf(w)), "ko", (correct) => finish(word, correct));
}
// 답을 확인한 뒤: 정답 보이기, 기록(모르는 단어·단원 단계), 맞힌 개수, 안내
function finish(word, correct, note) {
  state.revealed = true; displayAnswer(); if (typeIn) typeIn.lock();
  session.record(word, correct);
  if (correct) { state.score += 1; if (els.score) els.score.textContent = state.score; saveScoreCookie(); els.feedback.textContent = note || "정답이에요! 잘했어요."; els.feedback.className = "feedback correct"; }
  else { els.feedback.textContent = "정답을 확인해 보세요. 모르는 단어에 모아 둘게요."; els.feedback.className = "feedback incorrect"; }
  updateSaveButton();
  if (session.mode !== "type" || (typeIn && typeIn.writing())) els.next.focus();
}
// 급수를 고르면 따로 테스트를 새로 시작한다. 문제 수가 "계속"이면 끝없이 랜덤
function selectLevel(level, keepUrl) {
  if (window.NDPlus && NDPlus.testLocked(level)) { NDPlus.ask("test"); return; }   // 웹 무료 단계에서 잠긴 급수
  if (session.active || (!keepUrl && location.search)) session.leave();
  state.level = level; state.seen.clear(); els.buttons.forEach((button) => button.classList.toggle("active", button.dataset.level === level));
  if (!session.startTest(level)) pickWord();
}
// 학습 홈에서는 급수만 고르고(시작 버튼으로 시작), 테스트 중이면 바로 그 급수로 새로 시작
els.buttons.forEach((button) => button.addEventListener("click", () => (session.atHome ? session.pickLevel(button.dataset.level) : selectLevel(button.dataset.level))));
session.controls(() => { if (!session.atHome) selectLevel(state.level); });
els.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.current || state.revealed) return;
  const word = state.current;
  // 가나 단원: 글자 자체를 묻는 문제라 로마자는 받지 않고, 히라가나·가타카나를 구별해 그대로 비교한다
  if (word.kana) {
    const typed = normalise(els.answer.value);
    if (!typed) return;
    if (hasLatin(typed) || !/^[\u3041-\u30ff]+$/.test(typed)) { els.feedback.textContent = `${KANA.name(word.level)}로 입력해 주세요. 일본어 키보드를 쓰거나 ✍ 글자 쓰기로 써 보세요.`; els.feedback.className = "feedback incorrect"; return; }
    if (typed !== word.word && foldKana(typed) === foldKana(word.word)) { els.feedback.textContent = `소리는 맞아요. ${KANA.name(word.level)}로 써 주세요.`; els.feedback.className = "feedback incorrect"; return; }
    finish(word, typed === word.word);
    return;
  }
  // 로마자로 썼으면 히라가나로 바꿔 입력칸에도 보여 준다
  if (hasLatin(els.answer.value)) els.answer.value = romajiToKana(normalise(els.answer.value));
  const answer = normalise(els.answer.value);
  if (!answer) return;
  // 문법 빈칸 쓰기: 빈칸에 들어갈 말과 그대로 비교한다 (사전·번역 확인 없음). ～ 를 붙여 써도 된다
  if (word.grammar) {
    const typed = foldKana(answer.replace(/[~。.]/g, "")), exact = foldKana(word.blank) === typed;
    const other = !exact && word.alt.some((x) => foldKana(x) === typed);
    finish(word, exact || other, other && !foldKana(word.reading).endsWith(typed) ? `정답으로 칠게요. 이 단원에서는 ${word.blank}로 외워요.` : "");
    return;
  }
  const folded = foldKana(answer), same = (value) => answerCandidates(value).some((c) => foldKana(c) === folded);
  let correct = same(word.word) || same(word.reading), note = "";
  const known = correct ? null : dictionaryMatch(answer, word.korean);
  if (known) {
    correct = known.correct;
    if (correct) note = `정답으로 칠게요. ${known.word.word}도 같은 뜻이에요. 이 문제의 단어는 아래 ${word.word}예요.`;
  } else if (!correct) {
    // 정답 표기와 다르면 번역 서비스로 같은 뜻의 다른 표현인지 본다. 연결이 안 되거나 모르는 표현이면 다시 쓰거나 정답 보기를 고르게 한다
    const stuck = (text) => { els.feedback.textContent = text; els.feedback.className = "feedback incorrect"; };
    if (hasLatin(answer)) { stuck("로마자를 히라가나로 바꾸지 못했어요. 표기를 다시 확인하거나 '정답 보기'를 눌러 주세요."); return; }
    if (navigator.onLine === false) { stuck("인터넷에 연결되지 않아 다른 표현인지 확인하지 못했어요. 정답 표기로 다시 쓰거나 '정답 보기'를 눌러 주세요."); return; }
    els.feedback.textContent = "번역 서비스로 확인 중이에요..."; els.feedback.className = "feedback"; els.check.disabled = true;
    try {
      const analysis = await analyseMeaning(answer, word.korean);
      correct = analysis.correct;
      if (!analysis.exists) { if (state.current === word) stuck("번역 서비스에서 확인되지 않는 표현이에요. 표기를 다시 확인하거나 '정답 보기'를 눌러 주세요."); return; }
    } catch (error) { if (state.current === word) stuck("번역 서비스에 연결하지 못해 다른 표현인지 확인하지 못했어요. 정답 표기로 다시 쓰거나 '정답 보기'를 눌러 주세요."); return; }
    finally { els.check.disabled = false; }
  }
  if (state.current !== word || state.revealed) return;   // 확인하는 사이 다음 단어로 넘어갔으면 무시
  finish(word, correct, note);
});
els.save.addEventListener("click", () => { if (!state.current) return; const saved = savedWords(), key = wordKey(state.current); if (saved.has(key)) saved.delete(key); else saved.add(key); saveSavedWords(saved); updateSaveButton(); });
// 정답 보기: 모르겠으면 정답을 보고 넘어간다 (틀린 것으로 기록해 모르는 단어에 모은다)
els.show?.addEventListener("click", () => { if (state.current && !state.revealed && session.mode === "type") finish(state.current, false); });
// 로마자로 쓰는 중이면 히라가나로 어떻게 바뀌는지 아래에 미리 보여 준다
els.answer.addEventListener("input", () => {
  if (state.revealed) return;
  const v = els.answer.value;
  if (state.current && state.current.kana) return;
  if (hasLatin(v)) { els.feedback.textContent = `→ ${romajiToKana(normalise(v))}`; els.feedback.className = "feedback"; }
  else if (/^→ /.test(els.feedback.textContent)) els.feedback.textContent = "";
});
els.hint.addEventListener("click", () => { if (!state.current) return; if (state.current.grammar) { const b = [...state.current.blank]; els.answer.placeholder = b.length > 1 ? `힌트: ${b[0]}${"○".repeat(b.length - 1)}` : `뜻: ${state.current.korean}`; return; } if (typeIn && typeIn.hint(state.current.reading || state.current.word)) return; const chars = [...state.current.word]; els.answer.placeholder = `힌트: ${chars[0]}${"○".repeat(Math.max(0, chars.length - 1))}`; });
els.next.addEventListener("click", () => {
  // 정해진 문제를 푸는 중 답하지 않고 넘기면 이번 결과의 "다시 볼 단어"에 넣는다 (모르는 단어 목록에는 답을 틀렸을 때만 넣는다)
  if (session.active && !state.revealed) session.skip(state.current);
  pickWord();
});
state.score = readScoreCookie();
if (els.score) els.score.textContent = state.score;
session.updateLink();
// 주소가 없으면 학습 홈(이어서 하기·진도·따로 테스트 설정). ?level=N3 이면 그 급수 따로 테스트
if (!session.fromUrl() && session.urlLevel()) selectLevel(session.urlLevel(), true);
// 따라 하기: 말풍선을 처음부터 다시
$("tutorial-start")?.addEventListener("click", () => { closeTutorial(); NDTour.restart(); session.showTab("home"); });
$("tutorial-close")?.addEventListener("click", closeTutorial);
// 로그인한 계정에서 더 새 기록을 받으면(/shared/sync.js) 맞힌 개수·저장 버튼·모르는 단어 수를 다시 그린다
window.addEventListener("nd:synced", () => { state.score = Math.max(state.score, readScoreCookie()); if (els.score) els.score.textContent = state.score; if (state.current && state.revealed) updateSaveButton(); session.updateLink(); session.paintChrome(); });

// 안드로이드 앱 설치 안내: 사이트에서만, 닫으면 다시 안 띄운다 (앱 안에서는 CSS로도 숨김)
(() => {
  const box = $("app-install");
  if (!box || window.JDAndroid) return;
  if ($("app-offer")) $("app-offer").hidden = !window.NDPay?.promotion?.();
  const KEY = "nd_app_install_closed"; // 위로 옮기면서 새 키: 예전에 닫은 사람에게도 한 번 더 보인다
  try { if (localStorage.getItem(KEY)) return; } catch (e) {}
  box.hidden = false;
  $("app-install-close")?.addEventListener("click", () => {
    box.hidden = true;
    try { localStorage.setItem(KEY, "1"); } catch (e) {}
  });
})();
