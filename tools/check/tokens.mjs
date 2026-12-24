// 사용자 토큰(worker/index.js 의 /api/tokens·/api/admin/tokens, unitsteps.js 의 지갑)을 가짜 Firestore 로 돌려 본다. 네트워크는 쓰지 않는다.
//   node tools/check/tokens.mjs
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";

const file = join(mkdtempSync(join(tmpdir(), "tokens-")), "worker.mjs");
writeFileSync(file, readFileSync(new URL("../../worker/index.js", import.meta.url)));
const worker = (await import(file)).default;
const b64 = (x) => Buffer.from(x).toString("base64url");
const rsa = await webcrypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const pem = Buffer.from(await webcrypto.subtle.exportKey("pkcs8", rsa.privateKey)).toString("base64");
const jwk = { ...(await webcrypto.subtle.exportKey("jwk", rsa.publicKey)), kid: "k" };
const env = { GOOGLE_SA: JSON.stringify({ client_email: "x@y", private_key: `-----BEGIN PRIVATE KEY-----\n${pem}\n-----END PRIVATE KEY-----` }) };

/* ---- 가짜 Firestore 와 계정 목록 ---- */
let docs, authOk, tick = 0;
const val = (v) => v && ("integerValue" in v ? Number(v.integerValue) : "booleanValue" in v ? v.booleanValue : v.stringValue);
const put = (p, o) => docs.set(p, { fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "number" ? { integerValue: String(v) } : typeof v === "boolean" ? { booleanValue: v } : { stringValue: v }])), updateTime: `t${++tick}` });
const out = (p) => ({ name: `projects/nihongodic/databases/(default)/documents/${p}`, ...docs.get(p) });
const J = (b, status = 200) => new Response(JSON.stringify(b), { status });
const match = (d, w) => !w || (w.compositeFilter ? w.compositeFilter.filters.every((f) => match(d, f))
  : w.fieldFilter.op === "EQUAL" ? val(d.fields[w.fieldFilter.field.fieldPath]) === val(w.fieldFilter.value)
  : val(d.fields[w.fieldFilter.field.fieldPath]) <= val(w.fieldFilter.value));
