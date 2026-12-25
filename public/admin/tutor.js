// 관리 페이지의 학습 자료 탭: 공개 모델이 쓴 초안을 하나씩 고쳐 통과시키거나 버린다. 저장과 AI 검사는 worker/index.js 의 /api/admin/tutor
// 처음 20개는 검사 결과를 감추고 확인한다. 사람이 고친 것과 견줘서 검사 모델을 얼마나 믿을지 정하기 위해서다.
import { idToken } from "/shared/account.js";
import * as review from "./tutor-review.js";
import * as questions from "./tutor-questions.js";

const BLIND = 20, GOAL = 200;
// 위쪽 단추로 gpt-oss 검사 결과(tutor-review.js), 1차 초안(사람이 고침), 동의받은 이용자 질문(tutor-questions.js)을 오간다
const root = document.getElementById("tutor"), modes = document.createElement("div"), box = document.createElement("div"), box2 = document.createElement("div"), box3 = document.createElement("div");
box.className = box2.className = box3.className = "part"; modes.className = "bar";
let mode = "review", savedRows = [];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (text, cls, fn) => { const b = el("button", cls, text); b.type = "button"; b.onclick = fn; return b; };
let drafts = [], saved = {}, at = "", back = [], skipped = new Set(), turn = 0, running = false, message = "", checkBtn = null, onlyBad = true;

