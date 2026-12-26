// LUMI ai 질문 창 (12월 24일 이름을 LUMI ai 로. 큰 화면은 lumipomi.com/ai) (단어 한 장 /japanese/, 12월 18일). 화면 오른쪽 아래에 고정된 "💬 질문" 버튼(12월 23일 채민 요청으로 머리줄에서 되돌림. 휴대폰에서는 작은 동그라미) → 대화 창.
//   서버 /api/ask (worker/index.js) 가 Claude 에게 묻는다. 로그인한 사람만.
//   무료 단계(웹·무료 앱)는 질문 한 번에 토큰 NDPlus.ASK_COST(1)개. 답을 못 받았거나 일본어 질문이 아니면 토큰을 돌려준다.
//   토큰은 기기에만 있어서 서버는 따로 uid 마다 하루 몇 번(무료·플러스 따로)으로 센다. 한도는 GET /api/ask 로 받아 보여 준다.
//   대화는 이 기기 localStorage nd_chat 에 최근 20개만 두고, 서버에는 최근 8개(질문·답)만 보낸다.
//   "내 질문을 AI 개선에 쓰기"(/shared/askshare.js)에 동의한 사람의 질문만 서버가 계정 없이 모은다. 창을 처음 열 때 한 번 묻고, 그 뒤에는 설정 창의 LUMI ai 칸에서 바꾼다.
//   다른 화면에서 열 때: window.NDAsk.open("食べる 와 召し上がる 차이") (첫 질문을 채워 둔다)
import { onUser, idToken, loginForm } from "/shared/account.js";
import { shareRow, shareValue, shareKept, fitKeyboard } from "/shared/askshare.js";

const API = ((window.NDPay && window.NDPay.api) || "https://nihongodic.com/api/pay").replace(/\/pay$/, "/ask");
const KEY = "nd_chat", KEEP = 20, SEND = 8, MAXLEN = 600;
const P = () => window.NDPlus;
let user = null, status = null, box = null, busy = false, unfit = null;
// 답을 기다리는 질문. 창을 닫았다 열어도 이어서 보이고, "새 대화"를 누르면 버린다(chat 이 바뀜). draft: 답을 못 받은 질문(다시 열면 칸에 채워 둔다)
let pending = "", chat = 0, draft = "";

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const load = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(a) ? a.filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string") : []; } catch (e) { return []; } };
const save = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(-KEEP))); } catch (e) {} };
// 퀴즈에서 고른 급수. 서버가 설명과 예문의 어려움을 여기에 맞춘다 (N5~N1 이 아니면 서버가 무시)
const level = () => { try { return JSON.parse(localStorage.getItem("nihongodic_test_prefs") || "{}").level; } catch (e) { return undefined; } };
// 무료 단계면 토큰을 쓴다 (서버가 플러스라고 하면 안 씀)
const paysToken = () => !!(P() && P().free() && !P().on() && !(status && status.plus));

function rich(text) {
  const esc = text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  return esc.replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
}

