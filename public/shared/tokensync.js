// 단어 한 장 토큰을 계정에 맞춘다 (서버 worker/index.js 의 /api/tokens/sync). /japanese/sync.js 가 불러온다.
//   로그인하면 계정 지갑을 쓴다(NDPlus.tokenLogin, /shared/unitsteps.js): 어느 기기에서나 토큰·열어 둔 단원·연속 학습이 같다.
//   이 기기에서 한 일(하루 지급, 단원 열기, 질문…)을 보내고, 서버가 반영한 지갑을 받아 바꾼다. 관리자가 준 토큰도 서버가 더해 준다.
//   오프라인이면 기기에 쌓아 두었다가 다음에 보낸다. 로그아웃하면 이 기기만의 지갑으로 돌아간다.
import { onUser, idToken } from "/shared/account.js";

const API = ((window.NDPay && window.NDPay.api) || "https://nihongodic.com/api/pay").replace(/\/pay$/, "/tokens/sync");
const AGAIN = 60000;
const P = window.NDPlus;
let user = null, busy = false, again = false, timer = null, at = 0, count = 0;

async function sync() {
  clearTimeout(timer); timer = null;
  if (!user || P.tier() === "none") return;
  if (busy) { again = true; return; }
  const uid = user.uid;
  if (!P.tokenLogin(uid)) return;   // 저장을 못 하는 브라우저
  busy = true;
  try {
    const t = await idToken();
    if (!t || !user || user.uid !== uid) return;
    const { device, ops, got } = P.tokenOut();
    let old = ""; try { old = localStorage.getItem("nd_device") || ""; } catch (e) {}
    const r = await fetch(API, {
      method: "POST", headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
      body: JSON.stringify({ v: 2, device, tier: P.tier(), ops, got, old }), keepalive: true,
    });
    if (!r.ok) return;
    const j = await r.json();
    at = Date.now(); count++;
    if (P.tokenIn(uid, j) && j.gift) thanks(j.gift);
    if (user && user.uid === uid && P.tokenOut().ops.length) again = true;   // 기다리는 사이에 한 일
  } catch (e) { /* 오프라인: 다음에 */ }
  finally { busy = false; if (again) { again = false; later(500 * count); } }   // 되풀이될수록 천천히
}
function later(ms) { clearTimeout(timer); timer = setTimeout(sync, ms); }

function thanks(n) {
  const t = document.createElement("div"); t.setAttribute("role", "status");
  t.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:10000;width:max-content;max-width:min(92vw,420px);padding:12px 16px;border-radius:12px;background:var(--ink,#222);color:var(--card,#fff);box-shadow:0 4px 20px rgba(0,0,0,.25);font-size:14px;line-height:1.45;text-align:center";
  t.textContent = `🪙 토큰 ${n}개를 선물로 받았어요.`;
  document.body.append(t);
  setTimeout(() => t.remove(), 7000);
}

if (P && P.tokenLogin) {
  onUser((u) => {
    user = u || null;
    if (user) sync(); else { clearTimeout(timer); timer = null; P.tokenLogout(); }
  });
  window.addEventListener("nd:plus-changed", () => { if (user && !timer && P.tokenOut().ops && P.tokenOut().ops.length) later(1500); });
  window.addEventListener("online", () => { if (user) later(0); });
  document.addEventListener("visibilitychange", () => {
    if (!user) return;
    if (document.visibilityState === "hidden") { if (timer) sync(); }
    else if (Date.now() - at > AGAIN) later(0);
  });
}
