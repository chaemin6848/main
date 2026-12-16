// 사이트 공통 계정에 도구 기록을 저장해 기기 사이에 동기화한다 (Firestore userData/{uid} 의 도구별 칸).
// 로그인은 /shared/account.js (공통 메뉴의 로그인 버튼)를 그대로 쓴다. 로그인하지 않으면 지금처럼 이 브라우저에만 저장된다.
//
// 페이지 쪽 사용법 (모듈):
//   import { syncTool } from "/shared/sync.js";
//   syncTool("wordcard", [
//     { name: "saved", type: "set", local: "nihongodic_my_words" },          // localStorage 의 JSON 배열
//     { name: "score", type: "max", cookie: "nihongodic_correct_answers" },  // 쿠키의 숫자
//     { name: "sel", type: "set", get: () => [...], set: arr => {} },        // 페이지가 직접 읽고 쓰는 값
//   ]);
//   기록을 계정에서 받아 이 기기에 쓰면 window 에 "nd:synced" 이벤트({ tool, fields })를 보낸다 → 페이지가 다시 그린다.
//
// 맞추는 규칙 (기기마다 '마지막으로 계정과 맞춘 값'을 base 로 기억, 칸마다 따로):
//   set  : 계정에 없음 → 올림 / 이 기기가 base 그대로 → 계정 값을 받음 / 계정이 base 그대로 → 올림
//          둘 다 바뀜 → 합치되, 어느 한쪽에서 지운 것은 지운 채로 (처음 맞출 때는 합집합)
//   max  : 큰 쪽 (맞힌 개수처럼 늘기만 하는 숫자)
//   flag : 한쪽이라도 켜져 있으면 켬 (다시 보지 않기 같은 설정)
//
// 큰 칸은 압축해서 올린다 (12월 16일부터, pack: true 인 set 칸):
//   Firestore 문서 하나는 1MiB 까지라, 단어를 다 외우면 steps·checked·review 만 1MB 를 넘는다.
//   그래서 이 칸들은 '칸 이름 + Z' 에 줄바꿈으로 이은 목록을 deflate 로 줄인 바이트로 올린다 (약 1/3 크기).
//   예전 칸(배열)이 계정에 남아 있으면 압축 칸과 합쳐 읽고, 다음에 올릴 때 압축 칸으로 옮기고 예전 칸은 지운다.
//   예전 앱·예전 탭이 예전 칸을 다시 올려도 합쳐 읽으니 잃는 것은 없다 (지우기는 기기마다 하루 한 번까지, 둘이 번갈아 쓰며 맴돌지 않게).
//   압축을 못 하는 브라우저(CompressionStream 없음)는 이 칸들만 동기화하지 않고 이 기기에 저장한다.
import { onUser } from "/shared/account.js";
import { getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, doc, setDoc, onSnapshot, serverTimestamp, Bytes, deleteField } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const db = getFirestore(getApps()[0]);
const COL = "userData";
const POLL_MS = 1500, PUSH_MS = 1200;
const CAN_PACK = typeof CompressionStream === "function" && typeof DecompressionStream === "function";
const wire = f => f.pack ? f.name + "Z" : f.name;   // 계정 문서의 칸 이름

const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const readCookie = k => { const m = document.cookie.split("; ").find(x => x.startsWith(k + "=")); return m ? decodeURIComponent(m.slice(k.length + 1)) : null; };
const writeCookie = (k, v) => { document.cookie = `${k}=${encodeURIComponent(v)}; Max-Age=${365 * 86400}; Path=/; SameSite=Lax`; };
const parseList = v => { if (!v) return []; try { const a = JSON.parse(v); return Array.isArray(a) ? a : []; } catch (e) { try { const a = JSON.parse(decodeURIComponent(v)); return Array.isArray(a) ? a : []; } catch (e2) { return []; } } };

