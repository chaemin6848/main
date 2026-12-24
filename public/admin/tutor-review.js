// 학습 자료 탭의 "gpt-oss 검사 결과": Gemma 초안을 gpt-oss-120b 가 검사하고 고쳐 쓴 결과를 사람이 훑어보고 승인·거절한다.
// 결과 파일(검사 결과 .jsonl)은 저장소가 공개라 사이트에 올리지 않고, 관리자가 이 화면에서 기기에 있는 파일을 연다. 파일은 서버로 보내지 않는다.
// 승인·거절만 /api/admin/tutor/save 로 저장한다(id 가 m 으로 시작). 손대지 않은 것은 gpt-oss 판정 그대로 쓴다(checked: "자동").
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (text, cls, fn) => { const b = el("button", cls, text); b.type = "button"; b.onclick = fn; return b; };
const grow = (t) => { t.style.height = "auto"; t.style.height = t.scrollHeight + 3 + "px"; };
const VIEWS = { fixed: "gpt-oss가 고친 것", kept: "그대로 통과한 것", dropped: "gpt-oss가 버린 것", all: "전체" };

let box, call, rows = [], saved = {}, view = "fixed", at = "", back = [], skipped = new Set(), message = "", fileName = "";
const mine = (r) => saved[r.id] || {};
const inView = (r, v = view) => v === "all" || (v === "fixed" ? r.status === "ok" && r.fixed : v === "kept" ? r.status === "ok" && !r.fixed : r.status === "drop");
const final = (r) => (mine(r).status ? mine(r).status === "ok" : r.status === "ok");   // 학습에 들어가나
function next() {
  const left = rows.filter((r) => inView(r) && !mine(r).status), fresh = left.filter((r) => !skipped.has(r.id));
  if (!fresh.length) skipped.clear();
  return (fresh[0] || left[0] || {}).id || "";
}

function summary() {
  const ok = rows.filter((r) => r.status === "ok"), seen = rows.filter((r) => mine(r).status), wait = rows.filter((r) => r.status === "wait").length;
  const yes = seen.filter((r) => mine(r).status === "ok"), edited = yes.filter((r) => mine(r).edited);
  return [
    `gpt-oss 통과 ${ok.length}개 (고쳐 씀 ${ok.filter((r) => r.fixed).length} · 그대로 ${ok.filter((r) => !r.fixed).length}) · 버림 ${rows.filter((r) => r.status === "drop").length}${wait ? ` · 못 봄 ${wait}` : ""}`,
    `직접 본 것 ${seen.length}개: 승인 ${yes.length - edited.length} · 고쳐서 승인 ${edited.length} · 거절 ${seen.length - yes.length}`,
    `학습에 들어갈 것 ${rows.filter(final).length}개`,
  ];
}

function render() {
  box.textContent = "";
  const pick = el("label", "tt-file"), file = el("input"); file.type = "file"; file.accept = ".jsonl,application/x-ndjson,application/json,text/plain";
  file.onchange = () => file.files[0] && open(file.files[0]);
  pick.append(fileName ? `열린 파일: ${fileName} (다른 파일 열기)` : "검사 결과 파일 열기", file);
  box.append(pick);
  const m = el("p", "note", message); m.setAttribute("role", "status");
  if (!rows.length) { box.append(m, el("p", "note", "Claude가 보내 준 검사 결과 파일(.jsonl)을 열면 원래 답과 gpt-oss가 고친 답을 나란히 볼 수 있어요. 파일은 이 기기 안에서만 읽어요.")); return; }
  for (const line of summary()) box.append(el("p", "note", line));
  const bar = el("div", "bar");
  for (const [k, name] of Object.entries(VIEWS)) {
    const b = button(`${name} ${rows.filter((r) => inView(r, k) && !mine(r).status).length}`, "", () => { view = k; skipped.clear(); at = next(); message = ""; render(); });
    b.setAttribute("aria-pressed", String(k === view)); bar.append(b);
  }
  box.append(bar, m);
  const r = rows.find((x) => x.id === at);
  box.append(r ? card(r, m) : el("p", "note", `${VIEWS[view]}는 모두 봤어요.`));
  const tools = el("div", "ctl");
  tools.append(button(`학습 자료 내려받기 (${rows.filter(final).length}개)`, "pri", download));
  box.append(tools);
}

