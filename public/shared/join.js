// 단어 한 장 가입 안내 (window.NDJoin). /japanese/index.html 이 불러온다. 로그인하지 않은 사람에게만 보인다.
//   NDJoin.slot(부모 요소, trigger, key, opt)  부모 끝에 안내를 붙인다. key: 같은 화면을 다시 그릴 때 같은 안내를 다시 붙이기 위한 값
//     trigger  quiz_complete   퀴즈 결과 (quizsession.js showResult)
//              daily_complete  외우기 카드를 다 외운 화면 (quizsession.js paintFlash)
//              wordbook        단어장 탭 위 한 줄. opt.saved·opt.checked 가 5개 이상일 때만
//              token_lock      토큰이 모자라거나 잠긴 것을 눌렀을 때의 창 (unitsteps.js). opt.close: 창 닫기, opt.tokens: 토큰 문구
// 규칙(2026-12-23 채민 설계안): 하루 한 번. 닫으면 7일, 세 번 닫을 때마다 30일 동안 숨긴다. 화면에 실제로 보였을 때 한 번으로 센다.
//   localStorage nd_join = { day, n(닫은 횟수), until(ms) }
// 통계: window 이벤트 "nd:join" { act: view·click·dismiss, trigger } → /shared/google-tags.js. 가입은 account.js 의 "nd:sign-up"
//   (어느 안내에서 왔는지 sessionStorage nd_join_from 에 적어 두면 account.js 가 읽는다)
// 로그인한 사람은 하루 한 번 /api/member 를 불러 가입 기록(사전가입 혜택)을 남기고, 출시 뒤에는 혜택을 적용받는다. 앱에서도 한다.
// 앱 출시 뒤(NDPay.launched())에는 혜택 문구 대신 진도 저장 문구가 나온다.
import { onUser, signIn, member, errorText } from "/shared/account.js";

const KEY = "nd_join", DAY = 86400000, MIN_WORDS = 5;
const app = !!window.JDAndroid;
// 인스타그램·카카오톡 같은 앱 안의 브라우저에서는 Google 이 로그인을 막는다 → 이메일 가입을 앞에 둔다
const inApp = /Instagram|FBAN|FBAV|FB_IAB|KAKAOTALK|NAVER\(inapp|\bLine\/|DaumApps|; wv\)/i.test(navigator.userAgent);
const launched = () => !!(window.NDPay && window.NDPay.launched && window.NDPay.launched());
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const tell = (act, trigger) => { try { window.dispatchEvent(new CustomEvent("nd:join", { detail: { act, trigger } })); } catch (e) {} };
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const button = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; };

let memo = null;   // 저장을 못 하는 브라우저에서도 이 화면에 있는 동안은 지킨다
function read() {
  if (memo) return memo;
  let s = null; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  return s && typeof s === "object" ? s : {};
}
function write(change) { memo = { ...read(), ...change }; try { localStorage.setItem(KEY, JSON.stringify(memo)); } catch (e) {} }
const allowed = () => { const s = read(); return s.day !== today() && !(Number(s.until) > Date.now()); };

let mailed = false;   // 이메일 가입 칸에서 이미 수신에 동의함
let user = null, known = false, waiting = null, live = null;   // live: { key, node, trigger } 지금 화면에 붙인 안내

function text(trigger, opt) {
  const gift = !launched();
  if (trigger === "wordbook") return { line: opt.saved >= MIN_WORDS ? `단어장에 ${opt.saved}개 모였어요. 가입하면 기기를 바꿔도 단어장이 남아요.` : `외운 단어가 ${opt.checked}개 모였어요. 가입하면 기기를 바꿔도 기록이 남아요.` };
  if (opt.tokens) return { title: gift ? "앱 출시 전 가입하면 플러스 1개월 무료" : "토큰을 계정에 보관할까요?", body: "토큰은 로그인해야 서버에 저장돼요. 가입하면 지금까지 모은 토큰이 안전하게 보관돼요." };
  if (gift) return { title: "앱 출시 전 가입하면 플러스 1개월 무료", body: "지금 가입하면 진도와 단어장이 저장되고, 앱이 출시되면 플러스 1개월을 무료로 시작해요. 카드 등록은 필요 없어요." };
  return { title: "이 기록, 사라지기 전에 저장할까요?", body: "지금 기록은 이 브라우저에만 있어요. 가입하면 진도와 단어장이 기기가 바뀌어도 그대로 이어져요." };
}

