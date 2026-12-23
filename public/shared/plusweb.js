// 계정의 플러스 기록(entitlements/{uid}, 서버 worker/index.js 만 쓴다)을 이 기기에 받아 둔다 → NDPlus(/shared/unitsteps.js)가 본다.
//   localStorage nd_plus_web = plusUntil(ms). 웹 멤버십이든 앱 Play 구독이든 같은 칸 (끝나는 시각이 지나면 플러스가 아님).
//   앱(WebView)에서는 JDAndroid.setWebPlus(ms) 로 알려 광고를 끄게 하고, Play 플러스 구독 토큰이 있으면 하루 한 번 서버로 보내
//   계정에 기록한다(그래야 웹에서도 플러스). 로그아웃하면 지운다. 바뀌면 "nd:plus-changed".
// /japanese/sync.js 와 웹 멤버십 칸(/shared/plusbox.js)이 불러온다.
import { onUser, idToken } from "/shared/account.js";
import { getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const KEY = "nd_plus_web", SENT = "nd_play_sent";
const A = window.JDAndroid;
const db = getFirestore(getApps()[0]);
const API = (window.NDPay && window.NDPay.api) || "https://nihongodic.com/api/pay";

function put(until) {
  const v = until > Date.now() ? String(until) : "";
  let old = null; try { old = localStorage.getItem(KEY); } catch (e) {}
  if ((old || "") === v) return;
  try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch (e) {}
  if (A && A.setWebPlus) { try { A.setWebPlus(v || "0"); } catch (e) {} }   // 앱은 광고를 끄고 __tgAdFree → nd:plus-changed
  else { try { window.dispatchEvent(new CustomEvent("nd:plus-changed")); } catch (e) {} }
}

// 앱: Play 플러스 구독을 계정에 기록 (하루 한 번, 토큰이 바뀌면 바로)
async function sendPlay() {
  if (!A || !A.plusToken) return;
  let token = ""; try { token = A.plusToken() || ""; } catch (e) {}
  if (!token) return;
  const today = new Date().toISOString().slice(0, 10), mark = `${today}|${token.slice(-16)}`;
  try { if (localStorage.getItem(SENT) === mark) return; } catch (e) {}
  try {
    const t = await idToken(); if (!t) return;
    const r = await fetch(`${API}/play`, { method: "POST", headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
    if (r.ok || r.status === 403 || r.status === 404) localStorage.setItem(SENT, mark);   // 서버가 준비 안 됨(503)이면 다음에 다시
  } catch (e) {}
}

let stop = null;
onUser((u) => {
  if (stop) { stop(); stop = null; }
  if (!u) { put(0); return; }
  stop = onSnapshot(doc(db, "entitlements", u.uid),
    (snap) => { const d = snap.exists() ? snap.data() : null; put(d && Number(d.plusUntil) || 0); },
    () => {});   // 규칙을 아직 안 올렸거나 오프라인: 받아 둔 값을 그대로 쓴다
  sendPlay();
});