function answer(title, text, cls) {
  const d = el("div", "tt-col"); d.append(el("p", "note", title), el("div", "tt-ans" + (cls ? " " + cls : ""), text)); return d;
}

function card(r, m) {
  const s = mine(r), c = el("div", "tt-card");
  const verdict = r.status === "ok" ? (r.fixed ? "gpt-oss가 고쳐 씀" : "gpt-oss가 틀린 곳을 못 찾음") : r.status === "drop" ? `gpt-oss가 버림${r.reason ? `: ${r.reason}` : ""}` : "검사 못 함";
  c.append(el("p", "note", `${r.id} · ${r.kind} · ${r.level} · ${verdict}`));
  c.append(el("p", "tt-q", r.q));
  const two = el("div", "tt-two");
  if (r.a0 && r.a0 !== r.a) two.append(answer("Gemma 원래 답", r.a0, "old"), answer(r.status === "ok" ? "gpt-oss가 고친 답" : "마지막으로 고친 답", r.a));
  else two.append(answer("답", r.a));
  c.append(two);
  for (const w of r.why || []) c.append(el("p", "tt-why", `gpt-oss 지적: ${w}`));
  // 고쳐서 승인: 누르면 고칠 칸이 나온다
  let edit = null;
  const act = el("div", "tt-act"), ok = button("승인", "pri", () => save("ok"));
  const editBtn = button("직접 고치기", "", () => {
    edit = el("textarea"); edit.value = r.a; edit.oninput = () => grow(edit);
    const l = el("label", "", "고친 답 (**별표**는 굵은 글씨)"); l.append(edit); editBtn.replaceWith(l); grow(edit); edit.focus(); ok.textContent = "고쳐서 승인";
  });
  c.append(editBtn);
  const save = async (status) => {
    act.querySelectorAll("button").forEach((b) => { b.disabled = true; });
    const a = (edit ? edit.value : r.a).trim(), row = { id: r.id, q: r.q, a, status, edited: a !== r.a };
    try { await call("/save", row); }
    catch (e) { m.textContent = e.message; m.classList.add("bad"); act.querySelectorAll("button").forEach((b) => { b.disabled = false; }); return; }
    saved[r.id] = { ...s, ...row, auto: false }; message = ""; back.push(r.id); at = next(); render();
  };
  act.append(button("거절", "bad", () => save("drop")), button("나중에", "", () => { skipped.add(r.id); back.push(r.id); at = next(); render(); }), ok);
  c.append(act);
  if (back.length) c.append(button("이전 것 다시 보기", "", () => { at = back.pop(); render(); }));
  return c;
}

async function open(f) {
  try {
    const list = (await f.text()).split("\n").map((l) => l.trim()).filter(Boolean).map((l) => JSON.parse(l));
    if (!list.length || !list.every((r) => typeof r.id === "string" && /^m\d{4}$/.test(r.id) && r.q && r.a)) throw new Error("검사 결과 파일이 아니에요. Claude가 보내 준 .jsonl 파일을 골라 주세요.");
    rows = list; fileName = f.name; skipped.clear(); back = []; view = rows.some((r) => r.status === "ok" && r.fixed) ? "fixed" : "all"; at = next(); message = "";
  } catch (e) { message = e instanceof SyntaxError ? "파일을 읽지 못했어요. .jsonl 파일인지 확인해 주세요." : e.message; }
  render();
}

function download() {
  const out = rows.filter(final).map((r) => {
    const s = mine(r);
    return { id: r.id, kind: r.kind, q: r.q, a: s.status ? s.a : r.a, level: r.level, source: r.source, by: r.by, fixed: !!r.fixed, edited: !!s.edited, checked: s.status ? "관리자" : "자동" };
  });
  const link = el("a"); link.href = URL.createObjectURL(new Blob(out.map((r) => JSON.stringify(r) + "\n"), { type: "application/x-ndjson" }));
  link.download = "tutor-checked-2.jsonl"; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// tutor.js 가 부른다. savedRows: 서버에 저장된 확인 기록(id 가 m 으로 시작하는 것만 씀)
export function mount(target, caller, savedRows) {
  box = target; call = caller; saved = Object.fromEntries(savedRows.filter((r) => /^m/.test(r.id)).map((r) => [r.id, r]));
  render();
}
export function reset() { rows = []; saved = {}; at = ""; back = []; skipped.clear(); message = ""; fileName = ""; }
