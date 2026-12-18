/* 단어 한 장 안드로이드 앱 전용 스크립트. 앱이 HTML 마다 </body> 앞에 끼워 넣는다(사이트에는 없는 파일).
   window.JDAndroid(앱 자바 코드, android/tango/…/MainActivity.java)가 있을 때만 돈다.
   - 일본어 읽어주기: 퀴즈 정답·예문, 외우기 카드, 단어장의 단어·예문 옆에 🔊 버튼 → JDAndroid.speak
   - 매일 복습 알림: 모르는 단어 개수(localStorage nihongodic_wrong_words)를 JDAndroid.setReviewCount 로,
     오늘 복습 일정(nihongodic_review 의 "단계|날짜|단어", /shared/unitsteps.js)을 날짜별 개수로 JDAndroid.setReviewDays 로 알려 주고,
     머리줄에 🔔 버튼(알림 설정 창)을 단다
   - 광고 개인정보 설정: 광고 동의를 다시 고를 수 있어야 하는 곳(EU 등)이면 아래쪽 안내 줄에 버튼을 단다 → JDAndroid.privacyOptions
   - 설정 모드(nav.js data-settings, window.ND.settings.on): 🔔 버튼과 아래쪽 광고 설정 링크 대신 ⚙ 설정 창의 '앱' 칸에 항목을 넣는다
   - 키보드가 떠 있는 동안 광고 배너를 숨겨 입력칸과 문제가 함께 보이게 한다 → JDAndroid.showBanner
   - 광고 없애기(Play 결제, 한 번 사면 평생): ⚙ 설정 창 '앱' 칸에 '광고 없애기'(가격)·'구매 복원' →
     JDAndroid.buyAdFree(로그인했으면 uid, 앱이 해시로 바꿔 Play 에 넘김)·restoreAdFree. 상태가 바뀌면 앱이 window.__tgAdFree() 를 부른다
   - 플러스 구독(월·연, Play 결제): 광고 없음 + 학습 통계·단어 내보내기·복습 설정, N3~N1 단원 학습, 하루 1개를 넘는 새 단원, 하루 20개를 넘는 오늘 복습.
     잠그는 일은 /shared/unitsteps.js 의 window.NDPlus 가 하고(앱에서만), 잠긴 것을 누르면 "nd:plus" 이벤트 → 여기서 구독 창.
     ⚙ 설정 '앱' 칸: 단어 한 장 플러스·학습 통계·단어 내보내기·복습 설정 → JDAndroid.plus·plusPrices·buyPlus·manageSubscription·saveFile
   - 웹 멤버십(계정의 플러스, /shared/plusweb.js 가 받아 둠)도 플러스로 본다(NDPlus.on). 관리는 웹 멤버십 화면으로.
   - 광고(12월 18일, 무료 단계만): 보상형(하루 한도에 닿으면 "광고 보고 더 하기" → JDAndroid.showRewarded → window.__tgReward),
     전면(결과 화면 "nd:session-done" 세 번에 한 번 → JDAndroid.interstitial), 네이티브(단어장 탭에서 → JDAndroid.showNative) */
