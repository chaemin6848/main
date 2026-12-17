// TOEFL 단어 퀴즈. words.js의 전역 WORDS를 쓴다. 서버 없이 index.html을 더블클릭해도 돈다.
(function () {
  "use strict";

  var WRONG_KEY = "toeflQuizWrong"; // 틀린 단어(w 목록)를 브라우저에 저장
  var $ = function (id) { return document.getElementById(id); };

  var state = { mode: "mcq", list: [], i: 0, score: 0, wrongThisRound: [], answered: false };

  // ---------- 저장 ----------
  function loadWrong() {
    try { return JSON.parse(localStorage.getItem(WRONG_KEY)) || []; } catch (e) { return []; }
  }
  function saveWrong(arr) {
    try { localStorage.setItem(WRONG_KEY, JSON.stringify(arr)); } catch (e) { /* 저장 불가 환경은 무시 */ }
  }
  function markWrong(w) {
    var arr = loadWrong();
    if (arr.indexOf(w) === -1) { arr.push(w); saveWrong(arr); }
  }
  function markRight(w) { // 틀린 단어 복습에서 맞히면 목록에서 뺀다
    var arr = loadWrong(), k = arr.indexOf(w);
    if (k !== -1) { arr.splice(k, 1); saveWrong(arr); }
  }

  // ---------- 도우미 ----------
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function radio(name) { return document.querySelector('input[name="' + name + '"]:checked').value; }
  function target(word) { return word.ex.match(/\[(.+?)\]/)[1]; }   // 예문 속 정답 형태
  function plainEx(word) { return word.ex.replace(/\[(.+?)\]/, "$1"); }
  function show(id) {
    ["setup", "quiz", "summary"].forEach(function (s) { $(s).hidden = s !== id; });
  }

  // ---------- 시작 ----------
  function pickWords(lv) {
    if (lv === "all") return WORDS;
    if (lv === "wrong") {
      var wrong = loadWrong();
      return WORDS.filter(function (x) { return wrong.indexOf(x.w) !== -1; });
    }
    return WORDS.filter(function (x) { return String(x.lv) === lv; });
  }

  function start(pool) {
    if (!pool.length) {
      $("setup-msg").textContent = "틀린 단어가 아직 없어요. 다른 난이도로 먼저 풀어 보세요.";
      return;
    }
    $("setup-msg").textContent = "";
    state.mode = radio("mode");
    state.list = shuffle(pool).slice(0, Number(radio("count")));
    state.i = 0; state.score = 0; state.wrongThisRound = [];
    show("quiz");
    render();
  }

  // ---------- 문제 ----------
  function render() {
    var word = state.list[state.i];
    state.answered = false;
    $("feedback").hidden = true;
    $("next").hidden = true;
    $("progress").textContent = (state.i + 1) + " / " + state.list.length;
    $("live-score").textContent = "정답 " + state.score;
    $("bar").style.width = (state.i / state.list.length * 100) + "%";

    if (state.mode === "mcq") renderMcq(word); else renderFill(word);
  }

  function renderMcq(word) {
    // 보기는 같은 품사에서 먼저 고르고, 모자라면 전체에서 채운다
    var others = shuffle(WORDS.filter(function (x) { return x.w !== word.w && x.pos === word.pos; }));
    if (others.length < 3) others = others.concat(shuffle(WORDS.filter(function (x) {
      return x.w !== word.w && x.pos !== word.pos; })));
    var options = shuffle([word].concat(others.slice(0, 3)));

    var html = '<div class="pos">' + esc(word.pos) + ' · Lv' + word.lv + '</div>' +
      '<div class="word">' + esc(word.w) + '</div>' +
      '<div class="sentence">' + esc(plainEx(word)) + '</div><div class="choices">';
    options.forEach(function (o, k) {
      html += '<button data-w="' + esc(o.w) + '"><span class="k">' + (k + 1) + '</span>' + esc(o.ko) + '</button>';
    });
    $("question").innerHTML = html + "</div>";

    Array.prototype.forEach.call($("question").querySelectorAll(".choices button"), function (b) {
      b.addEventListener("click", function () { answerMcq(b); });
    });
  }

  function answerMcq(btn) {
    if (state.answered) return;
    var word = state.list[state.i], ok = btn.getAttribute("data-w") === word.w;
    Array.prototype.forEach.call($("question").querySelectorAll(".choices button"), function (b) {
      b.disabled = true;
      if (b.getAttribute("data-w") === word.w) b.classList.add("ok");
    });
    if (!ok) btn.classList.add("ng");
    finish(ok, word);
  }

  function renderFill(word) {
    // Complete the Words: 앞쪽 절반만 보여 주고 나머지를 입력
    var ans = target(word), shown = Math.ceil(ans.length / 2);
    var prefix = ans.slice(0, shown), blanks = ans.length - shown;
    var parts = word.ex.split(/\[.+?\]/);
    $("question").innerHTML =
      '<div class="pos">' + esc(word.pos) + ' · Lv' + word.lv + ' · 빈칸 ' + blanks + '글자</div>' +
      '<div class="sentence">' + esc(parts[0]) + '<b>' + esc(prefix) + '</b>' +
      '<input id="fill" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="' + blanks + '"' +
      ' style="width:' + (blanks + 2) + 'ch" placeholder="' + "_".repeat(blanks) + '">' + esc(parts[1]) + '</div>' +
      '<div class="hint" id="hint" hidden>뜻: ' + esc(word.ko) + '</div>' +
      '<div class="actions"><button id="show-hint">뜻 힌트</button>' +
      '<button id="submit" class="primary">제출 (Enter)</button></div>';
    $("fill").focus();
    $("show-hint").addEventListener("click", function () { $("hint").hidden = false; $("fill").focus(); });
    $("submit").addEventListener("click", answerFill);
  }

  function answerFill() {
    if (state.answered) return;
    var word = state.list[state.i], ans = target(word), shown = Math.ceil(ans.length / 2);
    var typed = $("fill").value.trim().toLowerCase();
    var ok = typed === ans.slice(shown).toLowerCase();
    $("fill").disabled = true;
    $("submit").disabled = true;
    $("show-hint").disabled = true;
    finish(ok, word);
  }

  function finish(ok, word) {
    state.answered = true;
    if (ok) { state.score++; markRight(word.w); }
    else { state.wrongThisRound.push(word); markWrong(word.w); }

    var fb = $("feedback");
    fb.className = "feedback " + (ok ? "ok" : "ng");
    fb.innerHTML = (ok ? "⭕ 정답!" : "❌ 정답: <b>" + esc(state.mode === "fill" ? target(word) : word.ko) + "</b>") +
      "<br><b>" + esc(word.w) + "</b> (" + esc(word.pos) + ") " + esc(word.ko) +
      "<br>" + esc(plainEx(word));
    fb.hidden = false;
    $("live-score").textContent = "정답 " + state.score;
    $("next").textContent = state.i + 1 < state.list.length ? "다음 (Enter)" : "결과 보기 (Enter)";
    $("next").hidden = false;
    $("next").focus();
  }

  function next() {
    state.i++;
    if (state.i < state.list.length) render(); else summary();
  }

  // ---------- 결과 ----------
  function summary() {
    show("summary");
    $("final-score").textContent = state.score + " / " + state.list.length;
    var w = state.wrongThisRound;
    if (!w.length) {
      $("wrong-list").innerHTML = '<p style="text-align:center">전부 맞혔어요! 🎉</p>';
    } else {
      $("wrong-list").innerHTML = "<b>틀린 단어</b><ul class=\"wrong\">" + w.map(function (x) {
        return "<li><b>" + esc(x.w) + "</b> (" + esc(x.pos) + ") " + esc(x.ko) + "</li>";
      }).join("") + "</ul>";
    }
    $("retry-wrong").hidden = !w.length;
  }

  // ---------- 이벤트 ----------
  $("start").addEventListener("click", function () { start(pickWords(radio("lv"))); });
  $("next").addEventListener("click", next);
  $("quit").addEventListener("click", function () { show("setup"); });
  $("home").addEventListener("click", function () { show("setup"); });
  $("retry-wrong").addEventListener("click", function () { start(state.wrongThisRound); });

  document.addEventListener("keydown", function (e) {
    if ($("quiz").hidden) return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (state.answered) next();
      else if (state.mode === "fill") answerFill();
      return;
    }
    if (state.mode === "mcq" && !state.answered && /^[1-4]$/.test(e.key)) {
      var b = $("question").querySelectorAll(".choices button")[Number(e.key) - 1];
      if (b) answerMcq(b);
    }
  });

  show("setup");
})();
