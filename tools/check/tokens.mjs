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
const sync = (uid, device, more = {}) => api(uid, "/tokens/sync", { device, tier: "web", b: 4, take: true, got: [], ...more });
const give = (id, n = 10, uid = "userone1") => api("adminuser", "/admin/tokens/give", { id, uid, n, note: "문의" });
const PHONE = "phonephone", PC = "computer1";

let count = 0;
async function test(name, fn) {
  docs = new Map(); authOk = true;
  put("users/adminuser", { role: "admin" }); put("users/userone1", { role: "editor" });
  await fn(); count++; console.log("  ✓", name);
}

await test("관리자만: 로그인 안 하면 401, 관리자가 아니면(편집자·등록 안 한 사람) 403", async () => {
  for (const [path, body] of [["/admin/tokens"], ["/admin/tokens/give", { id: "gift00001", uid: "userone1", n: 5 }], ["/admin/tokens/cancel", { id: "gift00001" }]]) {
    assert.equal((await api("", path, body)).status, 401);
    for (const u of ["userone1", "usertwo2"]) assert.equal((await api(u, path, body)).status, 403);
  }
  assert.equal(get("tokenGifts/gift00001"), null);
});
await test("기기가 알린 잔액이 사용자별로 보임. 익명 계정은 빼고, 계정 목록을 못 읽으면 알려 온 사람만", async () => {
  await sync("userone1", PHONE, { b: 3 }); await sync("userone1", PC, { tier: "plus", b: undefined });
  let r = await api("adminuser", "/admin/tokens");
  assert.equal(r.accounts, true); assert.deepEqual(r.users.map((u) => u.uid), ["userone1", "usertwo2", "adminuser"]);
  assert.deepEqual(r.users[0].devices.map((d) => [d.tier, d.b]).sort(), [["plus", null], ["web", 3]]);
  authOk = false; r = await api("adminuser", "/admin/tokens");
  assert.equal(r.accounts, false); assert.deepEqual(r.users.map((u) => u.email), ["userone1@x.kr"]);
});
await test("준 토큰은 먼저 연 기기 한 곳에만. 답을 잃어버리면 같은 기기에 다시 주고, 받았다고 하면 끝", async () => {
  assert.equal((await give("gift00001")).status, 200); assert.equal((await give("gift00001")).status, 200);   // 두 번 눌러도 하나
  assert.deepEqual((await sync("usertwo2", PC)).gifts, []);
  assert.deepEqual((await sync("userone1", PC, { tier: "plus", take: true })).gifts, []);   // 플러스인 동안은 남겨 둔다
  const both = await Promise.all([sync("userone1", PHONE), sync("userone1", PC)]);
  assert.equal(both.flatMap((r) => r.gifts).length, 1);
  const mine = both[0].gifts.length ? PHONE : PC, other = mine === PHONE ? PC : PHONE;
  assert.deepEqual((await sync("userone1", mine)).gifts, [{ id: "gift00001", n: 10 }]);
  assert.deepEqual((await sync("userone1", other, { got: ["gift00001"] })).done, []);
  assert.deepEqual((await sync("usertwo2", mine, { got: ["gift00001"] })).done, []);
  const end = await sync("userone1", mine, { got: ["gift00001"] });
  assert.deepEqual([end.gifts, end.done], [[], ["gift00001"]]);
  assert.equal(get("tokenGifts/gift00001").status, "done");
  assert.deepEqual((await sync("userone1", mine, { got: ["gift00001"] })).done, ["gift00001"]);
});
await test("잘못된 수는 거절, 아직 안 받은 것만 취소", async () => {
  for (const n of [0, -3, 1.5, "10", 501, null]) assert.equal((await give("gift00002", n)).status, 400);
  assert.equal((await give("gift00002", 5, "../users/x")).status, 400);
  await give("gift00003"); assert.equal((await api("adminuser", "/admin/tokens")).users.find((u) => u.uid === "userone1").waiting, 10);
  assert.equal((await api("adminuser", "/admin/tokens/cancel", { id: "gift00003" })).status, 200);
  assert.deepEqual((await sync("userone1", PHONE)).gifts, []);
  await give("gift00004"); await sync("userone1", PHONE);
  assert.equal((await api("adminuser", "/admin/tokens/cancel", { id: "gift00004" })).status, 409);
});
await test("계정을 지우면 내 토큰 기록만 지움", async () => {
  await sync("userone1", PHONE); await sync("usertwo2", PC); await give("gift00005");
  assert.equal((await api("userone1", "/tokens/forget", {})).status, 200);
  assert.deepEqual([...docs.keys()].filter((k) => /^token/.test(k)), [`tokenWallets/usertwo2.${PC}`]);
});
await test("지갑: 선물은 한 번만 더하고 20개를 넘겨도 다음 날 깎이지 않음", async () => {
  const store = {}, ls = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  let now = Date.UTC(2027, 0, 10, 3); class D extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const w = { localStorage: ls, location: { pathname: "/japanese/" }, Date: D, console, dispatchEvent() {}, addEventListener() {}, CustomEvent: class {}, document: { addEventListener() {}, documentElement: {} } };
  w.window = w; vm.runInNewContext(readFileSync(new URL("../../public/shared/unitsteps.js", import.meta.url), "utf8"), w);
  const P = w.NDPlus;
  assert.equal(P.tokens(), 4); assert.equal(P.gift([{ id: "a", n: 50 }]), 50); assert.equal(P.gift([{ id: "a", n: 50 }]), 0); assert.equal(P.tokens(), 54);
  assert.deepEqual([...P.giftsToTell()], ["a"]); P.giftsTold(["a"]); assert.equal(P.giftsToTell().length, 0); assert.equal(P.gift([{ id: "a", n: 50 }]), 0);
  now += 86400000; assert.equal(P.tokens(), 54); P.spend(1); assert.equal(P.tokens(), 53); P.refund(1); assert.equal(P.tokens(), 54);
  P.spend(36); now += 86400000; assert.equal(P.tokens(), 20);   // 18개 + 4개 → 한도 20개
});
console.log(`토큰 시험 ${count}개 통과`);
