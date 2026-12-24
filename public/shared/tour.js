/* 따라 하기 튜토리얼 (네 단어장이 함께 쓴다). 처음 온 사람에게 따로 만든 화면 대신, 진짜 화면 위에 말풍선(.tour)을 하나씩 띄운다.
   글을 읽고 넘기는 것이 아니라 말풍선이 시키는 일을 하면 다음 말풍선으로 간다. "그만 보기"를 누르면 모두 끝난다.
     1 start   학습 탭: 시작 버튼 (내 수준부터 알고 싶으면 레벨 테스트로)
     2 flip    외우기 카드 앞면: 카드를 눌러 뜻 보기
     3 answer  뒷면: 알아요·아직이에요
     4 repeat  둘째 카드: 끝까지 넘기기
     5 test    외우기를 마친 화면: 다음은 테스트
     6 home    학습 탭으로 돌아왔을 때: 여기서 이어서, 외운 단어는 오늘 복습으로
   quizsession.js 가 화면을 그릴 때마다 NDTour.paint({...})를 부른다. 지금 할 단계는 화면을 보고 정한다.
   끝났는지는 페이지가 원래 쓰던 표시(cfg.tour.key, 계정에 동기화됨), 하는 중인지는 key + "_step" 에 남긴다. */
(function () {
  "use strict";
  const TEXT = {
    ko: { skip: "그만 보기", ok: "알겠어요", level: "레벨 테스트 먼저",
      start: ["여기서 시작해요", "카드를 한 장씩 넘겨요. 로그인 없이 돼요."],
      flip: ["무슨 뜻일까요?", "떠올려 보고 카드를 누르세요."],
      answer: ["뜻을 알고 있었나요?", "알면 오른쪽, 아직이면 왼쪽. 카드를 밀어도 돼요."],
      repeat: ["좋아요, 이렇게 끝까지 넘겨요", "아직인 단어는 마지막에 한 번 더 나와요."],
      test: ["외우기 끝! 이제 테스트예요", "네 단계를 모두 통과하면 단원 완성이에요."],
      home: ["다음에는 여기서 이어서 해요", "✓는 끝낸 단계예요. 외운 단어는 내일부터 오늘 복습에 나와요."] },
    ja: { skip: "やめる", ok: "わかりました", level: "先にレベルを調べる",
      start: ["ここから始めましょう", "単語カードを一枚ずつめくります。ログインなしですぐ使えます。"],
      flip: ["どんな意味でしょう？", "思い出してから、カードを押してください。"],
      answer: ["意味を知っていましたか？", "知っていたら右、まだなら左。スワイプでもOK。"],
      repeat: ["その調子で最後まで", "まだの単語は、最後にもう一度出ます。"],
      test: ["覚えるのは完了！次はテスト", "4つの段階すべてに合格すると、課が完成します。"],
      home: ["次はここから続けられます", "✓は終わった段階です。覚えた単語は、明日から今日の復習に出ます。"] },
    en: { skip: "Skip", ok: "Got it", level: "Find my level first",
      start: ["Start here", "Go through word cards one at a time. No login needed."],
      flip: ["What does it mean?", "Take a guess, then tap the card."],
      answer: ["Did you know it?", "Right if you did, left if not. Or swipe."],
      repeat: ["Nice. Keep going to the end", "Words you missed come back at the end."],
      test: ["Cards done! Tests are next", "Pass all four steps to complete the lesson."],
      home: ["Pick up from here next time", "✓ marks a finished step. Learned words come back in Today's review from tomorrow."] }
  };
  const STEPS = ["start", "flip", "answer", "repeat", "test", "home"];
  const $ = (id) => document.getElementById(id);
  let key = "", t = TEXT.ko;
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const set = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };
  const cookie = () => document.cookie.split("; ").some((c) => c.startsWith(key + "="));
  // 하는 중이면 지금까지 끝낸 단계 번호(0부터), 아니면 -1
  const at = () => { const v = get(key + "_step"); return v == null ? -1 : Math.min(Number(v) || 0, STEPS.length); };
  const forward = (n) => { if (n > at()) set(key + "_step", String(n)); };

  /* fresh: 아직 연 단원이 없는 사람. 예전 사용법 창을 닫았거나 이미 공부하던 사람에게는 띄우지 않는다 */
  function init(o) {
    key = o.key; t = TEXT[o.lang] || TEXT.ko;
    if (at() < 0 && o.fresh && !get(key) && !cookie()) set(key + "_step", "0");
  }
  function finish() { set(key + "_step", null); set(key, "1"); clear(); }
  function restart() { set(key + "_step", "0"); }
  function clear() {
    document.querySelectorAll(".tour").forEach((b) => b.remove());
    document.querySelectorAll(".tour-on").forEach((b) => b.classList.remove("tour-on"));
    document.documentElement.classList.remove("tour-cards");
  }

  /* s: { view, started: 연 단원이 있는지, flash: null | { index, flipped, end, done }, toLevel() } */
  function stepOf(s) {
    const n = at();
    if (n < 0) return "";
    if (s.view === "home") { if (n >= 2 && s.started) return "home"; return n < 2 ? "start" : ""; }
    if (s.view !== "flash" || !s.flash) return "";
    if (s.flash.end) { forward(4); return s.flash.done && n < 5 ? "test" : ""; }
    if (n >= 4) return "";
    if (s.flash.index === 0) { forward(1); return s.flash.flipped ? "answer" : "flip"; }
    forward(3);
    if (s.flash.index === 1) return "repeat";
    forward(4);
    return "";
  }
  function paint(s) {
    if (!key) return;
    const step = stepOf(s), mark = step + (s.flash ? s.flash.index : "");
    const now = document.querySelector(".tour");
    if (step && now && now.dataset.mark === mark) return;
    clear();
    if (!step) return;
    const b = document.createElement("aside"), no = STEPS.indexOf(step) + 1;
    b.className = `tour tour-${step}`; b.dataset.mark = mark; b.setAttribute("role", "status");
    const add = (tag, cls, text, to = b) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; to.append(e); return e; };
    add("strong", "", t[step][0]); add("p", "", t[step][1]);
    const row = add("div", "tour-row");
    const dots = add("span", "tour-dots", "", row); dots.setAttribute("aria-label", `${no} / ${STEPS.length}`); dots.setAttribute("role", "img");
    STEPS.forEach((k, i) => add("i", i < no ? "is-on" : "", "", dots));
    const button = (text, onClick) => { const e = add("button", "", text, row); e.type = "button"; e.addEventListener("click", onClick); return e; };
    if (step === "start" && s.toLevel && !s.started) button(t.level, s.toLevel);
    button(step === "home" ? t.ok : t.skip, finish);
    const path = $("path-card"), bar = $("unit-bar");
    let on = null;
    if (step === "start") { const r = path.querySelector(".path-row"); on = path.querySelector(".path-go"); r.after(b); }
    else if (step === "home") { on = path.querySelector(".unit-chips"); (on || path.lastElementChild).after(b); }
    else if (step === "test") { on = document.querySelector("#flash-card .next-button"); bar.after(b); }
    else {   // 카드 단계: 단계 줄 자리에 놓아 카드가 위아래로 움직이지 않는다
      document.documentElement.classList.add("tour-cards");
      bar.after(b);
      on = document.querySelector(step === "answer" ? "#flash-card .flash-actions" : step === "flip" ? "#flash-card .flash-face" : null);
    }
    if (on) on.classList.add("tour-on");
  }
  window.NDTour = { init, paint, restart, finish, TEXT };
})();