const call = (path, body) => api("/api/admin/tutor" + path, body);
async function api(url, body) {
  const r = await fetch(url, {
    method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${await idToken()}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "서버의 답을 받지 못했어요. 잠시 뒤에 다시 해 주세요.");
  return j;
}
const mine = (d) => saved[d.id] || {};
const flags = (d) => Object.values(mine(d).chk || {}).filter((c) => !c.ok);
const done = () => drafts.filter((d) => mine(d).status);
const byHand = () => done().filter((d) => !mine(d).auto);
const suspects = () => drafts.filter((d) => !mine(d).status && flags(d).length);
const filtering = () => onlyBad && byHand().length >= BLIND && drafts.some((d) => flags(d).length);   // 처음 20개는 검사 결과를 감추므로 거르지 않는다

// 다음에 볼 것: 처음 20개는 순서대로, 그 뒤로는 검사 모델이 의심한 것부터
function next() {
  const left = filtering() ? suspects() : drafts.filter((d) => !mine(d).status), fresh = left.filter((d) => !skipped.has(d.id));
  if (!fresh.length) skipped.clear();
  const list = fresh.length ? fresh : left;
  if (byHand().length >= BLIND) list.sort((a, b) => flags(b).length - flags(a).length);
  return list[0] ? list[0].id : "";
}
const grow = (t) => { t.style.height = "auto"; t.style.height = t.scrollHeight + 3 + "px"; };

function render() {
  box.textContent = "";
  const n = done(), hand = byHand(), ok = n.filter((d) => mine(d).status === "ok");
  box.append(el("p", "note", `통과 ${ok.length}${ok.some((d) => mine(d).auto) ? `(자동 ${ok.filter((d) => mine(d).auto).length})` : ""} · 버림 ${n.length - ok.length} · 남음 ${drafts.length - n.length} (목표 ${GOAL}개)`));
  const m = el("p", "note", message); m.setAttribute("role", "status"); box.append(m);
  if (hand.length >= BLIND && n.length < drafts.length && drafts.some((x) => flags(x).length)) {
    const l = el("label", "tt-only"), c = el("input"); c.type = "checkbox"; c.checked = onlyBad;
    c.onchange = () => { onlyBad = c.checked; skipped.clear(); at = next(); render(); box.querySelector(".tt-only input").focus(); };
    l.append(c, `AI가 의심한 답만 보기 (남은 것 ${suspects().length}개)`); box.append(l);
  }
  const d = drafts.find((x) => x.id === at);
  if (d) box.append(card(d, m));
  else box.append(el("p", "", !drafts.length ? "아직 초안이 없어요." : filtering() && n.length < drafts.length ? "AI가 의심한 답은 모두 확인했어요. 나머지도 보려면 위의 표시를 끄세요." : "모두 확인했어요."));
  const tools = el("div", "ctl"), left = drafts.filter((x) => !mine(x).chk);
  if (left.length) { checkBtn = button(running ? "AI 검사 멈추기" : `AI 검사 돌리기 (${left.length}개)`, "", () => running ? (running = false) : check()); tools.append(checkBtn); }
  if (hand.length >= BLIND && n.length < drafts.length && !running) tools.append(button(`나머지 ${drafts.length - n.length}개 자동으로 끝내기`, "pri", auto));
  if (ok.length) tools.append(button("통과한 답 내려받기", "", download));
  box.append(tools);
  if (hand.length >= BLIND) box.append(el("p", "note", score(hand)));
  else box.append(el("p", "note", `처음 ${BLIND}개는 AI 검사 결과를 감춰요. 직접 고친 것과 견줘서 검사를 믿어도 되는지 보기 위해서예요.`));
  box.querySelectorAll("textarea").forEach(grow);
}

function card(d, m) {
  const s = mine(d), c = el("div", "tt-card");
  c.append(el("p", "note", `${d.id} · ${d.kind} · ${d.level}${s.status ? (s.status === "ok" ? " · 통과함" : " · 버림") + (s.auto ? "(자동)" : "") : ""}`));
  const area = (name, v) => { const l = el("label", "", name), t = el("textarea"); t.value = v; t.oninput = () => grow(t); l.append(t); c.append(l); return t; };
  const q = area("질문", s.q || d.q), a = area("답 (**별표**는 굵은 글씨)", s.a || d.a);
  for (const w of d.notes || []) c.append(el("p", "tt-why", w));
  if (byHand().length >= BLIND || s.status) for (const [who, r] of Object.entries(s.chk || {})) {
    c.append(el("p", "tt-why" + (r.ok ? "" : " bad"), `${who === "gpt" ? "gpt-oss" : "Qwen"}: ${r.ok ? "틀린 곳을 못 찾음" : r.why}`));
  }
  const act = el("div", "tt-act");
  const save = async (status) => {
    act.querySelectorAll("button").forEach((b) => { b.disabled = true; });
    const row = { auto: false, id: d.id, q: q.value.trim(), a: a.value.trim(), status, edited: q.value.trim() !== d.q || a.value.trim() !== d.a };
    try { await call("/save", row); }
    catch (e) { m.textContent = e.message; m.classList.add("bad"); act.querySelectorAll("button").forEach((b) => { b.disabled = false; }); return; }
    saved[d.id] = { ...mine(d), ...row }; message = ""; back.push(d.id); at = next(); render();
  };
  act.append(button("버리기", "", () => save("drop")), button("나중에", "", () => { skipped.add(d.id); back.push(d.id); at = next(); render(); }), button("통과", "pri", () => save("ok")));
  c.append(act);
  if (back.length) c.append(button("이전 것 다시 보기", "", () => { at = back.pop(); render(); }));
  return c;
}

// 사람이 고치거나 버린 것을 검사 모델이 얼마나 잡았나
function score(n) {
  const seen = n.filter((d) => mine(d).chk);
  if (!seen.length) return "AI 검사를 돌리면 검사가 얼마나 맞는지 여기에 나와요.";
  const wrong = seen.filter((d) => mine(d).status === "drop" || mine(d).edited), fine = seen.filter((d) => !wrong.includes(d));
  return `AI 검사 성적: 고치거나 버린 ${wrong.length}개 가운데 ${wrong.filter((d) => flags(d).length).length}개를 잡았고, 그대로 통과시킨 ${fine.length}개 가운데 ${fine.filter((d) => flags(d).length).length}개를 잘못 의심했어요.`;
}

async function check() {
  const t = turn, todo = drafts.filter((d) => !mine(d).chk), total = todo.length;
  running = true; message = "AI가 검사하는 중…"; render();
  let count = 0, error = "";
  const status = () => box.querySelector("[role=status]");
  const work = async () => {
    for (let d; running && t === turn && (d = todo.shift());) {
      try { const { chk } = await call("/check", { id: d.id, q: d.q, a: d.a }); saved[d.id] = { ...mine(d), chk }; count++; }
      catch (e) { error = e.message; running = false; }
      if (t === turn && status()) status().textContent = `AI가 검사하는 중… ${count}/${total}`;   // 고치던 글이 지워지지 않게 다시 그리지 않는다
    }
  };
  await Promise.all([work(), work(), work()]);
  if (t !== turn) return;
  if (!at) { at = next(); if (at) { message = ""; running = false; render(); } }
  running = false; message = error || `AI 검사 ${count}개를 마쳤어요.`;
  if (status()) status().textContent = message;
  const rest = drafts.filter((d) => !mine(d).chk).length;
  if (checkBtn) { checkBtn.textContent = `AI 검사 돌리기 (${rest}개)`; checkBtn.hidden = !rest; }
}

// 남은 것을 사람 없이 끝낸다: 의심받지 않은 답은 그대로 통과, 의심받은 답은 서버가 고치고 다시 검사해서 통과나 버림
async function auto() {
  const t = turn, todo = drafts.filter((d) => !mine(d).status), total = todo.length;
  running = true; at = ""; message = ""; let count = 0, error = "";
  const show = () => {
    box.textContent = "";
    const m = el("p", "note", `자동으로 끝내는 중… ${count}/${total}. 이 화면을 켜 두세요.`); m.setAttribute("role", "status");
    box.append(m, button("멈추기", "", () => { running = false; }));
  };
  show();
  const work = async () => {
    for (let d; running && t === turn && (d = todo.shift());) {
      try {
        if (!mine(d).chk) saved[d.id] = { ...mine(d), chk: (await call("/check", { id: d.id, q: d.q, a: d.a })).chk };
        const why = [...flags(d).map((c) => c.why || "틀린 곳이 있음"), ...(d.notes || [])].join(" ");
        saved[d.id] = { ...mine(d), ...await call("/auto", { id: d.id, q: d.q, a: d.a, level: d.level, why }) }; count++;
      } catch (e) { error = e.message; running = false; }
      if (t === turn) box.querySelector("[role=status]").textContent = `자동으로 끝내는 중… ${count}/${total}. 이 화면을 켜 두세요.`;
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  if (t !== turn) return;
  running = false; message = error || (count < total ? `${count}개까지 하고 멈췄어요.` : "모두 끝났어요. \"통과한 답 내려받기\"를 눌러 주세요."); at = next(); render();
}

function download() {
  const rows = done().filter((d) => mine(d).status === "ok").map((d) => ({ id: d.id, kind: d.kind, q: mine(d).q, a: mine(d).a, level: d.level, source: d.source, by: d.by, checked: mine(d).auto ? "자동" : "관리자" }));
  const link = el("a"); link.href = URL.createObjectURL(new Blob(rows.map((r) => JSON.stringify(r) + "\n"), { type: "application/x-ndjson" }));
  link.download = "tutor-checked.jsonl"; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// 관리 페이지(index.html)가 관리자인 것을 확인한 뒤 부른다. null 이면 로그아웃
export async function show(u) {
  const t = ++turn; running = false; drafts = []; saved = {}; at = ""; back = []; skipped.clear(); message = ""; box.textContent = ""; box2.textContent = ""; savedRows = []; review.reset(); questions.reset();
  root.textContent = "";
  if (!u) return;
  modes.textContent = "";
  for (const [k, name] of [["review", "gpt-oss 검사 결과"], ["first", "1차 초안"], ["asked", "이용자 질문"]]) {
    const b = button(name, "", () => { mode = k; pickMode(); }); b.dataset.mode = k; modes.append(b);
  }
  root.append(modes, box2, box, box3); questions.mount(box3, (path, body) => api("/api/admin/questions" + path, body));
  pickMode();
  box.append(el("p", "note", "불러오는 중…"));
  try {
    const s = await call("");
    if (t !== turn) return;
    savedRows = s.rows; review.mount(box2, call, savedRows);
    saved = Object.fromEntries(s.rows.map((r) => [r.id, r]));
    const f = await fetch("tutor-drafts.json").then((r) => { if (!r.ok) throw new Error("초안을 불러오지 못했어요."); return r.json(); });
    if (t !== turn) return;
    drafts = f; at = next(); render();
  } catch (e) { if (t === turn) { box.textContent = ""; box.append(el("p", "note bad", e.message)); if (!savedRows.length) review.mount(box2, call, []); } }
}
function pickMode() {
  for (const b of modes.children) b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
  box.hidden = mode !== "first"; box2.hidden = mode !== "review"; box3.hidden = mode !== "asked";
  if (mode === "asked") questions.open();
}
