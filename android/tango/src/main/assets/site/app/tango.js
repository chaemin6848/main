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
     JDAndroid.buyAdFree(로그인했으면 uid, 앱이 해시로 바꿔 Play 에 넘김)·restoreAdFree. 상태가 바뀌면 앱이 window.__tgAdFree() 를 부른다 */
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

  /* ---- 광고 없애기 ---- */
  function adFree() { try { return !!A.adFree(); } catch (e) { return false; } }
  function buyAdFree() {
    var uid = "";
    try { var u = window.ND && ND.account && ND.account.currentUser && ND.account.currentUser(); uid = (u && u.uid) || ""; } catch (e) {}
    A.buyAdFree(uid);
  }
  var adRows = [];
  if (S && A.buyAdFree) {
    adRows.push(S.add({ section: "app", label: "광고 없애기", onClick: buyAdFree,
      value: function () {
        if (adFree()) return "구매함";
        try { if (A.adFreePending()) return "결제 대기 중"; } catch (e) {}
        try { return A.adFreePrice() || ""; } catch (e) { return ""; }
      } }));
    adRows.push(S.add({ section: "app", label: "구매 복원", onClick: function () { A.restoreAdFree(); },
      shown: function () { return !adFree(); } }));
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
  window.__tgAdFree = function () {
    adRows.forEach(function (r) { if (r) r.paint(); });
    if (adLink) {
      var on = !adFree();
      if (on && !adLink.parentNode) { linksNav.appendChild(adSep); linksNav.appendChild(adLink); }
      else if (!on && adLink.parentNode) { adSep.remove(); adLink.remove(); }
    }
  };
  window.__tgAdFree();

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