(function () {
  var A = window.JDAndroid;
  if (!A || !A.speak) return;

  var css = document.createElement("style");
  css.textContent =
    ".tg-say{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;margin-left:8px;padding:0;" +
    "border:1px solid var(--line,#d9dbd3);border-radius:999px;background:var(--card,#fff);color:inherit;font-size:15px;line-height:1;" +
    "vertical-align:middle;cursor:pointer;flex:none}.tg-say:active{transform:scale(.92)}" +
    ".tg-bell{display:inline-flex;align-items:center;justify-content:center;min-width:2.4em;height:2.4em;padding:0 .5em;" +
    "border:1px solid var(--line,#d9dbd3);border-radius:999px;background:var(--card,#fff);color:inherit;font:inherit;cursor:pointer}" +
    ".tg-bell[data-on=\"0\"]{opacity:.55}" +
    // 앱 모드에서 오른쪽 위에 떠 있는 언어·로그인 버튼(nav.js)과 머리줄이 겹치지 않게
    "html.nd-app:not(.nd-settings) main>header{padding-right:84px;flex-wrap:wrap;row-gap:8px}";
  document.head.appendChild(css);

  function sayButton(getText) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "tg-say";
    b.textContent = "🔊";
    b.setAttribute("aria-label", "발음 듣기");
    b.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      var t = getText();
      if (t) A.speak(t);
    });
    return b;
  }
  // 읽기 칸에 가나만 있으면 그걸 읽는다(한자 읽기가 갈리는 단어도 맞게). 아니면 단어 그대로
  var KANA = /^[぀-ヿー～～〜・\s]+$/;
  function pick(word, reading) {
    reading = (reading || "").replace(/^～|～$/g, "").trim();
    return reading && KANA.test(reading) ? reading : (word || "").replace(/～/g, "");
  }

  /* ---- 퀴즈 (/japanese/): 정답이 열리면 단어·예문 옆에 🔊 ---- */
  var reveal = document.getElementById("answer-reveal");
  if (reveal) {
    var decorate = function () {
      if (reveal.querySelector(".tg-say")) return;
      var head = document.getElementById("japanese-word");
      if (head) {
        var reading = (head.nextElementSibling && head.nextElementSibling.textContent || "").replace(/^읽기\s*·\s*/, "");
        var word = head.textContent;
        head.append(sayButton(function () { return pick(word, reading); }));
      }
      var ex = reveal.querySelector(".example p[lang=ja]");
      if (ex) ex.append(sayButton(function () { return ex.firstChild && ex.firstChild.textContent; }));
    };
    new MutationObserver(decorate).observe(reveal, { childList: true });
    decorate();
  }

  /* ---- 외우기 카드(#flash-card): 위쪽 줄(n / 전체 옆)에 🔊. 카드는 단어마다 새로 그려지므로 그때마다 단다 ---- */
  function decorateFlash() {
    var box = document.getElementById("flash-card");
    var meta = box && box.querySelector(".flash-meta");
    if (!meta || meta.querySelector(".tg-say")) return;
    var head = box.querySelector(".flash-front .flash-head[lang=ja]");
    if (!head) return;
    var sub = box.querySelector(".flash-sub[lang=ja]");
    var word = head.textContent, reading = sub ? sub.textContent : "";
    var b = sayButton(function () { return pick(word, reading); });
    b.classList.add("tg-say-flash");
    meta.appendChild(b);
  }
  var flashPending = false;
  new MutationObserver(function () {
    if (flashPending) return;
    flashPending = true;
    requestAnimationFrame(function () { flashPending = false; decorateFlash(); });
  }).observe(document.body, { childList: true, subtree: true });
  decorateFlash();

  /* ---- 단어장 (퀴즈 첫 화면의 단어장 탭, 예전 /wordbook/): 목록의 단어·예문 옆에 🔊 ---- */
  function decorateList(root) {
    var words = root.querySelectorAll ? root.querySelectorAll(".list-word[lang=ja]:not([data-tg])") : [];
    for (var i = 0; i < words.length; i++) {
      (function (w) {
        w.setAttribute("data-tg", "1");
        var r = w.parentNode && w.parentNode.querySelector(".list-reading");
        w.after(sayButton(function () { return pick(w.textContent, r && r.textContent); }));
      })(words[i]);
    }
    var exs = root.querySelectorAll ? root.querySelectorAll(".list-example p[lang=ja]:not([data-tg])") : [];
    for (var j = 0; j < exs.length; j++) {
      (function (p) {
        p.setAttribute("data-tg", "1");
        p.append(sayButton(function () { return p.firstChild && p.firstChild.textContent; }));
      })(exs[j]);
    }
  }
  if (document.querySelector(".list-word, #word-list, .wordlist, #words-card") || /\/wordbook\//.test(location.pathname)) {
    var pending = false;
    new MutationObserver(function () {
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () { pending = false; decorateList(document); });
    }).observe(document.body, { childList: true, subtree: true });
    decorateList(document);
  }

  /* ---- 복습 알림: 모르는 단어 수 알려 주기 + 🔔 버튼 ---- */
  function wrongCount() {
    try {
      var v = JSON.parse(localStorage.getItem("nihongodic_wrong_words") || "[]");
      return Array.isArray(v) ? v.length : 0;
    } catch (e) { return 0; }
  }
  // 오늘 복습: 날짜(1970-01-01부터 센 그 지역 날짜 번호)별로 복습할 단어 수 → {"20800":3, ...}
  function reviewDays() {
    var days = {}, seen = {};
    try {
      var v = JSON.parse(localStorage.getItem("nihongodic_review") || "[]");
      if (!Array.isArray(v)) return "{}";
      for (var i = 0; i < v.length; i++) {
        var m = /^(\d)\|(\d{1,6})\|(.+)$/.exec(v[i]);
        if (!m) continue;
        var d = +m[2], k = m[3];
        if (seen[k] != null) { if (seen[k] >= d) continue; days[seen[k]]--; }   // 같은 단어가 두 번 있으면 늦은 날짜
        seen[k] = d; days[d] = (days[d] || 0) + 1;
      }
    } catch (e) { return "{}"; }
    for (var key in days) if (days[key] <= 0) delete days[key];
    return JSON.stringify(days);
  }
  var last = -1, lastDays = "";
  function report() {
    var n = wrongCount();
    if (n !== last) { last = n; try { A.setReviewCount(n); } catch (e) {} }
    if (A.setReviewDays) { var d = reviewDays(); if (d !== lastDays) { lastDays = d; try { A.setReviewDays(d); } catch (e) {} } }
  }
  report();
  setInterval(report, 5000);

  // 첫 공부를 마치면(외우기 카드 한 바퀴 끝 또는 테스트 결과 화면) 앱이 매일 복습 알림을 한 번 물어본다 → JDAndroid.studied
  // (예전에는 앱을 두 번째로 열 때 물었다. 물어본 적이 있으면 앱이 다시 묻지 않는다)
  if (A.studied) {
    var told = false;
    var studiedWatch = new MutationObserver(function () {
      if (told) return;
      var result = document.getElementById("session-result");
      if (document.querySelector("#flash-card .flash-end") || (result && !result.hidden && result.childElementCount)) {
        told = true;
        studiedWatch.disconnect();
        setTimeout(function () { try { A.studied(); } catch (e) {} }, 1200);   // 결과를 잠깐 보고 나서
      }
    });
    studiedWatch.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  }
  document.addEventListener("visibilitychange", report);
  window.addEventListener("pagehide", report);

  var S = window.ND && window.ND.settings && window.ND.settings.on ? window.ND.settings : null;
  if (S && A.reminderSettings) {
    var remRow = S.add({ section: "app", label: "매일 복습 알림", onClick: function () { A.reminderSettings(); },
      value: function () { try { return A.reminderOn() ? "켜짐" : "꺼짐"; } catch (e) { return ""; } } });
    window.__tgBell = function () { if (remRow) remRow.paint(); };   // 앱이 설정을 바꾼 뒤 부른다
  }
  if (S && A.privacyOptions) {
    var privRow = S.add({ section: "app", label: "광고 개인정보 설정", onClick: function () { A.privacyOptions(); },
      shown: function () { try { return A.privacyOptionsRequired(); } catch (e) { return false; } } });
    window.__tgPrivacy = function () { if (privRow) privRow.paint(); };   // 앱이 동의 정보를 받은 뒤 부른다
  }

  /* ---- 사용 통계 (Firebase Analytics, 12월 18일) ----
     화면 보기는 앱(자바)이 주소가 바뀔 때 직접 남긴다. 여기서는 학습 시작·끝만 보낸다(급수·단원 번호·방식·맞힌 수, 단어나 계정은 보내지 않음).
     설정의 '사용 통계 보내기'로 끌 수 있다. 설정값이 없는 빌드(analyticsAvailable 거짓)면 줄도 숨긴다 */
  if (A.logEvent) {
    var studyParams = function (d) {
      d = d || {};
      return JSON.stringify({ kind: String(d.kind || ""), level: String(d.level || ""), lesson: typeof d.lesson === "number" ? d.lesson : -1,
        study_mode: String(d.mode || ""), unit: !!d.unit, count: d.count || d.total || 0, correct: typeof d.correct === "number" ? d.correct : -1,
        passed: d.passed === undefined ? -1 : (d.passed ? 1 : 0), plus: plusOn() });
    };
    window.addEventListener("nd:session-start", function (e) { try { A.logEvent("study_start", studyParams(e.detail)); } catch (x) {} });
    window.addEventListener("nd:session-done", function (e) { try { A.logEvent("study_done", studyParams(e.detail)); } catch (x) {} });
  }
  if (S && A.analyticsAvailable) {
    S.add({ section: "app", label: "사용 통계 보내기", keepOpen: true,   // 누르면 켬·끔이 바뀌고 창은 그대로
      onClick: function () { try { A.setAnalytics(!A.analyticsOn()); } catch (e) {} },
      shown: function () { try { return !!A.analyticsAvailable(); } catch (e) { return false; } },
      value: function () { try { return A.analyticsOn() ? "켜짐" : "꺼짐"; } catch (e) { return ""; } } });
  }

  /* ---- 광고 없애기 ---- */
  function adFree() { try { return !!A.adFree(); } catch (e) { return false; } }
  function bought() { try { return A.adFreeBought ? !!A.adFreeBought() : adFree(); } catch (e) { return false; } }
  function playPlus() { try { return !!(A.plus && A.plus()); } catch (e) { return false; } }
  // 플러스: Play 구독이거나, 로그인한 계정에 웹 멤버십이 있으면(/shared/plusweb.js 가 받아 둠, NDPlus.on)
  function plusOn() { if (playPlus()) return true; try { return !!(window.NDPlus && window.NDPlus.on()); } catch (e) { return false; } }
  function buyAdFree() {
    var uid = "";
    try { var u = window.ND && ND.account && ND.account.currentUser && ND.account.currentUser(); uid = (u && u.uid) || ""; } catch (e) {}
    A.buyAdFree(uid);
  }
  var adRows = [];
  if (S && A.buyAdFree) {
    adRows.push(S.add({ section: "app", label: "광고 없애기", onClick: buyAdFree,
      shown: function () { return !(plusOn() && !bought()); },   // 플러스 구독 중이면 광고는 이미 없다
      value: function () {
        if (bought()) return "구매함";
        try { if (A.adFreePending()) return "결제 대기 중"; } catch (e) {}
        try { return A.adFreePrice() || ""; } catch (e) { return ""; }
      } }));
    adRows.push(S.add({ section: "app", label: "구매 복원", onClick: function () { A.restoreAdFree(); },
      shown: function () { return !bought() || !plusOn(); } }));
  }
  var adLink = null, adSep = null;
  var linksNav = document.querySelector("nav.site-links");
  if (!S && linksNav && A.buyAdFree) {
    adSep = document.createTextNode(" · ");
    adLink = document.createElement("a");
    adLink.href = "#";
    adLink.textContent = "광고 없애기";
    adLink.addEventListener("click", function (e) { e.preventDefault(); buyAdFree(); });
  }
  /* ---- 단어 한 장 플러스 (구독) ---- */
  var plusRows = [], plusBox = null;
  if (A.buyPlus) {
    var pcss = document.createElement("style");
    pcss.textContent =
      ".tg-sheet{border:0;padding:0;margin:auto;width:min(92vw,440px);max-height:88vh;border-radius:18px;background:var(--card,#fff);color:var(--ink,#2a2c35);box-shadow:0 12px 40px rgba(0,0,0,.25)}" +
      ".tg-sheet::backdrop{background:var(--overlay,rgba(42,44,53,.45))}" +
      ".tg-sheet .in{padding:20px 20px 16px;overflow:auto;max-height:88vh;box-sizing:border-box}" +
      ".tg-sheet h2{margin:0 0 6px;font-size:1.2rem}.tg-sheet .lead{margin:0 0 12px;color:var(--muted,#5f6470);font-size:.92rem;line-height:1.5}" +
      ".tg-sheet ul.ben{margin:0 0 14px;padding:0;list-style:none}.tg-sheet ul.ben li{padding:6px 0 6px 26px;position:relative;line-height:1.4;font-size:.95rem}" +
      ".tg-sheet ul.ben li:before{content:'✓';position:absolute;left:4px;color:var(--ok,#2d6a39);font-weight:700}" +
      ".tg-sheet .plan{display:block;width:100%;margin:0 0 8px;padding:12px 14px;border:1px solid var(--line,#e4dfea);border-radius:12px;background:var(--paper,#fbf8f4);color:inherit;font:inherit;text-align:left;cursor:pointer}" +
      ".tg-sheet .plan.best{border:2px solid var(--ink,#2a2c35)}.tg-sheet .plan b{display:block;font-size:1rem}.tg-sheet .plan span{display:block;color:var(--muted,#5f6470);font-size:.85rem;margin-top:2px}" +
      ".tg-sheet .plan[disabled]{opacity:.5;cursor:default}" +
      ".tg-sheet .fine{margin:8px 0 10px;color:var(--muted,#5f6470);font-size:.78rem;line-height:1.5}" +
      ".tg-sheet .row{display:flex;gap:8px;flex-wrap:wrap;justify-content:space-between;align-items:center}" +
      ".tg-sheet .link{background:none;border:0;padding:6px 0;color:inherit;text-decoration:underline;font:inherit;font-size:.88rem;cursor:pointer}" +
      ".tg-sheet .close{margin-left:auto;padding:8px 16px;border:1px solid var(--line,#e4dfea);border-radius:999px;background:var(--card,#fff);color:inherit;font:inherit;cursor:pointer}" +
      ".tg-sheet table{width:100%;border-collapse:collapse;margin:0 0 14px;font-size:.92rem}.tg-sheet th,.tg-sheet td{padding:6px 4px;border-bottom:1px solid var(--line,#e4dfea);text-align:left}" +
      ".tg-sheet td.n{text-align:right;font-variant-numeric:tabular-nums}.tg-sheet h3{margin:14px 0 6px;font-size:1rem}" +
      ".tg-sheet .bar{display:block;height:6px;border-radius:3px;background:var(--line,#e4dfea);margin-top:4px}.tg-sheet .bar i{display:block;height:100%;border-radius:3px;background:var(--ok,#2d6a39)}" +
      ".tg-sheet fieldset{border:0;margin:0 0 14px;padding:0}.tg-sheet legend{font-weight:700;margin-bottom:6px}" +
      ".tg-sheet label.opt{display:flex;gap:8px;align-items:flex-start;padding:8px 0;line-height:1.4}.tg-sheet label.opt small{display:block;color:var(--muted,#5f6470)}" +
      ".tg-sheet .go{display:block;width:100%;padding:12px;border:0;border-radius:12px;background:var(--ink,#2a2c35);color:var(--on-ink,#fff);font:inherit;font-weight:700;cursor:pointer;margin-bottom:8px}";
    document.head.appendChild(pcss);
  }
  function uidNow() {
    try { var u = window.ND && ND.account && ND.account.currentUser && ND.account.currentUser(); return (u && u.uid) || ""; } catch (e) { return ""; }
  }
  function sheet(build) {
    if (plusBox && plusBox.open) plusBox.close();
    if (plusBox) plusBox.remove();
    plusBox = document.createElement("dialog");
    plusBox.className = "tg-sheet";
    var inner = document.createElement("div");
    inner.className = "in";
    plusBox.appendChild(inner);
    plusBox.addEventListener("click", function (e) { if (e.target === plusBox) plusBox.close(); });
    document.body.appendChild(plusBox);
    plusBox.__paint = function () { inner.innerHTML = ""; build(inner); };
    plusBox.__paint();
    try { plusBox.showModal(); } catch (e) { plusBox.setAttribute("open", ""); }
    return plusBox;
  }
  function node(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function closeRow(box, extra) {
    var row = node("div", "row");
    (extra || []).forEach(function (x) { row.appendChild(x); });
    var c = node("button", "close", "닫기"); c.type = "button";
    c.addEventListener("click", function () { plusBox.close(); });
    row.appendChild(c); box.appendChild(row);
  }
  var REASON = {
    level: "단원은 토큰으로 열어요. 플러스는 토큰 없이 모든 단원을 공부할 수 있어요.",
    review: "오늘 무료 복습 20개를 다 했어요. 남은 단어는 내일 이어서 하거나, 플러스로 지금 더 복습할 수 있어요.",
    daily: "단원은 토큰으로 열어요. 무료로는 매일 토큰 " + ((window.NDPlus && window.NDPlus.TIERS) ? window.NDPlus.TIERS.app.tokens : 6) + "개를 받아요. 플러스는 토큰 없이 모든 단원을 공부할 수 있어요.",
    kana: "가나 단원도 토큰으로 열어요. 플러스는 토큰 없이 모든 단원을 공부할 수 있어요.",
    stats: "학습 통계는 플러스 기능이에요.", export: "단어 내보내기는 플러스 기능이에요.", settings: "복습 설정은 플러스 기능이에요."
  };
  function prices() { try { return JSON.parse(A.plusPrices() || "{}"); } catch (e) { return {}; } }
  function showPlus(reason) {
    if (window.NDPlus) window.NDPlus.pending = "";
    if (!A.buyPlus) return;
    sheet(function (box) {
      var on = plusOn();
      box.appendChild(node("h2", "", on ? "플러스를 쓰고 있어요" : "단어 한 장 플러스"));
      box.appendChild(node("p", "lead", on ? "아래 기능을 모두 쓸 수 있어요. 고마워요!" : REASON[reason] || "광고 없이, 더 많이 공부할 수 있어요."));
      var ul = node("ul", "ben");
      ["광고 없이 공부해요", "토큰 없이 N5~N1 모든 단원 학습 (무료는 토큰으로)", "오늘 복습 무제한 (무료는 하루 20개)",
        "학습 통계: 급수별 외운 단어와 복습 일정", "단어 내보내기: 외운 단어·모르는 단어를 CSV·Anki 파일로",
        "복습 설정: 한 번에 풀 수와 복습 간격"].forEach(function (t) { ul.appendChild(node("li", "", t)); });
      box.appendChild(ul);
      if (on && !playPlus()) {
        // Play 정책: 앱 안에서는 웹 결제로 보내는 링크·웹 가격을 보이지 않는다. 이미 가입한 사람에게 어디서 관리하는지만 글로 알린다
        box.appendChild(node("p", "fine", "웹에서 가입한 멤버십이 이 계정에 있어요. 결제 관리와 해지는 가입한 웹사이트의 멤버십 화면에서 할 수 있어요."));
        closeRow(box);
        return;
      }
      if (on) {
        var m = node("button", "link", "정기 결제 관리"); m.type = "button";
        m.addEventListener("click", function () { A.manageSubscription(); });
        closeRow(box, [m]);
        return;
      }
      // 보상형 광고: 하루 새 단원·오늘 복습 한도에 닿았으면 "광고 보고 더 하기" (NDPlus.canReward, 하루 3번까지)
      var rk = reason === "daily" ? "units" : reason === "review" ? "review" : "";
      if (rk && A.showRewarded && window.NDPlus && window.NDPlus.canReward && window.NDPlus.canReward()) {
        var ready = false; try { ready = !!A.rewardedReady(); } catch (e) {}
        var rb = node("button", "plan"); rb.type = "button";
        rb.appendChild(node("b", "", rk === "units" ? "광고 보고 토큰 " + window.NDPlus.REWARD.tokens + "개 받기" : "광고 보고 복습 " + window.NDPlus.REWARD.review + "개 더 하기"));
        rb.appendChild(node("span", "", ready ? "짧은 광고를 끝까지 보면 오늘만 열려요" : "광고를 불러오는 중이에요. 잠시 뒤에 다시 열어 주세요"));
        rb.disabled = !ready;
        rb.addEventListener("click", function () { plusBox.close(); A.showRewarded(rk); });
        box.appendChild(rb);
      }
      var pending = false; try { pending = !!A.plusPending(); } catch (e) {}
      var pr = prices(), any = false;
      [["yearly", "연간 구독", "1년마다 결제"], ["monthly", "월간 구독", "매달 결제"]].forEach(function (x, i) {
        var info = pr[x[0]];
        var b = node("button", "plan" + (i === 0 ? " best" : "")); b.type = "button";
        b.appendChild(node("b", "", x[1] + (info && info.price ? " " + info.price : "")));
        b.appendChild(node("span", "", info ? (info.trialDays > 0 ? info.trialDays + "일 무료 체험 뒤 " + x[2] : x[2]) : "가격을 불러오는 중이에요"));
        if (!info || pending) b.disabled = true; else any = true;
        b.addEventListener("click", function () { plusBox.close(); A.buyPlus(uidNow(), x[0]); });
        box.appendChild(b);
      });
      if (pending) box.appendChild(node("p", "fine", "결제가 아직 끝나지 않았어요. 끝나면 플러스가 시작돼요."));
      else if (!any) box.appendChild(node("p", "fine", "구독 정보를 아직 받지 못했어요. 인터넷 연결과 Play 스토어 로그인을 확인한 뒤 다시 열어 주세요."));
      box.appendChild(node("p", "fine", "구독은 Google Play 계정으로 결제되고, 해지할 때까지 같은 주기로 자동 갱신돼요. 무료 체험이 있으면 체험이 끝날 때 첫 결제가 돼요. " +
        "해지는 Google Play의 정기 결제에서 언제든 할 수 있고, 해지해도 결제한 기간이 끝날 때까지 쓸 수 있어요. 로그인해 두면 같은 계정으로 웹(nihongodic.com)에서도 플러스를 쓸 수 있어요."));
      var r = node("button", "link", "구매 복원"); r.type = "button";
      r.addEventListener("click", function () { A.restoreAdFree(); });
      closeRow(box, [r]);
    });
  }
  // 플러스 기능: 구독 중이면 열고, 아니면 구독 창
  function plusFeature(reason, open) { return function () { if (plusOn()) open(); else showPlus(reason); }; }

  /* 학습 통계: 이 기기에 있는 기록(외웠어요·오늘 복습·모르는 단어·내 단어장)으로 센다 */
  function readArr(key) { try { var v = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  var LV = ["N5", "N4", "N3", "N2", "N1"];
  function today() { var t = Date.now(); return Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000); }
  function showStats() {
    sheet(function (box) {
      box.appendChild(node("h2", "", "학습 통계"));
      box.appendChild(node("p", "lead", "이 기기에 있는 기록으로 셌어요. 로그인해 두면 다른 기기 기록도 합쳐져요."));
      var checked = readArr("nihongodic_checked_words"), per = {}, total = {};
      checked.forEach(function (k) { var lv = String(k).split(":")[0]; per[lv] = (per[lv] || 0) + 1; });
      (window.JLPT_VOCABULARY || []).forEach(function (w) { total[w.level] = (total[w.level] || 0) + 1; });
      box.appendChild(node("h3", "", "외운 단어 " + checked.length + "개"));
      var t = node("table");
      LV.forEach(function (lv) {
        var tr = node("tr"), n = per[lv] || 0, all = total[lv] || 0;
        var th = node("th", "", lv), td = node("td"), tn = node("td", "n", all ? n + " / " + all : String(n));
        if (all) { var bar = node("span", "bar"), i = node("i"); i.style.width = Math.min(100, Math.round(n / all * 100)) + "%"; bar.appendChild(i); td.appendChild(bar); }
        tr.appendChild(th); tr.appendChild(td); tr.appendChild(tn); t.appendChild(tr);
      });
      box.appendChild(t);
      // 오늘 복습: "단계|날|키" (같은 단어가 둘이면 늦은 날)
      var map = {};
      readArr("nihongodic_review").forEach(function (x) {
        var m = /^(\d)\|(\d{1,6})\|(.+)$/.exec(x); if (!m) return;
        var v = { s: +m[1], d: +m[2] }; if (!map[m[3]] || map[m[3]].d < v.d) map[m[3]] = v;
      });
      var now = today(), due = 0, week = [0, 0, 0, 0, 0, 0, 0], stage = [0, 0, 0], all = 0;
      Object.keys(map).forEach(function (k) {
        var v = map[k]; all++;
        if (v.d <= now) due++; else if (v.d - now < 7) week[v.d - now]++;
        stage[v.s <= 1 ? 0 : v.s <= 3 ? 1 : 2]++;
      });
      box.appendChild(node("h3", "", "오늘 복습"));
      var t2 = node("table");
      [["오늘 복습할 단어", due], ["복습 중인 단어", all], ["익히는 중 (1~3일 간격)", stage[0]], ["자리 잡는 중 (1~2주 간격)", stage[1]], ["오래 기억 (한 달 이상 간격)", stage[2]]]
        .forEach(function (r) { var tr = node("tr"); tr.appendChild(node("th", "", r[0])); tr.appendChild(node("td", "n", r[1] + "개")); t2.appendChild(tr); });
      box.appendChild(t2);
      box.appendChild(node("h3", "", "앞으로 7일 복습"));
      var t3 = node("table"), DAY = ["일", "월", "화", "수", "목", "금", "토"];
      for (var i = 1; i < 7; i++) {
        var d = new Date(Date.now() + i * 86400000), tr = node("tr");
        tr.appendChild(node("th", "", (i === 1 ? "내일" : (d.getMonth() + 1) + "/" + d.getDate()) + " (" + DAY[d.getDay()] + ")"));
        tr.appendChild(node("td", "n", week[i] + "개")); t3.appendChild(tr);
      }
      box.appendChild(t3);
      var t4 = node("table");
      [["모르는 단어", readArr("nihongodic_wrong_words").length], ["내 단어장 (★)", readArr("nihongodic_my_words").length]]
        .forEach(function (r) { var tr = node("tr"); tr.appendChild(node("th", "", r[0])); tr.appendChild(node("td", "n", r[1] + "개")); t4.appendChild(tr); });
      box.appendChild(t4);
      closeRow(box);
    });
  }

  /* 단어 내보내기: CSV(엑셀·구글 시트) 또는 Anki 가져오기용 TXT(탭으로 나눔) */
  function csvCell(v) { v = String(v == null ? "" : v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function tsvCell(v) { return String(v == null ? "" : v).replace(/[\t\r\n]+/g, " "); }
  function exportWords(which, fmt) {
    var vocab = window.JLPT_VOCABULARY || [], key = function (w) { return w.level + ":" + w.word + ":" + (w.reading || ""); }, list;
    if (LV.indexOf(which) >= 0) list = vocab.filter(function (w) { return w.level === which; });
    else {
      var store = which === "checked" ? "nihongodic_checked_words" : which === "wrong" ? "nihongodic_wrong_words" : "nihongodic_my_words";
      var want = {}; readArr(store).forEach(function (k) { want[k] = 1; });
      list = vocab.filter(function (w) { return want[key(w)]; });
    }
    if (!list.length) return false;
    var name = { checked: "외운단어", wrong: "모르는단어", saved: "내단어장" }[which] || which;
    var date = new Date(), stamp = date.getFullYear() + String(date.getMonth() + 1).padStart(2, "0") + String(date.getDate()).padStart(2, "0");
    var text;
    if (fmt === "anki") {
      text = "#separator:tab\n#html:false\n#columns:일본어\t뜻\t읽기\t급수\t예문\t예문 뜻\n#tags column:4\n" + list.map(function (w) {
        return [w.word, w.korean, w.reading, "JLPT_" + w.level, w.example, w.exampleKorean].map(tsvCell).join("\t");
      }).join("\n") + "\n";
      A.saveFile("단어한장_" + name + "_" + stamp + "_anki.txt", "text/plain", text);
    } else {
      text = "\ufeff" + ["단어", "읽기", "뜻", "급수", "예문", "예문 뜻"].join(",") + "\r\n" + list.map(function (w) {
        return [w.word, w.reading, w.korean, w.level, w.example, w.exampleKorean].map(csvCell).join(",");
      }).join("\r\n") + "\r\n";
      A.saveFile("단어한장_" + name + "_" + stamp + ".csv", "text/csv", text);
    }
    return true;
  }
  function showExport() {
    sheet(function (box) {
      box.appendChild(node("h2", "", "단어 내보내기"));
      if (!window.JLPT_VOCABULARY) {
        box.appendChild(node("p", "lead", "단어 퀴즈 첫 화면의 ⚙ 설정에서 내보낼 수 있어요."));
        closeRow(box); return;
      }
      box.appendChild(node("p", "lead", "고른 단어를 파일로 저장해요. CSV는 엑셀·구글 시트에서, Anki용 TXT는 Anki의 파일 가져오기에서 열 수 있어요."));
      var fs = node("fieldset"); fs.appendChild(node("legend", "", "어떤 단어"));
      var counts = { checked: readArr("nihongodic_checked_words").length, wrong: readArr("nihongodic_wrong_words").length, saved: readArr("nihongodic_my_words").length };
      [["checked", "외운 단어"], ["wrong", "모르는 단어"], ["saved", "내 단어장 (★)"]].concat(LV.map(function (lv) { return [lv, lv + " 전체"]; })).forEach(function (o, i) {
        var l = node("label", "opt"), r = node("input"); r.type = "radio"; r.name = "tg-exp"; r.value = o[0]; if (i === 0) r.checked = true;
        l.appendChild(r); l.appendChild(node("span", "", o[1] + (counts[o[0]] != null ? " (" + counts[o[0]] + "개)" : ""))); fs.appendChild(l);
      });
      box.appendChild(fs);
      var pickOf = function () { var c = box.querySelector("input[name=tg-exp]:checked"); return c ? c.value : "checked"; };
      var msg = node("p", "fine", "");
      var run = function (fmt) { msg.textContent = exportWords(pickOf(), fmt) ? "" : "고른 목록에 내보낼 단어가 없어요."; };
      var b1 = node("button", "go", "CSV로 저장 (엑셀)"); b1.type = "button";
      b1.addEventListener("click", function () { run("csv"); });
      var b2 = node("button", "go", "Anki용 TXT로 저장"); b2.type = "button";
      b2.addEventListener("click", function () { run("anki"); });
      box.appendChild(b1); box.appendChild(b2); box.appendChild(msg);
      closeRow(box);
    });
  }

  /* 복습 설정: 한 번에 풀 수, 복습 간격 (NDPlus.prefs, 이 기기에만) */
  function showReviewSettings() {
    var P = window.NDPlus;
    sheet(function (box) {
      box.appendChild(node("h2", "", "복습 설정"));
      if (!P) { box.appendChild(node("p", "lead", "단어 퀴즈 화면에서 바꿀 수 있어요.")); closeRow(box); return; }
      var cur = P.prefs();
      box.appendChild(node("p", "lead", "이 기기에만 적용돼요. 바꾼 간격은 다음에 푸는 단어부터 쓰여요."));
      var f1 = node("fieldset"); f1.appendChild(node("legend", "", "한 번에 복습할 단어 수"));
      P.BATCHES.forEach(function (n) {
        var l = node("label", "opt"), r = node("input"); r.type = "radio"; r.name = "tg-batch"; r.value = String(n); r.checked = cur.batch === n;
        r.addEventListener("change", function () { P.setPrefs({ batch: n }); });
        l.appendChild(r); l.appendChild(node("span", "", n + "개")); f1.appendChild(l);
      });
      box.appendChild(f1);
      var f2 = node("fieldset"); f2.appendChild(node("legend", "", "복습 간격"));
      [["normal", "보통"], ["short", "촘촘하게 (시험이 가까울 때)"], ["long", "느슨하게 (오래 두고 볼 때)"]].forEach(function (o) {
        var l = node("label", "opt"), r = node("input"); r.type = "radio"; r.name = "tg-pace"; r.value = o[0]; r.checked = cur.pace === o[0];
        r.addEventListener("change", function () { P.setPrefs({ pace: o[0] }); });
        var t = node("span", "", o[1]); t.appendChild(node("small", "", P.PACES[o[0]].join("·") + "일 뒤에 다시"));
        l.appendChild(r); l.appendChild(t); f2.appendChild(l);
      });
      box.appendChild(f2);
      closeRow(box);
    });
  }

  if (S && A.buyPlus) {
    var lockMark = function () { return plusOn() ? "" : "🔒"; };
    plusRows.push(S.add({ section: "app", label: "단어 한 장 플러스", onClick: function () { showPlus("plus"); },
      value: function () {
        if (plusOn()) return "구독 중";
        try { if (A.plusPending()) return "결제 대기 중"; } catch (e) {}
        var pr = prices(); return pr.monthly && pr.monthly.price ? "월 " + pr.monthly.price + "부터" : "";
      } }));
    plusRows.push(S.add({ section: "app", label: "학습 통계", onClick: plusFeature("stats", showStats), value: lockMark }));
    plusRows.push(S.add({ section: "app", label: "단어 내보내기", onClick: plusFeature("export", showExport), value: lockMark }));
    plusRows.push(S.add({ section: "app", label: "복습 설정", onClick: plusFeature("settings", showReviewSettings), value: lockMark }));
  }
  if (A.buyPlus) {
    window.addEventListener("nd:plus", function (e) { showPlus(e.detail && e.detail.reason); });
    if (window.NDPlus && window.NDPlus.pending) showPlus(window.NDPlus.pending);   // 이 스크립트보다 먼저 잠긴 것을 열었으면
  }

  window.__tgAdFree = function () {
    adRows.forEach(function (r) { if (r) r.paint(); });
    plusRows.forEach(function (r) { if (r) r.paint(); });
    if (plusBox && plusBox.open && plusBox.__paint) plusBox.__paint();
    // 구독이 시작되거나 끝나면 잠금 표시(학습 진도의 🔒, 오늘 복습 카드)가 바뀌므로 페이지에 알린다
    try { window.dispatchEvent(new CustomEvent("nd:plus-changed")); } catch (e) {}
    if (adLink) {
      var on = !adFree();
      if (on && !adLink.parentNode) { linksNav.appendChild(adSep); linksNav.appendChild(adLink); }
      else if (!on && adLink.parentNode) { adSep.remove(); adLink.remove(); }
    }
  };
  window.__tgAdFree();

  /* ---- 보상형 광고 결과: 앱(Ads.java)이 광고를 닫은 뒤 부른다. 끝까지 봤으면 오늘 덤을 준다 ---- */
  window.__tgRewardReady = function () { if (plusBox && plusBox.open && plusBox.__paint) plusBox.__paint(); };
  window.__tgReward = function (kind, earned) {
    if (!earned || !window.NDPlus || !window.NDPlus.reward(kind)) return;
    if (!A.buyPlus) return;
    sheet(function (box) {
      box.appendChild(node("h2", "", "고마워요!"));
      box.appendChild(node("p", "lead", kind === "units" ? "토큰 " + window.NDPlus.REWARD.tokens + "개를 받았어요. 열려던 단원을 다시 눌러 주세요."
        : "오늘 복습을 " + window.NDPlus.REWARD.review + "개 더 할 수 있어요."));
      closeRow(box);
    });
  };

  /* ---- 토큰 창(/shared/unitsteps.js)의 "광고 보고 토큰 받기" 버튼: 앱은 AdMob 보상형(Ads.java, 종류 "units") ---- */
  window.NDAppReward = {
    button: function (parent, kind, close) {
      if (!parent || !A.showRewarded || !window.NDPlus || !window.NDPlus.canReward || !window.NDPlus.canReward()) return null;
      if (adFree() || plusOn()) return null;
      var ready = false; try { ready = !!A.rewardedReady(); } catch (e) {}
      var left = window.NDPlus.REWARD_MAX - (window.NDPlus.rewardSeen ? window.NDPlus.rewardSeen() : 0);
      var b = document.createElement("button"); b.type = "button"; b.className = "b nd-reward";
      var t = document.createElement("strong"); t.textContent = kind === "units" ? "광고 보고 토큰 " + window.NDPlus.REWARD.tokens + "개 받기" : "광고 보고 복습 " + window.NDPlus.REWARD.review + "개 더 하기";
      var sm = document.createElement("small"); sm.textContent = ready ? "짧은 광고를 끝까지 보면 받아요 (오늘 " + left + "번 남음)" : "광고를 불러오는 중이에요. 잠시 뒤에 다시 열어 주세요";
      sm.style.fontWeight = "400"; sm.style.fontSize = "12.5px";
      b.appendChild(t); b.appendChild(document.createElement("br")); b.appendChild(sm);
      b.disabled = !ready;
      b.addEventListener("click", function () { if (typeof close === "function") close(); A.showRewarded(kind === "units" ? "units" : "review"); });
      parent.appendChild(b);
      return b;
    }
  };

  /* ---- 전면 광고: 단원·테스트 결과가 나올 때 세 번에 한 번 (무료 단계만, 앱이 2분 안에는 다시 띄우지 않는다) ---- */
  if (A.interstitial) {
    window.addEventListener("nd:session-done", function (e) {
      if (e && e.detail && e.detail.kind === "flash") return;   // 외우기 카드 한 바퀴는 세지 않는다(사용 통계용 알림)
      if (adFree() || plusOn()) return;
      var n = 0; try { n = (parseInt(localStorage.getItem("tg_inter_n") || "0", 10) || 0) + 1; localStorage.setItem("tg_inter_n", String(n)); } catch (e) {}
      if (n % 3 === 0) setTimeout(function () { try { A.interstitial(); } catch (e) {} }, 600);
    });
  }

  /* ---- 네이티브 광고: 단어장 탭(?tab=words)에 있는 동안 하단 배너 자리에 광고 카드 ---- */
  if (A.showNative) {
    var nativeOn = null;
    var checkTab = function () {
      var on = /(^|[?&])tab=words(&|$)/.test(location.search) || /^\/wordbook(\/|$)/.test(location.pathname);
      if (on !== nativeOn) { nativeOn = on; try { A.showNative(on); } catch (e) {} }
    };
    ["pushState", "replaceState"].forEach(function (k) {
      var f = history[k];
      history[k] = function () { var r = f.apply(this, arguments); setTimeout(checkTab, 0); return r; };
    });
    window.addEventListener("popstate", function () { setTimeout(checkTab, 0); });
    checkTab();
  }

  /* ---- 키보드가 뜨면 광고 배너 숨기기: 글자 입력칸에 포커스가 있는 동안 ---- */
  if (A.showBanner) {
    var typing = function (el) { return el && (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && !/^(checkbox|radio|button|submit|reset|range|color|file)$/i.test(el.type))); };
    var bannerOn = true;
    var setBanner = function (on) { if (on !== bannerOn) { bannerOn = on; try { A.showBanner(on); } catch (e) {} } };
    document.addEventListener("focusin", function (e) { if (typing(e.target)) setBanner(false); });
    // 다음 입력칸으로 바로 옮겨 가는 경우에는 배너를 다시 띄우지 않도록 잠깐 뒤에 본다
    document.addEventListener("focusout", function () { setTimeout(function () { if (!typing(document.activeElement)) setBanner(true); }, 150); });
    // 뒤로 가기로 키보드만 닫히면(입력칸 포커스는 그대로) 화면이 크게 늘어난다 → 배너를 다시 띄우고, 입력칸을 다시 누르면 또 숨긴다
    var lastH = window.innerHeight;
    window.addEventListener("resize", function () { var h = window.innerHeight; if (h - lastH > 150 && !bannerOn) setBanner(true); lastH = h; });
    document.addEventListener("pointerdown", function (e) { if (typing(e.target)) setBanner(false); });
  }

  var actions = document.querySelector(".header-actions");
  if (!S && actions && A.reminderSettings) {
    var bell = document.createElement("button");
    bell.type = "button";
    bell.className = "tg-bell";
    bell.textContent = "🔔";
    bell.setAttribute("aria-label", "매일 복습 알림 설정");
    var paint = function () { try { bell.setAttribute("data-on", A.reminderOn() ? "1" : "0"); } catch (e) {} };
    bell.addEventListener("click", function () { A.reminderSettings(); });
    window.__tgBell = paint;   // 앱이 설정을 바꾼 뒤 부른다
    paint();
    actions.insertBefore(bell, actions.firstChild);
  }

  /* ---- 광고 개인정보 설정 (UMP): 필요한 곳에서만 보인다 ---- */
  var links = document.querySelector("nav.site-links");
  if (!S && links && A.privacyOptions) {
    var sep = document.createTextNode(" · ");
    var opt = document.createElement("a");
    opt.href = "#";
    opt.textContent = "광고 개인정보 설정";
    opt.addEventListener("click", function (e) { e.preventDefault(); A.privacyOptions(); });
    var showOpt = function () {
      var on = false;
      try { on = A.privacyOptionsRequired(); } catch (e) {}
      if (on && !opt.parentNode) { links.appendChild(sep); links.appendChild(opt); }
      else if (!on && opt.parentNode) { sep.remove(); opt.remove(); }
    };
    window.__tgPrivacy = showOpt;   // 앱이 동의 정보를 받은 뒤 부른다
    showOpt();
  }
})();
