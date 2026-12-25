// LUMI ai 질문 모으기 동의 (12월 25일). 단어 한 장의 질문 창(/shared/ask.js)과 lumipomi.com/ai 가 함께 쓴다(lumipomi/build.py 가 복사).
//   "내 질문을 AI 개선에 쓰기" 스위치는 처음에 꺼져 있고, 켤 때 무엇을·왜·언제까지 모으는지 보여 주고 만 14세 이상인지 확인한 뒤 동의를 받는다.
//   켜지 않아도 질문 기능과 횟수는 똑같다. 저장은 서버가 한다(worker/index.js 의 shareKeep: 질문 글·급수·날짜만, 계정 없이).
//   동의는 이 기기의 이 계정에만 적용된다. localStorage nd_ask_share = { [uid]: { v: 동의한 글의 판(0 이면 꺼짐), at, ids: { 번호: 날짜 } } }
//   서버는 질문이 누구 것인지 모르므로, 지울 수 있게 돌려받은 번호(kept)를 여기에만 적어 둔다. 계정 삭제(/shared/account.js)도 이 번호로 지운다.
//   아래 동의 글에서 모으는 것·쓰는 곳·기간을 바꾸면 SHARE_V 를 올린다(다시 동의를 받는다). 서버의 SHARE_VERSIONS·SHARE_KEEP, privacy.html 세 언어도 함께.
const KEY = "nd_ask_share", SHARE_V = 1, KEEP_DAYS = 365;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (text, cls, fn) => { const b = el("button", cls, text); b.type = "button"; b.onclick = fn; return b; };

