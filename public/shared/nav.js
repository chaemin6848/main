/* main/* 모든 도구 페이지 맨 위에 붙는 공통 메뉴 + 한/일/영 전환. <body> 바로 안에서 동기로 불러야 화면이 밀리지 않는다.
   메뉴는 Shadow DOM 안에 그려서 각 도구의 CSS와 서로 간섭하지 않는다.

   언어: <script src="/shared/nav.js" data-langs="ko,en"> 처럼 페이지가 지원하는 언어를 적는다 (생략하면 ko,ja,en).
   번역: 각 페이지가 한국어 원문을 키로 하는 사전을 넣으면, 화면의 텍스트 노드·속성을 원문과 정확히 같을 때 바꿔 준다.
     ND.add({ "원문": ["日本語", "English"] })          // 일·영 함께
     ND.add("en", { "원문": "English" })                // 한 언어만
     ND.pat([[/^(\d+)석$/, "$1議席", "$1 seats"]])      // 숫자가 섞인 문장은 정규식으로
     ND.terms()                                          // 당·지역 이름 같은 짧은 낱말을 문장 속에서도 바꾼다
     ND.fallback("en", fn)                               // 그래도 없으면 fn(원문) (낱말 단위 바꿈 등)
     ND.t("원문")                                        // JS에서 직접 (canvas, alert 등 DOM 밖 글자)
   화면이 바뀌면 MutationObserver가 새로 들어온 글자도 바꾼다. 언어를 고르면 저장하고 새로고침한다.
   앱 전용: data-app 을 붙인 페이지(제1당 앱 화면 /jeildang/play/)와 제1당 안드로이드 앱 안(window.JDAndroid)은 사이트 메뉴·후원 없이
     오른쪽 위에 언어·로그인 버튼만 띄운다. <html class="nd-app"> 가 붙는다. */
