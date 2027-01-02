// 관리 페이지의 플러스 탭: 가입자 보기, 플러스 주기·거두기, 자동 결제 멈추기. 관리자 확인은 서버(worker/index.js 의 /api/admin/plus)가 한다
import { idToken } from "/shared/account.js";

const $ = (id) => document.getElementById("pl-" + id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (text, cls, fn) => { const b = el("button", cls, text); b.type = "button"; b.onclick = fn; return b; };
const day = (ms) => new Date(ms).toLocaleDateString("ko-KR", { year: "numeric", month: "short", day: "numeric" });
const when = (ms) => ms ? new Date(ms).toLocaleString("ko-KR", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
const won = (n) => `₩${Number(n || 0).toLocaleString("ko-KR")}`;
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");
const PLAN = { monthly: "월간", yearly: "연간" };
const ORDER = { card: "결제 기다림", charging: "처리 중", paid: "결제됨", refunded: "환불됨", left: "결제 안 함" };
const EMPTY = { on: "지금 플러스를 쓰는 사람이 없어요.", auto: "자동 결제 중인 사람이 없어요.", end: "플러스가 끝난 사람이 없어요.", all: "가입한 사람이 없어요." };
const PAGE = 50;
let user = null, data = null, filter = "on", open = "", shown = PAGE, message = null, turn = 0;

const say = (t, bad) => { const n = $("note"); n.textContent = t; n.classList.toggle("bad", !!bad); n.hidden = !t; };

async function call(path, body) {
  const t = await idToken();
  const r = await fetch("/api/admin/plus" + path, {
    method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${t}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || "서버의 답을 받지 못했어요. 잠시 뒤에 다시 해 주세요."), { code: j.code });
  return j;
}

async function load() {
  const mine = ++turn, d = await call("");
  if (mine !== turn) return;
  data = d; $("main").hidden = false;
  say(d.accounts ? "" : "가입한 계정 목록을 읽지 못해서 플러스 기록이 있는 사람만, 이메일 없이 보여요.");
  render();
}

const live = (u) => !!u.plus && u.plus.until > Date.now();
const auto = (u) => !!(u.bill && u.bill.next);
const IS = { on: live, auto, end: (u) => !!u.plus && !live(u), all: () => true };
const nameOf = (u) => u.name || u.email || (u.gone ? "지운 계정" : "이름 없음");

function render() {
  const q = $("q").value.trim().toLowerCase(), all = data.users;
  // 찾을 때는 고른 칸과 상관없이 모든 계정에서 찾는다(아직 플러스가 아닌 사람에게도 줄 수 있게)
  const found = all.filter((u) => (q ? `${u.email} ${u.name}`.toLowerCase().includes(q) : IS[filter](u)))
    .sort((a, b) => live(b) - live(a) || (live(a) ? a.plus.until - b.plus.until : (b.plus ? b.plus.until : 0) - (a.plus ? a.plus.until : 0)) || b.seen - a.seen);
  $("bar").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(!q && b.dataset.f === filter)));
  $("count").textContent = q ? `모든 계정에서 ${found.length}명 찾음` : `이용 중 ${all.filter(live).length}명 · 자동 결제 ${all.filter(auto).length}명 · 가입한 사람 ${all.filter((u) => !u.gone).length}명`;
  $("users").replaceChildren(...(found.length ? found.slice(0, shown).map(person) : [el("li", "note", q ? "찾는 사람이 없어요." : EMPTY[filter])]));
  $("more").hidden = found.length <= shown;
  const names = new Map(all.map((u) => [u.uid, nameOf(u)])), name = (uid) => names.get(uid) || "지운 계정";
  $("orders").replaceChildren(...(data.orders.length ? data.orders.map((o) => row(name(o.uid), [`${PLAN[o.plan] || ""} ${won(o.amount)}${o.kind === "renew" ? " · 자동 결제" : " · 첫 결제"}`, o.mulNo && `페이앱 결제번호 ${o.mulNo}`],
    ORDER[o.status] || o.status, o.status === "paid" ? "good" : o.status === "refunded" ? "bad" : "", o.at)) : [el("li", "note", "아직 결제가 없어요.")]));
  $("logs").replaceChildren(...(data.logs.length ? data.logs.map((l) => row(name(l.uid), [l.note],
    l.kind === "give" ? `${l.days}일 줌` : l.kind === "end" ? "준 것 거둠" : "자동 결제 멈춤", "", l.at)) : [el("li", "note", "아직 바꾼 것이 없어요.")]));
}

function row(title, lines, state, cls, at) {
  const li = el("li"), top = el("div", "top"), who = el("div", "who"), st = el("div", "bal");
  who.append(el("b", "", title), ...lines.filter(Boolean).map((t) => el("div", "", t)));
  st.append(el("div", cls, state), el("div", "", when(at)));
  top.append(who, st); li.append(top);
  return li;
}

// 지금 무엇으로 플러스를 쓰는지
function sources(u) {
  const now = Date.now(), p = u.plus, out = [];
  if (p.web > now) out.push(`웹 ${PLAN[u.bill && u.bill.plan] || "멤버십"}`);
  if (p.play > now) out.push("앱 구독");
  if (p.free > now) out.push("출시 기념 혜택");
  if (p.gift > now) out.push("관리자가 줌");
  return out.join(" + ");
}