function read() { try { const o = JSON.parse(localStorage.getItem(KEY) || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
const mine = (uid) => { const m = (uid && read()[uid]) || {}; return { v: m.v || 0, at: m.at || 0, ids: m.ids && typeof m.ids === "object" ? m.ids : {} }; };
// 저장했으면 true. 저장소를 못 쓰면 동의도 켜지지 않는다
function write(uid, change) {
  if (!uid) return false;
  const all = read(), m = { ...mine(uid), ...change }, old = new Date(Date.now() - (KEEP_DAYS + 2) * 86400000).toISOString().slice(0, 10);
  m.ids = Object.fromEntries(Object.entries(m.ids).filter(([, day]) => day > old));   // 서버에서 이미 지워진 것
  all[uid] = m;
  try { localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch (e) { return false; }
}

// /api/ask 에 share 로 보낼 값. 동의하지 않았으면 undefined (보내지 않음)
export const shareValue = (uid) => (mine(uid).v === SHARE_V ? SHARE_V : undefined);
// 서버가 질문을 저장하고 돌려준 번호를 적는다
export function shareKept(uid, id) {
  if (!uid || typeof id !== "string" || !id) return;
  write(uid, { ids: { ...mine(uid).ids, [id]: new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10) } });
}

// 스위치 한 줄. o: { uid(): 로그인한 계정 또는 "", forget(ids): 서버에서 지움(Promise), privacy: 방침 주소 } → { el, paint }
export function shareRow(o) {
  css();
  const row = el("div", "nd-share"), sw = el("button", "nd-share-sw"), note = el("p", "nd-share-note"), del = button("", "nd-share-del", () => askDelete());
  sw.type = "button"; sw.setAttribute("role", "switch"); sw.append(el("span", null, "내 질문을 AI 개선에 쓰기"), el("i"));
  note.setAttribute("role", "status");
  row.append(sw, note, del);
  let said = "";
  function paint() {
    const uid = o.uid(), on = !!shareValue(uid), n = Object.keys(mine(uid).ids).length;
    row.hidden = !uid;
    sw.setAttribute("aria-checked", String(on));
    note.classList.toggle("said", !!said);
    note.textContent = said || (on ? "새 질문을 계정 없이 모아요. 이름이나 연락처는 쓰지 마세요." : "켠 사람의 질문만 모아요. 꺼 둬도 똑같이 쓸 수 있어요.");
    del.hidden = !n; del.textContent = `보낸 질문 ${n}개 지우기`;
  }
  const say = (t) => { said = t; paint(); said = ""; };
  sw.onclick = () => {
    const uid = o.uid(); if (!uid) return;
    if (shareValue(uid)) { write(uid, { v: 0, at: Date.now() }); say("껐어요. 이제 질문을 모으지 않아요."); }
    else askConsent(o, uid, (ok) => say(ok ? "켰어요. 지금부터 새로 쓰는 질문만 모아요." : "이 브라우저에는 저장할 수 없어서 켜지 못했어요."));
  };
  function askDelete() {
    const uid = o.uid(), ids = Object.keys(mine(uid).ids); if (!ids.length) return;
    const d = sheet(`보낸 질문 ${ids.length}개를 지울까요?`), msg = el("p", "nd-share-msg"); msg.setAttribute("role", "status");
    d.append(el("p", null, "이 기기에서 보낸 질문을 서버에서 바로 지워요. 되돌릴 수 없어요."),
      el("p", null, "이미 AI 학습에 쓴 질문은 학습이 끝난 모델에서 빼낼 수 없어요."), msg);
    const yes = button("지우기", "nd-share-pri", async () => {
      yes.disabled = true; msg.textContent = "지우는 중…";
      try {
        for (let i = 0; i < ids.length; i += 400) {
          const part = ids.slice(i, i + 400); await o.forget(part);
          const left = { ...mine(uid).ids }; part.forEach((id) => delete left[id]); write(uid, { ids: left });
        }
        d.close(); say("보낸 질문을 지웠어요.");
      } catch (e) { msg.textContent = "지우지 못했어요. 잠시 뒤에 다시 눌러 주세요."; yes.disabled = false; paint(); }
    });
    buttons(d, yes);
  }
  paint();
  return { el: row, paint };
}

function sheet(title) {
  const d = el("dialog", "nd-share-box"), h = el("h2", null, title); h.id = "nd-share-title";
  d.setAttribute("aria-labelledby", h.id); d.append(h);
  d.addEventListener("close", () => d.remove());
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal();
  return d;
}
function buttons(d, yes) { const r = el("div", "nd-share-row"); r.append(button("취소", "", () => d.close()), yes); d.append(r); }

function askConsent(o, uid, done) {
  const d = sheet("내 질문을 AI 개선에 쓸까요?"), list = el("dl");
  for (const [k, v] of [
    ["모으는 것", "지금부터 직접 써서 보내는 질문의 글, 고른 급수, 날짜"],
    ["쓰는 곳", "일본어 학습 AI를 만들고 고치는 학습 자료. 모은 질문의 답은 다른 공개 AI가 새로 써요."],
    ["보관 기간", "질문한 날부터 1년. 그전에도 이 기기에서 지울 수 있어요."],
    ["모으지 않는 것", "이름, 이메일, 계정, LUMI ai의 답, 지난 대화"],
  ]) list.append(el("dt", null, k), el("dd", null, v));
  d.append(list,
    el("p", null, "동의하지 않아도 돼요. 질문 기능과 횟수는 똑같고, 켠 뒤에도 언제든 끌 수 있어요."),
    el("p", null, "이메일이나 전화번호가 보이는 질문은 저장하지 않지만 다 걸러 내지는 못해요. 질문에 개인정보를 쓰지 마세요."));
  const age = el("label", "nd-share-age"), c = el("input"); c.type = "checkbox"; age.append(c, "만 14세 이상이에요");
  const yes = button("동의하고 켜기", "nd-share-pri", () => { const ok = c.checked && write(uid, { v: SHARE_V, at: Date.now() }); d.close(); done(ok); });
  yes.disabled = true; c.onchange = () => { yes.disabled = !c.checked; };
  const pv = el("a", null, "개인정보처리방침 보기"); pv.href = o.privacy; pv.target = "_blank"; pv.rel = "noopener";
  d.append(age); buttons(d, yes); d.append(pv);
}

function css() {
  if (document.getElementById("nd-share-css")) return;
  const s = el("style"); s.id = "nd-share-css";
  s.textContent = ".nd-share{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:0 10px;margin-top:6px;padding:4px 12px 8px;border:1px solid var(--line,#ddd);border-radius:12px;background:var(--card,#fff);color:var(--ink,#222);word-break:keep-all;overflow-wrap:break-word}.nd-share[hidden],.nd-share [hidden]{display:none!important}"
    + ".nd-share-sw{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;padding:0;border:0;background:none;color:inherit;font:inherit;font-size:14px;font-weight:700;text-align:left;cursor:pointer}"
    + ".nd-share-sw i{flex:none;position:relative;width:44px;height:26px;border-radius:999px;background:var(--field,#7a899f);transition:background-color .15s}.nd-share-sw i::after{content:\"\";position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background:var(--card,#fff);transition:transform .15s}"
    + ".nd-share-sw[aria-checked=true] i{background:var(--fill,#2c7cc0)}.nd-share-sw[aria-checked=true] i::after{transform:translateX(18px)}@media (prefers-reduced-motion:reduce){.nd-share-sw i,.nd-share-sw i::after{transition:none}}"
    + ".nd-share-note{margin:0;font-size:12.5px;line-height:1.45;color:var(--muted,#666)}"
    + ".nd-share-del{min-height:32px;padding:0;border:0;background:none;color:var(--muted,#666);font:inherit;font-size:12.5px;text-decoration:underline;text-underline-offset:3px;cursor:pointer;white-space:nowrap}"
    + ".nd-share-box{box-sizing:border-box;width:min(420px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow-y:auto;padding:20px;border:1px solid var(--line,#ddd);border-radius:20px;background:var(--paper,#fff);color:var(--ink,#222);font-size:14.5px;line-height:1.55;word-break:keep-all;overflow-wrap:break-word}.nd-share-box::backdrop{background:rgba(12,24,44,.55)}"
    + ".nd-share-box h2{margin:0 0 12px;font-size:18px;font-weight:800;line-height:1.35;letter-spacing:-.02em}.nd-share-box p{margin:10px 0 0}.nd-share-box a{display:block;margin-top:12px;font-size:13px;color:var(--muted,#666);text-align:center;text-underline-offset:3px}"
    + ".nd-share-box dl{display:grid;gap:2px;margin:0;padding:12px 14px;border-radius:14px;background:var(--card,#fff)}.nd-share-box dt{font-size:12.5px;font-weight:700;color:var(--muted,#666)}.nd-share-box dd{margin:0 0 8px}.nd-share-box dd:last-child{margin-bottom:0}"
    + ".nd-share-age{display:flex;align-items:center;gap:9px;min-height:44px;margin-top:8px;font-weight:700;cursor:pointer}.nd-share-age input{width:20px;height:20px;margin:0;accent-color:var(--fill,#2c7cc0)}"
    + ".nd-share-row{display:grid;grid-template-columns:1fr 1.6fr;gap:8px;margin-top:10px}.nd-share-row button{min-height:46px;padding:8px 12px;border:0;border-radius:12px;background:var(--cream,#e0e9f4);color:var(--ink,#222);font:inherit;font-size:15px;font-weight:700;cursor:pointer}.nd-share-row .nd-share-pri{background:var(--ink,#222);color:var(--on-ink,#fff)}.nd-share-row button:disabled{opacity:.45;cursor:default}.nd-share-msg:empty{display:none}"
    + ".nd-share :focus-visible,.nd-share-box :focus-visible{outline:3px solid var(--fill,#2c7cc0);outline-offset:2px}";
  document.head.append(s);
}
