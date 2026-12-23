// 단어 한 장 토큰을 계정과 잇는다 (서버 worker/index.js 의 /api/tokens/sync). /japanese/sync.js 가 불러온다.
//   토큰 지갑은 기기에 그대로 있다(NDPlus, /shared/unitsteps.js). 로그인한 사람만:
//   - 남은 토큰 수를 서버에 알린다 → 관리 화면 /admin/tokens 에서 보인다. 토큰이 바뀌면 3초 뒤에 한 번
//   - 관리자가 준 토큰을 받아 지갑에 더하고, 받았다고 서버에 알린다(선물 id 로 한 번만)
import { onUser, idToken } from "/shared/account.js";

const API = ((window.NDPay && window.NDPay.api) || "https://nihongodic.com/api/pay").replace(/\/pay$/, "/tokens/sync");
const DEVICE = "nd_device", AGAIN = 5 * 60000;
let user = null, busy = false, again = false, timer = null, told = "", at = 0;

function device() {
  let id = "";
  try {
    id = localStorage.getItem(DEVICE) || "";
    if (!id) { id = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join(""); localStorage.setItem(DEVICE, id); }
    return localStorage.getItem(DEVICE) === id ? id : "";
  } catch (e) { return ""; }   // 저장을 못 하는 브라우저에서는 선물을 받아도 잃어버리니 하지 않는다
}
const state = () => { const P = window.NDPlus, tier = P.tier(); return tier === "plus" ? { tier } : { tier, b: P.tokens() }; };
const key = (s) => `${user && user.uid}|${s.tier}|${s.b}`;

async function sync() {
  clearTimeout(timer); timer = null;
  const P = window.NDPlus;
  if (!user || !P || !P.gift || P.tier() === "none") return;
  if (busy) { again = true; return; }
  const id = device(); if (!id) return;
  busy = true;
  const uid = user.uid;
  try {
    const s = state(), k = key(s), got = P.giftsToTell(), t = await idToken();
    if (!t || !user || user.uid !== uid) return;
    const r = await fetch(API, {
      method: "POST", headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" },
      body: JSON.stringify({ device: id, ...s, take: s.tier !== "plus", got }),
    });
    if (!r.ok) return;
    const j = await r.json();
    told = k; at = Date.now();
    if (j.done && j.done.length) P.giftsTold(j.done);
    // 답을 기다리는 사이 다른 계정으로 바뀌었어도, 이 기기에 묶인 선물이라 다음에 그 계정으로 다시 받는다
    if (user && user.uid === uid && j.gifts && j.gifts.length) {
      const n = P.gift(j.gifts);
      if (n) thanks(n);
      if (P.giftsToTell().length) again = true;   // 받았다고 바로 알린다
    }
  } catch (e) { /* 오프라인: 다음에 */ }
  finally { busy = false; if (again) { again = false; later(300); } }
}
function later(ms) { clearTimeout(timer); timer = setTimeout(sync, ms); }

function thanks(n) {
  const t = document.createElement("div"); t.setAttribute("role", "status");
  t.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:10000;width:max-content;max-width:min(92vw,420px);padding:12px 16px;border-radius:12px;background:var(--ink,#222);color:var(--card,#fff);box-shadow:0 4px 20px rgba(0,0,0,.25);font-size:14px;line-height:1.45;text-align:center";
  t.textContent = `🪙 토큰 ${n}개를 선물로 받았어요.`;
  document.body.append(t);
  setTimeout(() => t.remove(), 7000);
}

onUser((u) => { user = u || null; if (user) later(0); else { clearTimeout(timer); timer = null; } });
window.addEventListener("nd:plus-changed", () => { if (user && window.NDPlus && key(state()) !== told) later(3000); });
document.addEventListener("visibilitychange", () => {
  if (!user) return;
  if (document.visibilityState === "hidden") { if (timer) sync(); }
  else if (Date.now() - at > AGAIN) later(0);
});
