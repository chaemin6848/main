// 단어 한 장 웹 멤버십 화면 (/japanese/plus/). 서버는 worker/index.js 의 /api/pay/*, 설정은 /shared/payconfig.js (window.NDPay).
// 가입: 요금제 고르기 → 토스페이먼츠 카드 등록 창(requestBillingAuth) → 돌아오면 ?plan=…&authKey=…&customerKey=… → 서버가 첫 결제와 기록
// 실패하면 ?fail=1&code=…&message=… 로 돌아온다.
import { onUser, idToken } from "/shared/account.js";
import "/shared/plusweb.js";

const P = window.NDPay;
const $ = (id) => document.getElementById(id);
const box = $("box"), msgEl = $("msg");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const date = (ms) => new Date(ms).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
function say(text, ok) { msgEl.innerHTML = text ? `<p class="msg ${ok ? "ok" : "err"}">${esc(text)}</p>` : ""; }

async function api(path, body) {
  const t = await idToken();
  const r = await fetch(`${P.api}${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${t}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || "잠시 뒤에 다시 해 주세요."); e.code = d.code; e.status = r.status; throw e; }
  return d;
}

let toss = null;
function loadToss() {
  if (window.TossPayments) return Promise.resolve();
  if (toss) return toss;
  toss = new Promise((ok, fail) => {
    const s = document.createElement("script"); s.src = "https://js.tosspayments.com/v2/standard";
    s.onload = ok; s.onerror = () => { toss = null; fail(new Error("결제 창을 불러오지 못했어요.")); };
    document.head.append(s);
  });
  return toss;
}

// 통계의 결제 시작·완료 이벤트(/shared/google-tags.js 가 듣는다). 계정·카드 정보는 넘기지 않는다
const tell = (type, plan, id) => { try { window.dispatchEvent(new CustomEvent(type, { detail: { plan, amount: P.plans[plan].amount, id } })); } catch (e) {} };

async function startSignup(plan, me, user) {
  tell("nd:checkout", plan);
  try {
    await loadToss();
    const payment = window.TossPayments(P.clientKey).payment({ customerKey: me.customerKey });
    const back = `${location.origin}${location.pathname}`;
    await payment.requestBillingAuth({
      method: "CARD",
      successUrl: `${back}?plan=${plan}`,
      failUrl: `${back}?fail=1`,
      customerEmail: user.email || undefined,
      customerName: user.name || undefined,
    });
  } catch (e) {
    if (e && e.code === "USER_CANCEL") return;
    say((e && e.message) || "카드 등록 창을 열지 못했어요.");
  }
}

// 결제가 열리기 전(P.ready()가 거짓)과 뒤의 글을 바꿔 보인다: data-pay="soon" | "open"
document.querySelectorAll("[data-pay]").forEach((n) => { n.hidden = (n.dataset.pay === "open") !== P.ready(); });
$("compare").innerHTML = window.NDPlus.compareTable();

// 요금 칸. 열리기 전에는 고를 수 없는 버튼 대신 예정 요금만 보인다
function priceBox() {
  const plans = document.createElement("div"), open = P.ready();
  plans.innerHTML = `<h2>${open ? "요금" : "출시 예정 요금"}</h2><dl class="prices">` +
    ["yearly", "monthly"].map((k) => { const x = P.plans[k]; return `<dt>${x.label}</dt><dd><b>${x.price}</b>${open ? ` ${x.every} 자동 결제` : ""}${x.note ? " · " + x.note : ""}</dd>`; }).join("") + "</dl>" +
    `<p class="why">앱(Google Play)에서는 월 ${P.app.monthly} · 연 ${P.app.yearly}이에요. 앱 결제는 수수료가 더 높아서 웹이 더 싸요. 혜택은 같아요.</p>`;
  return plans;
}

function paintLogin() {
  box.replaceChildren();
  // 요금은 로그인하기 전에 먼저 보여 준다. 웹 결제가 열리기 전(P.ready()가 거짓)에는 로그인도 권하지 않는다
  box.append(priceBox());
  if (!P.ready()) {
    const have = document.createElement("p"); have.className = "fine"; have.textContent = "이미 앱에서 플러스를 쓰고 있다면 로그인해서 상태를 볼 수 있어요. ";
    const link = document.createElement("button"); link.type = "button"; link.className = "linklike"; link.textContent = "로그인";
    link.addEventListener("click", () => { if (window.ND && ND.openLogin) ND.openLogin(); });
    have.append(link); box.append(have);
    return;
  }
  const p = document.createElement("p"); p.textContent = "멤버십은 계정에 기록돼요. 먼저 로그인해 주세요. 앱에서도 같은 계정으로 로그인하면 플러스가 켜져요.";
  // 로그인 상자는 위쪽 메뉴(nav.js)의 것을 그대로 연다. 로그인되면 onUser가 다시 그린다
  const b = document.createElement("button"); b.type = "button"; b.className = "btn primary"; b.textContent = "로그인하기";
  b.addEventListener("click", () => { if (window.ND && ND.openLogin) ND.openLogin(); });
  box.append(p, b);
}

function paint(me, user) {
  const now = Date.now(), active = me.plusUntil > now, web = me.webUntil > now, play = me.playUntil > now;
  let html = "";
  if (active) {
    html += `<dl><dt>상태</dt><dd>${play && !web ? "앱(Google Play) 구독으로 플러스 사용 중" : "플러스 사용 중"}</dd>`;
    html += `<dt>${me.renews ? "다음 결제" : "끝나는 날"}</dt><dd>${date(me.renews ? me.nextChargeAt : me.plusUntil)}</dd>`;
    if (web && me.plan && P.plans[me.plan]) html += `<dt>요금제</dt><dd>${P.plans[me.plan].label} ${P.plans[me.plan].price}</dd>`;
    if (web && me.card) html += `<dt>카드</dt><dd>${esc(me.card)}</dd>`;
    html += `</dl>`;
    if (web && me.renews) html += `<button type="button" class="btn" data-act="cancel">멤버십 해지 (다음 결제부터 멈춤)</button>`;
    else if (web) html += `<p>자동 결제가 꺼져 있어요. ${date(me.plusUntil)}까지 쓸 수 있어요.</p><button type="button" class="btn primary" data-act="resume">자동 결제 다시 켜기</button>`;
    else html += `<p class="fine">구독 관리와 해지는 Google Play 의 정기 결제에서 할 수 있어요.</p>`;
    box.innerHTML = html;
  } else if (!P.ready()) {
    box.replaceChildren(priceBox());
    return;
  } else {
    html += `<p>요금제를 골라 주세요.</p>`;
    html += ["yearly", "monthly"].map((k, i) => {
      const x = P.plans[k];
      return `<button type="button" class="plan${i === 0 ? " best" : ""}" data-plan="${k}"><b>${x.label} ${x.price}</b><span>${x.every} 자동 결제${x.note ? " · " + x.note : ""}</span></button>`;
    }).join("");
    html += `<label class="agree"><input type="checkbox" id="agree"> <span>고른 주기마다 자동으로 결제되는 것과 해지 방법(이 화면에서 언제든), <a href="/refund" target="_blank" rel="noopener">환불 정책</a>을 확인했어요.</span></label>`;
    box.innerHTML = html;
  }
  box.querySelectorAll("[data-plan]").forEach((b) => b.addEventListener("click", () => {
    if (!$("agree").checked) { say("자동 결제 안내를 확인하고 체크해 주세요."); $("agree").focus(); return; }
    say(""); startSignup(b.dataset.plan, me, user);
  }));
  const act = box.querySelector("[data-act]");
  if (act) act.addEventListener("click", async () => {
    const cancel = act.dataset.act === "cancel";
    if (cancel && !confirm(`해지하면 다음 결제부터 멈추고, ${date(me.plusUntil)}까지는 그대로 쓸 수 있어요. 해지할까요?`)) return;
    act.disabled = true;
    try { await api(cancel ? "/cancel" : "/resume", {}); say(cancel ? "해지했어요. 다음 결제는 없어요." : "자동 결제를 다시 켰어요.", true); load(user); }
    catch (e) { say(e.message); act.disabled = false; }
  });
}

let busy = false;
async function load(user) {
  try { paint(await api("/me"), user); }
  catch (e) {
    if (e.code === "not-configured") { paint({ plusUntil: 0, webUntil: 0, playUntil: 0 }, user); return; }
    box.innerHTML = `<p>${esc(e.message)}</p>`;
  }
}

// 카드 등록에서 돌아왔을 때: 서버가 빌링키 발급 → 첫 결제 → 기록. 주소의 값은 한 번 쓰고 지운다
async function finish(user) {
  const q = new URLSearchParams(location.search);
  if (q.get("fail")) { history.replaceState(null, "", location.pathname); say(q.get("code") === "PAY_PROCESS_CANCELED" ? "카드 등록을 그만뒀어요." : `카드를 등록하지 못했어요. ${q.get("message") || ""}`); return; }
  const authKey = q.get("authKey"), customerKey = q.get("customerKey"), plan = q.get("plan");
  if (!authKey) return;
  history.replaceState(null, "", location.pathname);
  box.innerHTML = "<p>결제하는 중이에요. 창을 닫지 말아 주세요…</p>";
  busy = true;
  try {
    const r = await api("/subscribe", { authKey, customerKey, plan });
    tell("nd:purchase", plan, r.orderId);
    say(`가입했어요! ${date(r.plusUntil)}까지 플러스를 쓸 수 있고, 그날 다음 결제가 돼요. 앱에서도 같은 계정으로 로그인하면 켜져요.`, true);
  } catch (e) { say(e.message); }
  busy = false;
}

let started = false;
onUser(async (u) => {
  if (!u) { if (!new URLSearchParams(location.search).get("authKey")) say(""); paintLogin(); return; }
  if (!started) { started = true; await finish(u); }
  if (!busy) load(u);
});
