/* 한자 써 보기: 단어의 한자를 화면에 손가락·마우스로 한 획씩 써 본다.
   일본어 단어장(/japanese, /en/japanese)의 외우기 카드와 단어장 탭 행에서 NDKanjiWrite.open({ word, reading, meaning, lang })로 연다.
   - 획순 자료: KanjiVG (https://kanjivg.tagaini.net, Ulrich Apel, CC BY-SA 3.0). tools/kanji/build.js 가 단어에 나오는 한자만 골라
     /japanese/kanji/kNN.json (NN = 코드포인트 % 32)에 { "日": [획1 path d, 획2 …] } 로 넣어 둔다. 앱은 이 폴더를 앱 안에 담아 오프라인에서도 된다
   - 따라 쓰기: 흐린 글자 위에 쓴다(다음 획의 시작점에 점). 안 보고 쓰기: 빈칸에 쓴다. 두 번 틀린 획은 그려 보여 준다
   - 채점: 쓴 선과 그 획을 32점으로 다시 뽑아 평균 거리·시작점·끝점·길이를 본다(좌표는 109×109, 자리가 조금 밀려도 모양이 맞으면 받는다). 방향이 반대거나 뒤 획을 먼저 쓰면 그렇게 알려 준다
   - 가이드 없이·퀴즈: 글자 모양이 맞으면 획순·방향·획 수가 달라도 맞게 보고 그 점만 알려 준다. 닮은 다른 글자는 kanji/similar.json(tools/kanji/similar.js)과 견줘 가린다
   - 획순 보기: 획을 순서대로 그려 보인다(움직임 줄이기 설정이면 번호와 함께 한 번에)
   - 한자 쓰기 탭(퀴즈 첫 화면 ?tab=write, /shared/quizsession.js 가 연다): NDKanjiWrite.paintTab(칸, { lang, words, levels, levelName, lessons })
     단어에 나오는 한자를 처음 나오는 (가장 쉬운) 급수에 모으고, 그 급수 안에서는 단원 정의(lessons(급수) = NDLessons.build 결과)를 따라
     유형(단원의 topic)별 접이식 묶음 → 단원 순서로 나눈다(사용자 요청 12/17 "유형, 단원별로 구분"). 한자는 그 급수에서 처음 나오는 단원에.
     글자를 누르면 그 한자 하나를 쓰고 (그 한자가 나오는 단어 3개를 함께 보인다), "다음 한자"로 그 급수의 아직 안 쓴 한자로 넘어간다.
     다 쓴 한자는 이 기기에 모아 둔다(localStorage nd_kanji_written, 외우기 카드·단어장에서 쓴 것도 포함). 고른 급수는 nd_kanji_tab_level */
