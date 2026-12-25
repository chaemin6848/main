// 학습 자료 탭의 "이용자 질문": 질문 창에서 "내 질문을 AI 개선에 쓰기"에 동의한 사람이 보낸 질문(askShares, 서버는 worker/index.js 의 shareList).
// 질문 글·급수·날짜뿐이고 누가 보냈는지는 서버도 모른다. 개인정보가 섞여 들어온 질문은 여기서 지운다.
// 이용자가 지우거나 1년이 지난 질문은 목록에서 빠지므로, 쓸 때마다 새로 내려받고 예전에 받은 파일은 지운다.
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (text, cls, fn) => { const b = el("button", cls, text); b.type = "button"; b.onclick = fn; return b; };
const PAGE = 50;
let box, call, rows = null, info = {}, level = "", shown = PAGE, message = "", bad = false, turn = 0;
const inView = () => rows.filter((r) => !level || (r.level || "-") === level);

function render() {
  box.textContent = "";
  const m = el("p", "note" + (bad ? " bad" : ""), message); m.setAttribute("role", "status"); box.append(m);
  if (!rows) return;
  const list = inView();
  box.append(el("p", "note", rows.length ? `동의받은 질문 ${rows.length.toLocaleString()}개${info.full ? " (최근 것만)" : ""} · ${info.keep}일이 지나면 저절로 지워져요.` : "아직 모인 질문이 없어요. 질문 창에서 '내 질문을 AI 개선에 쓰기'에 동의한 사람의 질문만 여기에 모여요."));
  if (!rows.length) return;
  const bar = el("div", "bar");
  for (const [k, name] of [["", "전체"], ["N5", "N5"], ["N4", "N4"], ["N3", "N3"], ["N2", "N2"], ["N1", "N1"], ["-", "급수 없음"]]) {
    const n = rows.filter((r) => !k || (r.level || "-") === k).length; if (k && !n) continue;
    const b = button(`${name} ${n}`, "", () => { level = k; shown = PAGE; render(); }); b.setAttribute("aria-pressed", String(k === level)); bar.append(b);
  }
  const ul = el("ul", "rows");
  for (const r of list.slice(0, shown)) {
    const li = el("li"), top = el("div", "top"), who = el("div", "who"), del = button("지우기", "bad", () => drop(r, del));
    who.append(el("b", null, r.q), `${r.level || "급수 없음"} · ${r.day}`); del.setAttribute("aria-label", `지우기: ${r.q.slice(0, 30)}`);
    top.append(who, del); li.append(top); ul.append(li);
  }
  box.append(bar, ul);
  if (list.length > shown) box.append(button("더 보기", "", () => { shown += PAGE; render(); }));
  const tools = el("div", "ctl"); tools.append(button(`내려받기 (${list.length}개)`, "pri", () => download(list))); box.append(tools);
  box.append(el("p", "note", "이용자가 지운 질문은 다음에 받을 때 빠져요. 쓸 때마다 새로 받고 예전 파일은 지워 주세요. 저장소가 공개라 이 파일은 올리면 안 돼요."));
}

async function drop(r, b) {
  if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "정말 지우기"; return; }
  b.disabled = true;
  try { await call("/drop", { id: r.id }); rows = rows.filter((x) => x !== r); message = "질문 하나를 지웠어요."; bad = false; }
  catch (e) { message = e.message; bad = true; }
  render();
}

function download(list) {
  const link = el("a"); link.href = URL.createObjectURL(new Blob(list.map(({ id, q, level, day }) => JSON.stringify({ id, q, level, day }) + "\n"), { type: "application/x-ndjson" }));
  link.download = `questions-${new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10)}.jsonl`; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function mount(target, caller) { box = target; call = caller; }
// 이 화면을 열 때마다 새로 받는다
export async function open() {
  const t = ++turn; rows = null; message = "불러오는 중…"; bad = false; render();
  try { const r = await call(""); if (t !== turn) return; info = r; rows = r.rows; message = ""; }
  catch (e) { if (t !== turn) return; message = e.message; bad = true; }
  render();
}
export function reset() { turn++; rows = null; info = {}; level = ""; shown = PAGE; message = ""; bad = false; if (box) box.textContent = ""; }
