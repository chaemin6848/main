/* 단어 한 장 안드로이드 앱 전용 스크립트. 앱이 HTML 마다 </body> 앞에 끼워 넣는다(사이트에는 없는 파일).
   window.JDAndroid(앱 자바 코드, android/tango/…/MainActivity.java)가 있을 때만 돈다.
   - 일본어 읽어주기: 퀴즈 정답·예문, 단어장의 단어·예문 옆에 🔊 버튼 → JDAndroid.speak
   - 매일 복습 알림: 모르는 단어 개수(localStorage nihongodic_wrong_words)를 JDAndroid.setReviewCount 로 알려 주고,
     머리줄에 🔔 버튼(알림 설정 창)을 단다
   - 광고 개인정보 설정: 광고 동의를 다시 고를 수 있어야 하는 곳(EU 등)이면 아래쪽 안내 줄에 버튼을 단다 → JDAndroid.privacyOptions */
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
    "html.nd-app main>header{padding-right:84px;flex-wrap:wrap;row-gap:8px}";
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

  /* ---- 단어장 (/wordbook/): 목록의 단어·예문 옆에 🔊 ---- */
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
  if (document.querySelector(".list-word, #word-list, .wordlist") || /\/wordbook\//.test(location.pathname)) {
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
  var last = -1;
  function report() {
    var n = wrongCount();
    if (n !== last) { last = n; try { A.setReviewCount(n); } catch (e) {} }
  }
  report();
  setInterval(report, 5000);
  document.addEventListener("visibilitychange", report);
  window.addEventListener("pagehide", report);

  var actions = document.querySelector(".header-actions");
  if (actions && A.reminderSettings) {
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
  if (links && A.privacyOptions) {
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
