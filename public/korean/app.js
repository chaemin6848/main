/* 単語一枚 — 일본어 단어를 보고 한국어로 답하는 퀴즈 (/japanese/app.js의 방향을 뒤집은 것) */
const state = { words: (window.JLPT_VOCABULARY || []).filter(KO.hasKorean), level: "N5", current: null, seen: new Set(), score: 0, revealed: false };
const $ = (id) => document.getElementById(id);
const els = { buttons: document.querySelectorAll(".level-btn"), badge: $("level-badge"), count: $("word-count"), word: $("meaning"), reading: $("reading"), gloss: $("english-gloss"), form: $("answer-form"), answer: $("answer"), check: $("check-button"), feedback: $("feedback"), reveal: $("answer-reveal"), save: $("save-word-button"), hint: $("hint-button"), next: $("next-button"), score: $("score"), prompt: $("prompt-label"), choices: $("choices") };

/* ---------- 정답 판정 ---------- */
// 활용 어미를 떼어 어간끼리 비교한다: 밟다 / 밟아요 / 밟습니다 → 밟, 공부하다 / 공부해요 / 공부 → 공부
const ENDINGS = /(습니다|ㅂ니다|입니다|이에요|예요|이다|어요|아요|해요|해|하다|합니다|한다|요|다)$/;
function forms(value) {
  const full = KO.bare(value);
  const out = new Set([full]);
  const stem = full.replace(ENDINGS, "");
  if (stem && stem !== full) out.add(stem);
  return out;
}
function exactMatch(answer, word) {
  const given = forms(answer);
  return KO.meanings(word.korean).some((meaning) => [...forms(meaning)].some((form) => given.has(form)));
}
// 일본어 쪽 정답 후보: 표제어와 읽기 (～, 괄호 제외)
function japaneseForms(word) {
  return [word.word, word.reading].flatMap((value) => (value || "").split(/[,，、/;；]/))
    .map((value) => value.normalize("NFKC").replace(/\([^)]*\)/g, "").replace(/[~～〜]/g, "").trim())
    .filter((value) => value && (/[一-龯々]/.test(value) || value.length >= 2));
}
// 사전 뜻과 표기가 다를 때: 입력한 한국어를 일본어로 번역해 문제 단어가 나오면 정답으로 인정한다
async function analyseMeaning(answer, word) {
  if (!/[가-힣]/.test(answer)) return { exists: false, correct: false };
  const response = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(answer)}&langpair=ko|ja`);
  if (!response.ok) throw new Error("Translation request failed");
  const data = await response.json();
  const translated = (data.responseData?.translatedText || "").normalize("NFKC");
  const exists = Boolean(translated && data.responseStatus === 200 && !/[가-힣]/.test(translated));
  return { exists, correct: exists && japaneseForms(word).some((form) => translated.includes(form)) };
}

/* ---------- 화면 ---------- */
function pool() { return state.words.filter((word) => word.level === state.level); }
function setEnabled(enabled) { [els.answer, els.check, els.hint, els.next].forEach((item) => { item.disabled = !enabled; }); }
function el(tag, props = {}, text = "") { const node = document.createElement(tag); Object.assign(node, props); if (text) node.textContent = text; return node; }
function displayAnswer() {
  const word = state.current; if (!word) return;
  els.reveal.replaceChildren();
  const answer = el("div");
  answer.append(el("span", { className: "reveal-label" }, "正解"), el("strong", { lang: "ko", id: "japanese-word" }, KO.firstMeaning(word.korean)));
  const others = KO.meanings(word.korean).slice(1);
  if (others.length) answer.append(el("span", { className: "other-meanings", lang: "ko" }, `ほかに · ${others.join(", ")}`));
  els.reveal.append(answer);
  els.reveal.hidden = false;
}
// 単語帳タブの★と同じ: 押すたびに追加・削除し、状態は★/☆と aria-pressed だけで伝える
function updateSaveButton() {
  const saved = KO.readSet(KO.SAVED_KEY).has(KO.wordKey(state.current));
  els.save.hidden = false; els.save.setAttribute("aria-pressed", String(saved)); els.save.firstElementChild.textContent = saved ? "★" : "☆";
}
function feedback(text, kind = "") { els.feedback.textContent = text; els.feedback.className = `feedback ${kind}`.trim(); }
/* ---------- 課で学ぶ・テストだけ解く・まとめて解く: /shared/quizsession.js, 課の段階の記録: /shared/unitsteps.js ---------- */
const steps = NDSteps.create({ lang: "ja", target: "ko", keys: { steps: "nihongodic_ko_unit_steps", checked: KO.CHECKED_KEY, last: "nihongodic_ko_unit_last" },
  store: { read: KO.readSet, save: KO.saveSet }, wordKey: KO.wordKey });
// 案内は、最初のカードや問題を見てからタブの画面に戻ったときに一度だけ出す(12月23日。以前は開いてすぐ出て最初の画面を隠していた)
let studiedHere = false;
window.addEventListener("nd:session-start", () => { studiedHere = true; });
const session = NDQuizSession.create({
  lang: "ja",
  words: state.words,
  levelName: KO.levelName,
  // 課は単語帳タブと同じ定義・同じ単語リストで作る
  lessons: (level) => NDLessons.build(level, state.words.filter((word) => word.level === level), { lang: "ja", target: "ko" }),
  wordKey: KO.wordKey,
  keys: { saved: KO.SAVED_KEY, wrong: KO.WRONG_KEY, prefs: "nihongodic_ko_test_prefs" },
  store: { read: KO.readSet, save: KO.saveSet },
  wordbook: "/korean/?tab=words",
  steps,
  // 単語帳タブ: 以前の /tangocho ページと同じ一覧 (課・覚えたチェック・★・わからない単語・検索)
  wordList: () => ({
    lang: "ja",
    words: (window.JLPT_VOCABULARY || []).filter(KO.hasKorean),
    levels: KO.LEVELS,
    levelLabel: KO.levelName,
    keys: { saved: KO.SAVED_KEY, checked: KO.CHECKED_KEY, wrong: KO.WRONG_KEY },
    defaultLevel: "N5",
    searchAllLevels: true,
    placeholder: "ハングル・日本語・読みで検索", searchLabel: "単語検索",
    lessons: (level, list) => (KO.LEVELS.includes(level) ? NDLessons.build(level, list, { lang: "ja", target: "ko" }) : null),
    steps,
    collectionLink: (kind, list) => (kind === "wrong"
      ? { href: "/korean/?mode=wrong", text: `わからない単語 ${list.length}語をまとめて解く →` }
      : { href: "/korean/?mode=saved", text: `マイ単語帳 ${list.length}語をまとめて解く →` }),
    store: { read: KO.readSet, save: KO.saveSet },
    search: (w) => ({ exact: [...KO.meanings(w.korean), w.word, w.reading], contains: [w.korean, w.word, w.reading], extra: [w.english] }),
    row: (w) => ({
      head: KO.firstMeaning(w.korean), headLang: "ko",
      sub: KO.meanings(w.korean).slice(1).join(", "), subLang: "ko",
      meaning: jaLabel(w), meaningLang: "ja",
      small: w.english || ""
    })
  }),
  // 初めての人の最初の画面: 単語カード一枚 (/shared/quizsession.js paintToday)
  today: {
    title: "今日の一枚", unit: (level) => `${level} 第1課`, flip: "カードを押すと意味が見えます", go: "今日の一枚を始める →", goNote: (n) => `このカードから${n}枚を覚えます`,
    free: () => "ログインなしで無料で始められます"
  },
  onTab: () => { if (studiedHere) openTutorial(); },
  missed: (word) => ({ head: KO.firstMeaning(word.korean), headLang: "ko", sub: jaLabel(word) }),
  onStart: (s) => { if (s.level) state.level = s.level; els.buttons.forEach((button) => button.classList.toggle("active", button.dataset.level === s.level)); },
  show: (word) => { state.current = word; state.revealed = false; showQuestion(); },
  onMode: () => { if (state.current && !state.revealed) showQuestion(); },
  random: (level) => selectLevel(level)
});
function jaLabel(word) { return word.reading && word.reading !== word.word ? `${word.word}（${word.reading}）` : word.word; }
function pickWord() {
  if (session.active) { session.next(); return; }
  const choices = pool();
  els.badge.textContent = KO.levelName(state.level);
  els.count.textContent = choices.length ? `${choices.length.toLocaleString()}語からランダム` : "単語データなし";
  if (!choices.length) {
    state.current = null; els.word.textContent = "このレベルの単語が見つかりません。"; els.reading.textContent = ""; els.gloss.textContent = "";
    els.reveal.hidden = true; els.save.hidden = true; feedback(""); setEnabled(false); return;
  }
  let candidates = choices.filter((word) => !state.seen.has(KO.wordKey(word)));
  if (!candidates.length) { state.seen.clear(); candidates = choices; }
  const word = candidates[Math.floor(Math.random() * candidates.length)];
  state.current = word; state.seen.add(KO.wordKey(word)); state.revealed = false;
  showQuestion();
}
// 方式ごとの問題: 入力(日本語 → ハングルで書く)、四択(日本語 → 韓国語を選ぶ)、意味当て(韓国語 → 日本語の意味を選ぶ)
const PROMPTS = { type: "この言葉を韓国語で言うと？", pick: "この言葉の韓国語を選びましょう", meaning: "この韓国語の意味を選びましょう" };
function showQuestion() {
  const word = state.current, mode = session.mode, typing = mode === "type";
  els.prompt.textContent = PROMPTS[mode];
  if (mode === "meaning") {
    els.word.textContent = KO.firstMeaning(word.korean); els.word.lang = "ko"; els.reading.textContent = ""; els.gloss.textContent = "";
  } else {
    els.word.textContent = word.word; els.word.lang = "ja";
    els.reading.textContent = word.reading && word.reading !== word.word ? word.reading : "";
    els.gloss.textContent = word.english ? `EN · ${word.english}` : "";
  }
  els.answer.value = ""; els.answer.placeholder = "ハングルで入力してください";
  feedback(""); els.reveal.hidden = true; els.save.hidden = true; setEnabled(true);
  els.form.hidden = !typing; els.hint.hidden = !typing;
  if (typing) { els.choices.hidden = true; els.choices.replaceChildren(); els.answer.focus(); }
  else if (mode === "pick") session.choices(word, (w) => KO.firstMeaning(w.korean), "ko", (correct) => finish(word, correct));
  else session.choices(word, jaLabel, "ja", (correct) => finish(word, correct));
}
// 答え合わせの後: 正解を見せ、記録(わからない単語・課の段階)し、正解数と案内を出す
function finish(word, correct) {
  state.revealed = true; displayAnswer();
  session.record(word, correct);
  if (correct) { state.score += 1; if (els.score) els.score.textContent = state.score; KO.set(KO.SCORE_KEY, String(state.score)); feedback("正解です！ よくできました。", "correct"); }
  else feedback("正解を確認してみましょう。わからない単語に入れておきます。", "incorrect");
  updateSaveButton();
  if (session.mode !== "type") els.next.focus();
}
// レベルを選ぶとテストを新しく始める。問題数が「続ける」ならランダムに出し続ける
function selectLevel(level, keepUrl) {
  if (session.active || (!keepUrl && location.search)) session.leave();
  state.level = level; state.seen.clear(); els.buttons.forEach((button) => button.classList.toggle("active", button.dataset.level === level));
  if (!session.startTest(level)) pickWord();
}

els.buttons.forEach((button) => button.addEventListener("click", () => (session.atHome ? session.pickLevel(button.dataset.level) : selectLevel(button.dataset.level))));
session.controls(() => { if (!session.atHome) selectLevel(state.level); });
els.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.current || state.revealed) return;
  const word = state.current;
  const answer = els.answer.value.trim();
  if (!answer) { feedback("ハングルで答えを入力してください。", "incorrect"); return; }
  let correct = exactMatch(answer, state.current);
  if (!correct) {
    if (!/[가-힣]/.test(answer)) { feedback("ハングルで入力してください。韓国語キーボードを追加すると入力できます。", "incorrect"); return; }
    feedback("翻訳サービスで確認しています…"); els.check.disabled = true;
    try {
      const analysis = await analyseMeaning(answer, state.current);
      if (!analysis.exists) { feedback("翻訳サービスで確認できない表現です。つづりをもう一度確認してください。", "incorrect"); return; }
      correct = analysis.correct;
    } catch (error) { feedback("翻訳サービスに接続できませんでした。しばらくしてからもう一度お試しください。", "incorrect"); return; }
    finally { els.check.disabled = false; }
  }
  if (state.current !== word || state.revealed) return;   // 確認中に次の単語へ進んだら無視
  finish(word, correct);
});
els.save.addEventListener("click", () => { if (!state.current) return; const saved = KO.readSet(KO.SAVED_KEY), key = KO.wordKey(state.current); if (saved.has(key)) saved.delete(key); else saved.add(key); KO.saveSet(KO.SAVED_KEY, saved); updateSaveButton(); });
els.hint.addEventListener("click", () => {
  if (!state.current) return;
  const chars = [...KO.firstMeaning(state.current.korean).replace(/\([^)]*\)/g, "").replace(/[~～]/g, "").trim()];
  els.answer.placeholder = `ヒント：${chars[0]}${chars.slice(1).map((c) => (c === " " ? " " : "○")).join("")}`;
});
els.next.addEventListener("click", () => {
  // まとめて解く途中で答えずに進んだら、今回の結果の「見直す単語」に入れる
  if (session.active && !state.revealed) session.skip(state.current);
  pickWord();
});

/* ---------- 튜토리얼 ---------- */
const dialog = $("tutorial-dialog");
// 튜토리얼은 처음 한 번만: 어떻게 닫든(버튼·×·Esc) 닫히면 다시 띄우지 않는다
function openTutorial() { const dialog = $("tutorial-dialog"); if (dialog && !dialog.open && !KO.get(KO.TUTORIAL_KEY)) { dialog.showModal(); $("tutorial-start").focus(); } }
function closeTutorial() { dialog.close(); }
dialog?.addEventListener("close", () => KO.set(KO.TUTORIAL_KEY, "1"));
$("tutorial-start").addEventListener("click", closeTutorial);
$("tutorial-close").addEventListener("click", closeTutorial);

state.score = KO.readScore();
if (els.score) els.score.textContent = state.score;
session.updateLink();
if (!session.fromUrl() && session.urlLevel()) selectLevel(session.urlLevel(), true);

// ログインしたアカウントから新しい記録を受け取ったら(/shared/sync.js) 正解数と保存ボタンを描き直す
window.addEventListener("nd:synced", () => { state.score = Math.max(state.score, KO.readScore()); if (els.score) els.score.textContent = state.score; if (state.current && state.revealed) updateSaveButton(); session.updateLink(); session.paintChrome(); });