function slot(parent, trigger, key, opt = {}) {
  if (app || !parent) return;
  if (!known) { waiting = [parent, trigger, key, opt]; return; }
  if (live && live.key === key) { if (live.node.parentNode !== parent) parent.append(live.node); return; }
  if (user || !allowed()) return;
  if (trigger === "wordbook" && !(opt.saved >= MIN_WORDS || opt.checked >= MIN_WORDS)) return;
  style();
  const t = text(trigger, opt), node = el("aside", "nd-join" + (t.line ? " is-line" : ""));
  node.setAttribute("aria-label", "회원가입 안내");
  let seen = false;
  const view = () => { if (seen) return; seen = true; write({ day: today() }); tell("view", trigger); };
  const from = () => { view(); tell("click", trigger); try { sessionStorage.setItem("nd_join_from", JSON.stringify({ trigger, at: Date.now() })); } catch (e) {} };
  const msg = el("p", "nd-join-msg"); msg.setAttribute("role", "status");
  const google = button("nd-join-go", t.line ? "Google로 가입" : "Google로 3초 만에 가입", async () => {
    from(); google.disabled = true; msg.textContent = "";
    try { await signIn(); } catch (e) { msg.textContent = errorText(e, "ko"); }
    google.disabled = false;
  });
  const email = button(inApp ? "nd-join-go" : "nd-join-link", "이메일로 가입", () => {
    from(); if (opt.close) opt.close();
    if (window.ND && window.ND.openLogin) window.ND.openLogin(true);
  });
  const later = button("nd-join-link", "나중에 할게요", () => {
    const n = (Number(read().n) || 0) + 1;
    write({ n, until: Date.now() + (n % 3 ? 7 : 30) * DAY });
    tell("dismiss", trigger); node.remove();
  });
  const act = el("div", "nd-join-act");
  act.append(...(inApp ? [email] : [google, email]), later);
  const agree = el("p", "nd-join-fine", "가입하면 "), pv = el("a", "", "개인정보처리방침");
  pv.href = "/privacy?lang=ko"; pv.target = "_blank"; pv.rel = "noopener";
  agree.append(pv, "에 동의하고 만 14세 이상임을 확인하는 것으로 봐요.");
  if (t.line) node.append(el("p", "nd-join-body", t.line)); else node.append(el("p", "nd-join-title", t.title), el("p", "nd-join-body", t.body));
  node.append(act, msg, agree);
  parent.append(node);
  live = { key, node, trigger };
  // 절반 넘게 보였을 때 오늘 한 번을 쓴 것으로 센다
  if (!("IntersectionObserver" in window)) { view(); return; }
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); if (!user) view(); } }, { threshold: 0.5 });
  io.observe(node);
}

// 가입 완료: 서버가 혜택을 적었는지 확인한 뒤에만 예약됐다고 말한다
async function done(node) {
  node.classList.remove("is-line");
  const title = el("p", "nd-join-title", "가입 기록을 확인하는 중이에요…"), body = el("p", "nd-join-body");
  title.setAttribute("role", "status");
  node.replaceChildren(title, body);
  node.scrollIntoView({ block: "nearest" });
  let m = null; try { m = await record(); } catch (e) {}
  const my = el("a", "", "마이페이지"); my.href = "/mypage/";
  if (!m) { title.textContent = "로그인됐어요"; body.append("혜택 상태는 ", my, "에서 볼 수 있어요."); return; }
  if (m.prelaunch && !m.launched) { title.textContent = "사전가입 혜택이 예약됐어요"; body.textContent = "앱이 출시되면 이 계정에 플러스 1개월이 자동으로 적용돼요."; }
  else { title.textContent = "로그인됐어요"; body.textContent = "이제 진도와 단어장이 계정에 저장돼요."; }
  if (mailed || m.mkt) return;
  const label = el("label", "nd-join-mkt"), box = el("input"), note = el("p", "nd-join-fine", "마이페이지에서 언제든 바꿀 수 있어요.");
  box.type = "checkbox";
  box.addEventListener("change", async () => {
    const on = box.checked; box.disabled = true;
    try { await member({ mkt: on }); note.textContent = on ? "메일 수신에 동의했어요. 마이페이지에서 언제든 끌 수 있어요." : "메일을 보내지 않을게요."; }
    catch (e) { box.checked = !on; note.textContent = "저장하지 못했어요. 잠시 뒤에 다시 해 주세요."; }
    box.disabled = false;
  });
  label.append(box, el("span", "", "앱 출시 소식과 혜택을 이메일로 받을게요. (선택, 광고성 정보 수신 동의)"));
  note.setAttribute("role", "status");
  node.append(label, note);
}
// 다른 곳(위쪽 메뉴의 로그인 상자)에서 가입했을 때의 완료 화면
function popup() {
  style();
  const wrap = el("div", "nd-join-pop"), node = el("aside", "nd-join");
  wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-label", "가입 완료");
  wrap.append(node, button("nd-join-link", "닫기", () => wrap.remove()));
  document.body.append(wrap); done(node);
}