(function () {
  var me = document.currentScript;
  var APP = !!(me && me.hasAttribute("data-app")) || !!window.JDAndroid;   // JDAndroid: 제1당 안드로이드 앱(android/)
  if (APP) document.documentElement.classList.add("nd-app");
  // 설정 모드: data-settings 를 붙인 페이지(단어 퀴즈·단어장)는 언어·로그인 버튼을 메뉴 줄에서 빼고,
  // 머리줄의 ⚙ 설정 버튼 하나와 설정 창으로 모은다. 앱 안에서는 떠 있는 버튼 없이 설정 버튼만 남는다
  var SETTINGS = !!(me && me.hasAttribute("data-settings"));
  if (SETTINGS) document.documentElement.classList.add("nd-settings");
  var SUPPORTED = ["ko", "ja", "en"];
  var langs = ((me && me.getAttribute("data-langs")) || "ko,ja,en").split(",").map(function (s) { return s.trim(); })
    .filter(function (l) { return SUPPORTED.indexOf(l) >= 0; });
  if (!langs.length) langs = ["ko"];
  var KEY = "nd-lang";
  // 언어마다 따로 만든 정적 페이지(lumipomi.com 회사 페이지 등): data-alt='{"ko":"/about/","ja":"/ja/about/","en":"/en/about/"}'
  // 이 페이지의 언어(data-page-lang)는 고정하고, 언어를 고르면 그 언어 페이지로 옮겨 간다
  var ALT = null;
  try { var altRaw = me && me.getAttribute("data-alt"); if (altRaw) ALT = JSON.parse(altRaw); } catch (e) { ALT = null; }
  var PAGE_LANG = ALT ? (me.getAttribute("data-page-lang") || "ko") : null;
  if (ALT) langs = SUPPORTED.filter(function (l) { return !!ALT[l]; });

  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function browserLang() {
    var list = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || "ko"]);
    for (var i = 0; i < list.length; i++) {
      var l = String(list[i]).toLowerCase().slice(0, 2);
      if (SUPPORTED.indexOf(l) >= 0) return l;
    }
    return "en";
  }
  var q = null;
  try { q = new URLSearchParams(location.search).get("lang"); } catch (e) {}
  if (q && SUPPORTED.indexOf(q) >= 0) { try { localStorage.setItem(KEY, q); } catch (e) {} }
  // 검색엔진·미리보기 봇은 브라우저 언어(대개 en-US)로 바꾸지 않고 페이지 원문 언어 그대로 읽게 한다.
  // 그래야 검색 결과의 제목·요약이 원문(한국어 등)으로 나온다. 다른 언어는 ?lang= 으로 고른다.
  var isBot = /bot|crawl|spider|slurp|yeti|daum|facebookexternalhit|embedly|preview/i.test(navigator.userAgent || "");
  var want = (q && SUPPORTED.indexOf(q) >= 0) ? q : (stored() || (isBot ? langs[0] : browserLang()));
  // 이 페이지가 고른 언어를 지원하지 않으면: 한국어가 아니면 영어, 그것도 없으면 첫 번째 언어
  var lang = langs.indexOf(want) >= 0 ? want : (want !== "ko" && langs.indexOf("en") >= 0 ? "en" : langs[0]);
  if (PAGE_LANG) lang = PAGE_LANG;
  document.documentElement.lang = lang;
  document.documentElement.setAttribute("data-lang", lang);

  /* ---------- 번역 엔진 ---------- */
  var dict = { ja: {}, en: {} }, pats = { ja: [], en: [] }, falls = { ja: null, en: null };
  var HANGUL = /[가-힣]/;
  var ATTRS = ["title", "aria-label", "placeholder", "alt", "data-l", "data-label"];
  function add(a, b) {
    if (typeof a === "string") { var d = dict[a]; if (d) for (var k in b) d[k] = b[k]; return; }
    for (var key in a) { var v = a[key]; if (v[0] != null) dict.ja[key] = v[0]; if (v[1] != null) dict.en[key] = v[1]; }
  }
  function pat(a, b) {
    if (typeof a === "string") { var p = pats[a]; if (p) b.forEach(function (x) { p.push([x[0], x[1]]); }); return; }
    a.forEach(function (x) { if (x[1] != null) pats.ja.push([x[0], x[1]]); if (x[2] != null) pats.en.push([x[0], x[2]]); });
  }
  // 사전·패턴에 없을 때 마지막으로 부르는 함수 (낱말 단위 바꿈 등). 바꿀 수 없으면 null
  function fallback(l, fn) { if (l in falls) falls[l] = fn; }

  /* 용어 모드(ND.terms()): 사전에 있는 짧은 낱말(당 이름·지역 이름 등)을 문장 안에서 먼저 표지로 바꾼 뒤 패턴을 맞춘다.
     "공화보수당 27", "한별 수도권, 동해 공단"처럼 이름만 늘어선 글도 이걸로 바뀐다. 표지는 앞뒤가 한글이 아닐 때만 붙인다. */
  var useTerms = false, termList = null, termRe = null, TK = /\uE000(\d+)\uE001/g;
  function terms() { useTerms = true; termList = null; }
  function buildTerms() {
    var d = dict[lang];
    termList = Object.keys(d).filter(function (k) {
      return k.length >= 2 && k.length <= 32 && /^[가-힣A-Za-z0-9].*[가-힣A-Za-z0-9]$/.test(k) && HANGUL.test(k) && !/[.,:;!?()（）「」{}\[\]<>%…"']/.test(k) && d[k] && !HANGUL.test(d[k]);
    }).sort(function (x, y) { return y.length - x.length; });
    var esc = function (k) { return k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
    termRe = termList.length ? new RegExp("(^|[^가-힣])(" + termList.map(esc).join("|") + ")(?![가-힣])", "g") : null;
  }
  function tokenize(s) {
    if (!termList) buildTerms();
    if (!termRe) return s;
    var idx = {};
    termList.forEach(function (k, i) { idx[k] = i; });
    tokenize = function (x) { return x.replace(termRe, function (_, pre, k) { return pre + "\uE000" + idx[k] + "\uE001"; }); };
    return tokenize(s);
  }
  function untok(s) { return s.indexOf("\uE000") < 0 ? s : s.replace(TK, function (_, i) { return termList[+i]; }); }
  function restore(s) { return s.indexOf("\uE000") < 0 ? s : s.replace(TK, function (_, i) { return dict[lang][termList[+i]]; }); }

  // 자리({0})에 들어간 한국어는 통째로 번역되거나(이름·용어), 전혀 손대지 않은 낯선 이름이어야 한다.
  // 일부만 바뀌는 조각이나 번역 안 되는 긴 문장이면 패턴이 엉뚱한 곳에서 잘린 것이므로 버린다.
  // 돌려주는 값: false = 버림, 0 = 좋음, 1 = 낯선 한국어 이름을 그대로 둔 채 맞음(덜 믿을 만함)
  function capsOk(m) {
    var unknown = 0;
    for (var j = 1; j < m.length; j++) {
      var c = m[j];
      if (c == null || !HANGUL.test(c.replace(TK, ""))) continue;
      var r = t(c);
      if (!HANGUL.test(r)) continue;
      if (r === c && c.length <= 14 && c.indexOf("\uE000") < 0) { unknown = 1; continue; }
      return false;
    }
    return unknown;
  }
  // 맞는 패턴의 결과와 순번(작을수록 고정 글자가 많은 구체적 패턴)을 돌려준다
  function fixedHangul(re) {
    if (re._fh == null) re._fh = (re.source.replace(/\(\.\*\?\)/g, "").match(/[가-힣]/g) || []).length;
    return re._fh;
  }
  function matchPats(s) {
    var p = pats[lang];
    for (var i = 0; i < p.length; i++) {
      var m = s.match(p[i][0]), ok = m ? capsOk(m) : false;
      if (ok === false) continue;
      // 고정 글자가 한글 한 자뿐인 패턴("{0}석{1}" 등)은 낯선 이름을 그 글자에서 자르기 쉽다("구석진" → "구 seats진"). 이름이 낀 글에는 쓰지 않는다
      if (ok && fixedHangul(p[i][0]) < 2) continue;
      var r = p[i][1], score = i + (ok ? 100000 : 0);
      if (typeof r === "function") return { r: r.apply(null, m), i: score };
      return { r: r.replace(/\$(\d)/g, function (_, n) { var v = m[+n]; return v == null ? "" : t(v); }), i: score };
    }
    return null;
  }
  function lookup(s) {
    var d = dict[lang];
    if (!d || !s) return null;
    if (Object.prototype.hasOwnProperty.call(d, s)) return d[s];
    if (s.indexOf("\uE000") >= 0 && !HANGUL.test(s)) return restore(s);
    // 1) 낯선 한국어 조각 없이 맞는 가장 구체적인 패턴 (원문 / 이름을 표지로 바꾼 글 중)
    // 2) 조각·문장을 이어 붙인 글이면 조각마다  3) 이름만 늘어선 글  4) 낯선 이름을 그대로 둔 패턴
    var raw = matchPats(s), tkm = null, tk = s;
    if (useTerms) { tk = tokenize(s); if (tk !== s && HANGUL.test(tk)) tkm = matchPats(tk); }
    var best = null;
    [raw, tkm].forEach(function (c) { if (c && c.r != null && (!best || c.i < best.i)) best = c; });
    if (best) { best.r = restore(best.r); if (best.i < 100000 && !HANGUL.test(best.r)) return best.r; }
    if (useTerms && /( · |, |[.。] )/.test(s)) {
      // 문장 단위로 먼저, 안 되면 가운뎃점·쉼표 단위로 나눠 조각마다 바꾼다
      var seps = [/((?<=[.。]) )/, /( · |, |(?<=[.。]) )/];
      for (var q = 0; q < seps.length; q++) {
        var parts = tk.split(seps[q]), ok = parts.length > 1;
        for (var i = 0; ok && i < parts.length; i += 2) { if (untok(parts[i]) === s) { ok = false; break; } var x = t(untok(parts[i])); if (HANGUL.test(x)) { ok = false; break; } parts[i] = x; }
        if (ok) return restore(parts.join(""));
      }
    }
    if (tk !== s && !HANGUL.test(tk)) return restore(tk);
    if (best) return best.r;
    if (falls[lang]) { var f = falls[lang](s); if (f != null && f !== s) return f; }
    return null;
  }
  var depth = 0;
  function t(s, vars) {
    var out = s;
    if (lang !== "ko" && s != null && depth < 8) {
      // 앞뒤 공백은 떼고 찾은 뒤 다시 붙인다
      var key = String(s), m = key.match(/^(\s*)([\s\S]*?)(\s*)$/), r;
      depth++; try { r = lookup(m[2]); } finally { depth--; }
      if (r != null) out = m[1] + r + m[3];
    }
    if (vars) out = String(out).replace(/\{(\w+)\}/g, function (_, k) { return vars[k] != null ? vars[k] : "{" + k + "}"; });
    return out;
  }
  function trText(node) {
    var v = node.nodeValue;
    if (!v || !HANGUL.test(v)) return;
    var r = t(v);
    if (r !== v) node.nodeValue = r;
  }
  function trAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i], v = el.getAttribute(a);
      if (v && HANGUL.test(v)) { var r = t(v); if (r !== v) el.setAttribute(a, r); }
    }
    if (el.tagName === "INPUT" && /^(button|submit|reset)$/i.test(el.type) && HANGUL.test(el.value)) el.value = t(el.value);
    if (el.tagName === "META" && HANGUL.test(el.content || "")) el.content = t(el.content);
    if (el.tagName === "OPTGROUP" && HANGUL.test(el.label || "")) el.label = t(el.label);
  }
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, NOSCRIPT: 1, CODE: 1 };
  function walk(root) {
    if (lang === "ko" || !root) return;
    if (root.nodeType === 3) { if (root.parentNode && !SKIP[root.parentNode.nodeName] && !inNoI18n(root.parentNode)) trText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (inNoI18n(root)) return; if (SKIP[root.nodeName]) { if (root.nodeName === "TEXTAREA") trAttrs(root); return; } trAttrs(root); }
    var tw = document.createTreeWalker(root, 5, {
      acceptNode: function (n) {
        if (n.nodeType === 1) {
          if (n.hasAttribute("data-no-i18n")) return 2;
          if (SKIP[n.nodeName]) { if (n.nodeName === "TEXTAREA") trAttrs(n); return 2; }
          return 1;
        }
        return 1;
      }
    });
    var n, texts = [];
    while ((n = tw.nextNode())) { if (n.nodeType === 3) texts.push(n); else trAttrs(n); }
    for (var i = 0; i < texts.length; i++) trText(texts[i]);
  }
  function inNoI18n(el) { return !!(el.closest && el.closest("[data-no-i18n]")); }
  function translateTitle() { var tt = document.title; if (HANGUL.test(tt)) { var r = t(tt); if (r !== tt) document.title = r; } }

  var ready = false;
  if (lang !== "ko") {
    // 번역 전 한국어가 잠깐 보이지 않도록 다 바꿀 때까지 가린다 (오류가 나도 1.5초 뒤에는 보인다)
    var hide = document.createElement("style");
    hide.textContent = "body>*:not(#nihongodic-nav){visibility:hidden}";
    document.head.appendChild(hide);
    var reveal = function () { if (hide.parentNode) hide.parentNode.removeChild(hide); };
    setTimeout(reveal, 1500);
    var mo = new MutationObserver(function (list) {
      if (!ready) return;
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (m.type === "characterData") { if (!SKIP[m.target.parentNode && m.target.parentNode.nodeName]) trText(m.target); }
        else if (m.type === "attributes") { if (m.target.nodeType === 1) trAttrs(m.target); }
        else for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
      }
    });
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    var start = function () {
      if (ready) return;
      ready = true;
      walk(document.head); walk(document.body); translateTitle();
      new MutationObserver(translateTitle).observe(document.querySelector("title") || document.head, { childList: true, characterData: true, subtree: true });
      reveal();
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else setTimeout(start, 0);
  }

  function setLang(l) {
    if (SUPPORTED.indexOf(l) < 0) return;
    try { localStorage.setItem(KEY, l); } catch (e) {}
    if (ALT) { if (ALT[l] && l !== lang) location.href = ALT[l] + location.hash; return; }
    try {
      var u = new URL(location.href);
      if (u.searchParams.has("lang")) { u.searchParams.set("lang", l); location.replace(u.href); return; }
    } catch (e) {}
    location.reload();
  }

  window.ND = { lang: lang, want: want, langs: langs, add: add, pat: pat, fallback: fallback, terms: terms, t: t, apply: walk, setLang: setLang };

  /* ---------- 공통 메뉴 ---------- */
  /* 메뉴에는 도구 하나하나 대신 용도별 세 칸만 둔다. 어느 페이지에서나 같은 아이콘이 같은 자리에 있어서
     휴대폰에서 메뉴 크기가 페이지마다 달라지지 않는다. 지금 보고 있는 도구가 속한 묶음에 표시가 붙는다. */
  var NAMES = {
    "/japanese/": ["단어 한 장", "単語", "Vocabulary"],
    "https://lumipomi.com/ai/": ["LUMI ai", "LUMI ai", "LUMI ai"],
    "/eju/": ["EJU · 유학", "EJU・留学", "EJU · Study in Japan"],
    "/tutoring/": ["과외 신청", "個別指導", "Tutoring"]
  };
  var LI = { ko: 0, ja: 1, en: 2 };
  // 게임(제1당·금배지·길드·도감)과 나가타초 노트는 lumipomi.com 으로 옮겼다(12월 18일). 메뉴는 단어 한 장 · LUMI ai · EJU · 유학 · 과외 네 칸
  // langs: 그 언어를 고른 사람에게만 보이는 칸 (LUMI ai 는 한국어 전용)
  // href: 언어마다 갈 곳이 다르면 [ko, ja, en] (일본어 화면의 語는 単語一枚, 영어 화면은 Wordcard)
  var GROUPS = [
    { path: "/japanese/", href: ["/japanese/", "/korean/", "/en/japanese/"], glyph: "語", label: ["단어", "単語", "Word"], accent: "#cfe6fb", tools: ["/japanese/", "/korean/", "/en/japanese/", "/en/korean/"] },
    { path: "https://lumipomi.com/ai/", glyph: "話", label: ["AI", "AI", "AI"], accent: "#dcd6fb", langs: ["ko"], tools: [] },
    { path: "/eju/", glyph: "留", label: ["유학", "留学", "Study"], accent: "#ffd9c7", tools: ["/japanworld/", "/alarm/"] },
    { path: "/tutoring/", glyph: "教", label: ["과외", "授業", "Tutor"], accent: "#ffe38a", tools: ["/tutoring/"] }
  ];
  // langs: 그 도구가 지원하는 언어. 묶음 페이지는 고른 언어를 지원하지 않는 도구 카드를 숨길 때 쓴다 (ND.toolShown)
  var TOOLS = [
    { path: "/japanese/", langs: ["ko"] },
    { path: "https://lumipomi.com/ai/", langs: ["ko"] },
    { path: "/korean/", langs: ["ja"] },
    { path: "/en/japanese/", langs: ["en"] },
    { path: "/en/korean/", langs: ["en"] },
    { path: "/japanworld/", langs: ["ko"] },
    { path: "/alarm/", langs: ["ko", "en"] },
    { path: "/tutoring/", langs: ["ko", "ja", "en"] }
  ];
  var toolOk = function (tl) { return tl.langs.indexOf(want) >= 0; };
  var LANG_NAME = { ko: "한국어", ja: "日本語", en: "English" };
  var LANG_SHORT = { ko: "KO", ja: "JA", en: "EN" };
  // 로그아웃 상태의 로그인 버튼: 넓은 화면은 글자, 휴대폰은 사람 아이콘
  var PERSON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>';
  var NAV_LABEL = { ko: "nihongodic 도구", ja: "nihongodic ツール", en: "nihongodic tools" };
  var ONLY_LANG = { ko: "이 페이지는 한국어로만 볼 수 있어요", ja: "このページは日本語のみです", en: "This page is available in English only" };
  var LANG_LABEL = { ko: "언어", ja: "言語", en: "Language" };
  // 후원 링크 (모든 페이지 공통 메뉴 오른쪽 끝)
  var COFFEE_URL = "https://buymeacoffee.com/attl6848";
  var COFFEE_SHORT = { ko: "후원", ja: "支援", en: "Support" };
  var COFFEE_LABEL = { ko: "Buy Me a Coffee로 후원하기", ja: "Buy Me a Coffeeで支援する", en: "Support on Buy Me a Coffee" };
  // 운영사 LUMI company(lumipomi.com)로 가는 버튼. lumipomi.com이 이 파일을 복사해 쓰므로 그쪽에서는 자기 자신을 가리키지 않게 숨긴다
  var ON_LUMI = /(^|\.)lumipomi\.com$/i.test(location.hostname);
  var LUMI_URL = { ko: "https://lumipomi.com/", ja: "https://lumipomi.com/ja/", en: "https://lumipomi.com/en/" };
  var LUMI_LABEL = { ko: "LUMI company: 게임과 회사 소개", ja: "LUMI company：ゲームと会社紹介", en: "LUMI company: games and about us" };
  // 사이트 공통 계정 (Google 로그인) — 실제 로그인 코드는 /shared/account.js
  var ACC = {
    login: { ko: "로그인", ja: "ログイン", en: "Log in" },
    google: { ko: "로그인 · 회원가입 (Google 또는 이메일)", ja: "ログイン・新規登録（Googleまたはメール）", en: "Log in or sign up (Google or email)" },
    me: { ko: "내 계정", ja: "アカウント", en: "Account" },
    out: { ko: "로그아웃", ja: "ログアウト", en: "Log out" },
    wait: { ko: "로그인 준비 중…", ja: "ログインの準備中…", en: "Getting sign-in ready…" },
    my: { ko: "마이페이지 · 계정과 플러스", ja: "マイページ・アカウント管理", en: "My page · account and progress" },
    del: { ko: "계정 삭제", ja: "アカウント削除", en: "Delete account" },
    delWarn: { ko: "계정과 서버에 저장된 기록(기록 동기화, 도감, 나가타초 노트 회원 정보, 제1당 멀티 참가 기록)이 모두 지워지며 되돌릴 수 없습니다.",
      ja: "アカウントとサーバーに保存された記録（記録の同期、図鑑、永田町ノートの会員情報、第一党のマルチ参加記録）がすべて削除され、元に戻せません。",
      en: "Your account and everything stored on our server (synced progress, Pokédex saves, Nagatacho Note membership, First Party multiplayer records) will be deleted. This can't be undone." },
    delPw: { ko: "확인을 위해 비밀번호를 입력하세요", ja: "確認のためパスワードを入力してください", en: "Enter your password to confirm" },
    delGoogle: { ko: "확인을 위해 Google 로그인 창이 한 번 더 뜹니다.", ja: "確認のためGoogleログイン画面がもう一度表示されます。", en: "You'll be asked to sign in with Google once more to confirm." },
    delGo: { ko: "삭제", ja: "削除", en: "Delete" },
    delNo: { ko: "취소", ja: "キャンセル", en: "Cancel" },
    delDone: { ko: "계정을 삭제했습니다.", ja: "アカウントを削除しました。", en: "Your account has been deleted." }
  };

  ND.toolShown = function (path) { for (var i = 0; i < TOOLS.length; i++) if (path.indexOf(TOOLS[i].path) === 0) return toolOk(TOOLS[i]); return true; };
  var here = location.pathname;
  var host = document.createElement("div");
  host.id = "nihongodic-nav";
  if (APP) host.className = "app";
  var root = host.attachShadow({ mode: "open" });

  // 묶음 주소가 다른 사이트의 전체 주소(https://…)일 수도 있어서 전체 주소로도 맞춰 본다
  var hereFull = location.origin + here;
  var at = function (p) { return here.indexOf(p) === 0 || hereFull.indexOf(p) === 0; };
  var inGroup = function (g) {
    if (at(g.path)) return true;
    for (var i = 0; i < g.tools.length; i++) if (at(g.tools[i])) return true;
    return false;
  };
  var links = GROUPS.filter(function (g) { return !g.langs || g.langs.indexOf(want) >= 0; }).map(function (g) {
    var on = inGroup(g);
    var name = NAMES[g.path][LI[lang]];
    var href = g.href ? g.href[LI[lang]] : g.path;
    return '<a href="' + href + '" style="--accent:' + g.accent + (g.fg ? ";--fg:" + g.fg : "") + '" aria-label="' + name + '" title="' + name + '"' + (on ? ' aria-current="' + (here === href ? "page" : "true") + '"' : "") + ">" +
      '<i aria-hidden="true">' + g.glyph + '</i><span aria-hidden="true">' + g.label[LI[lang]] + "</span></a>";
  }).join("");

  var picker = langs.length > 1
    ? '<label class="lang" title="' + LANG_LABEL[lang] + '"><span class="full" aria-hidden="true">' + LANG_NAME[lang] + '</span><span class="short" aria-hidden="true">' + LANG_SHORT[lang] + '</span><select aria-label="' + LANG_LABEL[lang] + ' / Language">' +
      langs.map(function (l) { return '<option value="' + l + '"' + (l === lang ? " selected" : "") + ' lang="' + l + '">' + LANG_NAME[l] + "</option>"; }).join("") +
      "</select></label>"
    // 한 언어만 있는 페이지도 같은 자리에 같은 크기로 언어를 보여 준다 (휴대폰에서 메뉴 폭이 페이지마다 달라지지 않게)
    : '<span class="lang fixed" title="' + ONLY_LANG[lang] + '" aria-label="' + ONLY_LANG[lang] + '"><span class="full" aria-hidden="true">' + LANG_NAME[lang] + '</span><span class="short" aria-hidden="true">' + LANG_SHORT[lang] + "</span></span>";

  var ACCT_POP =
    '<div class="acct-pop wide" role="dialog" aria-label="' + ACC.me[lang] + '" hidden><div class="me" hidden><b></b><span></span><span class="sync" hidden></span><button type="button" class="out">' + ACC.out[lang] + '</button>' +
      '<button type="button" class="del">' + ACC.del[lang] + '</button>' +
      '<div class="delbox" hidden><p>' + ACC.delWarn[lang] + '</p><p class="how"></p><input type="password" autocomplete="current-password" hidden><p class="msg" role="alert"></p>' +
      '<div class="row"><button type="button" class="go">' + ACC.delGo[lang] + '</button><button type="button" class="no">' + ACC.delNo[lang] + '</button></div></div></div>' +
      '<p class="done" hidden>' + ACC.delDone[lang] + '</p><p class="hint" hidden></p><div class="in"><span class="wait">' + ACC.wait[lang] + '</span></div><a class="mylink" href="/mypage/">' + ACC.my[lang] + ' →</a><a class="coffee-pop" href="' + COFFEE_URL + '" target="_blank" rel="noopener">☕ ' + COFFEE_LABEL[lang] + "</a></div>";
  // 설정 버튼(머리줄)과 설정 창. 색은 페이지의 색 변수(--ink, --paper, --card, --lime …)를 그대로 물려받는다
  var SETCSS =
    ".gear{position:relative;display:inline-flex;align-items:center;gap:7px;height:44px;padding:0 14px;border:0;border-radius:12px;background:var(--cream,var(--card,var(--paper)));color:var(--ink);" +
    "font:inherit;font-size:15px;font-weight:700;cursor:pointer;white-space:nowrap;box-sizing:border-box}" +
    ".gear:hover{background:var(--line)}" +
    ".gear:focus-visible{outline:2px solid var(--ink);outline-offset:2px}" +
    ".gear svg{width:18px;height:18px;flex:none}" +
    // 마이페이지 버튼: 로그인하면 프로필 사진(없으면 첫 글자), 아니면 사람 아이콘
    ".prof{display:grid;place-items:center;flex:none;width:44px;height:44px;border-radius:50%;overflow:hidden;background:var(--cream,var(--card,var(--paper)));color:var(--ink);font-size:17px;font-weight:800;text-decoration:none;box-sizing:border-box}" +
    ".prof:hover{background:var(--line)}.prof:focus-visible{outline:2px solid var(--ink);outline-offset:2px}" +
    ".prof svg{width:21px;height:21px}.prof img{width:100%;height:100%;object-fit:cover;display:block}" +
    ".gear .av{width:22px;height:22px;margin-right:-4px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:var(--cream,var(--line));font-size:11px;font-weight:800}" +
    ".gear .av img{width:100%;height:100%;object-fit:cover;display:block}" +
    "@media (max-width:560px){.gear{padding:0 12px;font-size:13px}}" +
    "@media (max-width:400px){.gear{padding:0 11px}.gear .t{display:none}}" +
    ".sheet{width:min(440px,calc(100vw - 24px));max-height:min(86vh,720px);padding:0;border:0;border-radius:22px;background:var(--paper);color:var(--ink);" +
    "box-shadow:0 10px 30px rgba(0,0,0,.12);overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y;box-sizing:border-box}" +
    ".sheet::backdrop{background:var(--overlay,rgba(0,0,0,.45))}" +
    "@media (max-width:560px){.sheet{width:100%;max-width:none;margin:auto 0 0;border-radius:22px 22px 0 0;box-shadow:0 -6px 24px rgba(0,0,0,.12);max-height:88vh;max-height:88dvh}}" +
    ".sh{display:grid;gap:18px;padding:18px 18px calc(22px + env(safe-area-inset-bottom,0px))}" +
    ".sh-head{display:flex;align-items:center;justify-content:space-between}" +
    ".sh-head b{font-size:19px;letter-spacing:-.02em}" +
    ".x{width:40px;height:40px;padding:0;border:1px solid var(--line);border-radius:50%;background:var(--card,var(--paper));color:var(--ink);font:inherit;font-size:22px;line-height:1;cursor:pointer}" +
    ".sec{display:grid;gap:8px}" +
    ".sec h3{margin:0;color:var(--muted);font-size:13px;font-weight:700}" +
    ".sheet .acct-pop{position:static;width:auto;max-width:none;padding:14px;border:1px solid var(--line);border-radius:12px;background:var(--card,var(--paper));box-shadow:none}" +
    ".sheet .acct-pop.wide{width:auto;max-width:none}" +
    ".opt{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:50px;padding:10px 14px;border:1px solid var(--line);border-radius:12px;" +
    "background:var(--card,var(--paper));color:var(--ink);font:inherit;font-size:14px;font-weight:700;text-align:left;cursor:pointer;box-sizing:border-box}" +
    ".opt:hover,.langs a:hover{border-color:var(--ink)}" +
    ".opt:focus-visible,.langs a:focus-visible,.x:focus-visible{outline:2px solid var(--ink);outline-offset:2px}" +
    ".opt .val{flex:none;color:var(--muted);font-size:13px;font-weight:600}" +
    ".langs{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:6px}" +
    ".langs a{display:grid;place-items:center;min-height:46px;padding:6px 10px;border:1px solid var(--line);border-radius:10px;background:var(--card,var(--paper));color:var(--ink);" +
    "font-size:14px;font-weight:700;text-decoration:none;box-sizing:border-box}" +
    ".langs a[aria-current]{border-color:var(--ink);background:var(--ink);color:var(--on-ink,var(--paper))}" +
    ".sheet .lang{justify-self:start;height:46px;min-width:140px;margin:0;font-size:14px}.sheet .lang .full{display:inline!important}.sheet .lang .short{display:none!important}" +
    ":host(.inapp) .coffee-pop{display:none!important}";
  var HOSTCSS =
    ":host{all:initial;display:block;position:relative;z-index:2147483000;--ink:#1c211d;--muted:#6c736b;--paper:#f8f7f2;--line:#dcdcd3;--on:#1c211d;" +
    "font-family:'Noto Sans KR','Noto Sans JP',system-ui,-apple-system,'Apple SD Gothic Neo',sans-serif}" +
    "@media (prefers-color-scheme:dark){:host{--ink:#ecefe7;--muted:#9aa197;--paper:#151814;--line:#343a32}}";
  var CSS =
    "nav{display:flex;align-items:center;gap:6px;min-height:46px;padding:0 max(12px,env(safe-area-inset-right,0px)) 0 max(12px,env(safe-area-inset-left,0px));" +
    "background:var(--paper);border-bottom:1px solid var(--line);color:var(--ink);box-sizing:border-box}" +
    ".home{display:inline-flex;align-items:center;gap:7px;flex:none;font-weight:900;font-size:14px;letter-spacing:-.03em;color:var(--ink);text-decoration:none;padding:6px 8px 6px 0}" +
    ".home i{font-style:normal;width:24px;height:24px;display:grid;place-items:center;border:1.5px solid var(--ink);border-radius:50%;font-size:12px;line-height:1}" +
    ".tools{position:relative;min-width:0;display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;margin-left:auto}" +
    ".tools::-webkit-scrollbar{display:none}" +
    ".tools a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;flex:none;width:36px;height:42px;border-radius:8px;text-decoration:none}" +
    ".tools a span{font-size:10px;font-weight:700;line-height:1;letter-spacing:-.02em;color:var(--ink);white-space:nowrap}" +
    ".tools a i{font-style:normal;width:24px;height:24px;display:grid;place-items:center;border-radius:6px;background:var(--accent);color:var(--fg,var(--on));font-size:13px;font-weight:900;line-height:1}" +
    ".tools a i svg{width:72%;height:72%;display:block}" +
    ".tools a:hover{background:color-mix(in srgb,var(--accent) 30%,transparent)}" +
    ".tools a[aria-current]{box-shadow:inset 0 0 0 1.5px var(--ink)}" +
    "a:focus-visible{outline:2px solid var(--ink);outline-offset:2px}" +
    ".lang{position:relative;flex:none;display:grid;place-items:center;min-width:34px;height:30px;padding:0 8px;margin-left:4px;border:1.5px solid var(--line);border-radius:8px;" +
    "font-size:12px;font-weight:800;color:var(--ink);cursor:pointer;box-sizing:border-box;white-space:nowrap}" +
    ".lang:hover{border-color:var(--ink)}" +
    ".lang.fixed{cursor:default;color:var(--muted)}.lang.fixed:hover{border-color:var(--line)}" +
    ".lang:focus-within{outline:2px solid var(--ink);outline-offset:2px}" +
    ".lang select{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font-size:16px;border:0;margin:0}" +
    ".acct{position:relative;flex:none;margin-left:4px}" +
    ".acct>button{display:grid;place-items:center;min-width:34px;height:30px;padding:0 9px;border:1.5px solid var(--line);border-radius:8px;background:none;color:var(--ink);" +
    "font:inherit;font-size:12px;font-weight:800;cursor:pointer;box-sizing:border-box;white-space:nowrap}" +
    ".acct>button:hover{border-color:var(--ink)}" +
    ".acct>button:focus-visible{outline:2px solid var(--ink);outline-offset:2px}" +
    ".acct>button svg{width:17px;height:17px;display:none}" +
    ".acct>button.busy{opacity:.6;cursor:progress}" +
    ".lang .short{display:none}" +
    ".acct>button.me{padding:0;width:30px;min-width:30px;border-radius:50%;overflow:hidden;background:var(--line)}" +
    ".acct>button.me img{width:100%;height:100%;object-fit:cover;display:block}" +
    ".acct-pop{position:absolute;right:0;top:calc(100% + 8px);width:max-content;max-width:min(280px,calc(100vw - 24px));padding:12px;background:var(--paper);color:var(--ink);" +
    "border:1px solid var(--line);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.14);display:grid;gap:4px;font-size:13px;box-sizing:border-box}" +
    ".acct-pop[hidden]{display:none}" +
    // 로그인 상자가 들어갈 때는 폭을 정해 둔다 (여백 포함 300px, 화면이 좁으면 양옆 12px 남기고)
    ".acct-pop.wide{width:min(300px,calc(100vw - 24px));max-width:none}" +
    ".acct-pop .me,.acct-pop .in{display:grid;gap:4px;min-width:0}" +
    ".acct-pop .me b{font-size:14px;overflow-wrap:anywhere}" +
    ".acct-pop .me span{color:var(--muted);overflow-wrap:anywhere}" +
    ".acct-pop .out{margin-top:8px;justify-self:start;font:inherit;font-size:13px;font-weight:700;padding:6px 12px;border:1.5px solid var(--line);border-radius:8px;background:none;color:var(--ink);cursor:pointer}" +
    ".acct-pop .out:hover{border-color:var(--ink)}" +
    ".acct-pop .del{justify-self:start;margin-top:2px;font:inherit;font-size:12px;color:var(--muted);background:none;border:0;padding:0;text-decoration:underline;cursor:pointer}" +
    ".acct-pop .delbox{display:grid;gap:8px;margin-top:8px;padding-top:8px;border-top:1px solid var(--line)}" +
    ".acct-pop .delbox p{margin:0;font-size:12px;color:var(--ink)}.acct-pop .delbox .row{display:flex;gap:8px}" +
    ".acct-pop .delbox input{font:inherit;font-size:16px;padding:7px 9px;border:1.5px solid var(--line);border-radius:8px;background:none;color:var(--ink);min-width:0}" +
    ".acct-pop .delbox .go{font:inherit;font-size:13px;font-weight:700;padding:6px 12px;border-radius:8px;border:1.5px solid #c0392b;background:#c0392b;color:#fff;cursor:pointer}" +
    ".acct-pop .delbox .go:disabled{opacity:.6;cursor:progress}" +
    ".acct-pop .delbox .no{font:inherit;font-size:13px;font-weight:700;padding:6px 12px;border-radius:8px;border:1.5px solid var(--line);background:none;color:var(--ink);cursor:pointer}" +
    ".acct-pop .delbox .msg{color:#c0392b}.acct-pop .delbox .msg:empty{display:none}" +
    ".acct-pop .done{margin:0;font-size:13px;color:#2f8a4e}" +
    ".acct-pop .wait{color:var(--muted)}" +
    ".acct-pop .me .sync{margin-top:6px;font-size:12px;color:var(--muted)}.acct-pop .me .sync.bad{color:#c0392b}" +
    ".acct-pop .hint{margin:0 0 6px;font-size:12px;color:var(--muted)}" +
    ".acct-pop .mylink{margin-top:8px;padding-top:8px;border-top:1px solid var(--line);font-size:13px;font-weight:700;color:var(--ink);text-decoration:none}.acct-pop .mylink:hover{text-decoration:underline}" +
    // 휴대폰에서는 메뉴 줄의 후원 버튼을 빼고 계정 상자 안에 넣는다 (메뉴 줄에 여유를 두려고)
    ".acct-pop .coffee-pop{display:none;margin-top:6px;font-size:13px;font-weight:700;color:var(--ink);text-decoration:none}.acct-pop .coffee-pop:hover{text-decoration:underline}" +
    // 로그인 상자 (/shared/account.js loginForm)
    ".nd-login,.nd-form{display:grid;gap:8px}.nd-login *{box-sizing:border-box}" +
    ".nd-google,.nd-submit{font:inherit;font-size:13px;font-weight:700;padding:8px 12px;border-radius:8px;cursor:pointer;border:1.5px solid var(--ink)}" +
    ".nd-google{background:var(--ink);color:var(--paper)}.nd-submit{background:none;color:var(--ink)}" +
    ".nd-google:disabled,.nd-submit:disabled{opacity:.6;cursor:default}" +
    ".nd-or{margin:4px 0 0;font-size:12px;color:var(--muted);text-align:center}" +
    ".nd-field{display:grid;gap:3px;font-size:12px;color:var(--muted)}" +
    ".nd-field input{font:inherit;font-size:16px;padding:7px 9px;border:1.5px solid var(--line);border-radius:8px;background:none;color:var(--ink);min-width:0}" +
    ".nd-field input:focus-visible{outline:2px solid var(--ink);outline-offset:1px}" +
    ".nd-agree{display:flex;gap:6px;align-items:flex-start;font-size:12px}.nd-agree input{margin:2px 0 0;flex:none}.nd-agree a{color:inherit}" +
    ".nd-links{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}" +
    ".nd-link{font:inherit;font-size:12px;color:var(--muted);background:none;border:0;padding:0;text-decoration:underline;cursor:pointer}" +
    ".nd-msg{margin:0;font-size:12px;color:#2f8a4e}.nd-msg:empty{display:none}.nd-msg.bad{color:#c0392b}" +
    ".nd-note{margin:2px 0 0;font-size:11px;color:var(--muted)}" +
    "[hidden]{display:none!important}" +
    ".coffee{flex:none;display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 10px;margin-left:4px;font-size:12px;font-weight:700;white-space:nowrap;border-radius:8px;background:#ffdd00;color:#1c211d;text-decoration:none;box-sizing:border-box}" +
    ".coffee:hover{background:#ffe94d}" +
    ".coffee svg{width:18px;height:18px}" +
    ".lumi{flex:none;display:inline-flex;align-items:center;gap:4px;height:30px;padding:0 9px;margin-left:6px;border:1.5px solid var(--ink);border-radius:8px;color:var(--ink);font-size:12px;font-weight:900;letter-spacing:-.02em;text-decoration:none;box-sizing:border-box;white-space:nowrap}" +
    ".lumi:hover{background:color-mix(in srgb,var(--ink) 10%,transparent)}" +
    // 휴대폰: nihongodic 글자와 도구 아이콘이 모두 보이도록 언어는 약자, 로그인은 아이콘으로 줄이고 버튼을 30px 정사각형으로 맞춘다.
    // 아주 좁은 화면(360px 미만)은 화면 폭만 보고 한 단계 더 촘촘하게 한다. 글꼴·페이지에 따라 달라지지 않게 재지 않고 폭으로만 정한다
    "@media (max-width:440px){nav{gap:4px;padding-left:max(10px,env(safe-area-inset-left,0px));padding-right:max(10px,env(safe-area-inset-right,0px))}" +
    ".home{padding-right:2px;gap:6px}.tools{gap:2px}.tools a{width:32px;height:42px}" +
    ".lang{min-width:30px;width:30px;padding:0;margin-left:2px;font-size:11px}.lang .full{display:none}.lang .short{display:inline}" +
    ".acct{margin-left:2px}.acct>button.in{width:30px;min-width:30px;padding:0}.acct>button.in .t{display:none}.acct>button.in svg{display:block}" +
    ".lumi{flex-direction:column;justify-content:center;gap:2px;height:38px;padding:0 5px;margin-left:2px}.lumi b{font-size:9px;line-height:1}" +
    "}" +
    // 이름까지 넣을 자리가 없는 폭에서는 메뉴 줄에서 빼고 계정·설정 창 안의 "후원하기"로
    "@media (max-width:640px){nav>.coffee{display:none}.acct-pop .coffee-pop{display:block}}" +
    "@media (max-width:359px){" +
    "nav{gap:2px;padding-left:max(6px,env(safe-area-inset-left,0px));padding-right:max(6px,env(safe-area-inset-right,0px))}" +
    "nav .tools{gap:1px}nav .lang,nav .acct{margin-left:1px}" +
    "nav .home{font-size:12.5px;gap:4px;padding-right:0;letter-spacing:-.05em}nav .home i{width:22px;height:22px;font-size:11px}" +
    "nav .tools a{width:29px;height:40px}nav .tools a span{font-size:9px}nav .tools a i{width:22px;height:22px;font-size:12px}" +
    "nav .lang,nav .acct>button.in,nav .acct>button.me{width:28px;min-width:28px;height:28px}" +
    "nav .lumi{height:36px;padding:0 3px;margin-left:1px}nav .lumi b{font-size:8px}" +
    "}" +
    "@media print{nav{display:none}}" +
    // 앱: 메뉴 줄 없이 오른쪽 위에 버튼만 (페이지 위에 겹쳐 띄운다)
    ":host(.app){position:absolute;top:0;right:0;padding-top:env(safe-area-inset-top,0px);--paper:#18224a;--ink:#eef1ff;--muted:#9ba6cc;--line:#2c3a6e}" +   // 제1당 앱: 게임 화면과 같은 남색

    ":host(.app) nav{background:none;border:0;padding-top:8px;align-items:flex-start}" +
    ":host(.app) .lang,:host(.app) .acct>button.in{background:var(--paper);box-shadow:0 1px 4px rgba(0,0,0,.18)}" +
    ":host(.app) .acct-pop .coffee-pop{display:none!important}" +
    SETCSS;
  // 설정 모드 페이지(단어 퀴즈·단어장)는 메뉴 줄도 페이지의 색 변수(파스텔톤, 다크 모드)를 그대로 쓴다
  if (SETTINGS && !APP) HOSTCSS = ":host{all:initial;display:block;position:relative;z-index:2147483000;--on:#2a2c35;" +
    "font-family:'Noto Sans KR','Noto Sans JP',system-ui,-apple-system,'Apple SD Gothic Neo',sans-serif}";
  root.innerHTML = "<style>" + HOSTCSS + CSS + "</style>" +
    '<nav aria-label="' + NAV_LABEL[lang] + '">' +
    (APP ? "" : '<a class="home" href="/"><i aria-hidden="true">日</i><b>nihongodic</b></a>' +
    '<div class="tools">' + links + "</div>") +
    (APP || ON_LUMI ? "" : '<a class="lumi" href="' + LUMI_URL[lang] + '" title="' + LUMI_LABEL[lang] + '" aria-label="' + LUMI_LABEL[lang] + '"><span aria-hidden="true">❄</span><b>LUMI</b></a>') +
    (SETTINGS ? "" : picker) +
    (SETTINGS ? "" : '<div class="acct"><button type="button" class="in" aria-haspopup="true" aria-expanded="false" title="' + ACC.google[lang] + '" aria-label="' + ACC.google[lang] + '"><span class="t">' + ACC.login[lang] + "</span>" + PERSON + "</button>" + ACCT_POP + "</div>") +
    (APP ? "" : '<a class="coffee" href="' + COFFEE_URL + '" target="_blank" rel="noopener" aria-label="' + COFFEE_LABEL[lang] + '" title="' + COFFEE_LABEL[lang] + '">' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 3c0 1.2 1 1.2 1 2.4M12 3c0 1.2 1 1.2 1 2.4"/></svg>' + COFFEE_SHORT[lang] + "</a>") +
    "</nav>";

  // 본문의 lumipomi.com 링크(첫 화면 LUMI company 묶음, 푸터 "운영: LUMI company")는 고른 언어의 lumipomi.com 페이지로 바꾼다
  if (!ON_LUMI && lang !== "ko") {
    var lumiLinks = function () {
      document.querySelectorAll('a[href^="https://lumipomi.com/"]').forEach(function (a) {
        var m = a.getAttribute("href").match(/^https:\/\/lumipomi\.com\/(games\/)?$/);
        if (!m) return;
        a.setAttribute("href", "https://lumipomi.com/" + lang + "/" + (m[1] || ""));
        var u = a.querySelector(".url");   // 카드에 적힌 주소도 맞춘다
        if (u) u.textContent = "lumipomi.com/" + lang + (m[1] ? "/games" : "");
      });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", lumiLinks); else lumiLinks();
  }

  // 앱 안의 설정 모드에서는 떠 있는 메뉴 버튼을 두지 않는다 (설정 버튼 하나만)
  if (!(APP && SETTINGS)) {
    if (me && me.parentNode) me.parentNode.insertBefore(host, me);
    else document.body.insertBefore(host, document.body.firstChild);
  }

  /* ---------- 설정 버튼과 설정 창 (data-settings) ----------
     언어·계정(로그인·로그아웃·계정 삭제)과 페이지·앱이 더하는 항목(사용법, 복습 알림, 광고 개인정보 설정)을 한 창에 모은다.
     항목 더하기: ND.settings.add({ section: "study" | "ai" | "app", label, value: () => "켜짐", shown: () => true, onClick })
     모양을 스스로 그리는 항목: ND.settings.add({ section, mount: (상자) => {}, paint, shown }) (LUMI ai 의 /shared/askshare.js) */
  var SET = {
    open: { ko: "설정", ja: "設定", en: "Settings" },
    close: { ko: "설정 닫기", ja: "設定を閉じる", en: "Close settings" },
    lang: { ko: "언어", ja: "言語", en: "Language" },
    acct: { ko: "계정", ja: "アカウント", en: "Account" },
    my: { ko: "마이페이지", ja: "マイページ", en: "My page" },
    study: { ko: "학습", ja: "学習", en: "Learning" },
    app: { ko: "앱", ja: "アプリ", en: "App" },
    howto: { ko: "사용법 다시 보기", ja: "使い方をもう一度見る", en: "Show the tutorial again" }
  };
  var GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/>' +
    '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
  var shost = null, sroot = null, sheet = null, setRows = [];
  // 언어: 여러 언어를 지원하는 페이지는 고르는 칸, 한 언어 페이지는 같은 도구의 다른 언어판(<link rel="alternate" hreflang>)으로 가는 버튼
  function langSection() {
    if (langs.length > 1) return '<div class="sec"><h3>' + SET.lang[lang] + "</h3>" + picker + "</div>";
    if (APP) return "";
    var alts = [].slice.call(document.querySelectorAll('link[rel="alternate"][hreflang]')).filter(function (l) { return SUPPORTED.indexOf(l.getAttribute("hreflang")) >= 0; });
    if (alts.length < 2) return "";
    return '<div class="sec"><h3>' + SET.lang[lang] + '</h3><div class="langs">' + alts.map(function (l) {
      var hl = l.getAttribute("hreflang"), path = "/";
      try { path = new URL(l.getAttribute("href"), location.href).pathname; } catch (e) {}
      return '<a href="' + path + '" data-hl="' + hl + '" lang="' + hl + '"' + (hl === lang ? ' aria-current="page"' : "") + ">" + LANG_NAME[hl] + "</a>";
    }).join("") + "</div></div>";
  }
  function closeSheet() { if (sheet && sheet.open) sheet.close(); }
  function addSetting(o) {
    if (!SETTINGS) return null;
    var sec = sroot.querySelector('.extra[data-sec="' + (o.section === "app" || o.section === "ai" ? o.section : "study") + '"]');
    var b = document.createElement(o.mount ? "div" : "button"), t = document.createElement("span"), v = document.createElement("span");
    if (o.mount) b.className = "own";
    else { b.type = "button"; b.className = "opt"; v.className = "val"; t.textContent = o.label; b.appendChild(t); b.appendChild(v); }
    var row = {
      paint: function () {
        var x = ""; try { x = o.value ? o.value() || "" : ""; } catch (e) {}
        v.textContent = x; v.hidden = !x;
        if (o.paint) o.paint();
        var on = true; try { on = o.shown ? !!o.shown() : true; } catch (e) {}
        b.hidden = !on;
        sec.hidden = !sec.querySelector(".opt:not([hidden]),.own:not([hidden])");
      }
    };
    if (!o.mount) b.addEventListener("click", function () { if (o.keepOpen) { if (o.onClick) o.onClick(); row.paint(); return; } closeSheet(); if (o.onClick) o.onClick(); });
    sec.appendChild(b); if (o.mount) o.mount(b); setRows.push(row); row.paint();
    return row;
  }
  ND.settings = { on: SETTINGS, add: addSetting, refresh: function () { setRows.forEach(function (r) { r.paint(); }); }, open: function () { if (SETTINGS) openBox(); }, close: closeSheet };
  if (SETTINGS) {
    shost = document.createElement("div");
    shost.id = "nd-settings";
    shost.className = "st" + (APP ? " inapp" : "");
    sroot = shost.attachShadow({ mode: "open" });
    sroot.innerHTML = "<style>:host{all:initial;display:inline-flex;align-items:center;gap:7px;font-family:inherit;color:var(--ink)}" + CSS + "</style>" +
      '<button type="button" class="gear" aria-haspopup="dialog" aria-expanded="false" aria-label="' + SET.open[lang] + '">' + GEAR + '<span class="t">' + SET.open[lang] + '</span><span class="av" aria-hidden="true" hidden></span></button>' +
      // 앱 안에는 마이페이지가 없고 웹 결제도 보이면 안 되므로, 앱에서는 예전처럼 설정 버튼에 작은 사진만 붙인다
      (APP ? "" : '<a class="prof" href="/mypage/" title="' + SET.my[lang] + '" aria-label="' + SET.my[lang] + '">' + PERSON + "</a>") +
      '<dialog class="sheet" aria-label="' + SET.open[lang] + '"><div class="sh">' +
      '<div class="sh-head"><b>' + SET.open[lang] + '</b><button type="button" class="x" aria-label="' + SET.close[lang] + '">×</button></div>' +
      langSection() +
      '<div class="sec"><h3>' + SET.acct[lang] + "</h3>" + ACCT_POP + "</div>" +
      '<div class="sec extra" data-sec="study" hidden><h3>' + SET.study[lang] + "</h3></div>" +
      '<div class="sec extra" data-sec="ai" hidden><h3>LUMI ai</h3></div>' +
      '<div class="sec extra" data-sec="app" hidden><h3>' + SET.app[lang] + "</h3></div>" +
      "</div></dialog>";
    sheet = sroot.querySelector(".sheet");
    sroot.querySelector(".x").addEventListener("click", closeSheet);
    // 열려 있는 동안 뒤 화면은 고정한다(창 대신 뒤 화면이 밀리지 않게).
    // 바깥(어두운 배경)을 누르면 닫는다. 창 안쪽은 .sh 가 다 덮고 있어서 dialog 자신이 눌린 경우만 바깥이다
    sheet.addEventListener("click", function (ev) { if (ev.target === sheet) closeSheet(); });
    sheet.addEventListener("close", function () { document.documentElement.style.overflow = ""; sroot.querySelector(".gear").setAttribute("aria-expanded", "false"); });
    [].forEach.call(sroot.querySelectorAll(".langs a[data-hl]"), function (a) {
      a.addEventListener("click", function () { try { localStorage.setItem(KEY, a.getAttribute("data-hl")); } catch (e) {} });
    });
    // 머리줄(.header-actions) 맨 끝에 단다. 머리줄이 없는 페이지는 메뉴 줄 끝에
    var mountSettings = function () {
      var slot = document.querySelector("main header .header-actions") || document.querySelector(".header-actions");
      if (slot) slot.appendChild(shost);
      else if (!APP) root.querySelector("nav").appendChild(shost);
      else { shost.style.cssText = "position:fixed;top:8px;right:8px;z-index:2147483000"; document.body.appendChild(shost); }
      var tut = document.getElementById("tutorial-dialog");
      if (tut && tut.showModal) addSetting({ section: "study", label: SET.howto[lang], onClick: function () {
        try { tut.showModal(); } catch (e) { return; }
        var go = document.getElementById("tutorial-start"); if (go) go.focus();
      } });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountSettings);
    else mountSettings();
  }

  /* ---------- 계정 버튼 ---------- */
  var accBtn = SETTINGS ? sroot.querySelector(".gear") : root.querySelector(".acct>button"), pop = (SETTINGS ? sroot : root).querySelector(".acct-pop");
  if (SETTINGS) pop.hidden = false;   // 설정 창 안에서는 계정 칸이 늘 보인다
  var popMe = pop.querySelector(".me"), popIn = pop.querySelector(".in");
  var popName = popMe.querySelector("b"), popMail = popMe.querySelector("span"), popSync = popMe.querySelector(".sync"), popHint = pop.querySelector(".hint");
  // 기록 동기화(/shared/sync.js)를 쓰는 페이지가 계정 상자에 안내를 띄운다
  ND.setSyncNote = function (t, bad) { popSync.textContent = t || ""; popSync.hidden = !t; popSync.classList.toggle("bad", !!bad); if (bad) accBtn.style.borderColor = "#c0392b"; else accBtn.style.borderColor = ""; };
  ND.setSyncHint = function (t) { popHint.textContent = t || ""; popHint.hidden = !t || !!me; };
  var me = null, form = null;
  // 상자는 계정 버튼 오른쪽 끝에 맞춰 열고, 화면 왼쪽 밖으로 나가면 그만큼 오른쪽으로 민다
  function place() {
    if (SETTINGS) return;
    if (pop.hidden) return;
    pop.style.right = "0px";
    var left = pop.getBoundingClientRect().left;
    if (left < 12) pop.style.right = (left - 12) + "px";
  }
  function setOpen(v) {
    if (SETTINGS) {
      if (v && !sheet.open) { document.documentElement.style.overflow = "hidden"; try { sheet.showModal(); } catch (e) { sheet.setAttribute("open", ""); } ND.settings.refresh(); }
      else if (!v) closeSheet();
      accBtn.setAttribute("aria-expanded", String(!!v)); return;
    }
    pop.hidden = !v; accBtn.setAttribute("aria-expanded", String(v)); place(); }
  window.addEventListener("resize", place);
  function paint(u) {
    var was = me && me.uid;
    me = u;
    if ((u && u.uid) !== was) { setOpen(false); if (form) form.reset(); }
    popMe.hidden = !u; popIn.hidden = !!u; popHint.hidden = !!u || !popHint.textContent;
    pop.classList.toggle("wide", !u);
    if (SETTINGS) {
      // 웹은 마이페이지 버튼, 앱은 설정 버튼에 프로필 사진(없으면 첫 글자)을 보인다
      var prof = sroot.querySelector(".prof"), av = prof || accBtn.querySelector(".av");
      if (!prof) av.hidden = !u;
      if (!u) av.innerHTML = prof ? PERSON : "";
      else {
        av.textContent = "";
        var ini = function () { av.textContent = (u.name || u.email || "?").trim().charAt(0).toUpperCase(); };
        if (u.photo) { var im = document.createElement("img"); im.alt = ""; im.referrerPolicy = "no-referrer"; im.src = u.photo; im.onerror = function () { av.textContent = ""; ini(); }; av.appendChild(im); }
        else ini();
        popName.textContent = u.name || ""; popMail.textContent = u.email || "";
      }
      return;
    }
    accBtn.textContent = "";
    if (!u) {
      accBtn.className = "in"; accBtn.innerHTML = '<span class="t">' + ACC.login[lang] + "</span>" + PERSON; accBtn.title = ACC.google[lang]; accBtn.setAttribute("aria-label", ACC.google[lang]);
      return;
    }
    accBtn.className = "me"; accBtn.title = (u.name || u.email); accBtn.setAttribute("aria-label", ACC.me[lang] + ": " + (u.name || u.email));
    var initial = function () { accBtn.textContent = (u.name || u.email || "?").trim().charAt(0).toUpperCase(); };
    if (u.photo) {
      var img = document.createElement("img"); img.alt = ""; img.referrerPolicy = "no-referrer"; img.src = u.photo;
      img.onerror = function () { accBtn.textContent = ""; initial(); };
      accBtn.appendChild(img);
    } else initial();
    popName.textContent = u.name || ""; popMail.textContent = u.email || "";
  }
  function withAccount(fn) {
    if (window.ND.account) return fn(window.ND.account);
    document.addEventListener("nd:account-ready", function once() { document.removeEventListener("nd:account-ready", once); fn(window.ND.account); });
    loadAccount();
  }
  var accLoaded = false;
  function loadAccount() {
    if (accLoaded) return; accLoaded = true;
    var sc = document.createElement("script"); sc.type = "module"; sc.src = "/shared/account.js";
    document.head.appendChild(sc);
  }
  // 로그인 전: 로그인 상자(Google + 이메일 로그인·회원가입) / 로그인 후: 이름·이메일·로그아웃
  accBtn.addEventListener("click", function () {
    if (SETTINGS ? sheet.open : !pop.hidden) { setOpen(false); return; }
    openBox();
  });
  function openBox(signup) {
    setOpen(true);
    if (me) return;
    withAccount(function (A) {
      if (!form) { form = A.loginForm(lang); popIn.textContent = ""; popIn.appendChild(form.el); place(); }
      if (signup === true && form.signup) form.signup();
      if (!pop.hidden && !me) form.focus();
    });
  }
  // 다른 도구(제1당 멀티 등)가 로그인 상자를 열 때 쓴다. 클릭 이벤트가 문서까지 올라가 바로 닫히지 않게 다음 틱에 연다
  // 회원가입 칸으로 열려면 ND.openLogin(true)
  ND.openLogin = function (signup) { setTimeout(function () { try { host.scrollIntoView({ block: "start", behavior: "smooth" }); } catch (e) {} if (SETTINGS ? !sheet.open : pop.hidden) openBox(signup); }, 0); };
  pop.querySelector(".out").addEventListener("click", function () { withAccount(function (A) { A.signOut(); }); });
  /* 계정 삭제 (Play 정책: 앱 안에서도 직접 삭제). 본인 확인 → 기록·계정 삭제 (/shared/account.js deleteAccount) */
  var delBox = pop.querySelector(".delbox"), delPw = delBox.querySelector("input"), delMsg = delBox.querySelector(".msg"),
    delGo = delBox.querySelector(".go"), delHow = delBox.querySelector(".how"), delDone = pop.querySelector(".done");
  function showDel(on) {
    delBox.hidden = !on; delMsg.textContent = ""; delPw.value = "";
    if (!on) return;
    withAccount(function (A) {
      var pw = A.accountNeedsPassword();
      delPw.hidden = !pw; delPw.placeholder = ACC.delPw[lang];
      delHow.textContent = pw ? "" : ACC.delGoogle[lang]; delHow.hidden = pw;
      if (pw) delPw.focus();
      place();
    });
  }
  pop.querySelector(".del").addEventListener("click", function () { showDel(delBox.hidden); });
  delBox.querySelector(".no").addEventListener("click", function () { showDel(false); });
  delGo.addEventListener("click", function () {
    delGo.disabled = true; delMsg.textContent = "";
    withAccount(function (A) {
      A.deleteAccount(delPw.value).then(function () {
        showDel(false);
        // 로그아웃 알림(paint)이 상자를 닫은 뒤에 완료 문구를 띄운다
        setTimeout(function () { delDone.hidden = false; openBox(); setTimeout(function () { delDone.hidden = true; }, 8000); }, 600);
      }, function (e) { delMsg.textContent = A.errorText(e, lang) || ""; }).then(function () { delGo.disabled = false; });
    });
  });
  // 계정 삭제 안내 페이지(/account/delete/)가 계정 상자를 삭제 확인 상태로 연다. 로그인 전이면 로그인 상자
  ND.openDelete = function () { setTimeout(function () { if (SETTINGS ? !sheet.open : pop.hidden) openBox(); if (me) showDel(true); }, 0); };
  document.addEventListener("click", function (ev) { if (!SETTINGS && !pop.hidden && ev.composedPath().indexOf(host) < 0) setOpen(false); });
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && !SETTINGS && !pop.hidden) { setOpen(false); accBtn.focus(); } });
  // 페이지가 다 뜬 뒤에 로그인 상태를 확인한다 (첫 화면 속도에 영향 없게)
  var startAcc = function () { withAccount(function (A) { A.onUser(paint); }); };
  if (document.readyState === "complete") setTimeout(startAcc, 0); else window.addEventListener("load", startAcc);

  var sel = (SETTINGS ? sroot : root).querySelector("select");
  if (sel) sel.addEventListener("change", function () { setLang(sel.value); });

  var cur = root.querySelector("[aria-current]");
  // 좁은 화면에서 현재 도구가 가로 스크롤 밖에 있으면 보이게 (페이지 세로 위치는 건드리지 않음)
  if (cur) {
    var bar = cur.parentNode;
    var over = cur.offsetLeft + cur.offsetWidth - bar.clientWidth;
    if (over > 0) bar.scrollLeft = over + 12;
  }
})();
