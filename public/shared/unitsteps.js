/* 단원 학습 단계 (단어 한 장·単語一枚·Wordcard 공통). 단어장(/shared/wordlist.js)과 퀴즈(/shared/quizsession.js)가 함께 쓴다.
   한 단원은 세 단계로 익힌다 (이 순서대로. 12월 24일 전에는 외우기 → 사지선다 → 뜻 맞추기 → 입력 네 단계였다):
     study   외우기      플래시카드로 넘기며 "알아요"면 외웠어요로 저장 (checked 저장 키, 단어장 탭의 체크와 같다)
     easy    쉬운 풀기    카드에서 본 것만, 고르기 유형을 섞어서 (뜻 → 단어, 단어 → 뜻, 한자 → 읽기)
     hard    어려운 풀기  뜻을 보고 직접 쓰기 (긴 여행 문장만 고르기)
   방식 이름 pick·meaning·type 은 따로 테스트·모아서 풀기에서 쓴다
   테스트는 단원 단어를 한 번에 다 낸다 (12월 17일부터. 그전에는 10문제씩 라운드로 냈다).
   단원의 모든 단어를 그 방식으로 맞혀야 그 단계 통과다 (12월 13일부터, 그대로). 단어마다 "마지막에 맞혔는지"를 남기므로
   한 번 풀고 못 맞힌 단어가 남으면 그 단어만 다시 풀어(S.words(mode, words, true)) 다 맞히면 통과한다.
   기록 (steps 저장 키, 동기화된다):
     단어마다 "그 방식으로 마지막에 맞혔는지"   "x:"(easy)·"t:"(hard, 예전 입력 단계와 같은 기록) + 단어 키
     (예전 기록) "p:"·"m:" + 단어 키. p 와 m 이 다 있으면 easy 도 맞힌 것으로 친다
     (예전 기록) 단원마다 "그 방식 라운드를 통과했는지"  "r:" + "t:"·"p:"·"m:" + 단원 키. 12월 13일 전에 남은 것은 그대로 통과로 친다
   테스트를 통과하면 그 단원은 완벽(済). 맞힌 단어는 "외웠어요"도 자동으로 체크한다.
   테스트 기록은 단원 학습에서 푼 것만 쌓는다(따로 푸는 테스트는 단원 진도를 바꾸지 않는다).
   오늘 복습 (간격 반복, review 저장 키 = steps 키의 unit_steps 를 review 로 바꾼 것, 동기화된다):
     "외웠어요"인 단어마다 "단계|다음 복습 날|단어 키". 맞히면 다음 간격(1·3·7·14·30·60일)으로, 틀리면 1단계로 내일 다시.
     외웠어요가 된 단어는 내일부터 나온다. 기록이 없던 예전 외운 단어는 2주에 나눠 넣는다. 외웠어요를 끄면 빠진다.
     날은 이 기기 시각의 날짜 번호(1970-01-01부터 센 날). 앱 알림(android/tango Reminder)도 같은 번호로 센다.

   const S = NDSteps.create({ lang, target, keys: { steps, checked, last }, store: { read(key) → Set, save(key, Set) }, wordKey, quizzable?(word) });
   S.record(mode, word, correct)      S.learn(word, known) → 외우기 카드의 알아요(켬)·아직이에요(끔)   S.isLearned(word)
   S.words(mode, words, left?) → 단원 테스트에 낼 단어(섞어서). left 면 그 방식으로 아직 못 맞힌 단어만
   S.summary(words) → { total, learned, passed: {easy,hard}, done: {study,easy,hard}, count, perfect, next, ratio }
   S.reviewDue(words) → 오늘 복습할 단어(오래 밀린 것부터)   S.reviewCount(words) → { due, total }   S.reviewAnswer(word, correct)
   S.reviewDays(words) → { 날 번호: 단어 수 } (앱 알림용)   NDSteps.today() → 오늘 날 번호
   S.last() → { level, lesson } | null    S.setLast(level, lesson)
   NDSteps.text(lang, target) → 단계 이름·설명 */
/* 단어 한 장 이용 단계와 플러스 (window.NDPlus). 세 단계: 웹 무료 < 앱 무료 < 플러스(웹 구매 = 앱 구독)
   - 앱(window.JDAndroid.plus 가 있으면): 구독 중이면 플러스, 아니면 "앱".
   - 사이트: 단어 한 장(/japanese/)만 "웹" 단계로 잠근다. 웹 구매(nd_plus_web, 계정에서 받아 둠)가 있으면 플러스.
     다른 단어장(単語一枚·Wordcard)은 아무것도 잠그지 않는다("none").
   - 단계별로 열리는 것은 TIERS. 플러스·none 은 모두 열림.
     NDPlus.locked(급수) 단원 학습(외우기·단원 테스트)   NDPlus.kanjiLocked(급수) 한자 쓰기   NDPlus.testLocked(급수) 따로 테스트
   - 단어 단원 학습은 토큰으로 연다 (12월 18일부터. 그전에는 급수 잠금 + 하루 새 단원 1개였다). nd_tokens(JSON)
       하루 지급: 그날 처음 쓸 때 TIERS[단계].tokens 개(웹 4·앱 6), 쓰지 않은 토큰은 TOKEN_CAP(20)개까지 모인다
       단원 하나 여는 값(급수마다 다름): TOKEN_COST 가나 1, 여행·N5·N4 2, N3·N2·N1 3 (문법 G5~G1 도 같은 급수와 같다). 연 단원은 OPEN_MS(24시간) 동안 몇 번이든
       완벽(済)한 단원은 토큰 없이 다시 볼 수 있다. 플러스·none 은 토큰 없이 모두 열림
       광고 보상: 토큰 +REWARD.units(2), 하루 REWARD_MAX(3)번 (복습 +10 광고와 같은 횟수)
       연속 학습: 단원 테스트 한 단계를 통과한 날을 센다(NDPlus.studied). STREAK.every(7)일째마다 +STREAK.gain(3)
       NDPlus.tokens()   NDPlus.unitCost(id)   NDPlus.unitOpen(id)   NDPlus.unlock(id)   NDPlus.studied()   NDPlus.streak()
       NDPlus.open(id, 열고 나서 할 일) → 토큰 창(열기·광고·플러스)   NDPlus.wallet() → 토큰 창(정보만)
     히라가나·가타카나(HIRA·KATA) 단원도 토큰으로 연다(1개). 예전의 가나 하루 몇 개(nd_kana_today)는 12월 18일부터 안 씀
     NDPlus.unitOk(id, 완벽?) → 열 수 있는지
   - 오늘 복습은 하루 TIERS[단계].review 개까지. 푼(또는 넘긴) 수를 이 기기에 날마다 센다(nd_review_free = "날|개수")
     NDPlus.reviewBatch(기본) → 이번에 풀 수 있는 수(0이면 잠김)   NDPlus.usedReview() → 한 개 셈
   - 복습 설정(플러스만, nd_review_prefs): 한 번에 풀 수(batch 10·20·30·50)와 간격(pace normal·short·long)
   - 보상형 광고(앱 무료·웹 무료 단계): 하루 REWARD_MAX(3)번까지, 한 번 보면 토큰 +2("units", 앱 Ads.java 와 같은 이름) 또는 복습 +10 (nd_bonus = "날|0|복습|본 수")
     NDPlus.canReward() → 광고 보고 더 하기를 보여 줄지   NDPlus.reward("units"|"tokens"|"review") → 토큰·오늘 덤을 더함
     앱은 tango.js(AdMob), 웹은 아래 안내 창이 /shared/webreward.js(Ad Manager)로 버튼을 붙인다(광고 단위가 비면 버튼 없음)
   - 광고: 플러스에서는 앱 광고(배너·전면·네이티브·보상형)와 웹 광고(광고 칸·자동 광고) 모두 나오지 않는다 (/shared/webads.js, tango.js)
   - 잠긴 것을 누르면 NDPlus.ask(이유) → "nd:plus" 이벤트. 앱에서는 tango.js 가 구독 창을, 사이트에서는 아래 웹 안내 창을 띄운다.
     tango.js 가 아직 안 돌았으면 NDPlus.pending 에 남겨 두었다가 띄운다 */