// 가입 기록을 남기고 혜택을 받는다. 한 사람에 하루 한 번, 혜택까지 끝났으면 다시 부르지 않는다
let asking = null;
function record() {
  if (!asking) {
    const uid = user && user.uid;
    asking = member().then((m) => {
      const end = m.launched && (!m.prelaunch || m.freeUntil);
      try { localStorage.setItem("nd_member", `${uid}|${end ? "done" : today()}`); } catch (e) {}
      return m;
    }).finally(() => { asking = null; });
  }
  return asking;
}

onUser((u) => {
  const was = user; user = u || null; known = true;
  if (user && (!was || was.uid !== user.uid)) {
    if (live && live.node.isConnected) done(live.node);
    else {
      let last = ""; try { last = localStorage.getItem("nd_member") || ""; } catch (e) {}
      if (last !== `${user.uid}|done` && last !== `${user.uid}|${today()}`) record().catch(() => {});
    }
  }
  if (!user && live) { live.node.remove(); live = null; }
  if (waiting) { const w = waiting; waiting = null; if (w[0].isConnected) slot(...w); }
});
window.addEventListener("nd:sign-up", (e) => {
  mailed = !!(e.detail && e.detail.mkt);
  setTimeout(() => { if (!app && !(live && live.node.isConnected)) popup(); }, 0);
});

function style() {
  if (document.getElementById("nd-join-style")) return;
  const st = el("style"); st.id = "nd-join-style";
  st.textContent = ".nd-join{display:grid;gap:8px;margin:18px 0 4px;padding:16px;border-radius:16px;background:var(--cream,#e0e9f4);color:var(--ink,#222);text-align:left}"
    + ".nd-join p{margin:0!important;word-break:keep-all}.nd-join-title{font-size:17px;font-weight:800;line-height:1.35}.nd-join-body{font-size:14px;line-height:1.55}"
    + ".nd-join-act{display:flex;flex-wrap:wrap;align-items:center;gap:4px 16px;margin-top:4px}"
    + ".nd-join-go{flex:1 1 100%;min-height:48px;padding:10px 16px;border:0;border-radius:12px;background:var(--ink,#222);color:var(--on-ink,#fff);font:inherit;font-size:15px;font-weight:700;cursor:pointer}.nd-join-go:disabled{opacity:.5}"
    + ".nd-join-link{min-height:44px;padding:0;border:0;background:none;color:inherit;font:inherit;font-size:14px;text-decoration:underline;text-underline-offset:3px;cursor:pointer}"
    + ".nd-join-fine,.nd-join p.nd-join-fine{color:var(--muted,#555);font-size:12px;line-height:1.5}.nd-join a{color:inherit}"
    + ".nd-join-msg{color:var(--red,#b3382b);font-size:13px}.nd-join-msg:empty{display:none}"
    + ".nd-join-mkt{display:flex;align-items:flex-start;gap:8px;padding:6px 0;font-size:14px;line-height:1.5;cursor:pointer}.nd-join-mkt input{flex:none;width:20px;height:20px;margin:0}"
    + ".nd-join-pop{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:10000;width:min(92vw,420px);box-sizing:border-box;padding:0 16px 8px;border-radius:18px;background:var(--cream,#e0e9f4);color:var(--ink,#222);box-shadow:0 8px 32px rgba(0,0,0,.3)}.nd-join-pop .nd-join{margin:0;padding:16px 0 4px}"
    + ".nd-join.is-line{gap:4px;padding:12px 16px}.nd-join.is-line .nd-join-go{flex:0 1 auto;min-height:44px;font-size:14px}";
  document.head.append(st);
}

window.NDJoin = { slot };
window.dispatchEvent(new CustomEvent("nd:join-ready"));
