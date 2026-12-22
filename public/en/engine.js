/* Wordcard — 영어 화자용 단어 퀴즈·사전 공통 엔진 (/en/japanese, /en/korean).
   단어 한 장(/japanese)·単語一枚(/korean)과 같은 방식: 뜻을 보고 답을 입력한다. 여기서는 영어 뜻을 보고 일본어 또는 한국어로 답한다.
   페이지가 먼저 window.WORDCARD = { target: "ja" | "ko", page: "quiz" } 를 정한다. 단어 사전(예전 /en/wordbook)은 퀴즈 첫 화면의 Word list 탭이다.
   단어 데이터는 /japanese/vocabulary.js(JLPT 단어 + 한국어·영어 뜻)를 그대로 쓴다. */
(function () {
  const CFG = window.WORDCARD || {};
  const JA = CFG.target === "ja";
  const PREFIX = JA ? "nihongodic_enja_" : "nihongodic_enko_";
  const KEYS = { score: PREFIX + "correct_answers", saved: PREFIX + "my_words", checked: PREFIX + "checked_words", wrong: PREFIX + "wrong_words", tutorial: PREFIX + "tutorial_hidden" };
  const MAX_AGE = 60 * 60 * 24 * 365;
  const LEVELS = ["N5", "N4", "N3", "N2", "N1"];
  // 일본어는 영어권 학습자에게도 익숙한 JLPT 이름 그대로, 한국어는 JLPT가 한국어 난이도가 아니므로 Lv.1~5
  const levelName = (level) => (JA ? `JLPT ${level}` : `Lv.${LEVELS.indexOf(level) + 1}`);
  const shortLevel = (level) => (JA ? level : `Lv.${LEVELS.indexOf(level) + 1}`);

  /* ---------- 저장 ---------- */
  function readCookie(name) { return document.cookie.split("; ").find((item) => item.startsWith(`${name}=`))?.slice(name.length + 1) || ""; }
  function get(name) { try { return localStorage.getItem(name); } catch (error) { const c = readCookie(name); return c ? decodeURIComponent(c) : null; } }
  function set(name, value) {
    try { localStorage.setItem(name, value); }
    catch (error) { document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${MAX_AGE}; Path=/; SameSite=Lax`; }
  }
  function readSet(name) { try { const list = JSON.parse(get(name) || "[]"); return new Set(Array.isArray(list) ? list : []); } catch (error) { return new Set(); } }
  function saveSet(name, values) { set(name, JSON.stringify([...values])); }
  function readScore() { const n = Number.parseInt(get(KEYS.score), 10); return Number.isSafeInteger(n) && n >= 0 ? n : 0; }
  const wordKey = (word) => `${word.level}:${word.word}:${word.reading || ""}`;

  /* ---------- 뜻 다루기 ---------- */
  const split = (value = "") => value.split(/[,，、/;；]/).map((m) => m.trim()).filter(Boolean);
  const koMeanings = (value = "") => split(value).filter((m) => /[가-힣]/.test(m));
  const koFirst = (value = "") => koMeanings(value)[0] || value.trim();
  const hasKorean = (word) => typeof word.korean === "string" && /[가-힣]/.test(word.korean);
  const hasEnglish = (word) => typeof word.english === "string" && /[A-Za-z]/.test(word.english);

  // 영어 뜻 비교용: 소문자, 괄호 설명·앞의 to/a/the·끝 문장부호를 뗀다 ("to cool (down)" → "cool")
  function enForms(value = "") {
    return split(value.toLowerCase().replace(/\([^)]*\)/g, "")).map((m) => m.replace(/^(to|a|an|the)\s+/, "").replace(/[.!?~"']/g, "").replace(/\s+/g, " ").trim()).filter((m) => m.length >= 2);
  }
  function englishMatches(translated, english) {
    const given = enForms(translated);
    const want = enForms(english);
    return given.some((g) => want.some((w) => g === w || (w.length >= 3 && new RegExp(`(^|\\W)${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\W|$)`).test(g))));
  }

  /* ---------- 일본어 답: 가나·한자, 또는 로마자 ---------- */
  const H2R = { "あ":"a","い":"i","う":"u","え":"e","お":"o","か":"ka","き":"ki","く":"ku","け":"ke","こ":"ko","が":"ga","ぎ":"gi","ぐ":"gu","げ":"ge","ご":"go",
    "さ":"sa","し":"shi","す":"su","せ":"se","そ":"so","ざ":"za","じ":"ji","ず":"zu","ぜ":"ze","ぞ":"zo","た":"ta","ち":"chi","つ":"tsu","て":"te","と":"to",
    "だ":"da","ぢ":"ji","づ":"zu","で":"de","ど":"do","な":"na","に":"ni","ぬ":"nu","ね":"ne","の":"no","は":"ha","ひ":"hi","ふ":"fu","へ":"he","ほ":"ho",
    "ば":"ba","び":"bi","ぶ":"bu","べ":"be","ぼ":"bo","ぱ":"pa","ぴ":"pi","ぷ":"pu","ぺ":"pe","ぽ":"po","ま":"ma","み":"mi","む":"mu","め":"me","も":"mo",
    "や":"ya","ゆ":"yu","よ":"yo","ら":"ra","り":"ri","る":"ru","れ":"re","ろ":"ro","わ":"wa","ゐ":"i","ゑ":"e","を":"o","ん":"n","ゔ":"vu",
    "ぁ":"a","ぃ":"i","ぅ":"u","ぇ":"e","ぉ":"o","ゃ":"ya","ゅ":"yu","ょ":"yo","ゎ":"wa" };
  const YOON = { "ゃ":"a","ゅ":"u","ょ":"o" };
  const toHira = (s = "") => s.normalize("NFKC").replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  function toRomaji(kana = "") {
    const s = toHira(kana);
    let out = "";
    for (let i = 0; i < s.length; i++) {
      const c = s[i], next = s[i + 1];
      if (c === "っ") { const r = H2R[next] || ""; out += r.startsWith("ch") ? "t" : r[0] || ""; continue; }
      if (c === "ー") { const v = out.match(/[aeiou]$/); out += v ? v[0] : ""; continue; }
      if (next && YOON[next] && H2R[c] && /i$/.test(H2R[c])) {
        const base = H2R[c];
        out += /^(shi|chi|ji)$/.test(base) ? base.slice(0, -1) + YOON[next] : base.slice(0, -1) + "y" + YOON[next];
        i++; continue;
      }
      out += H2R[c] != null ? H2R[c] : c;
    }
    return out;
  }
  // 훈령식·헵번식, 장음 표기(ou, ō), ん(nn, n') 차이를 한 형태로 맞춘다
  function romajiKey(value = "") {
    return value.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[\s\-'’.~]/g, "")
      .replace(/sy([auo])/g, "sh$1").replace(/(ty|cy)([auo])/g, "ch$2").replace(/(zy|jy|dy)([auo])/g, "j$2")
      .replace(/si/g, "shi").replace(/ti/g, "chi").replace(/tu/g, "tsu").replace(/(?<![sc])hu/g, "fu").replace(/zi|di/g, "ji").replace(/du/g, "zu")
      .replace(/wo/g, "o").replace(/tch/g, "cch").replace(/nn/g, "n").replace(/m(?=[bpm])/g, "n")
      .replace(/ou|oo/g, "o").replace(/uu/g, "u").replace(/aa/g, "a").replace(/ii/g, "i").replace(/ee/g, "e");
  }
  const jaNorm = (value = "") => value.normalize("NFKC").trim().replace(/\s/g, "");
  function jaCandidates(value = "") {
    return [...new Set(split(value).flatMap((c) => { const f = jaNorm(c); return [f, f.replace(/[~～〜()（）]/g, ""), f.replace(/[(（][^)）]*[)）]/g, "").replace(/[~～〜]/g, "")]; }))].filter(Boolean);
  }
  function jaExact(answer, word) {
    const a = jaNorm(answer);
    if (!a) return false;
    if (/^[\x20-\x7eÀ-ſ]+$/.test(answer.trim())) {
      // 로마자로 답한 경우: 읽기를 로마자로 바꿔 비교
      const key = romajiKey(a);
      // 끝의 は는 조사처럼 wa로도 읽는다 (こんにちは → konnichiwa)
      return jaCandidates(word.reading || word.word).some((r) => /[ぁ-ゖァ-ヺ]/.test(r) && [toRomaji(r), toRomaji(r).replace(/ha$/, "wa")].some((x) => romajiKey(x) === key));
    }
    const ah = toHira(a);
    return jaCandidates(word.word).includes(a) || jaCandidates(word.reading).some((r) => toHira(r) === ah) || jaCandidates(word.word).some((w) => toHira(w) === ah);
  }

  /* ---------- 한국어 답: 활용 어미를 떼고 어간 비교 ---------- */
  const KO_END = /(습니다|ㅂ니다|입니다|이에요|예요|이다|어요|아요|해요|해|하다|합니다|한다|요|다)$/;
  const koBare = (value = "") => value.normalize("NFKC").replace(/\([^)]*\)/g, "").replace(/[~～〜.!?。·]/g, "").replace(/\s/g, "");
  function koForms(value) { const full = koBare(value); const out = new Set([full]); const stem = full.replace(KO_END, ""); if (stem && stem !== full) out.add(stem); return out; }
  function koExact(answer, word) { const given = koForms(answer); return koMeanings(word.korean).some((m) => [...koForms(m)].some((f) => given.has(f))); }

  // 사전과 표기가 달라도 뜻이 같으면 정답: 답을 영어로 번역해 문제의 영어 뜻과 비교한다
  async function translateCheck(answer, word) {
    const pair = JA ? "ja|en" : "ko|en";
    const response = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(answer)}&langpair=${pair}`);
    if (!response.ok) throw new Error("Translation request failed");
    const data = await response.json();
    const translated = (data.responseData?.translatedText || "").trim();
    const exists = Boolean(translated && data.responseStatus === 200 && /[A-Za-z]/.test(translated) && translated.toLowerCase() !== answer.toLowerCase());
    return { exists, correct: exists && englishMatches(translated, word.english) };
  }

  const words = (window.JLPT_VOCABULARY || []).filter((w) => hasEnglish(w) && (JA || hasKorean(w)));
  // 단원: 퀴즈와 단어 사전이 같은 정의(/japanese/lessons.js)·같은 단어 목록으로 만들어야 "Practice this lesson"이 같은 단어로 이어진다
  const lessonsOf = (level) => NDLessons.build(level, words.filter((w) => w.level === level), { lang: "en", target: CFG.target });
  const QUIZ_URL = JA ? "/en/japanese/" : "/en/korean/", LIST_URL = QUIZ_URL + "?tab=words";   // 단어 사전은 퀴즈 첫 화면의 Word list 탭
  const $ = (id) => document.getElementById(id);
  function el(tag, props = {}, text = "") { const node = document.createElement(tag); Object.assign(node, props); if (text) node.textContent = text; return node; }

  // 단원 학습 단계 (/shared/unitsteps.js): Study → Multiple choice → Match the meaning → Type. 퀴즈와 단어 사전이 같은 기록을 쓴다
  function unitSteps() {
    return NDSteps.create({ lang: "en", target: JA ? "ja" : "ko", keys: { steps: PREFIX + "unit_steps", checked: KEYS.checked, last: PREFIX + "unit_last" },
      store: { read: readSet, save: saveSet }, wordKey });
  }

  /* ====================== 퀴즈 ====================== */
  function quiz() {
    const state = { level: "N5", current: null, seen: new Set(), score: readScore(), revealed: false };
    const els = { buttons: document.querySelectorAll(".level-btn"), badge: $("level-badge"), count: $("word-count"), prompt: $("meaning"), label: $("prompt-label"), gloss: $("english-gloss"), choices: $("choices"), form: $("answer-form"), answer: $("answer"), check: $("check-button"), feedback: $("feedback"), reveal: $("answer-reveal"), save: $("save-word-button"), hint: $("hint-button"), next: $("next-button"), score: $("score") };
    const PLACEHOLDER = JA ? "Type in kana, kanji or romaji" : "Type in Hangul";
    const pool = () => words.filter((w) => w.level === state.level);
    const setEnabled = (on) => [els.answer, els.check, els.hint, els.next].forEach((b) => { b.disabled = !on; });
    const feedback = (text, kind = "") => { els.feedback.textContent = text; els.feedback.className = `feedback ${kind}`.trim(); };

    function displayAnswer() {
      const w = state.current; els.reveal.replaceChildren();
      const box = el("div");
      box.append(el("span", { className: "reveal-label" }, "Answer"));
      if (JA) {
        box.append(el("strong", { lang: "ja", id: "japanese-word" }, w.word));
        const reading = w.reading && w.reading !== w.word ? w.reading : "";
        box.append(el("span", { className: "other-meanings", lang: "ja" }, [reading, toRomaji(w.reading || w.word)].filter(Boolean).join(" · ")));
      } else {
        box.append(el("strong", { lang: "ko", id: "japanese-word" }, koFirst(w.korean)));
        const others = koMeanings(w.korean).slice(1);
        if (others.length) box.append(el("span", { className: "other-meanings", lang: "ko" }, `Also · ${others.join(", ")}`));
      }
      els.reveal.append(box);
      if (JA && w.example) {
        const ex = el("div", { className: "example" });
        ex.append(el("span", { className: "reveal-label" }, "Example"), el("p", { lang: "ja" }, w.example));
        els.reveal.append(ex);
      }
      els.reveal.hidden = false;
    }
    // 단어 사전의 ★과 같은 모양·동작: 누를 때마다 넣고 빼며, 상태는 ★/☆와 aria-pressed로만 알린다
    function updateSave() { const saved = readSet(KEYS.saved).has(wordKey(state.current)); els.save.hidden = false; els.save.setAttribute("aria-pressed", String(saved)); els.save.firstElementChild.textContent = saved ? "★" : "☆"; }
    /* Practice sets (lesson · missed words · My words): /shared/quizsession.js */
    // The guide waits until the first card or question has been seen, then shows once on the way back to a tab
    let studiedHere = false;
    window.addEventListener("nd:session-start", () => { studiedHere = true; });
    const openTutorial = () => { const d = $("tutorial-dialog"); if (d && !d.open && !get(KEYS.tutorial)) { d.showModal(); $("tutorial-start").focus(); } };
    const session = NDQuizSession.create({
      lang: "en", words, levelName: shortLevel, lessons: lessonsOf, wordKey,
      keys: { saved: KEYS.saved, wrong: KEYS.wrong, prefs: PREFIX + "test_prefs" }, store: { read: readSet, save: saveSet },
      wordbook: LIST_URL,
      steps: unitSteps(),
      wordList: listConfig,
      // First visit: one word card (/shared/quizsession.js paintToday)
      today: {
        title: "Today's card", unit: (level) => `${level} · Lesson 1`, flip: "Tap the card to see the meaning", go: "Start today's card →", goNote: (n) => `Learn ${n} cards, starting with this one`,
        free: () => "Free to start, no login needed"
      },
      onTab: () => { if (studiedHere) openTutorial(); },
      missed: (w) => (JA
        ? { head: w.word, headLang: "ja", sub: `${w.reading && w.reading !== w.word ? `${w.reading} · ` : ""}${w.english}` }
        : { head: koFirst(w.korean), headLang: "ko", sub: w.english }),
      onStart: (s) => { if (s.level) state.level = s.level; els.buttons.forEach((x) => x.classList.toggle("active", x.dataset.level === s.level)); },
      show: (w) => { state.current = w; state.revealed = false; show(); },
      onMode: () => { if (state.current && !state.revealed) show(); },
      random: (level) => selectLevel(level)
    });
    // Choosing a level starts a new test; with "Endless" it keeps giving random words
    function selectLevel(level, keepUrl) {
      if (session.active || (!keepUrl && location.search)) session.leave();
      state.level = level; state.seen.clear(); els.buttons.forEach((x) => x.classList.toggle("active", x.dataset.level === level));
      if (!session.startTest(level)) pick();
    }
    function pick() {
      if (session.active) { session.next(); return; }
      const choices = pool();
      els.badge.textContent = levelName(state.level);
      els.count.textContent = choices.length ? `Random from ${choices.length.toLocaleString("en")} words` : "No words";
      if (!choices.length) { state.current = null; els.prompt.textContent = "No words at this level yet."; setEnabled(false); return; }
      let candidates = choices.filter((w) => !state.seen.has(wordKey(w)));
      if (!candidates.length) { state.seen.clear(); candidates = choices; }
      const w = candidates[Math.floor(Math.random() * candidates.length)];
      state.current = w; state.seen.add(wordKey(w)); state.revealed = false;
      show();
    }
    // Each mode: type (English → type the word), pick (English → pick the word), meaning (the word → pick the English)
    const target = (w) => (JA ? w.word : koFirst(w.korean));
    const PROMPTS = JA
      ? { type: "What is this in Japanese?", pick: "Pick the Japanese for this", meaning: "What does this Japanese mean?" }
      : { type: "What is this in Korean?", pick: "Pick the Korean for this", meaning: "What does this Korean mean?" };
    // Type questions can be answered with the keyboard or by writing the kanji with no guide (/shared/kanjiwrite.js, Japanese only)
    const typeIn = JA && window.NDKanjiWrite ? NDKanjiWrite.typeSwitch({ lang: "en", form: els.form,
      onAnswer: (ok) => { if (state.current && !state.revealed) finish(state.current, ok); },
      canSwitch: () => !!state.current && !state.revealed && session.mode === "type", focus: () => els.answer.focus() }) : null;
    function show() {
      const w = state.current, mode = session.mode, typing = mode === "type";
      els.label.textContent = PROMPTS[mode];
      if (mode === "meaning") {
        els.prompt.textContent = target(w); els.prompt.lang = JA ? "ja" : "ko";
        els.gloss.textContent = JA ? [w.reading && w.reading !== w.word ? w.reading : "", toRomaji(w.reading || w.word)].filter(Boolean).join(" · ") : "";
      } else { els.prompt.textContent = w.english; els.prompt.lang = "en"; els.gloss.textContent = ""; }
      els.answer.value = ""; els.answer.placeholder = PLACEHOLDER;
      feedback(""); els.reveal.hidden = true; els.save.hidden = true; setEnabled(true);
      els.form.hidden = !typing; els.hint.hidden = !typing;
      if (!typing && typeIn) typeIn.hide();
      if (typing) { els.choices.hidden = true; els.choices.replaceChildren(); if (typeIn) typeIn.show(w); else els.answer.focus(); }
      else if (mode === "pick") session.choices(w, target, JA ? "ja" : "ko", (ok) => finish(w, ok));
      else session.choices(w, (x) => x.english, "en", (ok) => finish(w, ok));
    }
    function finish(word, correct) {
      state.revealed = true; displayAnswer(); if (typeIn) typeIn.lock();
      session.record(word, correct);
      if (correct) { state.score += 1; if (els.score) els.score.textContent = state.score; set(KEYS.score, String(state.score)); feedback("Correct! Nice work.", "correct"); }
      else feedback("Here's the answer — added to Missed words.", "incorrect");
      updateSave();
      if (session.mode !== "type" || (typeIn && typeIn.writing())) els.next.focus();
    }
    els.buttons.forEach((b) => b.addEventListener("click", () => (session.atHome ? session.pickLevel(b.dataset.level) : selectLevel(b.dataset.level))));
    session.controls(() => { if (!session.atHome) selectLevel(state.level); });
    els.form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!state.current || state.revealed) return;
      const word = state.current;
      const answer = els.answer.value.trim();
      if (!answer) { feedback(JA ? "Type your answer in Japanese or romaji." : "Type your answer in Hangul.", "incorrect"); return; }
      let correct = JA ? jaExact(answer, state.current) : koExact(answer, state.current);
      const native = JA ? /[ぁ-ゖァ-ヺ一-龯々]/.test(answer) : /[가-힣]/.test(answer);
      if (!correct && !native && !JA) { feedback("Please type in Hangul. Add a Korean keyboard on your device to type it.", "incorrect"); return; }
      if (!correct && native) {
        feedback("Checking with a translation service…"); els.check.disabled = true;
        try {
          const r = await translateCheck(answer, state.current);
          if (!r.exists) { feedback("The translation service doesn't recognise that. Check the spelling and try again.", "incorrect"); return; }
          correct = r.correct;
        } catch (error) { feedback("Couldn't reach the translation service. Please try again in a moment.", "incorrect"); return; }
        finally { els.check.disabled = false; }
      }
      if (state.current !== word || state.revealed) return;   // moved on while checking
      finish(word, correct);
    });
    els.save.addEventListener("click", () => { if (!state.current) return; const s = readSet(KEYS.saved), key = wordKey(state.current); if (s.has(key)) s.delete(key); else s.add(key); saveSet(KEYS.saved, s); updateSave(); });
    els.hint.addEventListener("click", () => {
      const w = state.current; if (!w) return;
      if (typeIn && typeIn.hint(w.reading || w.word)) return;
      if (JA) {
        const chars = [...w.word];
        const r = toRomaji(w.reading || w.word);
        els.answer.placeholder = `Hint: ${chars[0]}${"○".repeat(Math.max(0, chars.length - 1))} · ${r.slice(0, 2)}…`;
      } else {
        const chars = [...koFirst(w.korean).replace(/\([^)]*\)/g, "").replace(/[~～]/g, "").trim()];
        els.answer.placeholder = `Hint: ${chars[0]}${chars.slice(1).map((c) => (c === " " ? " " : "○")).join("")}`;
      }
    });
    els.next.addEventListener("click", () => {
      // skipping in a practice set puts the word on this round's review list
      if (session.active && !state.revealed) session.skip(state.current);
      pick();
    });
    const dialog = $("tutorial-dialog");
    // The guide shows once: however it closes (button, ×, Esc), it stays hidden afterwards
    const close = () => dialog.close();
    if (dialog) dialog.addEventListener("close", () => set(KEYS.tutorial, "1"));
    $("tutorial-start").addEventListener("click", close);
    $("tutorial-close").addEventListener("click", close);
    if (els.score) els.score.textContent = state.score;
    // 로그인한 계정에서 더 새 기록을 받으면(/shared/sync.js) 맞힌 개수와 저장 버튼을 다시 그린다
    window.addEventListener("nd:synced", () => { state.score = Math.max(state.score, readScore()); if (els.score) els.score.textContent = state.score; if (state.current && state.revealed) updateSave(); session.updateLink(); session.paintChrome(); });
    session.updateLink();
    if (!session.fromUrl() && session.urlLevel()) selectLevel(session.urlLevel(), true);
  }

  /* ====================== 단어 사전 (퀴즈 첫 화면의 Word list 탭) ====================== */
  function listConfig() {
    // 목록 그리기·검색·★ My words는 /shared/wordlist.js 가 맡는다. 여기서는 무엇을 보여 주고 무엇으로 찾을지만 정한다
    const enParts = (w) => split((w.english || "").toLowerCase().replace(/\([^)]*\)/g, "")).map((m) => m.replace(/^(to|a|an|the)\s+/, ""));
    return {
      lang: "en",
      words,
      levels: LEVELS,
      levelLabel: shortLevel,
      keys: { saved: KEYS.saved, checked: KEYS.checked, wrong: KEYS.wrong },
      defaultLevel: "N5",
      searchAllLevels: true,
      placeholder: JA ? "Search Japanese, reading, romaji or English" : "Search Hangul or English", searchLabel: "Search words",
      lessons: (level) => (LEVELS.includes(level) ? lessonsOf(level) : null),
      steps: unitSteps(),
      collectionLink: (kind, list) => (kind === "wrong"
        ? { href: `${QUIZ_URL}?mode=wrong`, text: `Practice ${list.length} missed ${list.length === 1 ? "word" : "words"} →` }
        : { href: `${QUIZ_URL}?mode=saved`, text: `Practice ${list.length} saved ${list.length === 1 ? "word" : "words"} →` }),
      store: { read: readSet, save: saveSet },
      search: JA
        ? (w) => { const romaji = toRomaji(w.reading || w.word); return { exact: [w.word, w.reading, romaji, ...enParts(w)], contains: [w.word, w.reading, romaji, w.english], extra: [w.example] }; }
        : (w) => ({ exact: [...koMeanings(w.korean), ...enParts(w)], contains: [w.korean, w.english] }),
      row: JA
        ? (w) => ({
          head: w.word, headLang: "ja",
          sub: [w.reading && w.reading !== w.word ? w.reading : "", toRomaji(w.reading || w.word)].filter(Boolean).join(" · "), subLang: "ja",
          meaning: w.english, meaningLang: "en",
          examples: w.example ? [{ text: w.example, lang: "ja" }] : []
        })
        : (w) => ({ head: koFirst(w.korean), headLang: "ko", sub: koMeanings(w.korean).slice(1).join(", "), subLang: "ko", meaning: w.english, meaningLang: "en" })
    };
  }

  window.Wordcard = { toRomaji, romajiKey, jaExact, koExact, englishMatches };
  if (CFG.page === "quiz") quiz();
})();
