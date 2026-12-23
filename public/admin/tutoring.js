// 관리 페이지의 과외 신청 탭. 권한은 firestore.rules 의 tutoringRequests 가 지킨다
import { getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, query, orderBy, limit, onSnapshot, doc, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const db = getFirestore(getApps()[0]);
const WHO = { high: "고등학생", grad: "졸업생 · 재수", univ: "대학생", adult: "직장인", other: "기타" };
const SUB = { "eju-ja": "EJU 일본어", "eju-sogo": "EJU 종합과목", jlpt: "일본어 · JLPT", apply: "출원 서류 · 면접", other: "기타",
  basic: "왕초보 · 기초", talk: "일상 회화", travel: "여행 일본어", culture: "애니 · 드라마 · J-POP" };
const TRACK = { exam: "EJU · 유학", hobby: "취미 · 회화" };
const FREQ = { "1": "주 1회", "2": "주 2회", "3": "주 3회 이상", any: "" };
const MODE = { online: "온라인", offline: "대면", any: "상관없음" };
const STATUS = { new: "새 신청", contacted: "연락함", done: "끝남" };
const note = document.getElementById("tt-note"), list = document.getElementById("tt-list"), bar = document.getElementById("tt-bar");
let rows = [], filter = "open", stop = null;

const say = (t, bad) => { note.textContent = t; note.classList.toggle("bad", !!bad); note.hidden = !t; };
const fmt = ts => ts && ts.toDate ? ts.toDate().toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" }) : "";
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

bar.addEventListener("click", ev => {
  const b = ev.target.closest("button"); if (!b) return;
  filter = b.dataset.f;
  bar.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  render();
});

function render() {
  list.textContent = "";
  const shown = rows.filter(r => filter === "all" || (filter === "exam" || filter === "hobby" ? (r.track || "exam") === filter : filter === "open" ? r.status !== "done" : r.status === filter));
  if (!shown.length) { list.append(el("li", "note", "해당하는 신청서가 없어요.")); return; }
  for (const r of shown) {
    const li = el("li", "item s-" + r.status);
    const head = el("div", "head"), who = el("b", "", r.name + " ");
    who.append(el("span", "track t-" + (r.track || "exam"), TRACK[r.track || "exam"]));
    head.append(who, el("time", "", fmt(r.createdAt)));
    const dl = el("dl");
    const add = (k, v) => { if (v) dl.append(el("dt", "", k), el("dd", "", v)); };
    add("연락처", r.contact); add("상황", WHO[r.who] || r.who); add("과목", (r.subjects || []).map(s => SUB[s] || s).join(", "));
    add("방식", MODE[r.mode] || r.mode); add("횟수", FREQ[r.freq] ?? r.freq); add("실력", r.level); add("목표", r.goal); add("시간", r.time); add("남긴 말", r.message);
    add("계정", r.uid ? "로그인해서 보냄" : "");
    const ctl = el("div", "ctl");
    const sel = el("select"); sel.setAttribute("aria-label", "상태");
    for (const [k, v] of Object.entries(STATUS)) { const o = el("option", "", v); o.value = k; o.selected = k === r.status; sel.append(o); }
    const memo = el("input"); memo.type = "text"; memo.maxLength = 2000; memo.placeholder = "메모 (관리자만 봄)"; memo.value = r.memo || ""; memo.setAttribute("aria-label", "메모");
    const save = el("button", "", "저장"), del = el("button", "del", "삭제"), st = el("span", "st");
    save.type = del.type = "button";
    save.onclick = async () => {
      save.disabled = true; st.textContent = "저장 중…";
      try { await updateDoc(doc(db, "tutoringRequests", r.id), { status: sel.value, memo: memo.value.trim() }); st.textContent = "저장됨"; }
      catch (e) { st.textContent = "실패: 권한 확인"; }
      save.disabled = false;
    };
    del.onclick = async () => {
      if (!confirm(r.name + " 님의 신청서를 지울까요? 되돌릴 수 없어요.")) return;
      try { await deleteDoc(doc(db, "tutoringRequests", r.id)); } catch (e) { st.textContent = "삭제 실패"; }
    };
    ctl.append(sel, memo, save, del, st);
    li.append(head, dl, ctl);
    list.append(li);
  }
}

// 관리 페이지(index.html)가 관리자인 것을 확인한 뒤 부른다. null 이면 로그아웃. onNew 는 새 신청 수를 받는다
export function show(u, onNew) {
  if (stop) { stop(); stop = null; }
  rows = []; list.textContent = ""; bar.hidden = true; onNew(0);
  if (!u) return;
  say("불러오는 중…");
  stop = onSnapshot(query(collection(db, "tutoringRequests"), orderBy("createdAt", "desc"), limit(300)), snap => {
    rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const n = rows.filter(r => r.status === "new").length;
    onNew(n); say(n ? `새 신청 ${n}건` : ""); bar.hidden = false; render();
  }, () => say("신청서를 불러오지 못했어요. 새로고침해 주세요.", true));
}