async function call(method, body, path = "") {
  const t = await idToken().catch(() => "");
  const r = await fetch(API + path, {
    method, headers: { ...(t ? { Authorization: `Bearer ${t}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || "답을 받지 못했어요. 잠시 뒤에 다시 물어봐 주세요."), { code: j.code || "", status: r.status });
  return j;
}

async function refresh() {
  try { status = await call("GET"); } catch (e) { /* 지난 값 그대로 */ }
  meta();
  if (box && user && status && status.ready) share.ask();   // 처음 여는 사람에게는 질문을 모아도 될지 먼저 묻는다
}

function meta() {
  if (!box) return;
  const m = box.querySelector(".nd-ask-meta");
  if (!status) { m.textContent = user ? "AI 답이라 틀릴 수 있어요." : "로그인하면 물어볼 수 있어요."; return; }
  if (!status.ready) { m.textContent = "LUMI ai를 잠시 쓸 수 없어요. 조금 뒤에 다시 와 주세요."; return; }
  if (!user || status.login === false) { m.textContent = "로그인하면 물어볼 수 있어요."; return; }
  const left = `오늘 ${status.used || 0}/${status.limit}번`;
  m.textContent = paysToken() ? `질문 한 번에 토큰 ${P().ASK_COST}개 · ${left} · 남은 토큰 ${P().tokens()}개` : `플러스 · ${left}`;
}

function bubble(role, text, cls) {
  if (!box) return null;
  const list = box.querySelector(".nd-ask-list");
  const b = el("div", `nd-ask-msg ${role}${cls ? " " + cls : ""}`);
  if (role === "assistant") b.innerHTML = rich(text); else b.textContent = text;
  list.insertBefore(b, foot()); list.scrollTop = list.scrollHeight;
  return b;
}

// 안내 글은 늘 마지막 말 밑에 있고 대화와 함께 스크롤된다
function foot() {
  const list = box.querySelector(".nd-ask-list");
  return list.querySelector(".nd-ask-foot") || list.appendChild(el("p", "nd-ask-foot", "AI가 쓴 답이라 틀릴 수 있어요. 질문은 답을 만들기 위해 Anthropic(안 될 때는 업스테이지)으로 보내져요."));
}

function paint() {
  const list = box.querySelector(".nd-ask-list"); list.textContent = "";
  const hist = load();
  if (!hist.length) {
    const hi = el("div", "nd-ask-msg assistant nd-ask-hint");
    hi.innerHTML = rich("일본어 AI 선생님 **LUMI ai**예요. 공부하다 막힌 걸 물어보세요.\n- **食べる** 와 **召し上がる** 는 어떻게 달라요?\n- 「〜てしまう」는 언제 써요?\n- \"늦어서 죄송해요\"를 일본어로?");
    list.insertBefore(hi, foot());
  }
  hist.forEach((m) => bubble(m.role, m.content));
  if (pending) { bubble("user", pending); bubble("assistant", "답을 쓰고 있어요…", "nd-ask-wait"); }
  if (!user) {
    const w = el("div", "nd-ask-login");
    w.append(el("p", null, "질문은 로그인한 뒤에 할 수 있어요."), loginForm("ko", { onDone: () => {} }).el);
    list.insertBefore(w, foot());
  }
}

function notice(text, actions) {
  const n = bubble("assistant", text, "nd-ask-note");
  if (n && actions) {
    const row = el("div", "nd-ask-actions");
    actions.forEach(([label, fn]) => { const b = el("button", null, label); b.type = "button"; b.onclick = fn; row.append(b); });
    n.append(row);
  }
}

async function send() {
  if (busy) return;
  const input = box.querySelector("textarea"), q = input.value.trim();
  if (!q) return;
  if (!user) { paint(); return; }
  if (status && status.ready === false) { notice("LUMI ai를 잠시 쓸 수 없어요. 조금 뒤에 다시 와 주세요."); return; }
  const charge = paysToken();
  if (charge && !P().spend(P().ASK_COST)) {
    notice(`토큰이 모자라요. 질문 한 번에 토큰 ${P().ASK_COST}개가 들어요.`, [["토큰 보기", () => { close(); P().wallet(); }], ["플러스 알아보기", () => { close(); P().ask("plus"); }]]);
    return;
  }
  const mine = chat, uid = user.uid, hist = load(); hist.push({ role: "user", content: q });
  busy = true; pending = q; draft = ""; input.value = "";
  paint(); lock();
  // 기다리는 동안 창을 닫거나 다시 열 수 있으니, 기록을 먼저 저장하고 화면은 지금 열린 창에 새로 그린다
  let after = null;
  try {
    const r = await call("POST", { messages: hist.slice(-SEND), level: level(), share: shareValue(uid) });
    shareKept(uid, r.kept);
    if (r.offTopic) {
      if (charge) P().refund(P().ASK_COST);
      after = () => { bubble("user", q); notice(r.answer); };
    } else if (mine === chat) { hist.push({ role: "assistant", content: r.answer }); save(hist); }
    if (status) { status.used = r.used; status.limit = r.limit; }
  } catch (e) {
    if (charge) P().refund(P().ASK_COST);
    if (e.code === "login") user = null;
    draft = q;
    after = () => {
      if (e.code === "login") return;
      if (e.code === "limit-free") notice(e.message, [["플러스 알아보기", () => { close(); P().ask("plus"); }]]);
      else notice(e.message);
    };
  }
  busy = false; pending = "";
  if (mine !== chat) { draft = ""; after = null; }
  if (!box) return;
  paint(); if (after) after(); lock(); meta(); refill(); share.paint();
  if (window.matchMedia("(pointer:fine)").matches) box.querySelector("textarea").focus();
}

// 답을 기다리는 동안에는 새 질문을 못 보낸다
function lock() { box.querySelector("textarea").disabled = busy; box.querySelector(".nd-ask-send").disabled = busy; }
function refill() { const t = box.querySelector("textarea"); if (draft && !t.value) t.value = draft; draft = ""; }

function close() {
  if (!box) return;
  unfit(); box.remove(); box = null;
  document.documentElement.classList.remove("nd-ask-on");
}

// LUMI ai 글자 로고 (lumipomi/site/ai/index.html 의 .wordmark 와 같은 그림)
const WORDMARK = `<svg class="nd-ask-word" viewBox="-1 -110 499 120" role="img" aria-label="LUMI ai"><path d="M0,-100 V0 H46" transform="translate(9 0)"/><path d="M0,-100 V-34 A34,34 0 0 0 68,-34 V-100" transform="translate(79 0)"/><path d="M0,0 V-100 L43,-42 L86,-100 V0" transform="translate(181 0)"/><path d="M0,-100 V0" transform="translate(303 0)"/><path d="M33,-66 A33,33 0 1 0 33,0 A33,33 0 1 0 33,-66 M66,-66 V0" transform="translate(377 0)"/><path d="M0,-66 V0" transform="translate(477 0)"/><path class="dot" d="M477-104.16l10.53 6.08v12.16L477-79.84l-10.53-6.08v-12.16z"/></svg>`;

function open(prefill) {
  if (box) { if (prefill) box.querySelector("textarea").value = prefill; return; }
  css();
  box = el("div", "nd-ask-wrap");
  box.innerHTML = `<div class="nd-ask" role="dialog" aria-modal="true" aria-label="LUMI ai 일본어 질문">
<div class="nd-ask-head"><b><img src="/shared/lumi-ai.png" alt="" width="32" height="32">${WORDMARK}</b><button type="button" class="nd-ask-new">새 대화</button><button type="button" class="nd-ask-x" aria-label="닫기">×</button></div>
<p class="nd-ask-meta"></p><div class="nd-ask-list" aria-live="polite"></div>
<form class="nd-ask-form"><textarea rows="2" maxlength="${MAXLEN}" placeholder="일본어 단어·문법·표현을 물어보세요"></textarea><button type="submit" class="nd-ask-send">보내기</button></form></div>`;
  document.body.append(box);
  document.documentElement.classList.add("nd-ask-on");
  unfit = fitKeyboard(box, box.querySelector(".nd-ask-list"));
  box.addEventListener("click", (e) => { if (e.target === box || e.target.closest(".nd-ask-x")) close(); });
  box.querySelector(".nd-ask-new").onclick = () => { chat++; pending = ""; draft = ""; save([]); paint(); };
  box.querySelector("form").onsubmit = (e) => { e.preventDefault(); send(); };
  const ta = box.querySelector("textarea");
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
  if (prefill) ta.value = prefill;
  paint(); lock(); refill(); meta(); refresh();
  if (window.matchMedia("(pointer:fine)").matches) ta.focus();
}

function css() {
  if (document.getElementById("nd-ask-css")) return;
  const s = el("style"); s.id = "nd-ask-css";
  s.textContent = ".nd-ask-fab{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:950;display:flex;align-items:center;justify-content:center;gap:7px;border:3px solid var(--edge,#0f2340);border-radius:999px;padding:12px 19px;font:inherit;font-size:16px;font-weight:700;line-height:1;background:var(--pop,#7cc6ff);color:#14284a;cursor:pointer}@media (max-width:767px){.nd-ask-fab{right:12px;bottom:calc(12px + env(safe-area-inset-bottom));flex-direction:column;gap:3px;width:58px;height:58px;padding:0;font-size:12px}.nd-ask-fab span{font-size:18px}}"
    + "html.nd-has-sticky .nd-ask-fab{bottom:calc(84px + env(safe-area-inset-bottom))}@media (min-width:768px){html.nd-has-sticky .nd-ask-fab{bottom:calc(124px + env(safe-area-inset-bottom))}}"
    + "html.nd-ask-on .nd-ask-fab{display:none}html.nd-ask-on body{overflow:hidden}"
    + ".nd-ask-wrap{position:fixed;inset:0;z-index:10001;background:var(--overlay,rgba(0,0,0,.45));display:flex;align-items:flex-end;justify-content:center}"
    + ".nd-ask{width:min(100%,560px);height:min(86vh,720px);display:flex;flex-direction:column;background:var(--paper,#fff);color:var(--ink,#222);border-radius:18px 18px 0 0;box-shadow:0 -6px 30px rgba(0,0,0,.25);padding:12px 14px calc(10px + env(safe-area-inset-bottom));box-sizing:border-box}"
    + "@media (min-width:768px){.nd-ask-wrap{align-items:center}.nd-ask{border-radius:18px}}"
    + ".nd-ask-wrap.kb{bottom:auto}.nd-ask-wrap.kb .nd-ask{height:100%;padding-bottom:10px}.nd-ask-wrap.kb .nd-ask-foot{display:none}"
    + ".nd-ask-head{display:flex;align-items:center;gap:8px}.nd-ask-head b{flex:1;display:flex;align-items:center;gap:9px}.nd-ask-head img{width:32px;height:32px;border-radius:9px}.nd-ask-word{width:71px;height:17px;fill:none;stroke:currentColor;stroke-width:18;stroke-linecap:round;stroke-linejoin:round}.nd-ask-word .dot{fill:#7cc4ff;stroke:#7cc4ff;stroke-width:5.5}.nd-ask-head button{border:1px solid var(--line,#ddd);background:var(--card,#fff);color:var(--ink,#222);border-radius:999px;padding:6px 11px;font:inherit;font-size:13px;cursor:pointer}.nd-ask-head .nd-ask-x{font-size:18px;line-height:1;padding:4px 10px}"
    + ".nd-ask-meta{margin:6px 0 8px;font-size:12.5px;color:var(--muted,#666)}"
    + ".nd-ask-list{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding:2px 0 8px;overscroll-behavior:contain}"
    + ".nd-ask-msg{max-width:88%;padding:9px 12px;border-radius:14px;font-size:15px;line-height:1.55;word-break:break-word}"
    + ".nd-ask-msg.user{align-self:flex-end;background:var(--sky,#dbe9fb);color:var(--on-accent,#222);border-bottom-right-radius:4px;white-space:pre-wrap}"
    + ".nd-ask-msg.assistant{align-self:flex-start;background:var(--card,#fff);border:1px solid var(--line,#ddd);border-bottom-left-radius:4px}"
    + ".nd-ask-note,.nd-ask-hint,.nd-ask-wait{color:var(--muted,#666)}"
    + ".nd-ask-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.nd-ask-actions button{border:0;border-radius:999px;padding:7px 12px;background:var(--ink,#222);color:var(--on-ink,#fff);font:inherit;font-size:13px;cursor:pointer}"
    + ".nd-ask-login{align-self:stretch;padding:10px;border:1px solid var(--line,#ddd);border-radius:14px;background:var(--card,#fff)}.nd-ask-login>p{margin:0 0 8px;font-size:14px}"
    + ".nd-ask .nd-login,.nd-ask .nd-form{display:grid;gap:9px}.nd-ask .nd-login *{box-sizing:border-box}.nd-ask .nd-login p{margin:0}"
    + ".nd-ask .nd-google,.nd-ask .nd-submit{min-height:46px;padding:10px 14px;border:0;border-radius:12px;font:inherit;font-size:15px;font-weight:700;cursor:pointer;background:var(--cream,#e0e9f4);color:var(--ink,#222)}.nd-ask .nd-google{background:var(--ink,#222);color:var(--on-ink,#fff)}.nd-ask .nd-google:disabled,.nd-ask .nd-submit:disabled{opacity:.6}"
    + ".nd-ask .nd-or{text-align:center}.nd-ask .nd-or,.nd-ask .nd-note,.nd-ask .nd-field,.nd-ask .nd-agree{font-size:13px;color:var(--muted,#666)}.nd-ask .nd-field{display:grid;gap:4px}.nd-ask .nd-field[hidden],.nd-ask .nd-agree[hidden]{display:none}"
    + ".nd-ask .nd-field input{width:100%;min-width:0;padding:10px 12px;border:1.5px solid var(--field,#999);border-radius:12px;background:var(--card,#fff);color:var(--ink,#222);font:inherit;font-size:16px}"
    + ".nd-ask .nd-agree{display:flex;gap:7px;align-items:flex-start}.nd-ask .nd-agree a{color:inherit}.nd-ask .nd-links{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}.nd-ask .nd-link{padding:4px 0;border:0;background:none;color:var(--muted,#666);font:inherit;font-size:13px;text-decoration:underline;cursor:pointer}"
    + ".nd-ask .nd-msg{font-size:13px;color:var(--ok,#1b6b48)}.nd-ask .nd-msg:empty{display:none}.nd-ask .nd-msg.bad{color:var(--red,#b3382b)}"
    + ".nd-ask-form{display:flex;gap:8px;align-items:flex-end}.nd-ask-form textarea{flex:1;resize:none;min-height:44px;max-height:120px;padding:10px 12px;border:1px solid var(--field,#999);border-radius:12px;background:var(--card,#fff);color:var(--ink,#222);font:inherit;font-size:16px;box-sizing:border-box}"
    + ".nd-ask-send{border:0;border-radius:12px;padding:0 16px;height:44px;background:var(--ink,#222);color:var(--on-ink,#fff);font:inherit;font-weight:600;cursor:pointer}.nd-ask-send:disabled{opacity:.5}"
    + ".nd-ask-foot{flex:none;margin:0;padding:2px 6px 0;font-size:11.5px;color:var(--muted,#777);text-align:center}";
  document.head.append(s);
}

async function fab() {
  if (document.querySelector(".nd-ask-fab")) return;
  // 서버에 키가 없으면(준비 중) 버튼을 아예 띄우지 않음
  try { const r = await fetch(API, { method: "GET" }); const j = await r.json(); if (!j || !j.ready) return; } catch (e) { return; }
  if (document.querySelector(".nd-ask-fab")) return;
  css();
  const b = el("button", "nd-ask-fab"); b.innerHTML = "<span aria-hidden=\"true\">💬</span>질문"; b.type = "button"; b.setAttribute("aria-label", "LUMI ai에게 일본어 질문하기");
  b.onclick = () => open();
  document.body.append(b);
}

const share = shareRow({ uid: () => (user ? user.uid : ""), forget: (ids) => call("POST", { ids }, "/forget"), privacy: "/privacy?lang=ko" });
const settings = window.ND && window.ND.settings;
if (settings) settings.add({ section: "ai", mount: share.mount, paint: share.paint, shown: () => !!user });

window.NDAsk = { open, close };
onUser((u) => { user = u || null; if (box) { paint(); refresh(); } share.paint(); if (settings) settings.refresh(); });
window.addEventListener("nd:plus-changed", meta);
if (document.body) fab(); else document.addEventListener("DOMContentLoaded", fab);