/* ---------- 칸 값 읽기·쓰기 (정규화: set=정렬한 문자열 배열, max=0 이상 정수, flag=참거짓) ---------- */
function norm(f, v) {
  if (f.type === "set") return [...new Set((Array.isArray(v) ? v : []).filter(x => typeof x === "string" && x.length <= 200 && !x.includes("\n")))].sort().slice(0, f.pack ? 300000 : 20000);
  if (f.type === "max") { const n = Number.parseInt(v, 10); return Number.isSafeInteger(n) && n > 0 ? n : 0; }
  return !!v && v !== "0";
}
function readLocal(f) {
  if (f.get) return norm(f, f.get());
  if (f.local) { const v = lsGet(f.local); return norm(f, f.type === "set" ? parseList(v) : v); }
  if (f.cookie) { const v = readCookie(f.cookie); return norm(f, f.type === "set" ? parseList(v) : v); }
  return norm(f, null);
}
function writeLocal(f, v) {
  if (f.set) return f.set(v);
  const s = f.type === "set" ? JSON.stringify(v) : f.type === "max" ? String(v) : v ? "1" : "";
  if (f.local) { if (f.type === "flag" && !v) { try { localStorage.removeItem(f.local); } catch (e) {} } else lsSet(f.local, s); }
  if (f.cookie && (f.type !== "flag" || v)) writeCookie(f.cookie, s);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- 큰 칸 압축 (deflate) ---------- */
async function pipe(u8, stream) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer()); }
async function packSet(list) { return Bytes.fromUint8Array(await pipe(new TextEncoder().encode(list.join("\n")), new CompressionStream("deflate"))); }
async function unpackSet(v) {
  // 못 읽는 값이면 빈 목록으로 치지 않고 멈춘다 (빈 목록으로 맞추면 이 기기 기록을 지울 수 있다)
  if (!v || typeof v.toUint8Array !== "function") throw new Error("packed field unreadable");
  const text = new TextDecoder().decode(await pipe(v.toUint8Array(), new DecompressionStream("deflate")));
  return text ? text.split("\n") : [];
}
// 계정 문서에서 이 칸 값을 읽는다 → { has, value, legacy(예전 배열 칸이 남아 있음) }
async function readRemote(f, remote) {
  if (!remote) return { has: false };
  const own = k => Object.prototype.hasOwnProperty.call(remote, k);
  if (!f.pack) return own(f.name) ? { has: true, value: remote[f.name] } : { has: false };
  const hasZ = own(wire(f)), legacy = own(f.name) && Array.isArray(remote[f.name]);
  if (!hasZ && !legacy) return { has: false };
  const packed = hasZ ? await unpackSet(remote[wire(f)]) : [];
  return { has: true, value: legacy ? [...packed, ...remote[f.name]] : packed, legacy };
}

function mergeField(f, L, R, B) {
  if (f.type === "max") return Math.max(L, R);
  if (f.type === "flag") return L || R;
  if (B !== null && same(B, L)) return R;
  if (B !== null && same(B, R)) return L;
  if (B === null && !L.length) return R;
  const b = new Set(B || []), l = new Set(L), r = new Set(R);
  // 한쪽에서라도 지운 것(base 에 있었는데 어느 한쪽에 없음)은 빼고 합친다
  return [...new Set([...L, ...R])].filter(x => !(b.has(x) && (!l.has(x) || !r.has(x)))).sort();
}

/* ---------- 공통 메뉴 계정 상자에 보일 안내 ---------- */
const T = {
  ok: { ko: "이 페이지의 기록이 계정에 저장돼요. 같은 계정으로 로그인한 기기끼리 자동으로 맞춰져요.", ja: "このページの記録はアカウントに保存され、同じアカウントでログインした端末どうしで自動的にそろいます。", en: "This page's progress is saved to your account and stays in sync on every device signed in with it." },
  sync: { ko: "기록을 맞추는 중…", ja: "記録を同期中…", en: "Syncing…" },
  denied: { ko: "계정 저장소를 아직 쓸 수 없어요. 기록은 이 기기에 계속 저장돼요.", ja: "アカウントの保存先をまだ利用できません。記録はこの端末に保存され続けます。", en: "Account storage isn't available yet. Your progress is still saved on this device." },
  big: { ko: "기록이 너무 커서 계정에 올리지 못했어요. 이 기기에는 그대로 저장돼요.", ja: "記録が大きすぎてアカウントに保存できませんでした。この端末にはそのまま保存されます。", en: "Your progress is too large to save to your account. It's still saved on this device." },
  fail: { ko: "동기화하지 못했어요. 연결되면 다시 시도해요.", ja: "同期できませんでした。接続が戻ると再試行します。", en: "Couldn't sync. Will retry when you're back online." },
  hint: { ko: "로그인하면 이 페이지의 기록(내 단어장 등)이 계정에 저장돼서 다른 기기에서도 이어서 할 수 있어요.", ja: "ログインすると、このページの記録がアカウントに保存され、ほかの端末でも続きから使えます。", en: "Log in to save this page's progress to your account and pick up on any device." },
};
const lang = () => (window.ND && window.ND.lang) || document.documentElement.lang || "ko";
const say = (k, bad) => { if (window.ND && window.ND.setSyncNote) window.ND.setSyncNote(k ? (T[k][lang()] || T[k].ko) : "", !!bad); };