(function () {
  if (window.NDKanjiWrite) return;
  const TEXT = {
    ko: { title: "한자 써 보기", button: "✍ 한자 써 보기", rowLabel: (w) => `${w} 한자 써 보기`, close: "닫기", trace: "따라 쓰기", blind: "안 보고 쓰기",
      demo: "획순 보기", redo: "다시 쓰기", next: "다음 글자 →", finish: "다 했어요", strokes: (n) => `${n}획`,
      first: (n) => `${n}획이에요. 첫 획부터 써 보세요.`, at: (i, n) => `${i} / ${n}획`, good: "좋아요!", again: "다시 써 보세요.",
      reverse: "방향이 반대예요. 시작점(빨간 점)에서 써 보세요.", order: (k) => `순서가 달라요. 그 획은 ${k}번째예요.`, hint: "이 획이에요. 따라 써 보세요.",
      done: (ok, n) => ok === n ? `다 썼어요! ${n}획을 모두 한 번에 맞혔어요.` : `다 썼어요! ${n}획 중 ${ok}획을 한 번에 맞혔어요.`,
      demoing: "획순을 보여 드릴게요…", loading: "획순 자료를 불러오는 중…", fail: "획순 자료를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.",
      credit: "획순 자료", board: (c) => `${c} 쓰는 칸`,
      tabTitle: "한자 쓰기", tabLead: "단어에 나오는 한자를 급수 안에서 유형(주제)별로, 단원 순서대로 모았어요. 글자를 누르면 획순대로 써 볼 수 있어요.",
      tabCount: (d, n) => `${n}자 중 ${d}자를 써 봤어요`, tabGo: "안 써 본 한자부터 쓰기 →", tabAgain: "처음부터 다시 쓰기 →", tabAll: "이 급수 한자를 다 써 봤어요!",
      nextKanji: "다음 한자 →", levels: "급수", charLabel: (c, done) => `${c}${done ? " (써 봤어요)" : ""}`,
      unit: (i) => `${i}단원`, units: (a, b) => `${a}~${b}단원`, unitCount: (n) => `단원 ${n}개`, other: "기타", groupCount: (d, n) => `${d}/${n}`,
      free: "가이드 없이", undo: "한 획 지우기", check: "확인", freeFirst: "가이드 없이 써 보세요. 다 쓰면 확인을 누르세요.",
      freeAt: (u) => `${u}획 썼어요. 다 쓰면 확인을 누르세요.`, freeEmpty: "먼저 글자를 써 주세요.", freeOk: (n) => `맞았어요! ${n}획을 모두 바르게 썼어요.`, freeOdd: "맞았어요! 획순이나 긋는 방향은 조금 달라요.", freeJoin: (n) => `맞았어요! 원래는 ${n}획으로 써요.`,
      freeCount: (u, n) => `${n}획인데 ${u}획을 썼어요. 흐린 초록색이 바른 글자예요.`, freeSome: (k, n) => `${n}획 중 ${k}획이 맞아요. 빨간 획의 순서·방향·자리를 확인해 보세요.`, freeLike: "비슷한 다른 글자에 더 가까워 보여요. 흐린 초록색이 바른 글자예요.",
      inputLabel: "입력 방법", keys: "⌨ 키보드", write: "✍ 한자 쓰기", noKanji: "이 단어는 한자가 없어서 키보드로 입력해요.",
      quizFirst: (n) => (n > 1 ? `뜻에 맞는 한자를 쓰고 확인을 누르세요. 한자 ${n}자를 차례로 써요.` : "뜻에 맞는 한자를 쓰고 확인을 누르세요."),
      quizAt: (i, n) => `${i} / ${n}자`, quizGood: "맞았어요!", readHint: (r) => `읽기: ${r}`, quizFail: "획순 자료를 불러오지 못해 키보드로 입력해요.", box: (i) => `${i}번째 한자`,
      kanaAsk: "가나로 쓰세요", kanaFirst: (n) => (n > 1 ? `뜻에 맞는 단어를 가나로 쓰고 확인을 누르세요. ${n}글자를 차례로 써요.` : "뜻에 맞는 단어를 가나로 쓰고 확인을 누르세요."),
      kanaAt: (i, n) => `${i} / ${n}글자`, kanaBox: (i) => `${i}번째 가나` },
    ja: { title: "漢字を書いてみる", button: "✍ 漢字を書いてみる", rowLabel: (w) => `${w}の漢字を書いてみる`, close: "閉じる", trace: "なぞり書き", blind: "見ないで書く",
      demo: "書き順を見る", redo: "書き直す", next: "次の字 →", finish: "おわり", strokes: (n) => `${n}画`,
      first: (n) => `${n}画です。一画目から書いてみましょう。`, at: (i, n) => `${i} / ${n}画`, good: "いいですね！", again: "もう一度書いてみましょう。",
      reverse: "向きが逆です。赤い点から書き始めましょう。", order: (k) => `書き順が違います。その画は${k}画目です。`, hint: "この画です。なぞってみましょう。",
      done: (ok, n) => ok === n ? `書けました！${n}画すべて一回で書けました。` : `書けました！${n}画中${ok}画を一回で書けました。`,
      demoing: "書き順を見せます…", loading: "書き順データを読み込み中…", fail: "書き順データを読み込めませんでした。接続を確認してもう一度開いてください。",
      credit: "書き順データ", board: (c) => `${c}を書く欄`,
      tabTitle: "漢字を書く", tabLead: "単語に出てくる漢字を、級の中でテーマ別・課の順に集めました。字を押すと書き順どおりに書けます。",
      tabCount: (d, n) => `${n}字のうち${d}字を書きました`, tabGo: "まだ書いていない字から →", tabAgain: "最初からもう一度 →", tabAll: "この級の漢字をすべて書きました！",
      nextKanji: "次の漢字 →", levels: "級", charLabel: (c, done) => `${c}${done ? "（書いた）" : ""}`,
      unit: (i) => `第${i}課`, units: (a, b) => `第${a}〜${b}課`, unitCount: (n) => `${n}課`, other: "その他", groupCount: (d, n) => `${d}/${n}`,
      free: "ガイドなし", undo: "一画消す", check: "確認", freeFirst: "ガイドなしで書いてみましょう。書けたら確認を押してください。",
      freeAt: (u) => `${u}画書きました。書けたら確認を押してください。`, freeEmpty: "先に字を書いてください。", freeOk: (n) => `正解！${n}画すべて正しく書けました。`, freeOdd: "正解！書き順か書く向きが少し違います。", freeJoin: (n) => `正解！本来は${n}画で書きます。`,
      freeCount: (u, n) => `${n}画ですが、${u}画書きました。薄い緑が正しい字です。`, freeSome: (k, n) => `${n}画中${k}画が合っています。赤い画の書き順・向き・位置を確かめましょう。`, freeLike: "形の似た別の字に近く見えます。薄い緑が正しい字です。",
      inputLabel: "答え方", keys: "⌨ キーボード", write: "✍ 漢字を書く", noKanji: "この単語は漢字がないので、キーボードで答えます。",
      quizFirst: (n) => (n > 1 ? `意味に合う漢字を書いて確認を押してください。漢字${n}字を順に書きます。` : "意味に合う漢字を書いて確認を押してください。"),
      quizAt: (i, n) => `${i} / ${n}字`, quizGood: "正解！", readHint: (r) => `読み：${r}`, quizFail: "書き順データを読み込めないので、キーボードで答えます。", box: (i) => `${i}字目の漢字`,
      kanaAsk: "かなで書いてください", kanaFirst: (n) => (n > 1 ? `意味に合う単語をかなで書いて確認を押してください。${n}字を順に書きます。` : "意味に合う単語をかなで書いて確認を押してください。"),
      kanaAt: (i, n) => `${i} / ${n}字`, kanaBox: (i) => `${i}字目のかな` },
    en: { title: "Write the kanji", button: "✍ Write the kanji", rowLabel: (w) => `Write the kanji in ${w}`, close: "Close", trace: "Trace", blind: "From memory",
      demo: "Stroke order", redo: "Start over", next: "Next →", finish: "Done", strokes: (n) => `${n} stroke${n === 1 ? "" : "s"}`,
      first: (n) => `${n} stroke${n === 1 ? "" : "s"}. Start with the first one.`, at: (i, n) => `Stroke ${i} / ${n}`, good: "Nice!", again: "Try that stroke again.",
      reverse: "That stroke goes the other way. Start at the red dot.", order: (k) => `Wrong order. That's stroke ${k}.`, hint: "This is the stroke. Trace it.",
      done: (ok, n) => ok === n ? `Done! You got all ${n} strokes on the first try.` : `Done! You got ${ok} of ${n} strokes on the first try.`,
      demoing: "Showing the stroke order…", loading: "Loading stroke data…", fail: "Couldn't load the stroke data. Check your connection and open it again.",
      credit: "Stroke data", board: (c) => `Writing area for ${c}`,
      tabTitle: "Write kanji", tabLead: "Every kanji from the word list, grouped by level, then by topic in lesson order. Tap one to write it stroke by stroke.",
      tabCount: (d, n) => `You've written ${d} of ${n} kanji`, tabGo: "Start with ones you haven't written →", tabAgain: "Start over from the first →", tabAll: "You've written every kanji at this level!",
      nextKanji: "Next kanji →", levels: "Level", charLabel: (c, done) => `${c}${done ? " (written)" : ""}`,
      unit: (i) => `Lesson ${i}`, units: (a, b) => `Lessons ${a}–${b}`, unitCount: (n) => `${n} lessons`, other: "Other", groupCount: (d, n) => `${d}/${n}`,
      free: "No guide", undo: "Undo stroke", check: "Check", freeFirst: "Write it with no guide, then tap Check.",
      freeAt: (u) => `${u} stroke${u === 1 ? "" : "s"} so far. Tap Check when you're done.`, freeEmpty: "Write the kanji first.", freeOk: (n) => `Correct! All ${n} strokes are right.`, freeOdd: "Correct! The stroke order or direction was a little different.", freeJoin: (n) => `Correct! It's normally written in ${n} stroke${n === 1 ? "" : "s"}.`,
      freeCount: (u, n) => `It has ${n} strokes, and you wrote ${u}. The faint green is the right kanji.`, freeSome: (k, n) => `${k} of ${n} strokes are right. Check the order, direction and position of the red ones.`, freeLike: "It looks closer to a similar character. The faint green is the right one.",
      inputLabel: "How to answer", keys: "⌨ Keyboard", write: "✍ Write kanji", noKanji: "This word has no kanji, so type it with the keyboard.",
      quizFirst: (n) => (n > 1 ? `Write the kanji for this meaning, then tap Check. There are ${n} to write.` : "Write the kanji for this meaning, then tap Check."),
      quizAt: (i, n) => `Kanji ${i} / ${n}`, quizGood: "Correct!", readHint: (r) => `Reading: ${r}`, quizFail: "Couldn't load the stroke data, so type your answer instead.", box: (i) => `Kanji ${i}`,
      kanaAsk: "Write it in kana", kanaFirst: (n) => (n > 1 ? `Write this word in kana, then tap Check. There are ${n} characters to write.` : "Write this word in kana, then tap Check."),
      kanaAt: (i, n) => `Character ${i} / ${n}`, kanaBox: (i) => `Kana ${i}` }
  };
  const KANJI = /[\u3005\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
  // 가나 단원(히라가나·가타카나, /japanese/kana.js)의 글자 쓰기: 획 자료는 /japanese/kanji/kana.json (tools/kanji/kana.js 로 만듦)
  const KANA = /[\u3041-\u3096\u30a1-\u30fa\u30fc]/;   // ー(장음)도 쓴다
  const KANA_TEXT = {
    ko: { title: "글자 써 보기", kanaButton: "✍ 글자 써 보기", write: "✍ 글자 쓰기", nextKanji: "다음 글자 →", box: (i) => `${i}번째 글자`,
      quizFirst: (n) => (n > 1 ? `소리에 맞는 글자를 쓰고 확인을 누르세요. ${n}자를 차례로 써요.` : "소리에 맞는 글자를 쓰고 확인을 누르세요.") },
    ja: { title: "かなを書いてみる", kanaButton: "✍ かなを書いてみる", write: "✍ かなを書く", nextKanji: "次の字 →", box: (i) => `${i}字目`,
      quizFirst: (n) => (n > 1 ? `音に合うかなを書いて確認を押してください。${n}字を順に書きます。` : "音に合うかなを書いて確認を押してください。") },
    en: { title: "Write the kana", kanaButton: "✍ Write the kana", write: "✍ Write kana", nextKanji: "Next →", box: (i) => `Character ${i}`,
      quizFirst: (n) => (n > 1 ? `Write the kana for this sound, then tap Check. There are ${n} to write.` : "Write the kana for this sound, then tap Check.") }
  };
  Object.keys(KANA_TEXT).forEach((l) => { TEXT[l].kanaButton = KANA_TEXT[l].kanaButton; TEXT[l].kana = Object.assign({}, TEXT[l], KANA_TEXT[l]); });
  const kanaOf = (word) => [...new Set([...(word || "")].filter((c) => KANA.test(c)))];
  const CHUNKS = 32, BASE = "/japanese/kanji/", N = 32, SVGNS = "http://www.w3.org/2000/svg";
  const MODE_KEY = "nd_kanji_write_mode", INPUT_KEY = "nd_type_input", DONE_KEY = "nd_kanji_written", LEVEL_KEY = "nd_kanji_tab_level";
  const readDone = () => { try { const a = JSON.parse(localStorage.getItem(DONE_KEY) || "[]"); return new Set(Array.isArray(a) ? a : []); } catch (e) { return new Set(); } };
  const markDone = (c) => { if (KANA.test(c)) return; const d = readDone(); if (d.has(c)) return; d.add(c); try { localStorage.setItem(DONE_KEY, JSON.stringify([...d])); } catch (e) {} };
  const kanjiOf = (word) => [...new Set([...(word || "")].filter((c) => KANJI.test(c)))];
  const calm = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = (tag, props = {}, text = "") => { const n = document.createElement(tag); Object.assign(n, props); if (text) n.textContent = text; return n; };
  const sv = (tag, attrs = {}) => { const n = document.createElementNS(SVGNS, tag); Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); return n; };

  /* ---------- 자료 ---------- */
  const chunks = new Map();
  function loadChunk(i) {
    if (!chunks.has(i)) chunks.set(i, fetch(`${BASE}${typeof i === "string" ? i : "k" + String(i).padStart(2, "0")}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { chunks.delete(i); throw e; }));
    return chunks.get(i);
  }
  // 가나는 헷갈리는 글자(る/ろ, ね/れ)와 견줘 채점한다: 획 수가 같은 다른 가나의 획을 한 번 재 둔다
  const rivalPts = new Map();
  // 한자는 similar.json (tools/kanji/similar.js 가 만듦)에 적힌 글자(土/士, 訂/計)와 견준다
  function kanjiRivals(ch) {
    return loadChunk("similar").then((sim) => {
      const list = [...(sim[ch] || "")];
      return strokesOf(list).then((ds) => {
        const need = list.map((c, i) => [c, ds[i]]).filter(([c, d]) => d && !rivalPts.has(c));
        if (need.length) {
          const svg = sv("svg", { viewBox: "0 0 109 109" }); svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;visibility:hidden";
          document.body.append(svg); need.forEach(([c, d]) => rivalPts.set(c, measure(d, svg))); svg.remove();
        }
        return list.map((c) => rivalPts.get(c)).filter(Boolean);
      });
    }).catch(() => undefined);
  }
  function rivalsOf(ch) {
    if (!KANA.test(ch)) return kanjiRivals(ch);
    return loadChunk("kana").then((d) => {
      // 획 수가 같은 가나 + 한 획 적은 가나(이어 쓴 획을 볼 때). 다른 글자 체계·작은 가나·탁점 글자는 x 표시(더 크게 앞서야 틀림)
      // 작은 가나와 그 큰 글자(ぇ/え, ュ/ユ)는 모양이 같아 견주지 않는다
      const SM = "ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ", big = (c) => ({ ゕ: "か", ゖ: "け", ヵ: "カ", ヶ: "ケ" })[c] || (SM.includes(c) ? String.fromCharCode(c.charCodeAt(0) + 1) : c);
      const n = (d[ch] || []).length, list = Object.keys(d).filter((c) => c !== ch && big(c) !== big(ch) && (d[c].length === n || d[c].length === n - 1));
      const need = list.filter((c) => !rivalPts.has(c));
      if (need.length) {
        const svg = sv("svg", { viewBox: "0 0 109 109" }); svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;visibility:hidden";
        document.body.append(svg); need.forEach((c) => rivalPts.set(c, measure(d[c], svg))); svg.remove();
      }
      const scr = (c) => (c === "ー" ? 0 : c < "\u30a0" ? 1 : 2), small = (c) => SM.includes(c), dk = (c) => c.normalize("NFD").length > 1;
      return list.map((c) => { const a = [...rivalPts.get(c)]; if ((scr(c) && scr(ch) && scr(c) !== scr(ch)) || small(c) !== small(ch) || dk(c) !== dk(ch)) a.x = true; return a; });
    }).catch(() => undefined);
  }
  function strokesOf(chars) { return Promise.all(chars.map((c) => loadChunk(KANA.test(c) ? "kana" : c.codePointAt(0) % CHUNKS).then((d) => d[c] || null))); }

  /* ---------- 선 다루기 (좌표는 109×109) ---------- */
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const lengthOf = (pts) => pts.reduce((s, p, i) => (i ? s + dist(pts[i - 1], p) : 0), 0);
  function resample(pts, n) {
    if (pts.length < 2) return Array.from({ length: n }, () => pts[0] || [0, 0]);
    const total = lengthOf(pts), step = total / (n - 1), out = [pts[0]];
    if (!total) return Array.from({ length: n }, () => pts[0]);
    let need = step, i = 1, prev = pts[0];
    while (out.length < n - 1 && i < pts.length) {
      const d = dist(prev, pts[i]);
      if (d >= need && d > 0) { const t = need / d; prev = [prev[0] + (pts[i][0] - prev[0]) * t, prev[1] + (pts[i][1] - prev[1]) * t]; out.push(prev); need = step; }
      else { need -= d; prev = pts[i]; i += 1; }
    }
    while (out.length < n) out.push(pts[pts.length - 1]);
    return out;
  }
  const meanGap = (a, b) => a.reduce((s, p, i) => s + dist(p, b[i]), 0) / a.length;
  // 한 획씩 쓸 때(따라 쓰기·안 보고 쓰기) 쓴 선(user: 다시 뽑은 점, ulen: 길이)이 획(g: { pts, len })과 맞는가.
  // 자리가 조금 밀렸어도(SHIFT 안) 모양이 맞으면 받는다. strict: 순서가 틀렸는지 볼 때 쓰는 좁은 폭
  const SHIFT = 26;
  function fits(user, ulen, g, strict) {
    const short = g.len < 16, tol = strict ? (short ? 15 : 13) : short ? 20 : 19, ends = strict ? (short ? 22 : 20) : 30;
    const ratio = ulen / Math.max(g.len, 1), sized = short ? ratio < 5 : ratio > 0.35 && ratio < 2.4;
    const s0 = g.pts[0], s1 = g.pts[g.pts.length - 1], u0 = user[0], u1 = user[user.length - 1];
    // 처음과 끝이 만나는 획(반탁음 ゜ 동그라미)은 어느 쪽으로 돌려도 맞게 본다
    const ring = dist(s0, s1) < 6, flipped = [...g.pts].reverse();
    const gapTo = (u) => (ring ? Math.min(meanGap(u, g.pts), meanGap(u, flipped)) : meanGap(u, g.pts)), gap = gapTo(user);
    // 시작점은 획의 끝보다 시작에 가까워야 한다 (짧은 획을 거꾸로 그은 것을 걸러 낸다)
    const way = g.len < 8 || ring || dist(u0, s0) + dist(u1, s1) < dist(u0, s1) + dist(u1, s0);
    let ok = sized && way && gap < tol && dist(u0, s0) < ends && dist(u1, s1) < ends;
    if (!ok && !strict && sized && way) {
      const cu = centroid(user), cg = centroid(g.pts), dx = cg[0] - cu[0], dy = cg[1] - cu[1];
      ok = Math.hypot(dx, dy) < SHIFT && gapTo(user.map((p) => [p[0] + dx, p[1] + dy])) < Math.max(6, g.len * 0.14);
    }
    const back = !ok && sized && meanGap(user, flipped) < tol;
    return { ok, back, gap };
  }
  // 지금 획(k) 채점. 너그럽게 맞더라도 뒤 획에 훨씬 더 잘 맞으면 순서가 틀린 것으로 본다. order: 그 뒤 획의 번호
  function fitStep(user, ulen, strokes, k) {
    const r = fits(user, ulen, strokes[k]);
    let order = 0;
    if (!r.back && !fits(user, ulen, strokes[k], true).ok) for (let j = k + 1; j < strokes.length; j++) {
      const o = fits(user, ulen, strokes[j], true);
      if (o.ok && (!r.ok || o.gap < r.gap * 0.45)) { order = j + 1; break; }
    }
    return { ok: r.ok && !order, back: r.back, order };
  }
  // POS*: 획 자리 허용, TM*: 모양 평균 차이, TP*: 모양 가장 많이 어긋난 곳, *_T*: 가나, SWAP: 이웃 획 순서 바뀜 판정, RIVAL·XRIVAL·SAME: 헷갈리는 가나 비교(XRIVAL: 다른 글자 체계·작은 가나·탁점 글자), RP: 길이 차이 벌점
  const POS = 20, POS_K = 0.12, POS_S = 20, TM_0 = 5, TM_K = 0.16, TP_0 = 9, TP_K = 0.38, SWAP = 0.75, CP = 0.3, CQ = 0.4, RAT_LO = 0.4, RAT_HI = 2.3;
  // 가나(엄격하지만 12/18 사용자 "가나 판정이 너무 빡세" 뒤로 곡선 모양·길이는 넉넉히, 헷갈리는 글자는 RIVAL 로 가린다)
  const TM_T0 = 5, TM_TK = 0.22, TP_T0 = 9, TP_TK = 0.5, POS_TS = 24, RAT_TLO = 0.33, RAT_THI = 2.8, RIVAL = 0.95, XRIVAL = 0.8, SAME = 1, RP = 6;
  // 너그러운 채점: SOFT 허용 폭 배수, SOFT_MISS 획 몇 개마다 하나쯤 벗어나도 되는지, SOFT_MAX 벗어난 획도 넘으면 안 되는 배수.
  // 글자 전체 점수 한계: SOFT_COST 한자, SOFT_KANA 가나, SOFT_ODD 순서·방향이 다를 때, SOFT_JOIN 획 수가 다를 때. SOFT_RIVAL·KANJI_RIVAL 헷갈리는 글자 비교(가나·한자)
  const SOFT = 1.75, SOFT_MISS = 5, SOFT_MAX = 2.4, SOFT_COST = 14, SOFT_KANA = 17, SOFT_ODD = 9.5, SOFT_JOIN = 9.5, SOFT_RIVAL = 0.92, KANJI_RIVAL = 0.8;
  const centroid = (ps) => { let x = 0, y = 0; for (const p of ps) { x += p[0]; y += p[1]; } return [x / ps.length, y / ps.length]; };
  const boxOf = (ps) => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const p of ps) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; } return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, size: Math.max(x1 - x0, y1 - y0, 1) }; };
  // 두 선의 모양 차이(DTW). mean: 짝지은 점 거리 평균, peak: 이웃 3쌍 평균의 최댓값
  function dtw(a, b) {
    const n = a.length, m = b.length, D = new Float64Array(n * m), S = new Int32Array(n * m);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const c = dist(a[i], b[j]);
      if (!i && !j) { D[0] = c; S[0] = 1; continue; }
      let best = Infinity, k = -1;
      if (i && j && D[(i - 1) * m + j - 1] < best) { best = D[(i - 1) * m + j - 1]; k = (i - 1) * m + j - 1; }
      if (i && D[(i - 1) * m + j] < best) { best = D[(i - 1) * m + j]; k = (i - 1) * m + j; }
      if (j && D[i * m + j - 1] < best) { best = D[i * m + j - 1]; k = i * m + j - 1; }
      D[i * m + j] = best + c; S[i * m + j] = S[k] + 1;
    }
    const path = []; let i = n - 1, j = m - 1;
    while (i || j) {
      path.push(dist(a[i], b[j]));
      const c1 = i && j ? D[(i - 1) * m + j - 1] : Infinity, c2 = i ? D[(i - 1) * m + j] : Infinity, c3 = j ? D[i * m + j - 1] : Infinity;
      if (c1 <= c2 && c1 <= c3) { i--; j--; } else if (c2 <= c3) i--; else j--;
    }
    path.push(dist(a[0], b[0]));
    let peak = 0; for (let k = 0; k < path.length; k++) { const w = (path[k] + (path[k - 1] ?? path[k]) + (path[k + 1] ?? path[k])) / 3; if (w > peak) peak = w; }
    return { mean: D[n * m - 1] / S[n * m - 1], peak };
  }
  // 쓴 글자를 바른 글자 자리에 맞춘다: 상자로 먼저 맞추고, 획 짝(i↔i)으로 가로·세로 배율과 자리를 최소제곱으로 두 번 다시 맞춘다
  function align(U, raws, R) {
    const m = Math.min(U.length, R.length), ub = boxOf(raws.flat()), rb = boxOf(R.flat());
    const s0 = Math.min(3, Math.max(0.3, rb.size / ub.size));
    let T = { sx: s0, sy: s0, ux: ub.cx, uy: ub.cy, rx: rb.cx, ry: rb.cy };
    const apply = (p) => [T.rx + (p[0] - T.ux) * T.sx, T.ry + (p[1] - T.uy) * T.sy];
    let w = U.map((_, i) => (i < m ? 1 : 0));
    for (let it = 0; it < 2 && m >= 2; it++) {
      const s = { W: 0, x: 0, xx: 0, xr: 0, r: 0, y: 0, yy: 0, yr: 0, q: 0 };
      for (let i = 0; i < m; i++) { const c = w[i]; if (!c) continue; U[i].forEach((p, k) => { const r = R[i][k]; s.W += c; s.x += c * p[0]; s.xx += c * p[0] * p[0]; s.xr += c * p[0] * r[0]; s.r += c * r[0]; s.y += c * p[1]; s.yy += c * p[1] * p[1]; s.yr += c * p[1] * r[1]; s.q += c * r[1]; }); }
      const sol = (a, aa, ar, r) => { const v = aa - (a * a) / s.W; return v > 1e-6 ? (ar - (a * r) / s.W) / v : null; };
      let sx = sol(s.x, s.xx, s.xr, s.r), sy = sol(s.y, s.yy, s.yr, s.q);
      if (sx == null && sy == null) break;
      if (sx == null) sx = sy; if (sy == null) sy = sx;
      if (!(sx > 0) || !(sy > 0)) break;
      const g = Math.sqrt(sx * sy), r = Math.min(1.5, Math.max(1 / 1.5, sx / sy));   // 가로·세로 배율 차이는 1.5배까지
      T = { sx: g * Math.sqrt(r), sy: g / Math.sqrt(r), ux: s.x / s.W, uy: s.y / s.W, rx: s.r / s.W, ry: s.q / s.W };
      w = U.slice(0, m).map((u, i) => { const d = meanGap(u.map(apply), R[i]); return 1 / (1 + (d / 12) ** 2); });
    }
    return apply;
  }
  // 쓴 획 하나(u: 맞춘 32점, ulen: 길이)와 바른 획 g 를 잰다
  function measureStroke(u, ulen, g) {
    const r = g.pts, cu = centroid(u), cr = centroid(r), size = boxOf(r).size, short = g.len < 16;
    const o = { pos: dist(cu, cr), ratio: ulen / Math.max(g.len, 1), size, short, mean: 0, peak: 0, way: true };
    if (short) return o;
    const u0 = u.map((p) => [p[0] - cu[0], p[1] - cu[1]]), r0 = r.map((p) => [p[0] - cr[0], p[1] - cr[1]]);
    const vu = u0.reduce((t, p) => t + p[0] * p[0] + p[1] * p[1], 0), vr = r0.reduce((t, p) => t + p[0] * p[0] + p[1] * p[1], 0);
    const sc = Math.min(1.7, Math.max(0.6, vu ? Math.sqrt(vr / vu) : 1)), us = u0.map((p) => [p[0] * sc, p[1] * sc]);
    const ring = dist(r[0], r[r.length - 1]) < 6;
    let d = dtw(us, r0); if (ring) { const d2 = dtw([...us].reverse(), r0); if (d2.mean < d.mean) d = d2; }
    o.mean = d.mean; o.peak = d.peak;
    if (!ring && g.len >= 8) { const a = u[0], b = u[u.length - 1]; o.way = dist(a, r[0]) + dist(b, r[r.length - 1]) <= dist(a, r[r.length - 1]) + dist(b, r[0]); }
    return o;
  }
  // x: 허용 폭을 몇 배로 넓힐지 (너그러운 채점에서 1보다 크게)
  function strokeOk(o, tight, x = 1) {
    if (o.pos > x * (o.short ? (tight ? POS_TS : POS_S) : POS + o.size * POS_K)) return false;
    if (o.short ? o.ratio > 5 * x : o.ratio < (tight ? RAT_TLO : RAT_LO) / x || o.ratio > (tight ? RAT_THI : RAT_HI) * x) return false;
    if (o.short) return true;
    const tolM = Math.max(tight ? TM_T0 : TM_0, o.size * (tight ? TM_TK : TM_K)), tolP = Math.max(tight ? TP_T0 : TP_0, o.size * (tight ? TP_TK : TP_K));
    if (o.mean > tolM * x) return false;
    if (o.peak > tolP * x) return false;
    if (!o.way) return false;
    return true;
  }
  const costOf = (o) => (o.short ? 0.5 * o.pos : o.mean + CP * o.peak + CQ * o.pos + (o.way ? 0 : 15)) + RP * Math.abs(Math.log(Math.max(o.ratio, 0.05)));
  // 글자 전체 점수 (작을수록 닮음): 획 수가 같을 때만
  function charCost(U, raws, R) {
    const apply = align(U, raws, R.map((g) => g.pts));
    let t = 0; R.forEach((g, i) => { const u = U[i].map(apply); t += costOf(measureStroke(u, lengthOf(resample(raws[i].map(apply), 10)), g)); });
    return t / R.length;
  }
  /* 너그러운 채점 (12/22 사용자 "쓰기 판정이 여전히 너무 빡빡해"): 글자 모양이 맞으면 획순·방향이 달라도, 획을 이어 쓰거나 나눠 써도 맞게 본다.
     쓴 획과 바른 획의 짝을 찾은 뒤(pairUp) 넓힌 허용 폭으로 다시 잰다(judgeSoft). 비슷한 다른 글자(rivals)가 더 닮았으면 틀림 */
  const flip = (g) => ({ pts: [...g.pts].reverse(), len: g.len });
  const joinRefs = (list) => {
    let len = 0; list.forEach((g, i) => { len += g.len + (i ? dist(list[i - 1].pts[N - 1], g.pts[0]) : 0); });
    return { pts: resample(list.flatMap((g) => g.pts), N), len };
  };
  // 비용표 C[i][j] 에서 합이 가장 작은 짝 (헝가리안, 정사각)
  function assign(C) {
    const n = C.length, u = new Array(n + 1).fill(0), v = new Array(n + 1).fill(0), p = new Array(n + 1).fill(0), way = new Array(n + 1).fill(0);
    for (let i = 1; i <= n; i++) {
      p[0] = i; let j0 = 0; const minv = new Array(n + 1).fill(Infinity), used = new Array(n + 1).fill(false);
      do {
        used[j0] = true; const i0 = p[j0]; let d = Infinity, j1 = 0;
        for (let j = 1; j <= n; j++) if (!used[j]) {
          const c = C[i0 - 1][j - 1] - u[i0] - v[j]; if (c < minv[j]) { minv[j] = c; way[j] = j0; }
          if (minv[j] < d) { d = minv[j]; j1 = j; }
        }
        for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += d; v[j] -= d; } else minv[j] -= d;
        j0 = j1;
      } while (p[j0]);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
    }
    const out = new Array(n); for (let j = 1; j <= n; j++) out[j - 1] = p[j] - 1;   // out[바른 획] = 쓴 획
    return out;
  }
  // 짝 목록 [{ raw, g, us(쓴 획 번호), gs(바른 획 번호), odd(순서·방향이 다름) }]. 맞출 수 없으면 null
  function pairUp(raws, strokes) {
    const n = strokes.length, c = raws.length;
    if (c === n) {
      const ub = boxOf(raws.flat()), rb = boxOf(strokes.flatMap((g) => g.pts)), k = Math.min(3, Math.max(0.3, rb.size / ub.size));
      const U = raws.map((r) => resample(r, N).map((p) => [rb.cx + (p[0] - ub.cx) * k, rb.cy + (p[1] - ub.cy) * k]));
      const back = strokes.map(flip);
      const C = U.map((u, i) => strokes.map((g, j) => Math.min(meanGap(u, g.pts), meanGap(u, back[j].pts) + 2) + (i === j ? 0 : 1)));
      return assign(C).map((i, j) => {
        const turned = meanGap(U[i], back[j].pts) + 2 < meanGap(U[i], strokes[j].pts), ring = dist(strokes[j].pts[0], strokes[j].pts[N - 1]) < 6;
        return { raw: raws[i], g: turned ? back[j] : strokes[j], us: [i], gs: [j], odd: strokes[j].len >= 16 && (i !== j || (turned && !ring)) };
      });
    }
    if (n < 2 || c < n * 0.55 || c > n + Math.max(1, Math.floor(n / 5))) return null;
    // 획 수가 다르면 순서대로 보며, 바른 획 2~3개를 한 획으로 잇거나 바른 획 하나를 두 번에 나눠 쓴 것으로 짝짓는다
    const ub = boxOf(raws.flat()), rb = boxOf(strokes.flatMap((g) => g.pts)), k = Math.min(3, Math.max(0.3, rb.size / ub.size));
    const fit = (r) => resample(r, N).map((p) => [rb.cx + (p[0] - ub.cx) * k, rb.cy + (p[1] - ub.cy) * k]);
    const one = raws.map(fit), two = raws.map((r, i) => (i ? fit([...raws[i - 1], ...r]) : null));
    const D = Array.from({ length: c + 1 }, () => new Array(n + 1).fill(null)); D[0][0] = { t: 0 };
    for (let i = 1; i <= c; i++) for (let j = 1; j <= n; j++) {
      [[1, 1], [1, 2], [1, 3], [2, 1]].forEach(([a, b]) => {
        const from = i >= a && j >= b && D[i - a][j - b]; if (!from) return;
        const g = b === 1 ? strokes[j - 1] : joinRefs(strokes.slice(j - b, j));
        const t = from.t + meanGap(a === 1 ? one[i - 1] : two[i - 1], g.pts) * Math.max(a, b) + (a + b - 2) * 3;
        if (!D[i][j] || t < D[i][j].t) D[i][j] = { t, a, b, g };
      });
    }
    if (!D[c][n]) return null;
    const out = [];
    for (let i = c, j = n; i || j;) {
      const d = D[i][j], us = d.a === 1 ? [i - 1] : [i - 2, i - 1], gs = Array.from({ length: d.b }, (_, q) => j - d.b + q);
      out.unshift({ raw: us.flatMap((q) => raws[q]), g: d.g, us, gs, odd: false }); i -= d.a; j -= d.b;
    }
    return out;
  }
  function measurePairs(ps) {
    const raws = ps.map((p) => p.raw), U = raws.map((r) => resample(r, N)), apply = align(U, raws, ps.map((p) => p.g.pts));
    const ms = ps.map((p, i) => measureStroke(U[i].map(apply), lengthOf(resample(raws[i].map(apply), 10)), p.g));
    return { ms, cost: ms.reduce((t, o) => t + costOf(o), 0) / ms.length };
  }
  function judgeSoft(raws, strokes, tight, rivals) {
    const ps = pairUp(raws, strokes); if (!ps) return null;
    const { ms, cost } = measurePairs(ps), n = strokes.length, odd = ps.some((p) => p.odd);
    const lim = raws.length !== n ? SOFT_JOIN : odd ? SOFT_ODD : tight ? SOFT_KANA : SOFT_COST;
    const oks = ms.map((o) => strokeOk(o, tight, SOFT)), miss = oks.filter((v) => !v).length;
    if (miss > Math.floor(n / SOFT_MISS) || cost > lim || !ms.every((o) => strokeOk(o, tight, SOFT_MAX))) return null;
    for (const rv of rivals || []) {
      if (rv.length === n && charCost(rv.map((g) => g.pts), rv.map((g) => g.pts), strokes) < SAME) continue;   // 모양이 같은 글자
      const rp = pairUp(raws, rv); if (!rp) continue;
      if (measurePairs(rp).cost < cost * (rv.x ? XRIVAL : tight ? SOFT_RIVAL : KANJI_RIVAL)) return null;
    }
    return { ok: true, good: n, n, count: raws.length, per: raws.map(() => true), odd, cost };
  }
  // 가이드 없이 쓴 글자 채점. rivals: 헷갈리기 쉬운 다른 글자들의 획(る/ろ, 土/士 같은 것). 그중 하나가 더 닮았으면 틀림
  // 먼저 획마다 견주고(틀렸을 때 어느 획인지 보여 주려고), 안 되면 너그러운 채점으로 한 번 더 본다. odd: 글자는 맞지만 획순·방향이 다름
  function judgeAll(raws, strokes, tight, rivals) {
    const first = judgeOne(raws, strokes, tight, rivals);
    return first.ok || !raws.length ? first : judgeSoft(raws, strokes, tight, rivals) || first;
  }
  function judgeOne(raws, strokes, tight, rivals) {
    const n = strokes.length, count = raws.length;
    if (!count) return { ok: false, good: 0, n, count, per: strokes.map(() => false) };
    const U = raws.map((r) => resample(r, N)), apply = align(U, raws, strokes.map((g) => g.pts));
    const M = U.map((u, i) => u.map(apply)), Lr = raws.map((r) => lengthOf(resample(r.map(apply), 10)));
    const meas = strokes.map((g, i) => (i < count ? measureStroke(M[i], Lr[i], g) : null));
    const per = meas.map((o) => !!o && strokeOk(o, tight));
    // 이웃한 두 획을 바꿔 쓴 것이 더 잘 맞으면 둘 다 순서 틀림
    for (let i = 0; i + 1 < Math.min(n, count); i++) {
      if (meas[i].short && meas[i + 1].short) continue;   // 탁점 두 점처럼 짧은 획끼리는 순서를 따지지 않는다
      const now = costOf(meas[i]) + costOf(meas[i + 1]);
      const sw = costOf(measureStroke(M[i], Lr[i], strokes[i + 1])) + costOf(measureStroke(M[i + 1], Lr[i + 1], strokes[i]));
      if (sw < now * SWAP) { per[i] = per[i + 1] = false; }
    }
    let good = per.filter(Boolean).length, ok = count === n && good === n;
    if (ok && rivals && rivals.length) {
      const mine = charCost(U, raws, strokes);
      for (const rv of rivals) {
        if (rv.length !== n) continue;
        if (charCost(rv.map((g) => g.pts), rv.map((g) => g.pts), strokes) < SAME) continue;   // 모양이 같은 글자(ぁ/あ, へ/ヘ)
        const c = charCost(U, raws, rv);
        if (c < mine * (rv.x ? XRIVAL : tight ? RIVAL : KANJI_RIVAL)) { ok = false; break; }
      }
    }
    return { ok, good, n, count, per };
  }
  // 획 path 를 layer 에 넣고 점을 뽑는다 (layer 가 문서에 붙어 있어야 getTotalLength 가 된다)
  function measure(ds, layer) {
    return ds.map((d) => {
      const p = sv("path", { d }); layer.append(p);
      const len = p.getTotalLength(), pts = [];
      for (let i = 0; i < N; i++) { const q = p.getPointAtLength((len * i) / (N - 1)); pts.push([q.x, q.y]); }
      return { d, pts, len };
    });
  }
  function toPoint(svg, e) {
    const r = svg.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 109, ((e.clientY - r.top) / r.height) * 109];
  }
  // 손가락·마우스로 한 획 긋기. can() 이 참일 때만 받고, 다 그으면 done(점 목록, 그린 path)
  function ink(svg, layer, can, done) {
    let pts = null, line = null, id = null;
    svg.addEventListener("pointerdown", (e) => {
      if (pts || !can()) return;
      e.preventDefault(); id = e.pointerId; try { svg.setPointerCapture(id); } catch (_) {}
      pts = [toPoint(svg, e)];
      line = sv("path", { class: "kw-ink", d: `M${pts[0][0]},${pts[0][1]}` });
      layer().append(line);
    });
    svg.addEventListener("pointermove", (e) => {
      if (!pts || e.pointerId !== id) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      (evs.length ? evs : [e]).forEach((ev) => { const p = toPoint(svg, ev); if (dist(p, pts[pts.length - 1]) > 0.6) pts.push(p); });
      line.setAttribute("d", "M" + pts.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join("L"));
    });
    svg.addEventListener("pointerup", (e) => {
      if (!pts || e.pointerId !== id) return;
      const p = toPoint(svg, e); if (dist(p, pts[pts.length - 1]) > 0.6) pts.push(p);
      const got = pts, ln = line; pts = null; line = null;
      done(got, ln);
    });
    svg.addEventListener("pointercancel", (e) => { if (pts && e.pointerId === id) { line.remove(); pts = null; line = null; } });
  }
  // 틀렸을 때 문구: 획 수가 다름 / 획은 다 맞는데 비슷한 다른 글자로 판정 / 일부 획이 틀림
  const missText = (T, res) => (res.count !== res.n ? T.freeCount(res.count, res.n) : res.per.every(Boolean) ? T.freeLike : T.freeSome(res.good, res.n));
  // 글자는 맞지만 획 수·획순·방향이 달랐으면 알려 준다
  const okText = (T, res, plain) => (res.count !== res.n ? T.freeJoin(res.n) : res.odd ? T.freeOdd : plain);
  // 채점 결과 그리기: 글자가 맞으면 손글씨를 지우고 기본 글자(KanjiVG 획)로 바꾼다.
  // 틀리면 바른 글자를 흐린 초록으로 깔고, 맞은 획은 기본 획으로 바꾸고 틀린 획은 빨강으로 남긴다 (12/18 사용자 "가나든 한자든 퀴즈에서도 획이 맞으면 기본글자로 바꿔").
  // 획은 다 맞았는데 비슷한 다른 글자(る/ろ)로 판정되어 틀렸을 때는 손글씨를 그대로 둔다(바른 글자처럼 보이면 안 되므로)
  function showResult(under, strokes, lines, res) {
    const answer = sv("g", { class: "kw-answer" }), clean = sv("g", { class: "kw-done" });
    strokes.forEach((s) => answer.append(sv("path", { d: s.d })));
    const swap = res.ok || !res.per.every(Boolean);
    lines.forEach((ln, i) => { if (swap && (res.ok || res.per[i])) ln.remove(); else ln.setAttribute("class", "kw-ink " + (res.per[i] ? "is-ok" : "is-miss")); });
    if (swap) strokes.forEach((s, i) => { if (res.ok || res.per[i]) clean.append(sv("path", { d: s.d, class: "is-new" })); });
    under.replaceChildren(...(res.ok ? [] : [answer]), clean);
  }

  /* ---------- 스타일 (두 일본어 단어장이 같은 style.css 색 변수를 쓴다) ---------- */
  function addStyle() {
    if (document.getElementById("kw-style")) return;
    const s = el("style", { id: "kw-style" });
    s.textContent = `
.kw-dialog{width:min(100% - 24px,420px);max-height:calc(100% - 24px);padding:0;border:0;border-radius:22px;color:var(--ink,#2a2c35);background:var(--paper,#fbf8f4);overflow:auto}
.kw-dialog::backdrop{background:var(--overlay,rgba(42,44,53,.45))}
.kw-wrap{display:flex;flex-direction:column;gap:11px;padding:14px 16px 14px}
.kw-top{display:flex;align-items:center;gap:8px}.kw-top h2{margin:0;font-size:15px;font-weight:800}
.kw-x{margin-left:auto;width:40px;height:40px;border:1px solid var(--line,#e4dfea);border-radius:50%;background:var(--card,#fff);color:var(--ink,#2a2c35);font-size:20px;line-height:1;cursor:pointer}
.kw-word{display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 10px}.kw-word strong{font-family:"Noto Sans JP",sans-serif;font-size:26px;font-weight:600;letter-spacing:-.03em}
.kw-word span{color:var(--muted,#5f6470);font-size:13px}.kw-word .kw-read{font-family:"Noto Sans JP",sans-serif}
.kw-chars[hidden]{display:none}.kw-chars{display:flex;flex-wrap:wrap;gap:6px}.kw-chars button{min-width:46px;height:46px;padding:0 8px;border:1px solid var(--line,#e4dfea);border-radius:10px;background:var(--card,#fff);color:var(--ink,#2a2c35);font-family:"Noto Sans JP",sans-serif;font-size:22px;cursor:pointer;position:relative}
.kw-chars button[aria-current="true"]{border:2px solid var(--ink,#2a2c35);background:var(--lime,#d4efb0);color:var(--on-accent,#2a2c35)}
.kw-chars button.is-done::after{content:"✓";position:absolute;top:-6px;right:-6px;width:18px;height:18px;border-radius:50%;background:var(--ok,#2d6a39);color:var(--card,#fff);font:700 11px/18px sans-serif;text-align:center}
.kw-modes{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);padding:3px;border:1px solid var(--line,#e4dfea);border-radius:10px;background:var(--cream,#f0ebf7)}
.kw-modes button{min-height:38px;padding:2px 4px;border:0;border-radius:8px;background:transparent;color:var(--muted,#5f6470);font:inherit;font-size:14px;font-weight:700;cursor:pointer;word-break:keep-all}
.kw-modes button[aria-pressed="true"]{background:var(--card,#fff);color:var(--ink,#2a2c35);box-shadow:0 1px 3px rgba(0,0,0,.12)}
.kw-board{position:relative;width:min(100%,330px);aspect-ratio:1;margin:0 auto;border:2px solid var(--ink,#2a2c35);border-radius:12px;background:var(--card,#fff);overflow:hidden}
.kw-board svg{display:block;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none;cursor:crosshair}
.kw-board.is-wrong{animation:kw-shake .32s}.kw-board.is-good{box-shadow:0 0 0 4px color-mix(in srgb,var(--ok,#2d6a39) 35%,transparent)}
@keyframes kw-shake{25%{transform:translateX(-5px)}50%{transform:translateX(4px)}75%{transform:translateX(-2px)}}
@media (prefers-reduced-motion:reduce){.kw-board.is-wrong{animation:none}}
.kw-grid{stroke:var(--line,#e4dfea);stroke-width:.6;stroke-dasharray:2 2;fill:none}
.kw-ghost path{stroke:var(--line,#e4dfea);stroke-width:4.4;fill:none;stroke-linecap:round;stroke-linejoin:round}
@media (prefers-color-scheme:dark){.kw-ghost path{stroke:#4a4757}}
.kw-done path,.kw-demo path{stroke:var(--ink,#2a2c35);stroke-width:4.4;fill:none;stroke-linecap:round;stroke-linejoin:round}
.kw-done path.is-new{animation:kw-ink .4s ease-out}@keyframes kw-ink{from{stroke:var(--ok,#2d6a39)}}
.kw-ink{stroke:var(--ink,#2a2c35);stroke-width:4;fill:none;stroke-linecap:round;stroke-linejoin:round;opacity:.75}
.kw-ink.is-bad{stroke:var(--red,#ad4237);transition:opacity .45s;opacity:0}
.kw-ink.is-ok{stroke:var(--ink,#2a2c35);opacity:.9}.kw-ink.is-miss{stroke:var(--red,#ad4237);opacity:.9}
.kw-answer path{stroke:var(--ok,#2d6a39);stroke-width:6;fill:none;stroke-linecap:round;stroke-linejoin:round;opacity:.28}
.kw-hint{stroke:var(--red,#ad4237);stroke-width:4.4;fill:none;stroke-linecap:round;stroke-linejoin:round;opacity:.7}
.kw-start{fill:var(--red,#ad4237)}.kw-num{fill:var(--red,#ad4237);font:600 6.5px sans-serif}
.kw-status{min-height:42px;margin:0;font-size:14px;line-height:1.45;text-align:center;word-break:keep-all}.kw-status b{display:block;color:var(--muted,#5f6470);font-size:12px;font-weight:600;margin-bottom:2px}
.kw-status.is-good{color:var(--ok,#2d6a39)}.kw-status.is-bad{color:var(--red,#ad4237)}
.kw-actions{display:grid;grid-template-columns:1fr 1fr 1.2fr;gap:7px}.kw-actions button{min-height:46px;padding:6px 8px;border:1px solid var(--line,#e4dfea);border-radius:8px;background:var(--card,#fff);color:var(--ink,#2a2c35);font:inherit;font-size:14px;font-weight:700;cursor:pointer;word-break:keep-all}
.kw-actions .kw-next{border:0;background:var(--ink,#2a2c35);color:var(--on-ink,#fff)}
.kw-ex[hidden]{display:none}.kw-ex{list-style:none;margin:-4px 0 0;padding:0;display:flex;flex-direction:column;gap:2px;font-size:13px;color:var(--muted,#5f6470)}
.kw-ex li{display:flex;flex-wrap:wrap;gap:0 8px;align-items:baseline}.kw-ex b{color:var(--ink,#2a2c35);font-family:"Noto Sans JP",sans-serif;font-size:15px;font-weight:600}.kw-ex span[lang]{font-family:"Noto Sans JP",sans-serif}
.kwt-head h2{margin:0 0 4px;font-size:18px}.kwt-head p{margin:0 0 12px;color:var(--muted,#5f6470);font-size:14px;line-height:1.5;word-break:keep-all}
.kwt-levels{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);padding:3px;margin:0 0 12px;border:1px solid var(--line,#e4dfea);border-radius:10px;background:var(--cream,#f0ebf7)}
.kwt-levels button{min-height:38px;border:0;border-radius:8px;background:transparent;color:var(--muted,#5f6470);font:inherit;font-size:14px;font-weight:700;cursor:pointer}
.kwt-levels button[aria-pressed="true"]{background:var(--ink,#2a2c35);color:var(--on-ink,#fff)}
.kwt-count{margin:0 0 10px;font-size:14px}.kwt-count b{font-weight:700}.kwt-count span{display:block;margin-top:2px;color:var(--ok,#2d6a39);font-weight:700}
.kwt-go{margin:0 0 14px}
.kwt-topics{display:flex;flex-direction:column;gap:8px}
.kwt-topic{border:1px solid var(--line,#e4dfea);border-radius:12px;background:var(--card,#fff)}
.kwt-topic>summary{display:flex;align-items:center;gap:8px;min-height:48px;padding:6px 12px;list-style:none;cursor:pointer;font-weight:700;font-size:15px}
.kwt-topic>summary::-webkit-details-marker{display:none}
.kwt-topic>summary::before{content:"";flex:none;width:7px;height:7px;border-right:2px solid var(--muted,#5f6470);border-bottom:2px solid var(--muted,#5f6470);transform:rotate(-45deg);transition:transform .15s;margin-right:2px}
.kwt-topic[open]>summary::before{transform:rotate(45deg)}
.kwt-topic>summary small{color:var(--muted,#5f6470);font-weight:500;font-size:12px}
.kwt-topic>summary b{margin-left:auto;font-size:12px;font-weight:500;color:var(--muted,#5f6470)}
.kwt-topic.is-done>summary b{color:var(--ok,#2d6a39);font-weight:700}
.kwt-body{padding:0 12px 12px}
.kwt-unit{margin:10px 0 6px;color:var(--muted,#5f6470);font-size:12px;font-weight:700}.kwt-unit:first-child{margin-top:2px}
.kwt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(46px,1fr));gap:6px}
.kwt-grid button{position:relative;aspect-ratio:1;min-height:46px;padding:0;border:1px solid var(--line,#e4dfea);border-radius:8px;background:var(--card,#fff);color:var(--ink,#2a2c35);font-family:"Noto Sans JP",sans-serif;font-size:22px;cursor:pointer}
.kwt-grid button:hover{border-color:var(--ink,#2a2c35)}
.kwt-grid button.is-done{border-color:var(--ok,#2d6a39);background:color-mix(in srgb,var(--ok,#2d6a39) 10%,var(--card,#fff))}
.kwt-grid button.is-done::after{content:"✓";position:absolute;top:1px;right:3px;color:var(--ok,#2d6a39);font:700 10px sans-serif}
.kw-type[hidden],.kwq[hidden],.kwq-note[hidden]{display:none}.kw-type{display:flex;flex-direction:column;gap:10px;margin:0 0 10px}
.kwq{display:flex;flex-direction:column;gap:8px}
.kwq-kana{margin:0;text-align:center;font-size:16px;font-weight:700;color:var(--ink,#2a2c35)}
.kwq-note{margin:0;color:var(--muted,#5f6470);font-size:13px;text-align:center}
.kwq-word{display:flex;justify-content:center;align-items:center;flex-wrap:wrap;gap:4px;min-height:44px;font-family:"Noto Sans JP",sans-serif;font-size:26px;font-weight:600}
.kwq-word i{display:inline-grid;place-items:center;width:40px;height:40px;border:1.5px dashed var(--muted,#5f6470);border-radius:8px;font-style:normal;color:var(--ink,#2a2c35)}
.kwq-word i.is-now{border:2px solid var(--ink,#2a2c35);background:var(--lime,#d4efb0)}
.kwq-word i.is-ok{border:2px solid var(--ok,#2d6a39);color:var(--ok,#2d6a39)}.kwq-word i.is-bad{border:2px solid var(--red,#ad4237);color:var(--red,#ad4237)}
.kwq .kw-board{width:min(100%,280px)}
.kwq .kw-actions button:disabled{opacity:.45;cursor:default}
.kw-credit{margin:0;color:var(--muted,#5f6470);font-size:11px;text-align:center}.kw-credit a{color:inherit}
.flash-write{display:block;width:100%;min-height:46px;margin-top:10px;border:1px dashed var(--ink,#2a2c35);border-radius:8px;background:var(--card,#fff);color:var(--ink,#2a2c35);font:inherit;font-size:15px;font-weight:700;cursor:pointer}
.write-toggle{flex:none;margin-left:auto;min-width:36px;min-height:36px;padding:0;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--muted,#5f6470);font-size:17px;line-height:1;cursor:pointer}.write-toggle:hover{background:var(--cream,#f0ebf7);color:var(--ink,#2a2c35)}
`;
    document.head.append(s);
  }

  /* ---------- 창 ---------- */
  let dlg = null;
  function open(opts) {
    const chars = opts.kana ? kanaOf(opts.word) : kanjiOf(opts.word);
    if (!chars.length) return false;
    const T0 = TEXT[opts.lang] || TEXT[(document.documentElement.lang || "ko").slice(0, 2)] || TEXT.ko, T = opts.kana ? T0.kana : T0;
    addStyle();
    if (dlg) { const old = dlg; dlg = null; old.close(); old.remove(); }
    const me = el("dialog", { className: "kw-dialog" });
    dlg = me;
    me.setAttribute("aria-label", T.title);
    const wrap = el("div", { className: "kw-wrap" });
    const top = el("div", { className: "kw-top" }), x = el("button", { type: "button", className: "kw-x" }, "×");
    x.setAttribute("aria-label", T.close);
    top.append(el("h2", {}, T.title), x);
    const word = el("div", { className: "kw-word" });
    word.append(el("strong", { lang: "ja" }, opts.word));
    if (opts.reading && opts.reading !== opts.word) word.append(el("span", { className: "kw-read", lang: "ja" }, opts.reading));
    if (opts.meaning) word.append(el("span", {}, opts.meaning));
    // 한 글자만 쓸 때(한자 쓰기 탭): 그 한자가 나오는 단어
    const ex = el("ul", { className: "kw-ex" });
    (opts.examples || []).forEach((w) => {
      const li = el("li");
      li.append(el("b", { lang: "ja" }, w.word));
      if (w.reading && w.reading !== w.word) li.append(el("span", { lang: "ja" }, w.reading));
      if (w.meaning) li.append(el("span", {}, w.meaning));
      ex.append(li);
    });
    ex.hidden = !ex.childElementCount;
    const tabs = el("div", { className: "kw-chars" });
    tabs.hidden = chars.length < 2;
    const modes = el("div", { className: "kw-modes" });
    modes.setAttribute("role", "group");
    const mTrace = el("button", { type: "button" }, T.trace), mBlind = el("button", { type: "button" }, T.blind), mFree = el("button", { type: "button" }, T.free);
    modes.append(mTrace, mBlind, mFree);
    const board = el("div", { className: "kw-board" });
    const status = el("p", { className: "kw-status" });
    status.setAttribute("aria-live", "polite");
    const actions = el("div", { className: "kw-actions" });
    const bDemo = el("button", { type: "button" }, T.demo), bRedo = el("button", { type: "button" }, T.redo), bNext = el("button", { type: "button", className: "kw-next" }, chars.length > 1 ? T.next : opts.onNext ? T.nextKanji : T.finish);
    actions.append(bDemo, bRedo, bNext);
    const credit = el("p", { className: "kw-credit" });
    credit.append(document.createTextNode(T.credit + ": "), el("a", { href: "https://kanjivg.tagaini.net", target: "_blank", rel: "noopener" }, "KanjiVG"), document.createTextNode(" (Ulrich Apel, CC BY-SA 3.0)"));
    wrap.append(top, word, ex, tabs, modes, board, status, actions, credit);
    me.append(wrap);
    document.body.append(me);

    // 방식: trace 따라 쓰기(흐린 글자·시작점), blind 안 보고 쓰기(획마다 채점, 두 번 틀리면 그 획을 보여 줌),
    // free 가이드 없이(빈칸에 다 쓰고 확인을 누르면 한꺼번에 채점. 사용자 요청 12/17 "일반 한자 쓰기도 가이드 없앨 수 있게")
    let mode = (() => { try { const m = localStorage.getItem(MODE_KEY); return m === "blind" || m === "free" ? m : "trace"; } catch (e) { return "trace"; } })();
    let data = null, at = 0, timers = [], cur = null;   // cur: { ch, strokes:[{ d, pts, len }], k(다음 획), okFirst, miss, svg, grid, ghost, done, extra, inkLayer, demo, free:[{ raw, line }], checked }
    const finished = chars.map(() => false);
    const wait = (ms, fn) => timers.push(setTimeout(fn, ms));
    const stopTimers = () => { timers.forEach(clearTimeout); timers = []; };
    function say(text, kind, sub) { status.replaceChildren(); if (sub) status.append(el("b", {}, sub)); status.append(document.createTextNode(text)); status.className = "kw-status" + (kind ? " is-" + kind : ""); }
    const head = () => (mode === "free" ? cur.ch : cur.ch + " · " + T.strokes(cur.strokes.length));
    const nextText = () => (at < chars.length - 1 ? T.next : opts.onNext ? T.nextKanji : T.finish);
    const freeOpen = () => mode === "free" && cur && !cur.checked && !cur.demo;
    function paintButtons() { bDemo.textContent = freeOpen() ? T.undo : T.demo; bNext.textContent = freeOpen() ? T.check : nextText(); }

    function paintTabs() {
      tabs.replaceChildren(...chars.map((c, i) => {
        const b = el("button", { type: "button", className: finished[i] ? "is-done" : "" }, c);
        b.lang = "ja"; b.setAttribute("aria-current", String(i === at));
        b.addEventListener("click", () => { if (i !== at && data) { at = i; start(); } });
        return b;
      }));
    }
    function paintModes() { [[mTrace, "trace"], [mBlind, "blind"], [mFree, "free"]].forEach(([b, m]) => b.setAttribute("aria-pressed", String(mode === m))); }
    // 한 글자 연습판을 새로 깐다
    function start() {
      stopTimers(); paintTabs(); paintModes();
      const ch = chars[at], ds = data && data[at];
      board.replaceChildren(); board.className = "kw-board"; cur = null; paintButtons();
      if (!ds) { say(T.fail, "bad"); return; }
      const svg = sv("svg", { viewBox: "0 0 109 109", role: "img" });
      svg.setAttribute("aria-label", T.board(ch));
      const grid = sv("g", { class: "kw-grid" });
      grid.append(sv("line", { x1: 54.5, y1: 2, x2: 54.5, y2: 107 }), sv("line", { x1: 2, y1: 54.5, x2: 107, y2: 54.5 }));
      const ghost = sv("g", { class: "kw-ghost" }), done = sv("g", { class: "kw-done" }), extra = sv("g"), inkLayer = sv("g");
      svg.append(grid, ghost, done, extra, inkLayer);
      board.append(svg);
      // 획 점 뽑기: 실제 path 길이로 (svg가 문서에 붙은 뒤에야 getTotalLength 가 된다)
      const strokes = measure(ds, ghost);
      ghost.style.display = mode === "trace" ? "" : "none";
      grid.style.display = mode === "free" ? "none" : "";
      cur = { ch, strokes, k: 0, okFirst: 0, miss: 0, svg, grid, ghost, done, extra, inkLayer, demo: false, free: [], checked: false, rivals: undefined };
      { const me1 = cur; rivalsOf(ch).then((r) => { me1.rivals = r; }); }
      finished[at] = false;
      startDot(); paintButtons();
      say(mode === "free" ? T.freeFirst : T.first(strokes.length), "", head());
      const me2 = cur;
      ink(svg, () => me2.inkLayer, () => cur === me2 && !me2.demo && (mode === "free" ? !me2.checked : me2.k < me2.strokes.length),
        (raw, line) => (mode === "free" ? addFree(raw, line) : judge(raw, line)));
    }
    // 가이드 없이: 획을 모아 두었다가 확인에서 한꺼번에 본다
    function addFree(raw, line) {
      if (lengthOf(raw) < 1.5) { line.remove(); return; }   // 콕 찍기는 무시
      cur.free.push({ raw, line });
      say(T.freeAt(cur.free.length), "", head());
    }
    function undo() {
      const last = cur.free.pop(); if (last) last.line.remove();
      say(cur.free.length ? T.freeAt(cur.free.length) : T.freeFirst, "", head());
    }
    function check() {
      if (!cur.free.length) { say(T.freeEmpty, "bad", head()); return; }
      const res = judgeAll(cur.free.map((f) => f.raw), cur.strokes, KANA.test(cur.ch), cur.rivals);
      cur.checked = true;
      showResult(cur.done, cur.strokes, cur.free.map((f) => f.line), res);
      board.classList.remove("is-wrong");
      if (res.ok) {
        finished[at] = true; paintTabs();
        markDone(cur.ch); if (opts.onDone) opts.onDone(cur.ch);
        board.classList.add("is-good");
        say(okText(T, res, T.freeOk(res.n)), "good", head());
      } else {
        void board.offsetWidth; board.classList.add("is-wrong");
        say(missText(T, res), "bad", head());
      }
      paintButtons();
      bNext.focus({ preventScroll: true });
    }
    function startDot() {
      cur.extra.replaceChildren();
      if (mode !== "trace" || cur.k >= cur.strokes.length) return;
      const p = cur.strokes[cur.k].pts[0];
      cur.extra.append(sv("circle", { cx: p[0], cy: p[1], r: 2.6, class: "kw-start" }));
    }
    function hint() {
      const g = cur.strokes[cur.k], h = sv("path", { d: g.d, class: "kw-hint" });
      cur.extra.append(h);
      if (calm()) return;
      h.style.strokeDasharray = g.len; h.style.strokeDashoffset = g.len; h.getBoundingClientRect();
      h.style.transition = "stroke-dashoffset .6s ease-in-out"; h.style.strokeDashoffset = 0;
    }
    function judge(raw, line) {
      const g = cur.strokes[cur.k], ulen = lengthOf(raw);
      if (ulen < 1.5 && g.len > 8) { line.remove(); return; }   // 콕 찍기는 무시 (점 획은 짧게 그어도 된다)
      const r = fitStep(resample(raw, N), ulen, cur.strokes, cur.k);
      if (r.ok) {
        line.remove();
        cur.done.append(sv("path", { d: g.d, class: "is-new" }));
        if (!cur.miss) cur.okFirst += 1;
        cur.k += 1; cur.miss = 0;
        board.classList.remove("is-wrong");
        if (cur.k >= cur.strokes.length) { finish(); return; }
        startDot();
        say(T.good, "good", T.at(cur.k + 1, cur.strokes.length));
        return;
      }
      // 틀림 (방향이 반대거나 뒤 획을 먼저 썼으면 그렇게 알린다)
      line.classList.add("is-bad"); setTimeout(() => line.remove(), 500);
      board.classList.remove("is-wrong"); void board.offsetWidth; board.classList.add("is-wrong");
      cur.miss += 1;
      const sub = T.at(cur.k + 1, cur.strokes.length);
      if (cur.miss >= 2) { startDot(); hint(); say(T.hint, "bad", sub); }
      else say(r.back ? T.reverse : r.order ? T.order(r.order) : T.again, "bad", sub);
    }
    function finish() {
      cur.extra.replaceChildren();
      finished[at] = true; paintTabs();
      markDone(cur.ch); if (opts.onDone) opts.onDone(cur.ch);
      board.classList.add("is-good");
      say(T.done(cur.okFirst, cur.strokes.length), "good", head());
      bNext.focus({ preventScroll: true });
    }
    function demo() {
      if (!cur) return;
      stopTimers();
      cur.demo = true; cur.k = 0; cur.miss = 0; cur.okFirst = 0; paintButtons();
      cur.done.replaceChildren(); cur.extra.replaceChildren(); cur.inkLayer.replaceChildren();
      board.classList.remove("is-good", "is-wrong");
      const layer = sv("g", { class: "kw-demo" }); cur.extra.append(layer);
      say(T.demoing, "", head());
      const num = (s, i) => { const p = s.pts[0], t = sv("text", { x: Math.min(103, Math.max(1, p[0] - 6)), y: Math.min(107, Math.max(6, p[1] - 1.5)), class: "kw-num" }); t.textContent = String(i + 1); return t; };
      const after = () => { if (me.open) start(); };
      if (calm()) { cur.strokes.forEach((s, i) => layer.append(sv("path", { d: s.d }), num(s, i))); wait(3000, after); return; }
      let t = 0;
      cur.strokes.forEach((s, i) => {
        const dur = Math.max(260, Math.min(700, s.len * 9));
        wait(t, () => {
          const p = sv("path", { d: s.d }); p.style.strokeDasharray = s.len; p.style.strokeDashoffset = s.len;
          layer.append(p, num(s, i)); p.getBoundingClientRect();
          p.style.transition = `stroke-dashoffset ${dur}ms ease-in-out`; p.style.strokeDashoffset = 0;
        });
        t += dur + 120;
      });
      wait(t + 900, after);
    }
    function setMode(m) {
      const was = mode;
      mode = m; try { localStorage.setItem(MODE_KEY, m); } catch (e) {}
      paintModes();
      if (!cur) return;
      if (was === "free" || m === "free") { if (!cur.demo) start(); return; }   // 가이드 없이는 판을 새로 깐다
      cur.ghost.style.display = m === "trace" ? "" : "none";
      if (!cur.demo && cur.k < cur.strokes.length) startDot();
    }
    mTrace.addEventListener("click", () => setMode("trace"));
    mBlind.addEventListener("click", () => setMode("blind"));
    mFree.addEventListener("click", () => setMode("free"));
    bDemo.addEventListener("click", () => (freeOpen() ? undo() : demo()));
    bRedo.addEventListener("click", () => { if (data) start(); });
    bNext.addEventListener("click", () => {
      if (freeOpen()) { check(); return; }
      if (data && at < chars.length - 1) { at += 1; start(); } else if (opts.onNext) opts.onNext(); else me.close();
    });
    x.addEventListener("click", () => me.close());
    me.addEventListener("click", (e) => { if (e.target === me) me.close(); });   // 창 밖(배경)을 누르면 닫기
    me.addEventListener("close", () => {
      stopTimers();
      if (dlg === me) dlg = null;
      setTimeout(() => me.remove(), 0);
      if (opts.returnFocus && opts.returnFocus.isConnected) opts.returnFocus.focus({ preventScroll: true });
    });

    paintTabs(); paintModes();
    say(T.loading);
    me.showModal();
    strokesOf(chars).then((d) => { if (!me.open) return; data = d; start(); }).catch(() => { if (me.open) say(T.fail, "bad"); });
    return true;
  }

  /* ---------- 퀴즈 입력 문제: 키보드 대신 한자 쓰기 ---------- */
  // 사용자 요청 12/17 "일본어 입력은 한자쓰기랑 선택할 수 있게 해, 그대신 퀴즈에서 한자 쓰기는 가이드 없애".
  // 단어의 가나는 그대로 보이고 한자 자리만 빈칸(□べる). 흐린 글자·시작점·획 수·힌트 획 없이 빈칸에 쓰고 확인 → 한 글자씩 judgeAll 로 채점.
  // 12/18 "가나 단어는 가나로 쓸 수 있게 하고 가나로 쓰세요라고 띄워줘": 한자가 없는 단어(o.kanaWord)는 가나 글자마다 빈칸, 맨 위에 "가나로 쓰세요".
  // 빈칸은 글자 자리마다(같은 글자가 두 번 나오면 두 번 쓴다). 다 쓰면 onDone(모두 맞았는지). 획 자료가 없는 글자(々·～ 등)는 처음부터 보여 준다
  const kanaWord = (word) => !kanjiOf(word).length && kanaOf(word).length > 0;
  function quiz(host, o) {
    const T = o.T, kana = !!(o.kana || o.kanaWord), WRITE = kana ? KANA : KANJI;   // o.kana: 가나 단원은 글자 전부를 쓴다
    if (o.kanaWord) host.append(el("p", { className: "kwq-kana" }, T.kanaAsk));
    const line = el("div", { className: "kwq-word" }); line.lang = "ja";
    const slots = [];
    [...o.word].forEach((c) => {
      if (WRITE.test(c)) { const i = el("i"); slots.push({ c, box: i }); line.append(i); }
      else line.append(el("span", {}, c));
    });
    const chars = [...new Set(slots.map((x) => x.c))];
    const board = el("div", { className: "kw-board" }), status = el("p", { className: "kw-status" });
    status.setAttribute("aria-live", "polite");
    const actions = el("div", { className: "kw-actions" });
    const bUndo = el("button", { type: "button" }, T.undo), bRedo = el("button", { type: "button" }, T.redo), bCheck = el("button", { type: "button", className: "kw-next" }, T.check);
    actions.append(bUndo, bRedo, bCheck);
    host.append(line, board, status, actions);
    let data = null, todo = [], at = 0, cur = null, locked = false, timer = 0;
    const results = [];
    function say(text, kind, sub) { status.replaceChildren(); if (sub) status.append(el("b", {}, sub)); status.append(document.createTextNode(text)); status.className = "kw-status" + (kind ? " is-" + kind : ""); }
    const mark = (x, cls) => { x.box.className = cls; if (cls === "is-ok" || cls === "is-bad" || cls === "is-given") x.box.textContent = x.c; };
    const sub = () => (o.kanaWord ? T.kanaAt : T.quizAt)(at + 1, todo.length);
    const first = () => (o.kanaWord ? T.kanaFirst : T.quizFirst)(todo.length);
    function start() {
      const x = todo[at], ds = data[chars.indexOf(x.c)];
      mark(x, "is-now");
      board.replaceChildren(); board.className = "kw-board";
      const svg = sv("svg", { viewBox: "0 0 109 109", role: "img" });
      svg.setAttribute("aria-label", (o.kanaWord ? T.kanaBox : T.box)(at + 1));
      const ref = sv("g"), under = sv("g"), layer = sv("g");
      ref.style.visibility = "hidden";
      svg.append(ref, under, layer); board.append(svg);
      const strokes = measure(ds, ref); ref.remove();
      const me = { x, strokes, under, layer, free: [], checked: false, rivals: undefined };
      cur = me;
      rivalsOf(x.c).then((r) => { me.rivals = r; });
      ink(svg, () => me.layer, () => cur === me && !me.checked && !locked, (raw, ln) => {
        if (lengthOf(raw) < 1.5) { ln.remove(); return; }
        me.free.push({ raw, line: ln });
      });
      say(first(), "", todo.length > 1 ? sub() : "");
    }
    function check() {
      if (!cur || cur.checked || locked) return;
      if (!cur.free.length) { say(T.freeEmpty, "bad", todo.length > 1 ? sub() : ""); return; }
      const res = judgeAll(cur.free.map((f) => f.raw), cur.strokes, kana, cur.rivals);
      cur.checked = true; results.push(res.ok);
      showResult(cur.under, cur.strokes, cur.free.map((f) => f.line), res);
      mark(cur.x, res.ok ? "is-ok" : "is-bad");
      board.classList.add(res.ok ? "is-good" : "is-wrong");
      say(res.ok ? okText(T, res, T.quizGood) : missText(T, res), res.ok ? "good" : "bad", todo.length > 1 ? sub() : "");
      if (at < todo.length - 1) { at += 1; timer = setTimeout(() => { if (!locked) start(); }, res.ok && !res.odd && res.count === res.n ? 700 : 1600); return; }
      lock();
      o.onDone(results.every(Boolean));
    }
    function lock() { locked = true; clearTimeout(timer); [bUndo, bRedo, bCheck].forEach((b) => { b.disabled = true; }); }
    bUndo.addEventListener("click", () => { if (cur && !cur.checked) { const f = cur.free.pop(); if (f) f.line.remove(); } });
    bRedo.addEventListener("click", () => { if (cur && !cur.checked) { cur.free.forEach((f) => f.line.remove()); cur.free = []; } });
    bCheck.addEventListener("click", check);
    say(T.loading);
    strokesOf(chars).then((d) => {
      if (locked) return;
      data = d;
      slots.forEach((x) => { if (!d[chars.indexOf(x.c)]) mark(x, "is-given"); });
      todo = slots.filter((x) => d[chars.indexOf(x.c)]);
      if (!todo.length) { lock(); o.onFail(); return; }
      start();
    }).catch(() => { if (!locked) { lock(); o.onFail(); } });
    return {
      lock() { lock(); slots.forEach((x) => { if (!x.box.textContent) mark(x, "is-given"); }); },
      hint(r) { if (!locked) say(T.readHint(r), "", todo.length > 1 ? sub() : ""); }
    };
  }
  // 퀴즈 카드에 "입력 방법" 고르기를 붙인다: ⌨ 키보드(원래 입력칸) / ✍ 한자 쓰기(quiz). 고른 것은 이 기기에 기억(nd_type_input)
  // o: { lang, form(입력칸 form), onAnswer(맞았는지), canSwitch() → 아직 답하기 전인지, focus() → 입력칸에 커서 }
  function typeSwitch(o) {
    addStyle();
    const T = TEXT[o.lang] || TEXT.ko;
    const box = el("div", { className: "kw-type" });
    const sw = el("div", { className: "kw-modes" });
    sw.setAttribute("role", "group"); sw.setAttribute("aria-label", T.inputLabel);
    const bKeys = el("button", { type: "button" }, T.keys), bWrite = el("button", { type: "button" }, T.write);
    sw.append(bKeys, bWrite);
    const host = el("div", { className: "kwq" });
    box.append(sw, host); box.hidden = true;
    o.form.before(box);
    // 가나 단원 글자(word.kana)는 따로 기억하고, 처음엔 ✍ 글자 쓰기 (nd_type_input_kana)
    const keyOf = (w) => (w && w.kana ? INPUT_KEY + "_kana" : INPUT_KEY);
    const readPref = (w) => { try { const v = localStorage.getItem(keyOf(w)); return v === "write" || v === "keys" ? v : w && w.kana ? "write" : "keys"; } catch (e) { return "keys"; } };
    let pref = readPref(null);
    let word = null, q = null;
    const paint = () => { bKeys.setAttribute("aria-pressed", String(pref === "keys")); bWrite.setAttribute("aria-pressed", String(pref === "write")); };
    function render() {
      if (q) { q.lock(); q = null; }
      host.replaceChildren(); paint();
      const TK = word && word.kana ? T.kana : T;
      bWrite.textContent = TK.write;
      const kw = !!word && !word.kana && kanaWord(word.word);   // 한자 없는 보통 단어: 가나로 쓴다
      const can = pref === "write" && word && (kw || (word.kana ? kanaOf(word.word) : kanjiOf(word.word)).length > 0);
      host.hidden = pref !== "write";
      o.form.hidden = !!can;
      if (pref === "write" && !can) host.append(el("p", { className: "kwq-note" }, T.noKanji));
      if (can) {
        const w = word;
        q = quiz(host, { word: w.word, T: TK, kana: !!w.kana, kanaWord: kw, onDone: (ok) => { if (word === w) o.onAnswer(ok); },
          onFail: () => { if (word !== w) return; o.form.hidden = false; host.replaceChildren(el("p", { className: "kwq-note" }, T.quizFail)); q = null; if (o.focus) o.focus(); } });
      } else if (o.focus) o.focus();
    }
    function choose(m) {
      if (pref === m) return;
      pref = m; try { localStorage.setItem(keyOf(word), m); } catch (e) {}
      if (word && (!o.canSwitch || o.canSwitch())) render(); else paint();
    }
    bKeys.addEventListener("click", () => choose("keys"));
    bWrite.addEventListener("click", () => choose("write"));
    return {
      show(w) { if (!word || !w || !word.kana !== !w.kana) pref = readPref(w); word = w; box.hidden = false; render(); return !!q; },
      hide() { word = null; if (q) { q.lock(); q = null; } host.replaceChildren(); box.hidden = true; },
      lock() { if (q) q.lock(); },
      hint(reading) { if (!q) return false; q.hint(reading); return true; },
      writing: () => !!q
    };
  }

  /* ---------- 한자 쓰기 탭 ---------- */
  // 한자 → { level: 처음 나오는 급수, words: 그 한자가 나오는 단어 }  (급수는 levels 순서가 쉬운 것부터)
  let index = null;
  function buildIndex(words, levels) {
    const rank = (lv) => { const i = levels.indexOf(lv); return i < 0 ? levels.length : i; };
    const map = new Map();
    // 々 같은 반복 부호는 한자 목록에서 뺌
    words.forEach((w) => kanjiOf(w.word).filter((c) => !"々〆ヶ".includes(c)).forEach((c) => {
      let e = map.get(c);
      if (!e) map.set(c, (e = { ch: c, level: w.level, words: [] }));
      if (rank(w.level) < rank(e.level)) e.level = w.level;
      e.words.push(w);
    }));
    const byLevel = new Map(levels.map((lv) => [lv, []]));
    map.forEach((e) => {
      // 보여 줄 단어: 쉬운 급수·짧은 단어부터
      e.words.sort((a, b) => rank(a.level) - rank(b.level) || a.word.length - b.word.length);
      if (byLevel.has(e.level)) byLevel.get(e.level).push(e);
    });
    byLevel.forEach((list) => list.sort((a, b) => b.words.length - a.words.length || a.ch.codePointAt(0) - b.ch.codePointAt(0)));
    return byLevel;
  }
  function paintTab(box, o) {
    const T = TEXT[o.lang] || TEXT.ko;
    addStyle();
    if (!index || index.words !== o.words) index = { words: o.words, byLevel: buildIndex(o.words, o.levels) };
    const levels = o.levels.filter((lv) => index.byLevel.get(lv).length);
    // 이용 단계(웹 무료·앱 무료)에서 잠긴 급수는 🔒 로 두고, 누르면 안내 창 (unitsteps.js 의 NDPlus)
    const shut = (lv) => !!(window.NDPlus && window.NDPlus.kanjiLocked(lv));
    let level = (() => { try { return localStorage.getItem(LEVEL_KEY); } catch (e) { return null; } })();
    if (!levels.includes(level) || shut(level)) level = levels.find((lv) => !shut(lv)) || levels[0];
    const meaning = (w) => (o.lang === "en" ? w.english : w.korean || w.english) || "";
    const head = el("div", { className: "kwt-head" });
    head.append(el("h2", {}, T.tabTitle), el("p", {}, T.tabLead));
    const chips = el("div", { className: "kwt-levels" });
    chips.setAttribute("role", "group"); chips.setAttribute("aria-label", T.levels);
    const count = el("p", { className: "kwt-count" }), go = el("button", { type: "button", className: "path-go kwt-go" });
    const groupsBox = el("div", { className: "kwt-topics" });
    box.replaceChildren(head, chips, count, go, groupsBox);
    levels.forEach((lv) => {
      const b = el("button", { type: "button" }, (o.levelName ? o.levelName(lv) : lv) + (shut(lv) ? " 🔒" : ""));
      b.dataset.level = lv;
      b.addEventListener("click", () => { if (shut(lv)) { window.NDPlus.ask("kanji"); return; } level = lv; opened = null; try { localStorage.setItem(LEVEL_KEY, lv); } catch (e) {} paint(); });
      chips.append(b);
    });
    let opened = null;   // 펼친 유형 (급수를 바꾸면 다시 정함)
    const groupsCache = new Map();
    // 급수 안 한자를 유형(단원의 주제)별로 묶는다: [{ topic, units: [{ n, list }] }].
    // 한자는 그 한자를 대표하는 단어가 있는 단원에: 한자 수가 가장 적은(그 글자 하나뿐인) 단어 → 짧은 단어 → 앞 단원 순.
    // 그래서 一은 "숫자", 朝는 (朝ご飯이 아니라 朝가 있는) "때·날짜"에 들어간다. 단원 안에서는 단어에 나오는 순서로. 단원에 없는 한자는 "기타"
    function groupsOf(lv) {
      if (groupsCache.has(lv)) return groupsCache.get(lv);
      const entries = index.byLevel.get(lv), left = new Map(entries.map((e) => [e.ch, e]));
      const lessons = (o.lessons && o.lessons(lv)) || [];
      const best = new Map();   // 한자 → { score, unit, pos }
      const less = (a, b) => { for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] < b[k]; return false; };
      lessons.forEach((L, i) => (L.all || L.words || []).forEach((w, wi) => {
        const ks = kanjiOf(w.word), len = w.word.replace(/[～~]/g, "").length;
        ks.forEach((c) => {
          if (!left.has(c)) return;
          const score = [ks.length, len, i, wi], b = best.get(c);
          if (!b || less(score, b.score)) best.set(c, { score, unit: i, pos: wi });
        });
      }));
      const topics = [], byTopic = new Map();
      lessons.forEach((L, i) => {
        const list = [...best].filter(([, b]) => b.unit === i).sort((a, b) => a[1].pos - b[1].pos).map(([c]) => left.get(c));
        list.forEach((e) => left.delete(e.ch));
        if (!list.length) return;
        const name = L.topic || L.title || T.other;
        let g = byTopic.get(name);
        if (!g) { g = { topic: name, units: [] }; byTopic.set(name, g); topics.push(g); }
        g.units.push({ n: i + 1, list });
      });
      if (left.size) topics.push({ topic: lessons.length ? T.other : "", units: [{ n: 0, list: entries.filter((e) => left.has(e.ch)) }] });
      const flat = [];
      topics.forEach((g) => g.units.forEach((u) => flat.push(...u.list)));
      const out = { topics, flat };
      groupsCache.set(lv, out);
      return out;
    }
    let buttons = [];
    function paint() {
      const { topics, flat } = groupsOf(level), done = readDone();
      chips.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.level === level)));
      const n = flat.filter((e) => done.has(e.ch)).length;
      count.replaceChildren(el("b", {}, T.tabCount(n, flat.length)));
      if (n === flat.length) count.append(el("span", {}, T.tabAll));
      go.textContent = n === flat.length ? T.tabAgain : T.tabGo;
      // 처음엔 아직 안 쓴 한자가 있는 첫 유형만 펼친다
      if (!opened) {
        const first = topics.find((g) => g.units.some((u) => u.list.some((e) => !done.has(e.ch)))) || topics[0];
        opened = new Set(first ? [first.topic] : []);
      }
      buttons = [];
      const charButton = (e) => {
        const i = flat.indexOf(e);
        const b = el("button", { type: "button", className: done.has(e.ch) ? "is-done" : "" }, e.ch);
        b.lang = "ja"; b.setAttribute("aria-label", T.charLabel(e.ch, done.has(e.ch)));
        b.addEventListener("click", () => write(i, b));
        buttons[i] = b;
        return b;
      };
      const gridOf = (list) => { const g = el("div", { className: "kwt-grid" }); g.append(...list.map(charButton)); return g; };
      // 유형이 하나뿐이고 이름이 없으면(단원 정의가 없는 급수) 묶지 않고 그대로
      if (topics.length === 1 && !topics[0].topic) { groupsBox.replaceChildren(gridOf(flat)); return; }
      groupsBox.replaceChildren(...topics.map((g) => {
        const all = g.units.flatMap((u) => u.list), d = all.filter((e) => done.has(e.ch)).length;
        const nums = g.units.map((u) => u.n).filter(Boolean);
        const det = el("details", { className: "kwt-topic" + (d === all.length ? " is-done" : "") });
        det.open = opened.has(g.topic);
        det.addEventListener("toggle", () => { if (det.open) opened.add(g.topic); else opened.delete(g.topic); });
        const sum = el("summary", {});
        sum.append(el("span", {}, g.topic));
        // 이어진 단원이면 "6~8단원", 떨어져 있으면 "단원 6개"(안에서 단원별로 보인다)
        const run = nums.length > 1 && nums[nums.length - 1] - nums[0] === nums.length - 1;
        if (nums.length) sum.append(el("small", {}, nums.length === 1 ? T.unit(nums[0]) : run ? T.units(nums[0], nums[nums.length - 1]) : T.unitCount(nums.length)));
        sum.append(el("b", {}, T.groupCount(d, all.length)));
        const body = el("div", { className: "kwt-body" });
        if (g.units.length > 1) g.units.forEach((u) => body.append(el("p", { className: "kwt-unit" }, u.n ? T.unit(u.n) : T.other), gridOf(u.list)));
        else body.append(gridOf(all));
        det.append(sum, body);
        return det;
      }));
    }
    // i번째 한자(유형·단원 순서)를 쓴다. "다음 한자"는 그 뒤로 아직 안 쓴 한자(없으면 그 다음 글자)
    function write(i, from) {
      const list = groupsOf(level).flat, e = list[i];
      open({
        word: e.ch, lang: o.lang, returnFocus: from,
        examples: e.words.slice(0, 3).map((w) => ({ word: w.word, reading: w.reading, meaning: meaning(w) })),
        onDone: () => paint(),
        onNext: () => {
          const done = readDone();
          let j = list.findIndex((x, k) => k > i && !done.has(x.ch));
          if (j < 0) j = (i + 1) % list.length;
          // 다음 한자가 접힌 유형에 있으면 펼쳐 둔다 (창을 닫았을 때 그 자리가 보이게)
          const g = groupsOf(level).topics.find((t) => t.units.some((u) => u.list.includes(list[j])));
          if (g && opened && !opened.has(g.topic)) { opened.add(g.topic); paint(); }
          write(j, buttons[j] || from);
        }
      });
    }
    go.addEventListener("click", () => {
      const list = groupsOf(level).flat, done = readDone();
      const i = list.findIndex((x) => !done.has(x.ch));
      const j = i < 0 ? 0 : i;
      const g = groupsOf(level).topics.find((t) => t.units.some((u) => u.list.includes(list[j])));
      if (g && opened && !opened.has(g.topic)) { opened.add(g.topic); paint(); }
      write(j, buttons[j] || go);
    });
    paint();
  }

  window.NDKanjiWrite = { typeSwitch, _judgeAll: judgeAll,
    paintTab,
    has: (word) => kanjiOf(word).length > 0,
    text: (lang) => TEXT[lang] || TEXT.ko,
    open,
    isOpen: () => !!(dlg && dlg.open),
    addStyle,
    _fits: fits, _fitStep: fitStep, _judgeSoft: judgeSoft, _measure: measure, _resample: resample   // 점검용
  };
})();
