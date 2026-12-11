const state = { words: window.JLPT_VOCABULARY || [], level: "N5", current: null, seen: new Set(), score: 0, revealed: false };
const $ = (id) => document.getElementById(id);
const els = { buttons: document.querySelectorAll(".level-btn"), badge: $("level-badge"), count: $("word-count"), meaning: $("meaning"), gloss: $("english-gloss"), reading: $("part-of-speech"), form: $("answer-form"), answer: $("answer"), check: $("check-button"), feedback: $("feedback"), reveal: $("answer-reveal"), save: $("save-word-button"), hint: $("hint-button"), next: $("next-button"), score: $("score") };
els.prompt = $("prompt-label"); els.choices = $("choices");
/* 메뉴의 퀴즈 방식: type = 뜻 보고 일본어 입력, pick = 뜻 보고 일본어 4개 중 고르기, meaning = 일본어 보고 뜻 4개 중 고르기 */
const MODE_KEY = "nihongodic_quiz_mode", MODES = ["type", "pick", "meaning"];
state.mode = (() => { try { const m = localStorage.getItem(MODE_KEY); return MODES.includes(m) ? m : "type"; } catch (error) { return "type"; } })();
const SCORE_COOKIE = "nihongodic_correct_answers";
const SCORE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const SAVED_WORDS_KEY = "nihongodic_my_words";
const SAVED_WORDS_MAX_AGE = 60 * 60 * 24 * 365;
// 모르는 단어: 틀리면 넣고 맞히면 뺀다. 단어장(/wordbook)의 "모르는 단어" 탭과 계정 동기화(sync.js)가 같은 키를 쓴다
const WRONG_WORDS_KEY = "nihongodic_wrong_words";
const TUTORIAL_COOKIE = "nihongodic_tutorial_hidden";
const TUTORIAL_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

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
function openTutorial() {
  const dialog = $("tutorial-dialog");
  if (!dialog || readCookie(TUTORIAL_COOKIE) || localStorage.getItem(TUTORIAL_COOKIE)) return;
  dialog.showModal();
  $("tutorial-start").focus();
}
function saveTutorialPreference() {
  document.cookie = `${TUTORIAL_COOKIE}=1; Max-Age=${TUTORIAL_COOKIE_MAX_AGE}; Path=/; SameSite=Lax`;
  localStorage.setItem(TUTORIAL_COOKIE, "1");
}
function closeTutorial() {
  const dialog = $("tutorial-dialog");
  if (!dialog) return;
  if ($("tutorial-dismiss").checked) saveTutorialPreference();
  dialog.close();
}

// N1~N3의 일부 원본 항목은 korean 필드에 영어 뜻이 들어 있습니다.
// 문제 문구에는 실제 한국어 뜻을 가진 단어만 사용해 영어가 문제로
// 표시되는 일을 막습니다.
function hasKoreanMeaning(word) { return typeof word.korean === "string" && /[가-힣]/.test(word.korean); }
function pool() { return state.words.filter((word) => word.level === state.level && hasKoreanMeaning(word)); }
function setEnabled(enabled) { [els.answer, els.check, els.hint, els.next].forEach((item) => { item.disabled = !enabled; }); }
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
  const reading = document.createElement("span"); reading.textContent = word.reading ? `읽기 · ${word.reading}` : "";
  answer.append(japanese, reading);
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
// 단어장(/wordbook)의 ★과 같은 모양·동작: 누를 때마다 넣고 빼며, 상태는 ★/☆와 aria-pressed로만 알린다
function updateSaveButton() {
  const saved = savedWords().has(wordKey(state.current));
  els.save.hidden = false; els.save.setAttribute("aria-pressed", String(saved)); els.save.firstElementChild.textContent = saved ? "★" : "☆";
}
/* ---------- 모아서 풀기 (단원·모르는 단어·내 단어장): /shared/quizsession.js ---------- */
const session = NDQuizSession.create({
  lang: "ko",
  words: state.words.filter(hasKoreanMeaning),
  levelName: (level) => level,
  // 단원은 단어장(/wordbook)과 같은 정의·같은 단어 목록으로 만들어야 같은 단원이 된다
  lessons: (level) => NDLessons.build(level, state.words.filter((word) => word.level === level)).map((L) => ({ ...L, words: L.words.filter(hasKoreanMeaning) })),
  wordKey,
  keys: { saved: SAVED_WORDS_KEY, wrong: WRONG_WORDS_KEY },
  store: { read: (key) => (key === SAVED_WORDS_KEY ? savedWords() : readList(key)), save: (key, set) => (key === SAVED_WORDS_KEY ? saveSavedWords(set) : writeList(key, set)) },
  wordbook: "/wordbook/",
  missed: (word) => ({ head: word.word, headLang: "ja", sub: `${word.reading && word.reading !== word.word ? `${word.reading} · ` : ""}${displayMeaning(word.korean)}` }),
  onStart: (s) => { if (s.level) state.level = s.level; els.buttons.forEach((button) => button.classList.toggle("active", button.dataset.level === s.level)); },
  show: (word) => { state.current = word; state.revealed = false; showQuestion(); },
  random: (level) => selectLevel(level)
});