function person(u) {
  const li = el("li"), top = el("div", "top"), who = el("div", "who"), bal = el("div", "bal"), on = open === u.uid;
  who.append(el("b", "", nameOf(u)));
  if (u.name && u.email) who.append(el("div", "", u.email));
  if (live(u)) { who.append(el("div", "", sources(u)), el("div", "", `${day(u.plus.until)}까지`)); bal.append(el("div", "good", "이용 중")); }
  else if (u.plus) { who.append(el("div", "", `${day(u.plus.until)}에 끝남`)); bal.append(el("div", "", "끝남")); }
  else bal.append(el("div", "", "무료"));
  if (auto(u)) who.append(el("div", "", `다음 결제 ${day(u.bill.next)}${u.bill.card ? " · " + u.bill.card : ""}`));
  const toggle = button(on ? "닫기" : "관리", "", () => { open = on ? "" : u.uid; message = null; render(); });
  toggle.setAttribute("aria-expanded", String(on)); toggle.setAttribute("aria-label", `${nameOf(u)} ${toggle.textContent}`);
  top.append(who, bal, toggle); li.append(top);
  if (on) li.append(manage(u));
  return li;
}

function manage(u) {
  const f = el("form"), nl = el("label", "", "줄 날수"), n = el("input"), ml = el("label", "", "메모 (관리자만 봄)"), memo = el("input"), now = Date.now();
  const hint = u.plus && u.plus.play > now ? "앱 구독 중이에요. 앱 구독이 이어지면 준 날과 겹쳐요." : live(u) ? "지금 기간이 끝난 뒤부터 이어 붙어요." : "";
  const st = el("p", "note wide" + (message ? " good" : ""), message || hint);
  st.setAttribute("role", "status");
  n.type = "number"; n.min = 1; n.max = data.max; n.step = 1; n.required = true; n.inputMode = "numeric"; n.value = 30;
  memo.type = "text"; memo.maxLength = 200;
  const send = el("button", "pri wide"); send.type = "submit";
  let id = newId();
  const fresh = () => { id = newId(); send.textContent = n.validity.valid ? `플러스 ${Number(n.value)}일 주기` : "플러스 주기"; };   // 그대로 다시 누르면 같은 id 라 두 번 주지 않는다
  n.oninput = fresh; fresh();
  nl.append(n); ml.append(memo);
  if (!u.gone) f.append(nl, ...[7, 30, 90, 365].map((x) => button(`${x}일`, "", () => { n.value = x; fresh(); })), ml, send);

  const run = async (path, body, done) => {
    const all = [...f.querySelectorAll("button")];
    all.forEach((b) => { b.disabled = true; }); st.className = "note wide"; st.textContent = "바꾸는 중…";
    try { message = done(await call(path, body)); }
    catch (e) { st.className = "note wide bad"; st.textContent = e.message; all.forEach((b) => { b.disabled = false; }); return; }
    await load().catch(() => { st.className = "note wide good"; st.textContent = message + " 목록은 새로고침하면 바뀌어요."; });
  };
  f.onsubmit = (e) => { e.preventDefault(); const days = Number(n.value); run("/give", { id, uid: u.uid, days, note: memo.value.trim() }, (r) => `플러스 ${days}일을 줬어요. ${day(r.until)}까지예요.`); };
  if (u.plus && u.plus.gift > now) f.append(button("준 플러스 거두기", "wide bad", () => {
    if (confirm(`${nameOf(u)}에게 준 플러스를 거둘까요? 직접 결제한 기간은 그대로예요.`)) run("/end", { uid: u.uid }, (r) => r.until > Date.now() ? `준 플러스를 거뒀어요. 남은 기간은 ${day(r.until)}까지예요.` : "준 플러스를 거뒀어요.");
  }));
  if (auto(u)) f.append(button("자동 결제 멈추기", "wide bad", () => {
    if (confirm(`${nameOf(u)}의 자동 결제를 멈출까요? 이미 낸 기간은 끝까지 쓸 수 있고, 돈이 환불되지는 않아요.`)) run("/stop", { uid: u.uid }, (r) => `자동 결제를 멈췄어요. ${day(r.until)}까지 쓸 수 있어요.`);
  }));
  f.append(st);
  return f;
}

$("q").oninput = () => { shown = PAGE; render(); };
$("more").onclick = () => { shown += PAGE; render(); };
$("bar").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; filter = b.dataset.f; $("q").value = ""; shown = PAGE; open = ""; message = null; render(); };
// 관리 페이지(index.html)가 관리자인 것을 확인한 뒤 부른다. null 이면 로그아웃
export function show(u) {
  user = u; turn++; data = null; open = ""; message = null; $("main").hidden = true;
  for (const k of ["users", "orders", "logs"]) $(k).textContent = "";
  if (!u) return;
  say("불러오는 중…");
  load().catch((e) => { if (user === u) say(e.message, true); });
}