(function () {
  const ALL = ["N5", "N4", "N3", "N2", "N1"];
  const TIERS = {
    web: { tokens: 4, review: 10, kanji: ["N5"], test: ["N5", "N4"] },
    app: { tokens: 6, review: 20, kanji: ["N5", "N4"], test: ALL },
  };
  // 토큰: 급수마다 단원 하나 여는 값, 연 단원이 열려 있는 시간, 모이는 최대 수, 연속 학습 보상
  // (12월 18일 채민 님 안: 하루 웹·앱 5개, 가나·N5·N4 2개, N3·N2·N1 3개 → 채민 님이 "적정 수준으로" 맡김: 웹 4·앱 6, 가나 1, 최대 20)
  const TOKEN_COST = { HIRA: 1, KATA: 1, TRIP: 2, G5: 2, G4: 2, G3: 3, G2: 3, G1: 3, N5: 2, N4: 2, N3: 3, N2: 3, N1: 3 };
  const OPEN_MS = 24 * 3600 * 1000, TOKEN_CAP = 20, STREAK = { every: 7, gain: 3 };
  // 히라가나·가타카나 단원(/japanese/kana.js)도 토큰으로 연다
  const KANA = ["HIRA", "KATA"];
  // 급수가 아닌 묶음의 이름 (여행 일본어 단원은 /japanese/travel.js, 문법 단원은 /japanese/grammar.js)
  const UNIT_NAME = { HIRA: "히라가나", KATA: "가타카나", TRIP: "여행 일본어", G5: "N5 문법", G4: "N4 문법", G3: "N3 문법", G2: "N2 문법", G1: "N1 문법" };
  const isKana = (id) => KANA.includes(String(id).split(":")[0]);
  const COUNT_KEY = "nd_review_free", PREFS_KEY = "nd_review_prefs", WEB_KEY = "nd_plus_web", BONUS_KEY = "nd_bonus", TOKEN_KEY = "nd_tokens";
  const PACES = { normal: [1, 3, 7, 14, 30, 60], short: [1, 2, 4, 7, 14, 30], long: [2, 5, 10, 21, 45, 90] };
  const BATCHES = [10, 20, 30, 50];
  const day = () => { const t = Date.now(); return Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000); };
  const app = () => !!(window.JDAndroid && typeof window.JDAndroid.plus === "function");
  const site = () => !app() && /^\/japanese(\/|$)/.test(location.pathname);
  // 웹 구매(또는 계정에 기록된 플러스): /shared/plusweb.js 가 계정의 entitlements/{uid}.plusUntil 을 받아 끝나는 시각(ms)을 적어 둔다
  const webPaid = () => { try { return Number(localStorage.getItem(WEB_KEY) || 0) > Date.now(); } catch (e) { return false; } };
  function tier() {
    if (app()) { try { return window.JDAndroid.plus() || webPaid() ? "plus" : "app"; } catch (e) { return "app"; } }
    if (site()) return webPaid() ? "plus" : "web";
    return "none";
  }
  const rule = () => TIERS[tier()];
  const on = () => tier() === "plus";
  const free = () => !!rule();
  const shut = (part) => (level) => { const r = rule(); return !!r && level !== "TRIP" && !/^G[1-5]$/.test(level) && !r[part].includes(level); };   // 여행 일본어와 문법(G5~G1)은 잠그지 않는다
  function used() {
    try { const m = /^(\d+)\|(\d+)$/.exec(localStorage.getItem(COUNT_KEY) || ""); return m && Number(m[1]) === day() ? Number(m[2]) : 0; } catch (e) { return 0; }
  }
  // 보상형 광고로 받은 오늘 덤: "날짜|(예전 새 단원, 이제 0)|복습|광고 본 수" (앱·웹 무료 단계, 하루 광고 3번까지). 토큰 광고는 토큰 지갑에 바로 더한다
  const REWARD_MAX = 3, REWARD = { units: 2, tokens: 2, review: 10 };
  function bonus() {
    try { const m = /^(\d+)\|(\d+)\|(\d+)\|(\d+)$/.exec(localStorage.getItem(BONUS_KEY) || ""); if (m && Number(m[1]) === day()) return { units: +m[2], review: +m[3], seen: +m[4] }; } catch (e) {}
    return { units: 0, review: 0, seen: 0 };
  }
  const limit = () => (rule() ? rule().review + bonus().review : Infinity);
  // 토큰 지갑. 로그인하지 않았으면 이 기기 것(nd_tokens), 로그인하면 계정 것(nd_tokens:{uid}, nd_token_uid 가 지금 계정)을 쓴다.
  //   계정 잔액의 원본은 서버에 있고(worker/index.js /api/tokens/sync), 여기에는 받은 값에 아직 못 보낸 일(q)을 얹은 것을 둔다 → 오프라인에서도 쓴다
  //   {g: 마지막 지급 날, gn: 그날 받은 수, b: 토큰 수, sd: 마지막 학습 날, s: 연속 날 수, f: 첫 카드로 토큰 없이 연 적 있음(1), r: 마지막 질문에 쓴 수,
  //    ad·an: 광고 본 날·횟수, open: {단원 id: 열림 끝 시각 ms}}
  //   계정 지갑에만: dev(이 기기 번호), n(마지막 일 번호), q([{i: 번호, k: 종류, …}]), v(서버 판 번호), got(예전 방식으로 받은 선물 id). 기기 지갑에만: l(계정에 합친 적 있음)
  const changed = () => { try { window.dispatchEvent(new CustomEvent("nd:plus-changed")); } catch (e) {} };
  // <토큰 규칙> worker/index.js 와 shared/unitsteps.js 에 글자까지 같은 것이 있다(tools/check/tokens.mjs 가 비교). 함께 고친다
  const tokenEarn = (w, n) => { w.b = Math.max(w.b, Math.min(20, w.b + n)); };   // 모이는 최대 20개. 넘게 갖고 있어도 깎지 않는다
  function tokenApply(w, o) {
    if (o.k === "day") {   // 하루 지급: 계정에 하루 한 번. 같은 날 앱(6개)에서도 쓰면 웹(4개)과의 차이만
      const had = o.d === w.g ? w.gn : 0;
      if (o.d < w.g || o.n <= had) return;
      tokenEarn(w, o.n - had); w.g = o.d; w.gn = o.n;
    } else if (o.k === "open") {   // t: 열림이 끝나는 때. 다른 기기에서 이미 열어 둔 단원이면 또 받지 않는다
      if (w.open[o.u] > o.t - 86400000) return;
      w.b = Math.max(0, w.b - o.c); w.open[o.u] = o.t;
    } else if (o.k === "first") { w.f = 1; w.open[o.u] = Math.max(o.t, w.open[o.u] || 0); }
    else if (o.k === "ask") { w.r = Math.min(w.b, o.n); w.b -= w.r; }
    else if (o.k === "back") { w.b += w.r; w.r = 0; }   // 마지막 질문에 쓴 것만 돌려준다
    else if (o.k === "study") {
      if (o.d <= w.sd) return;
      w.s = w.sd === o.d - 1 ? w.s + 1 : 1; w.sd = o.d;
      if (w.s % 7 === 0) tokenEarn(w, 3);
    } else if (o.k === "ad") {   // 광고 보상: 하루 3번
      if (o.d < w.ad || (o.d === w.ad && w.an >= 3)) return;
      w.an = o.d === w.ad ? w.an + 1 : 1; w.ad = o.d; tokenEarn(w, 2);
    } else if (o.k === "join") {   // 로그인 전에 이 기기에 모은 것을 계정에 합친다. 토큰은 계정과 기기 중 큰 쪽(2026-12-24 채민). x 는 예전 기기가 보내도 보지 않는다
      w.b = Math.max(w.b, o.n);
      for (const u in o.o) w.open[u] = Math.max(o.o[u], w.open[u] || 0);
      if (o.sd > w.sd || (o.sd === w.sd && o.s > w.s)) { w.sd = o.sd; w.s = o.s; }
      if (o.f) w.f = 1;
    }
  }
  // </토큰 규칙>
  const UID_KEY = "nd_token_uid";
  const uidNow = () => { try { return localStorage.getItem(UID_KEY) || ""; } catch (e) { return ""; } };
  const keyOf = (uid) => (uid ? `${TOKEN_KEY}:${uid}` : TOKEN_KEY);
  const readKey = (k) => { try { const w = JSON.parse(localStorage.getItem(k) || "null"); return w && typeof w === "object" ? w : null; } catch (e) { return null; } };
  const saveWallet = (w, uid = uidNow()) => { try { localStorage.setItem(keyOf(uid), JSON.stringify(w)); return true; } catch (e) { return false; } };
  function shape(w) {
    w = w || {};
    const o = { b: Math.max(0, +w.b || 0), open: w.open && typeof w.open === "object" ? { ...w.open } : {} };
    for (const k of ["g", "gn", "sd", "s", "f", "r", "ad", "an"]) o[k] = +w[k] || 0;
    if (o.g && w.gn === undefined) o.gn = 99;   // 예전 지갑: 그날 몫은 다 받은 것으로
    if (w.dev) Object.assign(o, { dev: w.dev, n: +w.n || 0, q: Array.isArray(w.q) ? w.q : [], v: +w.v || 0, got: Array.isArray(w.got) ? w.got : [] });
    if (w.l) o.l = 1;
    if (w.gf) o.gf = w.gf;
    return o;
  }
  function act(w, op) { tokenApply(w, op); if (w.dev) w.q.push({ i: ++w.n, ...op }); }
  function wallet() {
    const w = shape(readKey(keyOf(uidNow()))), r = rule(), d = day(), now = Date.now();
    let dirty = false;
    Object.keys(w.open).forEach((k) => { if (!(Number(w.open[k]) > now)) { delete w.open[k]; dirty = true; } });
    if (r && (d > w.g || (d === w.g && w.gn < r.tokens))) { act(w, { k: "day", d, n: r.tokens }); dirty = true; }
    if (dirty) saveWallet(w);
    return w;
  }
  const levelOf = (id) => String(id).split(":")[0];
  const unitCost = (id) => TOKEN_COST[levelOf(id)] || 1;
  const unitOpen = (id) => !rule() || Number(wallet().open[id]) > Date.now();
  const streakNow = () => { const w = wallet(), d = day(); return w.sd === d || w.sd === d - 1 ? w.s : 0; };
  function prefs() {
    const d = { batch: 20, pace: "normal" };
    if (!on()) return d;
    try {
      const p = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
      return { batch: BATCHES.includes(p.batch) ? p.batch : d.batch, pace: PACES[p.pace] ? p.pace : d.pace };
    } catch (e) { return d; }
  }
  window.NDPlus = {
    ALL, TIERS, PACES, BATCHES, app, site, tier, on, free, prefs,
    get FREE_REVIEW() { return limit(); },
    setPrefs(p) { try { localStorage.setItem(PREFS_KEY, JSON.stringify(Object.assign(prefs(), p || {}))); } catch (e) {} },
    // 급수 잠금은 없다(토큰으로 단원마다 연다). 예전 호출을 위해 남겨 둠
    locked: () => false,
    TOKEN_COST, OPEN_MS, TOKEN_CAP, STREAK,
    tokens: () => (rule() ? wallet().b : Infinity),
    unitCost, unitOpen,
    openUntil: (id) => Number(wallet().open[id]) || 0,
    // 토큰으로 단원을 연다. 모자라면 false
    unlock(id) {
      if (!rule()) return true;
      const w = wallet(), c = unitCost(id);
      if (Number(w.open[id]) > Date.now()) return true;
      if (w.b < c) return false;
      act(w, { k: "open", u: id, c, t: Date.now() + OPEN_MS }); saveWallet(w); changed();
      return true;
    },
    // 처음 온 사람의 "첫 단원"(quizsession.js paintPath): 처음 한 번만 그 단원을 토큰 없이 24시간 연다. 이미 썼으면 false (그다음부터는 토큰 창)
    openFirst(id) {
      if (!rule()) return true;
      const w = wallet();
      if (w.f) return false;
      act(w, { k: "first", u: id, t: Date.now() + OPEN_MS }); saveWallet(w); changed();
      return true;
    },
    // AI 질문 (/shared/ask.js): 무료 단계는 한 번에 ASK_COST 개. 답을 못 받았거나 일본어 질문이 아니면 refund 로 돌려준다
    ASK_COST: 1,
    spend(n) {
      if (!rule()) return true;
      const w = wallet(); if (w.b < n) return false;
      act(w, { k: "ask", n }); saveWallet(w); changed(); return true;
    },
    refund() { if (!rule()) return; const w = wallet(); act(w, { k: "back" }); saveWallet(w); changed(); },
    // 계정 연동 (/shared/tokensync.js)
    // 로그인: 계정 지갑으로 바꾼다. 이 기기에 로그인 전에 모은 토큰은 계정과 견줘 큰 쪽을 남기고 기기 지갑은 비운다(오늘 받은 몫은 계정이 따로 받으니 빼고. 한도를 넘게 갖고 있으면 계정이 더 주지 않으니 그대로)
    tokenLogin(uid) {
      if (uidNow() === uid && readKey(keyOf(uid))) return true;
      try { localStorage.removeItem(UID_KEY); } catch (e) { return false; }
      const g = wallet(), d = day(), old = readKey(keyOf(uid)), w = shape(old);
      if (!w.dev) Object.assign(w, { dev: [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join(""), n: 0, q: [], v: 0, got: Object.keys(g.gf || {}) });
      const n = Math.max(0, g.b - (g.g === d && g.b <= TOKEN_CAP ? Math.min(g.gn, (rule() || TIERS.web).tokens) : 0));
      if (!g.l || n || Object.keys(g.open).length || g.sd) act(w, { k: "join", x: g.l ? 0 : 1, n, o: g.open, sd: g.sd, s: g.s, f: g.f });
      if (!saveWallet(w, uid)) return false;
      try { localStorage.setItem(UID_KEY, uid); } catch (e) { return false; }
      if (uidNow() !== uid) return false;
      saveWallet({ ...shape(null), g: d, gn: 99, f: g.f, l: 1 }, "");
      changed();
      return true;
    },
    tokenLogout() { if (!uidNow()) return; try { localStorage.removeItem(UID_KEY); } catch (e) {} changed(); },
    // 서버로 보낼 것: 이 기기 번호와 아직 못 보낸 일
    tokenOut() { const w = wallet(); return { device: w.dev, b: w.b, ops: w.q.slice(0, 100), got: w.got }; },
    // 서버가 준 계정 지갑을 받아, 그 사이에 이 기기에서 한 일을 다시 얹는다. 늦게 온 예전 답은 버린다
    tokenIn(uid, j) {
      if (uidNow() !== uid || !j || !j.w || !Number.isInteger(j.w.v)) return false;
      const old = wallet(); if (j.w.v < old.v) return false;
      const w = Object.assign(shape(j.w), { dev: old.dev, n: Math.max(old.n, j.ack), v: j.w.v, got: [], q: old.q.filter((o) => o.i > j.ack) });
      w.q.forEach((o) => tokenApply(w, o)); saveWallet(w);
      if (w.b !== old.b || JSON.stringify(w.open) !== JSON.stringify(old.open)) changed();
      return true;
    },
    // 단원 테스트 한 단계를 통과했을 때 (quizsession.js). 그날 처음이면 연속 날을 세고 보상 토큰을 준다
    studied() {
      if (!rule()) return null;
      const w = wallet(), d = day();
      if (w.sd === d) return { streak: w.s, gained: 0 };
      act(w, { k: "study", d }); saveWallet(w); changed();
      const gained = w.s % STREAK.every === 0 ? STREAK.gain : 0;
      return { streak: w.s, gained };
    },
    streak: streakNow,
    isKana,
    kanjiLocked: shut("kanji"),
    testLocked: shut("test"),
    // done: 그 단원을 완벽(済)하게 했으면 토큰 없이 연다. 가나 단원도 토큰으로 (12월 18일부터, 그전에는 하루 몇 개)
    unitOk: (id, done) => (!rule() || !!done || unitOpen(id)),
    useUnit() {},   // 예전 호출(가나 하루 몇 개 세기)을 위해 남겨 둠
    unitsLeft: () => Infinity,
    // 보상형 광고 (앱·웹 무료 단계): canReward() 면 앱은 tango.js, 웹은 webreward.js 가 "광고 보고 더 하기"를 보여 주고, 다 보면 reward(kind) 로 오늘 덤을 준다
    REWARD, REWARD_MAX,
    canReward: () => (tier() === "app" || tier() === "web") && bonus().seen < REWARD_MAX,
    rewardSeen: () => bonus().seen,
    reward(kind) {
      if (!(tier() === "app" || tier() === "web") || !REWARD[kind]) return false;
      const b = bonus(); if (b.seen >= REWARD_MAX) return false;
      if (kind === "review") b.review += REWARD.review;
      else { const w = wallet(); act(w, { k: "ad", d: day() }); saveWallet(w); }
      b.seen += 1;
      try { localStorage.setItem(BONUS_KEY, `${day()}|0|${b.review}|${b.seen}`); } catch (e) {}
      changed();
      return true;
    },
    reviewLeft: () => (free() ? Math.max(0, limit() - used()) : Infinity),
    reviewBatch(base) { const n = on() ? prefs().batch : base; return free() ? Math.min(n, Math.max(0, limit() - used())) : n; },
    usedReview() { if (!free()) return; try { localStorage.setItem(COUNT_KEY, `${day()}|${used() + 1}`); } catch (e) {} },
    intervals: (base) => (on() ? PACES[prefs().pace] : base),
    pending: "",
    ask(reason) {
      window.NDPlus.pending = reason || "plus";
      try { window.dispatchEvent(new CustomEvent("nd:plus", { detail: { reason: reason || "plus" } })); } catch (e) {}
    }
  };

  // 사이트(웹 무료 단계)의 안내 창: 무엇이 잠겼는지, 세 단계 비교, 앱 받기·웹 구매. 앱에서는 tango.js 가 띄운다
  const PLAY = "https://play.google.com/store/apps/details?id=com.nihongodic.tango";
  const APP_OUT = false;   // 앱이 Play 스토어에 나오면 true. 메인 index.html 의 "앱 곧 출시"와 japanese/index.html 의 #app-soon 도 함께 바꾼다
  const span = (list) => (list.length === ALL.length ? "전부" : list.length === 1 ? list[0] : `${list[0]}~${list[list.length - 1]}`);
  const WHY = {
    level: () => `단원은 토큰으로 열어요. 웹에서는 매일 토큰 ${TIERS.web.tokens}개를 받아요.`,
    daily: () => `단원은 토큰으로 열어요. 웹에서는 매일 토큰 ${TIERS.web.tokens}개를 받아요.`,
    kana: () => `가나 단원도 토큰으로 열어요. 웹에서는 매일 토큰 ${TIERS.web.tokens}개를 받아요.`,
    review: () => `웹에서는 오늘 복습을 하루 ${TIERS.web.review}개까지 할 수 있어요.`,
    kanji: "이 급수의 한자 쓰기는 웹 무료 단계에서는 잠겨 있어요.",
    test: "이 급수의 따로 테스트는 웹 무료 단계에서는 잠겨 있어요.",
  };
  // 세 단계 비교표. 잠긴 곳의 안내 창과 플러스 화면(/japanese/plus/)이 함께 쓴다. 아직 못 쓰는 단계에는 이름 아래에 상태를 적는다
  function compareTable() {
    const w = TIERS.web, a = TIERS.app, pay = window.NDPay, open = !!(pay && pay.ready());
    const rows = [
      ["단원 학습", "토큰으로", "토큰으로", "토큰 없이 전부"],
      ["하루 토큰", `${w.tokens}개`, `${a.tokens}개`, "필요 없음"],
      ["오늘 복습", `하루 ${w.review}개`, `하루 ${a.review}개`, "제한 없음"],
      ["한자 쓰기", span(w.kanji), span(a.kanji), "전부"],
      ["따로 테스트", span(w.test), span(a.test), "전부"],
      ["단어장·레벨 테스트", "전부", "전부", "전부"],
      ["광고", "있음", "있음", "없음"],
      ["웹·앱 같이 쓰기", "—", "—", "로그인하면 둘 다"],
      ["학습 통계·내보내기", "—", "—", "있음"],
    ].map((r) => `<tr><th scope="row">${r[0]}</th>${r.slice(1).map((t) => `<td>${t}</td>`).join("")}</tr>`).join("");
    const head = (name, state) => `<th scope="col">${name}${state ? `<small>${state}</small>` : ""}</th>`;
    return `<table class="nd-compare"><thead><tr><td></td>${head("웹 (무료)")}${head("앱 (무료)", APP_OUT ? "" : "곧 출시")}${head("플러스", open ? "" : "준비 중")}</tr></thead><tbody>${rows}</tbody></table>`;
  }
  window.NDPlus.compareTable = compareTable;
  function webSheet(reason) {
    if (document.getElementById("nd-tier-sheet")) return;
    if (!document.getElementById("nd-tier-style")) {
      const st = document.createElement("style"); st.id = "nd-tier-style";
      st.textContent = `#nd-tier-sheet{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center}
#nd-tier-sheet .s{background:var(--card,#fff);color:var(--ink,#222);width:100%;max-width:440px;border-radius:16px 16px 0 0;padding:20px 18px 22px;box-shadow:0 -4px 24px rgba(0,0,0,.2);max-height:90vh;overflow:auto}
@media(min-width:600px){#nd-tier-sheet{align-items:center}#nd-tier-sheet .s{border-radius:16px}}
#nd-tier-sheet h2{margin:0 0 6px;font-size:19px}#nd-tier-sheet p{margin:0 0 12px;line-height:1.5}
#nd-tier-sheet table{width:100%;border-collapse:collapse;font-size:13px;margin:4px 0 14px}
#nd-tier-sheet th,#nd-tier-sheet td{border-bottom:1px solid var(--line,#ddd);padding:6px 4px;text-align:center}
#nd-tier-sheet th:first-child,#nd-tier-sheet td:first-child{text-align:left;color:var(--muted,#666);font-weight:400}
#nd-tier-sheet th small{display:block;font-size:11px;font-weight:700;color:var(--muted,#666)}
#nd-tier-sheet .b{display:block;width:100%;margin:8px 0 0;padding:12px;border-radius:10px;border:1px solid var(--line,#ccc);background:var(--card,#fff);color:inherit;font-size:15px;text-align:center;text-decoration:none;box-sizing:border-box}
#nd-tier-sheet .b.p{background:var(--lime,#d8f06a);border-color:var(--on-accent,#222);font-weight:600}
#nd-tier-sheet .b[disabled]{opacity:.55}`;
      document.head.append(st);
    }
    const box = document.createElement("div"); box.id = "nd-tier-sheet";
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "nd-tier-h");
    const pay = window.NDPay;   // /shared/payconfig.js (open 을 true 로 바꾸면 가입 버튼이 열린다)
    const why = typeof WHY[reason] === "function" ? WHY[reason]() : WHY[reason] || (pay && pay.ready() ? "플러스로 더 많은 기능을 쓸 수 있어요." : "플러스는 준비 중이에요. 열리면 이런 점이 달라져요.");
    box.innerHTML = `<div class="s"><h2 id="nd-tier-h">더 공부하려면</h2><p>${why}</p>
<div data-reward></div>
<div data-join></div>
${compareTable()}
${APP_OUT ? `<a class="b p" href="${PLAY}" target="_blank" rel="noopener">앱 받기 (무료)</a>` : `<button class="b" type="button" disabled>안드로이드 앱 (곧 출시)</button>`}
${pay && pay.ready() ? `<a class="b" href="/japanese/plus/">웹 멤버십 ${pay.plans.monthly.price}/월부터 (앱에서도 사용)</a>` : `<a class="b" href="/japanese/plus/">플러스 자세히 보기 (준비 중)</a>`}
<button type="button" class="b" data-close>닫기</button></div>`;
    const close = () => { box.remove(); window.NDPlus.pending = ""; };
    box.addEventListener("click", (e) => { if (e.target === box || e.target.hasAttribute("data-close")) close(); });
    document.addEventListener("keydown", function esc(e) { if (e.key === "Escape") { close(); document.removeEventListener("keydown", esc); } });
    document.body.append(box);
    if (window.NDJoin) window.NDJoin.slot(box.querySelector("[data-join]"), "token_lock", box, { close });   // 로그인 전이면 가입 안내 (/shared/join.js)
    // 웹 보상형 광고 버튼 (/shared/webreward.js): 하루 새 단원·오늘 복습 한도일 때만, 광고 단위가 있을 때만
    const rk = reason === "daily" ? "units" : reason === "review" ? "review" : "";
    const slotEl = box.querySelector("[data-reward]");
    if (!(rk && window.NDWebReward && window.NDWebReward.button(slotEl, rk, close))) slotEl.remove();
    box.querySelector("[data-close]").focus();
  }
  window.addEventListener("nd:plus", (e) => { if (tier() === "web") webSheet(e.detail && e.detail.reason); });

  /* 토큰 창 (웹 무료·앱 무료 공통). id 를 주면 그 단원을 토큰으로 열지 묻고, 열면 then() 으로 이어서 간다.
     id 가 없으면 토큰 수·받는 법만. 광고 버튼은 웹 /shared/webreward.js, 앱 tango.js(window.NDAppReward) */
  function tokenSheet(id, then) {
    if (!rule() || document.getElementById("nd-token-sheet")) return;
    if (!document.getElementById("nd-token-style")) {
      const st = document.createElement("style"); st.id = "nd-token-style";
      st.textContent = `#nd-token-sheet{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center}
#nd-token-sheet .s{background:var(--card,#fff);color:var(--ink,#222);width:100%;max-width:420px;border-radius:16px 16px 0 0;padding:20px 18px 22px;box-shadow:0 -4px 24px rgba(0,0,0,.2);max-height:90vh;overflow:auto}
@media(min-width:600px){#nd-token-sheet{align-items:center}#nd-token-sheet .s{border-radius:16px}}
#nd-token-sheet h2{margin:0 0 6px;font-size:19px}#nd-token-sheet p{margin:0 0 12px;line-height:1.5}
#nd-token-sheet .bal{font-size:28px;font-weight:700;margin:2px 0 10px}#nd-token-sheet .bal small{font-size:14px;font-weight:400;color:var(--muted,#666);margin-left:6px}
#nd-token-sheet ul{margin:0 0 12px;padding-left:18px;line-height:1.6;font-size:14px;color:var(--muted,#555)}
#nd-token-sheet .b{display:block;width:100%;margin:8px 0 0;padding:12px;border-radius:10px;border:1px solid var(--line,#ccc);background:var(--card,#fff);color:inherit;font:inherit;font-size:15px;text-align:center;text-decoration:none;box-sizing:border-box;cursor:pointer}
#nd-token-sheet .b.p{background:var(--lime,#d8f06a);border-color:var(--on-accent,#222);font-weight:600}
#nd-token-sheet .b[disabled]{opacity:.55;cursor:default}`;
      document.head.append(st);
    }
    const w = wallet(), r = rule(), c = id ? unitCost(id) : 0, enough = w.b >= c, st = streakNow();
    const [lvId, no] = id ? String(id).split(":") : ["", ""], lv = UNIT_NAME[lvId] || lvId;
    const box = document.createElement("div"); box.id = "nd-token-sheet";
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "nd-token-h");
    const costs = `가나 ${TOKEN_COST.HIRA}개 · 여행·N5·N4 ${TOKEN_COST.N5}개 · N3·N2·N1 ${TOKEN_COST.N3}개 (문법도 같아요)`;
    const lead = !id ? "단원은 토큰으로 24시간 동안 열어요. 완벽하게 익힌 단원은 토큰 없이 다시 볼 수 있어요."
      : enough ? `${lv} ${no}단원을 토큰 ${c}개로 24시간 동안 열까요? 열어 둔 동안은 몇 번이든 공부할 수 있어요.`
      : `${lv} ${no}단원을 열려면 토큰 ${c}개가 필요해요. ${c - w.b}개가 모자라요.`;
    box.innerHTML = `<div class="s"><h2 id="nd-token-h">${id ? "토큰으로 단원 열기" : "내 토큰"}</h2>
<div class="bal">🪙 ${w.b}<small>개 있어요${st >= 2 ? ` · 연속 ${st}일째` : ""}</small></div><p>${lead}</p>
${id && enough ? `<button type="button" class="b p" data-open>토큰 ${c}개로 열기</button>` : ""}
<div data-reward></div><div data-join></div>
<ul><li>매일 처음 들어오면 토큰 ${r.tokens}개 (최대 ${TOKEN_CAP}개까지 모여요)</li><li>광고를 보면 토큰 ${REWARD.tokens}개 (하루 ${REWARD_MAX}번)</li>
<li>날마다 이어서 단원 테스트를 통과하면 ${STREAK.every}일째마다 ${STREAK.gain}개</li><li>단원 하나 여는 값: ${costs}</li><li>${uidNow() ? "토큰은 계정에 저장돼서 로그인한 모든 기기에서 같아요" : "로그인하면 토큰이 계정에 저장돼서 어느 기기에서나 같아요"}</li></ul>
<button type="button" class="b" data-plus>플러스는 토큰 없이 모든 단원</button>
<button type="button" class="b" data-close>닫기</button></div>`;
    const close = () => box.remove();
    box.addEventListener("click", (e) => {
      if (e.target === box || e.target.hasAttribute("data-close")) close();
      else if (e.target.hasAttribute("data-plus")) { close(); window.NDPlus.ask("plus"); }
      else if (e.target.hasAttribute("data-open")) { const ok = window.NDPlus.unlock(id); close(); if (ok && then) then(); }
    });
    document.addEventListener("keydown", function esc(e) { if (e.key === "Escape") { close(); document.removeEventListener("keydown", esc); } });
    document.body.append(box);
    if (id && !enough && window.NDJoin) window.NDJoin.slot(box.querySelector("[data-join]"), "token_lock", box, { close, tokens: true });
    // 광고 보고 토큰 받기: 웹은 webreward.js(Ad Manager), 앱은 tango.js(AdMob). 광고를 못 쓰면 칸을 뺀다
    const slotEl = box.querySelector("[data-reward]");
    const ads = app() ? window.NDAppReward : window.NDWebReward;
    if (!(ads && ads.button(slotEl, "units", close))) slotEl.remove();
    (box.querySelector("[data-open]") || box.querySelector("[data-close]")).focus();
  }
  window.NDPlus.open = (id, then) => tokenSheet(id, then);
  window.NDPlus.wallet = () => tokenSheet("", null);
})();
(function () {
  // 12/24 채민 "문제는 유형을 섞어서 내고 암기 수준만 … 전체 단원을 그렇게": 카드에서 본 것만 묻는다.
  // 같은 날 채민 "난이도별로 풀이 단계를 2개로 나눠": 외우기 → 쉬운 풀기(easy, 고르기) → 어려운 풀기(hard, 직접 쓰기). 어떤 유형을 내는지는 quizsession.js 의 cfg.mixModes
  const MODES = ["easy", "hard"], OLD = { easy: ["pick", "meaning"], hard: ["type"] };
  const STEPS = ["study", ...MODES];
  // p·m 은 예전 사지선다·뜻 맞추기 단계의 기록. 둘 다 맞힌 단어는 easy 도 맞힌 것으로 본다. hard 는 예전 입력 단계의 기록(t)을 이어 쓴다
  const PREFIX = { type: "t:", pick: "p:", meaning: "m:", easy: "x:", hard: "t:" };
  const INTERVALS = [1, 3, 7, 14, 30, 60];   // 오늘 복습 간격(일). 단계 0부터 (앱 플러스의 복습 설정이면 NDPlus.intervals 가 바꾼다)
  const gap = (stage) => window.NDPlus.intervals(INTERVALS)[stage];
  const SPREAD = 14;                         // 예전에 외운 단어를 처음 복습에 넣을 때 나누는 날 수
  const today = () => { const t = Date.now(); return Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000); };

  const TEXT = {
    ko: {
      ja: { study: "외우기", type: "일본어 입력", pick: "사지선다", meaning: "뜻 맞추기", easy: "쉬운 풀기", easyDesc: "카드에서 본 단어를 보기에서 고르기", hard: "어려운 풀기", hardDesc: "뜻을 보고 직접 쓰기",
        studyDesc: "카드를 넘기며 알아요·아직이에요로 나누기", typeDesc: "뜻을 보고 일본어로 쓰기", pickDesc: "뜻을 보고 일본어 고르기", meaningDesc: "일본어를 보고 뜻 고르기" }
    },
    ja: {
      ko: { study: "覚える", type: "韓国語入力", pick: "四択", meaning: "意味当て", easy: "やさしい問題", easyDesc: "カードで見た単語を選択肢から選ぶ", hard: "難しい問題", hardDesc: "意味を見て自分で書く",
        studyDesc: "カードをめくって覚えた・まだに分ける", typeDesc: "日本語を見てハングルで書く", pickDesc: "日本語を見て韓国語を選ぶ", meaningDesc: "韓国語を見て意味を選ぶ" }
    },
    en: {
      ja: { study: "Study", type: "Type Japanese", pick: "Multiple choice", meaning: "Match the meaning", easy: "Easy quiz", easyDesc: "Pick the words you saw on the cards", hard: "Hard quiz", hardDesc: "See the meaning, type the word",
        studyDesc: "Flip through cards: know it or still learning", typeDesc: "See the meaning, type the Japanese", pickDesc: "See the meaning, pick the Japanese", meaningDesc: "See the Japanese, pick the meaning" },
      ko: { study: "Study", type: "Type Korean", pick: "Multiple choice", meaning: "Match the meaning", easy: "Easy quiz", easyDesc: "Pick the words you saw on the cards", hard: "Hard quiz", hardDesc: "See the meaning, type the word",
        studyDesc: "Flip through cards: know it or still learning", typeDesc: "See the meaning, type the Korean", pickDesc: "See the meaning, pick the Korean", meaningDesc: "See the Korean, pick the meaning" }
    }
  };
  const text = (lang, target) => (TEXT[lang] && (TEXT[lang][target] || Object.values(TEXT[lang])[0])) || TEXT.en.ja;

  function shuffle(list) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  // 단원 키: 그 단원 퀴즈 단어 키를 정렬해 만든 짧은 해시 (단어장·퀴즈가 같은 단원이면 같은 키)
  function hash(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

  function create(cfg) {
    const quizzable = cfg.quizzable || (() => true);
    // 같은 작업(한 번 그리기) 안에서는 저장된 목록을 한 번만 읽는다. 학습 진도 탭은 단원 473개마다 summary 를 불러
    // 매번 큰 목록을 JSON 으로 다시 읽으면 기록이 쌓일수록 느려졌다 (2만 4천 개에서 2.8초). 다음 작업에서는 다시 읽는다
    const memo = new Map();let memoClear = false;
    const store = {
      read(key) {
        if (!memo.has(key)) {
          memo.set(key, cfg.store.read(key));
          if (!memoClear) { memoClear = true; Promise.resolve().then(() => { memo.clear(); memoClear = false; }); }
        }
        return memo.get(key);
      },
      save(key, set) { memo.delete(key); cfg.store.save(key, set); },
    };
    const read = (k) => store.read(cfg.keys[k]);
    const unitKey = (quiz) => hash(quiz.map(cfg.wordKey).sort().join("\n"));
    const roundMark = (mode, quiz) => "r:" + PREFIX[mode] + unitKey(quiz);
    const passedWord = (s, mode, key) => s.has(PREFIX[mode] + key) || (OLD[mode] || [mode]).every((m) => s.has(PREFIX[m] + key));
    function record(mode, word, correct) {
      if (!PREFIX[mode] || !quizzable(word)) return;
      const key = cfg.wordKey(word), s = read("steps"), item = PREFIX[mode] + key;
      if (correct ? s.has(item) : !passedWord(s, mode, key)) return;
      if (correct) s.add(item); else { s.delete(item); (OLD[mode] || []).forEach((m) => s.delete(PREFIX[m] + key)); }
      store.save(cfg.keys.steps, s);
      // 단원 테스트에서 맞힌 단어는 단어장의 "외웠어요"도 켠다 (끄는 것은 사람이 직접)
      if (correct && MODES.every((m) => passedWord(s, m, key))) {
        const c = read("checked");
        if (!c.has(key)) { c.add(key); store.save(cfg.keys.checked, c); schedule(key); }
      }
    }
    // 외우기 카드: 알아요 → 외웠어요 켬, 아직이에요 → 끔.  isLearned(word): 외웠어요인지
    const isLearned = (word) => read("checked").has(cfg.wordKey(word));
    function learn(word, known) {
      const key = cfg.wordKey(word), c = read("checked");
      if (known === c.has(key)) return;
      if (known) c.add(key); else c.delete(key);
      store.save(cfg.keys.checked, c);
      if (known) schedule(key); else unschedule(key);
    }
    /* ---------- 오늘 복습 ---------- */
    const reviewKey = cfg.keys.review || String(cfg.keys.steps).replace(/unit_steps$/, "review");
    // 저장 칸 → Map(단어 키 → { stage, due }). 기기 사이 합치다 같은 단어가 둘이면 다음 복습 날이 늦은 쪽
    function readReview() {
      const map = new Map();
      store.read(reviewKey).forEach((item) => {
        const m = /^(\d)\|(\d{1,6})\|(.+)$/.exec(item);
        if (!m) return;
        const v = { stage: Math.min(Number(m[1]), INTERVALS.length - 1), due: Number(m[2]) }, prev = map.get(m[3]);
        if (!prev || v.due > prev.due) map.set(m[3], v);
      });
      return map;
    }
    function saveReview(map) { store.save(reviewKey, new Set([...map].map(([k, v]) => `${v.stage}|${v.due}|${k}`))); }
    function schedule(key) { const map = readReview(); if (map.has(key)) return; map.set(key, { stage: 0, due: today() + gap(0) }); saveReview(map); }
    function unschedule(key) { const map = readReview(); if (map.delete(key)) saveReview(map); }
    // 외웠어요인 단어와 복습 기록을 맞춘다: 기록 없는 외운 단어는 2주에 나눠 넣고, 외웠어요가 꺼진 단어는 뺀다
    function reviewMap(words) {
      const map = readReview(), c = read("checked"), now = today();
      let changed = false;
      words.filter(quizzable).forEach((w) => {
        const key = cfg.wordKey(w);
        if (c.has(key) && !map.has(key)) { map.set(key, { stage: 0, due: now + 1 + (parseInt(hash(key), 36) % SPREAD) }); changed = true; }
      });
      map.forEach((v, key) => { if (!c.has(key)) { map.delete(key); changed = true; } });
      if (changed) saveReview(map);
      return map;
    }
    function reviewDue(words) {
      const map = reviewMap(words), now = today();
      return words.filter((w) => { const v = map.get(cfg.wordKey(w)); return v && v.due <= now; })
        .sort((a, b) => map.get(cfg.wordKey(a)).due - map.get(cfg.wordKey(b)).due);
    }
    function reviewCount(words) {
      const map = reviewMap(words), now = today();
      let due = 0; map.forEach((v) => { if (v.due <= now) due += 1; });
      return { due, total: map.size };
    }
    function reviewDays(words) {
      const out = {};
      reviewMap(words).forEach((v) => { out[v.due] = (out[v.due] || 0) + 1; });
      return out;
    }
    // 복습 기록이 있는 단어를 풀었을 때 (어느 퀴즈에서든): 복습 날이 된 단어를 맞히면 다음 간격으로, 틀리면 1단계로 내일
    function reviewAnswer(word, correct) {
      if (!quizzable(word)) return;
      const key = cfg.wordKey(word), map = readReview(), v = map.get(key), now = today();
      if (!v) return;
      if (correct) {
        if (v.due > now) return;
        const stage = Math.min(v.stage + 1, INTERVALS.length - 1);
        map.set(key, { stage, due: now + gap(stage) });
      } else {
        if (v.stage === 0 && v.due === now + gap(0)) return;
        map.set(key, { stage: 0, due: now + gap(0) });
      }
      saveReview(map);
    }
    // 단원 테스트에 낼 단어: 단원 단어 전부(섞어서). left 면 그 방식으로 아직 못 맞힌 단어만
    function words(mode, list, left) {
      const s = read("steps"), quiz = list.filter(quizzable);
      const has = (w) => passedWord(s, mode, cfg.wordKey(w));
      return shuffle(left ? quiz.filter((w) => !has(w)) : quiz);
    }
    function summary(words) {
      const s = read("steps"), c = read("checked");
      const quiz = words.filter(quizzable), total = quiz.length;
      const learned = words.filter((w) => c.has(cfg.wordKey(w))).length;
      const passed = {};
      MODES.forEach((m) => { passed[m] = quiz.filter((w) => passedWord(s, m, cfg.wordKey(w))).length; });
      const done = { study: learned >= words.length && words.length > 0 };
      MODES.forEach((m) => { done[m] = total > 0 && (passed[m] >= total || OLD[m].every((o) => s.has(roundMark(o, quiz)) || quiz.every((w) => s.has(PREFIX[o] + cfg.wordKey(w))))); });
      const perfect = MODES.every((m) => done[m]);
      if (perfect) done.study = true;   // 테스트를 통과했으면 외우기도 끝난 것으로 본다
      const count = STEPS.filter((k) => done[k]).length;
      // 다음에 할 단계: 아직 아무 테스트도 안 했고 다 외우지 않았으면 외우기, 아니면 통과하지 못한 첫 테스트
      const started = MODES.some((m) => passed[m] > 0);
      const next = perfect ? null : (!done.study && !started ? "study" : MODES.find((m) => !done[m]));
      // 진도 막대: (외운 단어 + 단계마다 맞힌 단어, 통과한 단계는 전부) / (단어 수 + 퀴즈 단어 수 × 3)
      const all = words.length + total * MODES.length;
      const ratio = all ? (learned + MODES.reduce((sum, m) => sum + (done[m] ? total : passed[m]), 0)) / all : 0;
      return { total, words: words.length, learned, passed, done, count, perfect, next, ratio };
    }
    function last() {
      try {
        const v = localStorage.getItem(cfg.keys.last) || "";
        const m = /^([NG][1-5]|HIRA|KATA|TRIP):(\d{1,4})$/.exec(v);   // HIRA·KATA = 히라가나·가타카나 단원, TRIP = 여행 일본어 단원, G5~G1 = N5~N1 문법 단원
        return m ? { level: m[1], lesson: Number(m[2]) } : null;
      } catch (e) { return null; }
    }
    function setLast(level, lesson) { try { localStorage.setItem(cfg.keys.last, `${level}:${lesson}`); } catch (e) {} }
    return { record, learn, isLearned, words, summary, last, setLast, reviewDue, reviewCount, reviewDays, reviewAnswer, text: text(cfg.lang, cfg.target) };
  }

  window.NDSteps = { create, text, today, MODES, STEPS, INTERVALS };
})();