export function syncTool(tool, allFields) {
  // 압축을 못 하는 브라우저는 압축 칸을 빼고 맞춘다 (계정의 압축 칸을 읽지 못해 덮어쓰지 않게)
  const fields = allFields.filter(f => !f.pack || CAN_PACK);
  let user = null, stop = null, ready = false, timer = null, state = "off", legacySeen = false, queue = Promise.resolve();
  const baseKey = f => `nd-sync-base:${user.uid}:${tool}:${f.name}`;
  const getBase = f => { const v = lsGet(baseKey(f)); if (v === null) return null; try { return norm(f, JSON.parse(v)); } catch (e) { return null; } };
  const setBase = (f, v) => lsSet(baseKey(f), JSON.stringify(v));
  const ref = () => doc(db, COL, user.uid);
  const setState = s => { state = s; say({ off: "", ok: "ok", sync: "sync", denied: "denied", error: "fail", big: "big" }[s], s === "denied" || s === "error" || s === "big"); };
  // 예전 배열 칸 지우기는 기기마다 하루 한 번까지 (예전 앱이 같이 열려 있어도 서로 번갈아 쓰며 맴돌지 않게)
  const migKey = () => `nd-sync-mig:${user.uid}:${tool}`;
  const canMigrate = () => lsGet(migKey()) !== new Date().toDateString();
  if (window.ND && window.ND.setSyncHint) window.ND.setSyncHint(T.hint[lang()] || T.hint.ko);

  let last = JSON.stringify(fields.map(readLocal));
  function push(now) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (!user || !ready) return;
      const uid = user.uid, vals = fields.map(readLocal);
      const migrate = legacySeen && canMigrate();
      if (!migrate && fields.every((f, i) => same(getBase(f), vals[i]))) { if (state === "sync") setState("ok"); return; }
      setState("sync");
      const data = { at: serverTimestamp() };
      queue = queue.then(async () => {
        for (let i = 0; i < fields.length; i++) {
          const f = fields[i];
          if (!f.pack) { data[f.name] = vals[i]; continue; }
          data[wire(f)] = await packSet(vals[i]);
          if (migrate) data[f.name] = deleteField();
        }
        if (!user || user.uid !== uid) return;
        await setDoc(ref(), { [tool]: data }, { merge: true });
        if (!user || user.uid !== uid) return;
        if (migrate) { legacySeen = false; lsSet(migKey(), new Date().toDateString()); }
        fields.forEach((f, i) => setBase(f, vals[i]));
        setState("ok");
      }).catch(e => {
        const big = e && (e.code === "invalid-argument" || e.code === "resource-exhausted") && /size|large|bytes/i.test(e.message || "");
        setState(e && e.code === "permission-denied" ? "denied" : big ? "big" : "error");
      });
    }, now ? 0 : PUSH_MS);
  }
  async function apply(remote) {
    const got = [];
    for (const f of fields) got.push(await readRemote(f, remote));
    const changed = [];let needPush = false;
    fields.forEach((f, i) => {
      const L = readLocal(f), { has, value, legacy } = got[i];
      if (!has) { if (!same(L, norm(f, null)) || getBase(f) !== null) needPush = true; return; }
      if (legacy) { legacySeen = true; if (canMigrate()) needPush = true; }
      const R = norm(f, value), B = getBase(f), M = mergeField(f, L, R, B);
      if (!same(M, L)) { writeLocal(f, M); changed.push(f.name); }
      if (!same(M, R)) needPush = true; else setBase(f, M);
    });
    last = JSON.stringify(fields.map(readLocal));
    if (changed.length) window.dispatchEvent(new CustomEvent("nd:synced", { detail: { tool, fields: changed } }));
    return needPush;
  }
  function follow() {
    if (stop) { stop(); stop = null; }
    clearTimeout(timer); ready = false;
    if (!user) { setState("off"); return; }
    setState("sync");
    // 서버에서 확인된 내용만 맞춘다 (방금 내가 쓴 것의 메아리나 오프라인 캐시는 건너뜀)
    const uid = user.uid;
    stop = onSnapshot(ref(), { includeMetadataChanges: true }, snap => {
      if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
      const d = snap.exists() ? snap.data() : {};
      const mine = d[tool] && typeof d[tool] === "object" ? d[tool] : null;
      // 압축 칸을 푸는 일이 비동기라, 받은 차례대로 하나씩 맞춘다
      queue = queue.then(() => apply(mine)).then(needPush => {
        if (!user || user.uid !== uid) return;
        ready = true;
        if (needPush) push(true); else setState("ok");
      }).catch(() => setState("error"));
    }, e => { ready = false; setState(e && e.code === "permission-denied" ? "denied" : "error"); });
  }
  onUser(u => { const changedUser = (u && u.uid) !== (user && user.uid); user = u; if (changedUser) follow(); });
  // 페이지가 기록을 바꾸면(저장소·쿠키 값이 달라지면) 잠시 뒤 계정에 올린다
  setInterval(() => { const now = JSON.stringify(fields.map(readLocal)); if (now !== last) { last = now; if (user && ready) push(); } }, POLL_MS);
  const flush = () => { const now = JSON.stringify(fields.map(readLocal)); if (now !== last) { last = now; } if (user && ready && timer) push(true); };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  window.addEventListener("online", () => { if (user && state === "error") push(true); });
  return { changed() { last = ""; }, get user() { return user; } };
}