function pickWord() {
  if (session.active) { session.next(); return; }
  const choices = pool(); els.count.textContent = choices.length ? `${choices.length.toLocaleString()}개 중 랜덤` : "단어 데이터 미등록";
  if (!choices.length) {
    state.current = null; els.badge.textContent = `JLPT ${state.level}`; els.meaning.textContent = `${state.level} 한국어 뜻 단어를 찾을 수 없어요.`; els.gloss.textContent = "한국어 뜻이 있는 단어 데이터가 연결되면 퀴즈가 시작됩니다."; els.reading.textContent = ""; els.reveal.hidden = true; els.save.hidden = true; els.feedback.textContent = ""; setEnabled(false); return;
  }
  let candidates = choices.filter((word) => !state.seen.has(`${word.level}:${word.word}`));
  if (!candidates.length) { state.seen.clear(); candidates = choices; }
  state.current = candidates[Math.floor(Math.random() * candidates.length)]; state.seen.add(`${state.current.level}:${state.current.word}`); state.revealed = false;
  els.badge.textContent = `JLPT ${state.level}`;
  showQuestion();
}
function showQuestion() {
  const word = state.current, mode = state.mode, choice = mode !== "type";
  els.prompt.textContent = mode === "meaning" ? "이 단어의 뜻은 무엇일까요?" : "이 뜻의 일본어는 무엇일까요?";
  if (mode === "meaning") {
    els.meaning.textContent = word.word; els.meaning.lang = "ja";
    els.gloss.textContent = word.reading && word.reading !== word.word ? word.reading : ""; els.gloss.lang = "ja";
  } else {
    els.meaning.textContent = displayMeaning(word.korean); els.meaning.lang = "ko";
    els.gloss.textContent = word.english ? `EN · ${word.english}` : ""; els.gloss.lang = "en";
  }
  els.reading.textContent = ""; els.answer.value = ""; els.answer.placeholder = "한자 또는 히라가나로 입력하세요"; els.feedback.textContent = ""; els.feedback.className = "feedback"; els.reveal.hidden = true; els.save.hidden = true;
  els.form.hidden = choice; els.hint.hidden = choice; els.choices.hidden = !choice;
  setEnabled(true);
  if (choice) renderChoices(word, mode); else els.answer.focus();
}
/* 사지선다·뜻 맞추기: 정답 하나 + 같은 급수에서 고른 오답 셋. 보기 글자가 겹치지 않게 고른다 */
function choiceLabel(word, mode) { return mode === "meaning" ? displayMeaning(word.korean) : word.word; }
function renderChoices(word, mode) {
  const label = (w) => choiceLabel(w, mode), used = new Set([label(word)]), wrong = [];
  const others = state.words.filter((w) => w.level === word.level && w !== word && hasKoreanMeaning(w));
  for (let tries = 0; wrong.length < 3 && tries < 200 && others.length; tries++) {
    const w = others[Math.floor(Math.random() * others.length)];
    if (!used.has(label(w))) { used.add(label(w)); wrong.push(w); }
  }
  const options = [word, ...wrong];
  for (let i = options.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [options[i], options[j]] = [options[j], options[i]]; }
  els.choices.replaceChildren(...options.map((w, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "choice"; b.lang = mode === "meaning" ? "ko" : "ja";
    const n = document.createElement("span"); n.className = "choice-no"; n.textContent = String(i + 1); n.setAttribute("aria-hidden", "true");
    b.append(n, document.createTextNode(label(w)));
    b.addEventListener("click", () => choose(b, w === word));
    if (w === word) b.dataset.right = "1";
    return b;
  }));
  els.choices.querySelector(".choice")?.focus({ preventScroll: true });
}
function choose(button, correct) {
  if (!state.current || state.revealed) return;
  els.choices.querySelectorAll(".choice").forEach((b) => { b.disabled = true; if (b.dataset.right) b.classList.add("is-right"); });
  if (!correct) button.classList.add("is-wrong");
  finish(state.current, correct);
}
function finish(word, correct) {
  state.revealed = true; displayAnswer();
  session.record(word, correct);
  if (correct) { state.score += 1; if (els.score) els.score.textContent = state.score; saveScoreCookie(); els.feedback.textContent = "정답이에요! 잘했어요."; els.feedback.className = "feedback correct"; }
  else { els.feedback.textContent = "정답을 확인해 보세요. 모르는 단어에 모아 둘게요."; els.feedback.className = "feedback incorrect"; }
  updateSaveButton();
  if (state.mode !== "type") els.next.focus({ preventScroll: true });
}
function setMode(mode) {
  if (!MODES.includes(mode)) return;
  state.mode = mode;
  try { localStorage.setItem(MODE_KEY, mode); } catch (error) {}
  document.querySelectorAll('.menu-item[data-mode]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
  if (!state.current) return;
  if (state.revealed) pickWord(); else showQuestion();
}
function selectLevel(level, keepUrl) {
  if (session.active || (!keepUrl && location.search)) session.leave();
  state.level = level; state.seen.clear(); els.buttons.forEach((button) => button.classList.toggle("active", button.dataset.level === level)); pickWord();
}
els.buttons.forEach((button) => button.addEventListener("click", () => selectLevel(button.dataset.level)));
els.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.current || state.revealed) return;
  const word = state.current;
  const answer = normalise(els.answer.value);
  let correct = answerCandidates(word.word).includes(answer) || answerCandidates(word.reading).includes(answer);
  if (!correct && answer) {
    els.feedback.textContent = "번역 서비스로 확인 중이에요..."; els.feedback.className = "feedback"; els.check.disabled = true;
    try {
      const analysis = await analyseMeaning(answer, word.korean);
      correct = analysis.correct;
      if (!analysis.exists) { els.feedback.textContent = "번역 서비스에서 확인되지 않는 표현이에요. 표기를 다시 확인해 주세요."; els.feedback.className = "feedback incorrect"; return; }
    } catch (error) { els.feedback.textContent = "번역 서비스 확인에 실패했어요. 잠시 후 다시 시도해 주세요."; els.feedback.className = "feedback incorrect"; return; }
    finally { els.check.disabled = false; }
  }
  if (state.current !== word || state.revealed) return;   // 확인하는 사이 다음 단어로 넘어갔으면 무시
  finish(word, correct);
});
els.save.addEventListener("click", () => { if (!state.current) return; const saved = savedWords(), key = wordKey(state.current); if (saved.has(key)) saved.delete(key); else saved.add(key); saveSavedWords(saved); updateSaveButton(); });
els.hint.addEventListener("click", () => { if (!state.current) return; const chars = [...state.current.word]; els.answer.placeholder = `힌트: ${chars[0]}${"○".repeat(Math.max(0, chars.length - 1))}`; });
els.next.addEventListener("click", () => {
  // 모아서 풀기 중 답하지 않고 넘기면 이번 결과의 "다시 볼 단어"에 넣는다 (모르는 단어 목록에는 답을 틀렸을 때만 넣는다)
  if (session.active && !state.revealed) session.skip(state.current);
  pickWord();
});
state.score = readScoreCookie();
// 메뉴: 퀴즈 방식 바꾸기, 설정 창 열기 (설정 창은 /shared/nav.js 의 ND.settings)
document.querySelectorAll(".menu-item[data-mode]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
document.querySelectorAll(".menu-item[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === state.mode)));
if (window.ND && ND.settings && ND.settings.on) { $("menu-settings").hidden = false; $("menu-settings").addEventListener("click", () => ND.settings.open()); }
// 보기는 숫자 1~4로도 고른다 (입력칸에 쓰는 중이면 무시)
document.addEventListener("keydown", (event) => {
  if (els.choices.hidden || state.revealed || event.altKey || event.ctrlKey || event.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
  const b = els.choices.querySelectorAll(".choice")[Number(event.key) - 1];
  if (b) { event.preventDefault(); b.click(); }
});
if (els.score) els.score.textContent = state.score;
session.updateLink();
if (!session.fromUrl()) { const level = session.urlLevel(); if (level) selectLevel(level, true); else pickWord(); }
$("tutorial-start")?.addEventListener("click", closeTutorial);
$("tutorial-close")?.addEventListener("click", closeTutorial);
$("tutorial-dismiss")?.addEventListener("change", (event) => { if (event.target.checked) saveTutorialPreference(); });
openTutorial();
// 로그인한 계정에서 더 새 기록을 받으면(/shared/sync.js) 맞힌 개수·저장 버튼·모르는 단어 수를 다시 그린다
window.addEventListener("nd:synced", () => { state.score = Math.max(state.score, readScoreCookie()); if (els.score) els.score.textContent = state.score; if (state.current && state.revealed) updateSaveButton(); session.updateLink(); });