globalThis.fetch = async (u, o = {}) => {
  const url = new URL(u);
  if (url.pathname.endsWith("securetoken@system.gserviceaccount.com")) return J({ keys: [jwk] });
  if (url.host === "oauth2.googleapis.com") return J({ access_token: "t", expires_in: 1e9 });
  if (url.host === "identitytoolkit.googleapis.com") return authOk ? J({ users: [
    { localId: "adminuser", email: "admin@x.kr", providerUserInfo: [{}] }, { localId: "userone1", email: "one@x.kr", displayName: "하나", providerUserInfo: [{}], lastLoginAt: "5" },
    { localId: "usertwo2", email: "two@x.kr", providerUserInfo: [{}], lastLoginAt: "9" }, { localId: "anonymous" }] }) : J({ error: "denied" }, 403);
  assert.equal(url.host, "firestore.googleapis.com");
  const p = url.pathname.split("/documents")[1].replace(/^\//, ""), body = o.body && JSON.parse(o.body);
  if (url.pathname.endsWith(":runQuery")) {
    const q = body.structuredQuery, c = q.from[0].collectionId + "/", by = q.orderBy && q.orderBy[0].field.fieldPath;
    const keys = [...docs.keys()].filter((k) => k.startsWith(c) && match(docs.get(k), q.where));
    if (by) keys.sort((a, b) => val(docs.get(b).fields[by]) - val(docs.get(a).fields[by]));
    return J(keys.slice(0, q.limit).map((k) => ({ document: structuredClone(out(k)) })));
  }
  if (o.method === "GET") return docs.has(p) ? J(out(p)) : J({}, 404);
  if (o.method === "DELETE") { docs.delete(p); return J({}); }
  const cur = docs.get(p), ut = url.searchParams.get("currentDocument.updateTime");
  if (url.searchParams.get("currentDocument.exists") === "false" && cur) return J({ error: { status: "ALREADY_EXISTS" } }, 409);
  if (ut && (!cur || cur.updateTime !== ut)) return J({ error: { status: "FAILED_PRECONDITION" } }, 400);
  const mask = url.searchParams.getAll("updateMask.fieldPaths"), fields = mask.length && cur ? { ...cur.fields } : {};
  for (const k of mask) delete fields[k];
  docs.set(p, { fields: { ...fields, ...body.fields }, updateTime: `t${++tick}` });
  return J(out(p));
};
const get = (p) => docs.has(p) ? Object.fromEntries(Object.entries(docs.get(p).fields).map(([k, v]) => [k, val(v)])) : null;

const login = async (uid) => {
  const t = Math.floor(Date.now() / 1000), s = `${b64(JSON.stringify({ alg: "RS256", kid: "k" }))}.${b64(JSON.stringify({ aud: "nihongodic", iss: "https://securetoken.google.com/nihongodic", sub: uid, email: uid + "@x.kr", exp: t + 3000, iat: t }))}`;
  return `${s}.${b64(await webcrypto.subtle.sign("RSASSA-PKCS1-v1_5", rsa.privateKey, Buffer.from(s)))}`;
};
async function api(uid, path, body) {
  const r = await worker.fetch(new Request(`https://nihongodic.com/api${path}`, { method: body ? "POST" : "GET", headers: uid ? { Authorization: `Bearer ${await login(uid)}` } : {}, body: body && JSON.stringify(body) }), env, {});
  return { status: r.status, ...(await r.json()) };
}
const DAYMS = 86400000, unit = readFileSync(new URL("../../public/shared/unitsteps.js", import.meta.url), "utf8");
const real = Date.now; let now = Date.UTC(2027, 0, 10, 3); Date.now = () => now;
// 기기 하나: 진짜 unitsteps.js 를 돌리고 tokensync.js 처럼 서버와 맞춘다
function phone(tier = "web") {
  const store = {}, ls = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  class D extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const w = { localStorage: ls, location: { pathname: "/japanese/" }, Date: D, crypto: webcrypto, console, dispatchEvent() {}, addEventListener() {}, CustomEvent: class {}, document: { addEventListener() {}, documentElement: {} } };
  if (tier === "app") w.JDAndroid = { plus: () => false };
  w.window = w; vm.runInNewContext(unit, w);
  const P = w.NDPlus;
  const send = (uid) => { const o = JSON.parse(JSON.stringify(P.tokenOut())); return api(uid, "/tokens/sync", { v: 2, tier, old: store.nd_device, ...o }); };
  return { P, store, send, async sync(uid) { assert.ok(P.tokenLogin(uid)); const j = await send(uid); assert.equal(j.status, 200, j.error); P.tokenIn(uid, j); return j; } };
}
const give = (id, n = 10, uid = "userone1") => api("adminuser", "/admin/tokens/give", { id, uid, n, note: "문의" });
const acct = (uid = "userone1") => get(`tokenAccounts/${uid}`);
const U = "userone1";

let count = 0;
async function test(name, fn) {
  docs = new Map(); authOk = true; now = Date.UTC(2027, 0, 10, 3);
  put("users/adminuser", { role: "admin" }); put("users/userone1", { role: "editor" });
  await fn(); count++; console.log("  ✓", name);
}

await test("토큰 규칙이 서버와 기기에서 글자까지 같고, 화면에 적는 숫자와도 같음", async () => {
  const rule = (f) => /<토큰 규칙>.*\n([\s\S]*?)\/\/ <\/토큰 규칙>/.exec(readFileSync(new URL(f, import.meta.url), "utf8"))[1].replace(/^\s+/gm, "");
  assert.equal(rule("../../worker/index.js"), rule("../../public/shared/unitsteps.js"));
  const { P } = phone(); assert.deepEqual([P.TOKEN_CAP, P.STREAK.every, P.STREAK.gain, P.REWARD.tokens, P.REWARD_MAX, P.TIERS.web.tokens, P.TIERS.app.tokens, P.OPEN_MS, P.ASK_COST], [20, 7, 3, 2, 3, 4, 6, DAYMS, 1]);
});
await test("관리자만: 로그인 안 하면 401, 관리자가 아니면(편집자·등록 안 한 사람) 403", async () => {
  for (const [path, body] of [["/admin/tokens"], ["/admin/tokens/give", { id: "gift00001", uid: U, n: 5 }], ["/admin/tokens/cancel", { id: "gift00001" }]]) {
    assert.equal((await api("", path, body)).status, 401);
    for (const u of [U, "usertwo2"]) assert.equal((await api(u, path, body)).status, 403);
  }
  assert.equal(get("tokenGifts/gift00001"), null);
});
await test("두 기기가 같은 잔액: 하루 지급은 계정에 한 번, 연 단원은 다른 기기에서도 열림", async () => {
  const a = phone(), b = phone(); await a.sync(U); await b.sync(U);
  assert.deepEqual([a.P.tokens(), b.P.tokens(), acct().b], [4, 4, 4]);
  a.P.unlock("N5:3"); assert.equal(a.P.tokens(), 2); await a.sync(U); await b.sync(U);
  assert.equal(b.P.tokens(), 2); assert.ok(b.P.unitOpen("N5:3"));
  const c = phone("app"); await c.sync(U); assert.equal(c.P.tokens(), 4);   // 앱은 하루 6개: 웹에서 받은 4개와의 차이만
  now += DAYMS; assert.equal(a.P.tokens(), 6); await a.sync(U); await b.sync(U); await b.sync(U); await c.sync(U); assert.equal(acct().b, 10);
});
await test("로그인 전에 모은 토큰은 계정과 견줘 큰 쪽을 남김. 오늘 받은 몫은 겹치지 않고, 다시 로그인해도 늘지 않음", async () => {
  const a = phone(), b = phone();
  a.store.nd_tokens = JSON.stringify({ g: Math.floor(now / DAYMS), b: 12, sd: 0, s: 0, open: { "N4:2": now + 5000000 } });
  b.store.nd_tokens = JSON.stringify({ g: Math.floor(now / DAYMS) - 1, b: 7, sd: Math.floor(now / DAYMS) - 1, s: 3, open: {} });
  await a.sync(U); assert.equal(a.P.tokens(), 12); await b.sync(U); assert.equal(b.P.tokens(), 12);   // 계정 12 와 기기 7 중 큰 쪽
  assert.ok(b.P.unitOpen("N4:2")); assert.equal(b.P.streak(), 3);
  for (let i = 0; i < 3; i++) { a.P.tokenLogout(); assert.equal(a.P.tokens(), 0); await a.sync(U); }
  assert.equal(a.P.tokens(), 12);
  a.P.tokenLogout(); now += DAYMS; assert.equal(a.P.tokens(), 4); await a.sync(U); assert.equal(a.P.tokens(), 16);   // 12 + 하루 지급 4
  for (let i = 0; i < 5; i++) await phone().sync(U); assert.equal(acct().b, 16);   // 새 기기를 계속 붙여도 그대로
});
await test("기기에 더 많이 모았으면 그 값으로 (더하지 않음)", async () => {
  const a = phone(); await a.sync(U); assert.equal(acct().b, 4);
  const b = phone(); b.store.nd_tokens = JSON.stringify({ g: Math.floor(now / DAYMS) - 1, b: 15, sd: 0, s: 0, open: {} });
  await b.sync(U); assert.equal(b.P.tokens(), 15); assert.equal(acct().b, 15);   // 4 + 15 = 19 가 아니라 큰 쪽 15
});
await test("한 기기를 두 사람이 번갈아 써도 섞이지 않음", async () => {
  const a = phone(); await a.sync(U); a.P.spend(1); a.P.tokenLogout(); await a.sync("usertwo2");
  assert.equal(a.P.tokens(), 4); assert.equal(acct().b, 4); await a.sync(U); assert.equal(a.P.tokens(), 3); assert.equal(acct().b, 3); assert.equal(acct("usertwo2").b, 4);
});
await test("답을 잃어버리거나 늦게 와도, 동시에 보내도 한 번만 반영", async () => {
  const a = phone(), b = phone(); await a.sync(U); await b.sync(U);
  a.P.spend(1); await a.send(U); await a.send(U); const late = await a.send(U); assert.equal(acct().b, 3);
  a.P.spend(1); await a.sync(U); assert.equal(a.P.tokenIn(U, late), false); assert.equal(a.P.tokens(), 2);
  const j = await a.send(U); a.P.spend(1); a.P.tokenIn(U, j); assert.equal(a.P.tokens(), 1);   // 기다리는 사이에 쓴 것도 남음
  await b.sync(U); b.P.spend(1); await Promise.all([a.sync(U), b.sync(U)]); assert.equal(acct().b, 0); await a.sync(U); assert.equal(a.P.tokens(), 0);
  a.P.refund(); a.P.refund(); await a.sync(U); assert.equal(acct().b, 1);   // 돌려받기는 마지막 질문 한 번만
});
await test("준 토큰은 계정에 한 번만 더하고 20개를 넘겨도 깎이지 않음", async () => {
  assert.equal((await give("gift00001", 50)).status, 200); assert.equal((await give("gift00001", 50)).status, 200);   // 두 번 눌러도 하나
  const a = phone(), b = phone(), both = await Promise.all([a.sync(U), b.sync(U)]);
  assert.equal(both.reduce((n, r) => n + r.gift, 0), 50); assert.equal(acct().b, 54); assert.equal(get("tokenGifts/gift00001").status, "done");
  await a.sync(U); now += DAYMS; assert.equal(a.P.tokens(), 54); await a.sync(U); await b.sync(U); assert.equal(b.P.tokens(), 54);
  // 더한 뒤 표시를 못 남기고 끊긴 경우
  put("tokenGifts/gift00001", { ...get("tokenGifts/gift00001"), status: "sent", open: true }); await a.sync(U); assert.equal(acct().b, 54); assert.equal(get("tokenGifts/gift00001").open, false);
  const r = await api("adminuser", "/admin/tokens"); assert.equal(r.users[0].uid, U); assert.equal(r.users[0].wallet.b, 54);
});
await test("예전 방식으로 이 기기가 받은 선물은 다시 더하지 않음, 예전 화면이 보내도 탈 없음", async () => {
  const a = phone(); a.store.nd_device = "olddevice1"; a.store.nd_tokens = JSON.stringify({ g: Math.floor(now / DAYMS), b: 34, open: {}, gf: { gift00009: 0 } });
  put("tokenGifts/gift00009", { uid: U, n: 30, status: "sent", device: "olddevice1", open: true, at: now });
  assert.equal((await api(U, "/tokens/sync", { device: "olddevice1", tier: "web", b: 34, take: true, got: ["gift00009"] })).status, 200); assert.equal(acct(), null);
  await a.sync(U); assert.equal(a.P.tokens(), 34); assert.equal(get("tokenGifts/gift00009").status, "done");
});
await test("꾸며 낸 값은 반영하지 않음", async () => {
  const today = Math.floor(now / DAYMS), send = (ops) => api(U, "/tokens/sync", { v: 2, device: "forged-dev1", tier: "web", ops: ops.map((o, i) => ({ i: i + 1, ...o })) });
  await send([{ k: "join", x: 1, n: 99999 }, { k: "day", d: today, n: 500 }, { k: "day", d: today + 9, n: 4 }, { k: "open", u: "N5:1", c: -5, t: now }, { k: "ask", n: -9 }, { k: "back", n: 99 }, ...Array(9).fill({ k: "ad", d: today }), null, { k: "zzz" }].map((o) => o || {}));
  assert.equal(acct().b, 20);
});
await test("잘못된 수는 거절, 아직 안 받은 것만 취소", async () => {
  for (const n of [0, -3, 1.5, "10", 501, null]) assert.equal((await give("gift00002", n)).status, 400);
  assert.equal((await give("gift00002", 5, "../users/x")).status, 400);
  await give("gift00003"); assert.equal((await api("adminuser", "/admin/tokens")).users.find((u) => u.uid === U).waiting, 10);
  assert.equal((await api("adminuser", "/admin/tokens/cancel", { id: "gift00003" })).status, 200);
  const a = phone(); await a.sync(U); assert.equal(a.P.tokens(), 4);
  await give("gift00004"); await a.sync(U); assert.equal((await api("adminuser", "/admin/tokens/cancel", { id: "gift00004" })).status, 409);
});
await test("관리 목록: 익명 계정은 빼고, 계정 목록을 못 읽으면 저장된 사람만. 계정을 지우면 내 기록만 지움", async () => {
  await phone().sync(U); await phone().sync("usertwo2"); await give("gift00005");
  let r = await api("adminuser", "/admin/tokens"); assert.equal(r.accounts, true); assert.equal(r.users.length, 3);
  authOk = false; r = await api("adminuser", "/admin/tokens"); assert.equal(r.accounts, false); assert.equal(r.users.length, 2);
  assert.equal((await api(U, "/tokens/forget", {})).status, 200);
  assert.deepEqual([...docs.keys()].filter((k) => /^token/.test(k)), ["tokenAccounts/usertwo2"]);
});
await test("연속 학습·광고 보상도 계정에 한 번씩", async () => {
  const a = phone(), b = phone(); await a.sync(U); await b.sync(U);
  for (let i = 0; i < 6; i++) { a.P.studied(); a.P.spend(1); a.P.spend(1); a.P.spend(1); a.P.spend(1); await a.sync(U); now += DAYMS; }
  await b.sync(U); assert.equal(b.P.streak(), 6); assert.equal(b.P.studied().gained, 3); await b.sync(U); await a.sync(U); assert.equal(a.P.studied().gained, 0);
  const n = a.P.tokens(); a.P.reward("units"); a.P.reward("units"); b.P.reward("units"); b.P.reward("units"); await a.sync(U); await b.sync(U); assert.equal(acct().b, n + 6);
});
await test("학습 자료 확인: 관리자만, 저장과 검사가 서로 지우지 않음", async () => {
  const row = { id: "d001", q: "질문", a: "답", status: "ok", edited: true };
  assert.equal((await api(U, "/admin/tutor/save", row)).status, 403); assert.equal((await api("", "/admin/tutor")).status, 401);
  for (const bad of [{ id: "../x" }, { a: "" }, { status: "wait" }]) assert.equal((await api("adminuser", "/admin/tutor/save", { ...row, ...bad })).status, 400);
  assert.equal((await api("adminuser", "/admin/tutor/check", row)).status, 503);
  env.AI = { run: async () => ({ choices: [{ message: { content: '생각… {"ok":false,"why":"읽기가 달라요"}' } }] }) };
  assert.equal((await api("adminuser", "/admin/tutor/save", row)).status, 200);
  assert.deepEqual((await api("adminuser", "/admin/tutor/check", row)).chk, { gpt: { ok: false, why: "읽기가 달라요" } });
  const { rows } = await api("adminuser", "/admin/tutor"); assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].id, rows[0].status, rows[0].edited, rows[0].chk.gpt.ok, rows[0].raw], ["d001", "ok", true, false, undefined]);
  // 자동으로 끝내기: 의심 없으면 그대로 통과, 고쳐서 검사를 지나면 통과, 두 번 고쳐도 의심받으면 버림
  assert.equal((await api(U, "/admin/tutor/auto", row)).status, 403);
  const say = (text) => ({ choices: [{ message: { content: text } }] }); let checks = 0, passAt = 1;
  env.ASSETS ||= { fetch: async () => new Response("", { status: 404 }) };
  env.AI = { run: async (m) => (m.includes("gemma") ? say("**へた**라고 읽어요. 고친 답이에요.") : say(++checks >= passAt ? '{"ok":true}' : '{"ok":false,"why":"또 틀림"}')) };
  const auto = async (id, why) => { checks = 0; const x = await api("adminuser", "/admin/tutor/auto", { id, q: "질문", a: "처음 답이에요", why }); return [x.status, x.edited, x.auto, checks]; };
  assert.deepEqual(await auto("d002", ""), ["ok", false, true, 0]);
  assert.deepEqual(await auto("d003", "틀림"), ["ok", true, true, 1]);
  passAt = 2; assert.deepEqual(await auto("d004", "틀림"), ["ok", true, true, 2]);
  passAt = 9; assert.deepEqual(await auto("d005", "틀림"), ["drop", true, true, 2]);
  env.AI = { run: async () => { throw new Error("quota"); } };
  assert.equal((await api("adminuser", "/admin/tutor/auto", { ...row, why: "틀림" })).status, 502);
  assert.equal((await api("adminuser", "/admin/tutor/check", row)).status, 502); delete env.AI;
});
console.log(`토큰 시험 ${count}개 통과`);
