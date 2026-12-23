// 관리 페이지의 사용자 토큰 탭. 관리자 확인은 서버(worker/index.js 의 /api/admin/tokens)가 한다
import { idToken } from "/shared/account.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (text, cls, fn) => { const b = el("button", cls, text); b.type = "button"; b.onclick = fn; return b; };
const when = (ms) => ms ? new Date(ms).toLocaleString("ko-KR", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
const day = (ms) => new Date(ms).toLocaleDateString("ko-KR", { year: "numeric", month: "short", day: "numeric" });
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");
const PLACE = { web: "웹", app: "앱" };
const STATUS = { wait: "아직 안 받음", sent: "받는 중", done: "받음", cancel: "취소함" };
const PAGE = 50;
let user = null, data = null, open = "", shown = PAGE, message = null, turn = 0;

const say = (t, bad) => { const n = $("tk-note"); n.textContent = t; n.classList.toggle("bad", !!bad); n.hidden = !t; };

async function call(path, body) {
  const t = await idToken();
  const r = await fetch("/api/admin/tokens" + path, {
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
  data = d; $("tk-main").hidden = false;
  say(d.accounts ? "" : "가입한 계정 목록을 읽을 권한이 서버에 없어서, 로그인하고 단어 한 장을 연 적이 있는 사람만 보여요.");
  render();
}

function render() {
  const q = $("q").value.trim().toLowerCase();
  const found = data.users.filter((u) => !q || `${u.email} ${u.name}`.toLowerCase().includes(q));
  const known = found.filter((u) => u.devices.length).length;
  $("count").textContent = `${q ? `${found.length}명 찾음` : `가입한 사람 ${found.length}명`} · 토큰 기록이 있는 사람 ${known}명`;
  $("users").replaceChildren(...(found.length ? found.slice(0, shown).map(person) : [el("li", "note", "찾는 사람이 없어요.")]));
  $("more").hidden = found.length <= shown;
  const names = new Map(data.users.map((u) => [u.uid, u.email || u.name]));
  $("gifts").replaceChildren(...(data.gifts.length ? data.gifts.map((g) => gift(g, names.get(g.uid) || "지운 계정")) : [el("li", "note", "아직 준 토큰이 없어요.")]));
}

function person(u) {
  const li = el("li"), top = el("div", "top"), who = el("div", "who"), bal = el("div", "bal"), last = u.devices[0];
  who.append(el("b", "", u.name || u.email || "이름 없음"));
  if (u.name && u.email) who.append(el("div", "", u.email));
  if (!last) bal.append(el("b", "none", "아직 안 열어 봄"), el("div", "", u.seen ? `로그인 ${day(u.seen)}` : ""));
  else bal.append(el("b", "", last.tier === "plus" ? "플러스" : `🪙 ${last.b ?? 0}개`), el("div", "", `${last.tier === "plus" ? "" : PLACE[last.tier] + " · "}${when(last.at)}`));
  if (u.devices.length > 1) who.append(el("div", "", "다른 기기: " + u.devices.slice(1).map((d) => (d.tier === "plus" ? "플러스" : `${PLACE[d.tier]} ${d.b ?? 0}개`)).join(", ")));
  if (u.waiting) who.append(el("div", "wait", `받을 토큰 ${u.waiting}개`));
  const toggle = button(open === u.uid ? "닫기" : "토큰 주기", "", () => { open = open === u.uid ? "" : u.uid; message = null; render(); });
  toggle.setAttribute("aria-expanded", String(open === u.uid));
  toggle.setAttribute("aria-label", `${u.email || u.name} ${toggle.textContent}`);
  top.append(who, bal, toggle); li.append(top);
  if (open === u.uid) li.append(giveForm(u, last));
  return li;
}

function giveForm(u, last) {
  const f = el("form"), nl = el("label", "", "줄 토큰 수"), n = el("input"), ml = el("label", "", "메모 (관리자만 봄)"), memo = el("input");
  const st = el("p", "note wide" + (message ? (message.bad ? " bad" : " good") : ""), message ? message.text : last && last.tier === "plus" ? "플러스 이용자는 토큰이 필요 없어요. 주면 플러스가 끝난 뒤에 들어가요." : "");
  st.setAttribute("role", "status");
  n.type = "number"; n.min = 1; n.max = data.max; n.step = 1; n.required = true; n.inputMode = "numeric"; n.value = 10;
  memo.type = "text"; memo.maxLength = 200;
  const send = el("button", "pri wide"); send.type = "submit";
  const label = () => { send.textContent = n.validity.valid ? `토큰 ${Number(n.value)}개 주기` : "토큰 주기"; };
  let id = newId();
  const fresh = () => { id = newId(); label(); };   // 내용을 바꾸면 새로 주는 것. 그대로 다시 누르면 같은 id 라 두 번 주지 않는다
  n.oninput = fresh; label();
  nl.append(n); ml.append(memo);
  f.append(nl, ...[5, 10, 20, 50].map((x) => button(`${x}개`, "", () => { n.value = x; fresh(); })), ml, send, st);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const count = Number(n.value);
    send.disabled = true; st.className = "note wide"; st.textContent = "주는 중…";
    try { await call("/give", { id, uid: u.uid, n: count, note: memo.value.trim() }); }
    catch (err) { st.className = "note wide bad"; st.textContent = err.message; send.disabled = false; return; }
    message = { text: `토큰 ${count}개를 줬어요. 이 사람이 단어 한 장을 열면 들어가요.` };
    await load().catch(() => { st.className = "note wide good"; st.textContent = message.text + " 목록은 새로고침하면 바뀌어요."; });
  };
  return f;
}

function gift(g, name) {
  const li = el("li"), top = el("div", "top"), who = el("div", "who"), st = el("div", "bal");
  who.append(el("b", "", `${name}에게 ${g.n}개`), el("div", "", when(g.at)));
  if (g.note) who.append(el("div", "", g.note));
  st.append(el("div", g.status === "done" ? "good" : g.status === "wait" ? "wait" : "", STATUS[g.status] || g.status));
  if (g.doneAt) st.append(el("div", "", when(g.doneAt)));
  top.append(who, st);
  if (g.status === "wait") {
    const b = button("취소", "", async () => {
      b.disabled = true;
      try { await call("/cancel", { id: g.id }); } catch (e) { alert(e.message); }
      message = null;
      await load().catch((e) => say(e.message, true));
    });
    top.append(b);
  }
  li.append(top);
  return li;
}

$("q").oninput = () => { shown = PAGE; render(); };
$("more").onclick = () => { shown += PAGE; render(); };
// 관리 페이지(index.html)가 관리자인 것을 확인한 뒤 부른다. null 이면 로그아웃
export function show(u) {
  user = u; turn++; data = null; open = ""; message = null; $("tk-main").hidden = true; $("users").textContent = $("gifts").textContent = "";
  if (!u) return;
  say("불러오는 중…");
  load().catch((e) => { if (user === u) say(e.message, true); });
}
