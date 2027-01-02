// 사전가입 혜택과 메일 수신 동의(worker/index.js 의 /api/member)를 가짜 Firestore 로 돌려 본다. 네트워크는 쓰지 않는다.
//   node tools/check/member.mjs
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const src = readFileSync(new URL("../../worker/index.js", import.meta.url), "utf8");
const DAY = 86400000, LAUNCH = Date.parse("2027-01-02T00:00:00+09:00"), dir = mkdtempSync(join(tmpdir(), "member-"));
const line = /const LAUNCH_AT = (.+);/.exec(src)[1], site = /launchAt: (.+),/.exec(readFileSync(new URL("../../public/shared/payconfig.js", import.meta.url), "utf8"))[1];
assert.equal(line, site, "worker/index.js 의 LAUNCH_AT 과 payconfig.js 의 launchAt 이 달라요");
const load = async (at) => { const f = join(dir, `w${at}.mjs`); writeFileSync(f, src.replace(/const LAUNCH_AT = .+;/, `const LAUNCH_AT = ${at};`)); return (await import(f)).default; };
const config = readFileSync(new URL("../../public/shared/payconfig.js", import.meta.url), "utf8");
assert.equal(/const PROMO_END = (.+);/.exec(src)[1], /promoEnd: (.+),/.exec(config)[1]);
const before = await load(0), after = await load(LAUNCH);

const b64 = (x) => Buffer.from(x).toString("base64url");
const rsa = await webcrypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const pem = Buffer.from(await webcrypto.subtle.exportKey("pkcs8", rsa.privateKey)).toString("base64");
const jwk = { ...(await webcrypto.subtle.exportKey("jwk", rsa.publicKey)), kid: "k" };
const env = { GOOGLE_SA: JSON.stringify({ client_email: "x@y", private_key: `-----BEGIN PRIVATE KEY-----\n${pem}\n-----END PRIVATE KEY-----` }) };

let docs, made, now; Date.now = () => now;
const val = (v) => ("integerValue" in v ? Number(v.integerValue) : "booleanValue" in v ? v.booleanValue : v.stringValue);
const get = (p) => (docs.has(p) ? Object.fromEntries(Object.entries(docs.get(p)).map(([k, v]) => [k, val(v)])) : null);
const put = (p, o) => docs.set(p, Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "number" ? { integerValue: String(v) } : typeof v === "boolean" ? { booleanValue: v } : { stringValue: v }])));
const J = (b, status = 200) => new Response(JSON.stringify(b), { status });
globalThis.fetch = async (u, o = {}) => {
  const url = new URL(u);
  if (url.pathname.endsWith("securetoken@system.gserviceaccount.com")) return J({ keys: [jwk] });
  if (url.host === "oauth2.googleapis.com") return J({ access_token: "t", expires_in: 1e9 });
  if (url.host === "identitytoolkit.googleapis.com") return made ? J({ users: [{ localId: "u1", createdAt: String(made) }] }) : J({ error: "denied" }, 403);
  const p = url.pathname.split("/documents")[1].replace(/^\//, "");
  if (url.pathname.endsWith(":runQuery")) return J([]);
  if (o.method === "GET") return docs.has(p) ? J({ name: p, fields: docs.get(p) }) : J({}, 404);
  if (o.method === "DELETE") { docs.delete(p); return J({}); }
  if (url.searchParams.get("currentDocument.exists") === "false" && docs.has(p)) return J({ error: { status: "ALREADY_EXISTS" } }, 409);
  const mask = url.searchParams.getAll("updateMask.fieldPaths"), fields = mask.length ? { ...docs.get(p) } : {};
  for (const k of mask) delete fields[k];
  docs.set(p, { ...fields, ...JSON.parse(o.body).fields }); return J({});
};
async function api(worker, path = "/member", body = {}, signed = true) {
  const t = Math.floor(now / 1000), s = `${b64(JSON.stringify({ alg: "RS256", kid: "k" }))}.${b64(JSON.stringify({ aud: "nihongodic", iss: "https://securetoken.google.com/nihongodic", sub: "u1", email: "u1@x.kr", exp: t + 3000, iat: t }))}`;
  const auth = signed ? { Authorization: `Bearer ${s}.${b64(await webcrypto.subtle.sign("RSASSA-PKCS1-v1_5", rsa.privateKey, Buffer.from(s)))}` } : {};
  const r = await worker.fetch(new Request(`https://nihongodic.com/api${path}`, { method: "POST", headers: auth, body: JSON.stringify(body) }), env, {});
  return { status: r.status, ...(await r.json()) };
}
let count = 0;
async function test(name, fn) { docs = new Map(); made = LAUNCH - 20 * DAY; now = LAUNCH - 10 * DAY; await fn(); count++; console.log("  ✓", name); }
const ent = () => get("entitlements/u1");

await test("로그인하지 않으면 401", async () => { assert.equal((await api(before, "/member", {}, false)).status, 401); assert.equal(docs.size, 0); });
await test("출시 전: 가입 시각과 함께 예약되고 플러스는 아직 아님. 가입 시각을 못 읽어도 예약됨", async () => {
  const r = await api(before); assert.deepEqual([r.prelaunch, r.at, r.launched, r.freeUntil, r.mkt], [true, made, false, 0, false]); assert.equal(ent(), null);
  docs.clear(); made = 0; assert.deepEqual([(await api(before)).prelaunch, get("members/u1").at], [true, now]);
});
await test("메일 수신은 켠 사람만, 켜고 끈 시각이 남음", async () => {
  await api(before); assert.equal(get("members/u1").mkt, undefined);
  await api(before, "/member", { mkt: "yes" }); assert.equal(get("members/u1").mkt, undefined);
  assert.equal((await api(before, "/member", { mkt: true })).mkt, true); assert.equal(get("members/u1").mktAt, now);
  now += DAY; assert.equal((await api(before)).mkt, true); assert.equal((await api(before, "/member", { mkt: false })).mkt, false); assert.equal(get("members/u1").mktAt, now);
});
await test("출시 뒤 처음 열면 출시일부터 30일, 다시 열어도 늘지 않음", async () => {
  await api(before); now = LAUNCH + 5 * DAY; const r = await api(after);
  assert.equal(r.freeUntil, LAUNCH + 30 * DAY); assert.equal(ent().plusUntil, LAUNCH + 30 * DAY);
  now += 40 * DAY; assert.equal((await api(after)).freeUntil, LAUNCH + 30 * DAY); assert.equal(ent().plusUntil, LAUNCH + 30 * DAY);
});
await test("출시 전에 가입만 하고 기록이 없던 계정도 받고, 1월 가입자는 가입일부터 적용. 언제인지 모르면 미룸", async () => {
  now = LAUNCH + DAY; assert.equal((await api(after)).freeUntil, LAUNCH + 30 * DAY);
  docs.clear(); made = LAUNCH + 1000; const r = await api(after); assert.deepEqual([r.prelaunch, r.freeUntil], [false, made + 30 * DAY]); assert.equal(ent().plusUntil, made + 30 * DAY);
  docs.clear(); made = 0; assert.equal((await api(after)).status, 503); assert.equal(docs.size, 0);
});
await test("한국 시간 1월 말 가입자는 2월에도 30일 유지, 2월부터 신규 지급 종료", async () => {
  const cutoff = Date.parse("2027-02-01T00:00:00+09:00");
  now = cutoff + DAY; made = cutoff - 1;
  assert.equal((await api(after)).freeUntil, made + 30 * DAY);
  now += DAY; assert.equal((await api(after)).freeUntil, made + 30 * DAY);
  docs.clear(); made = cutoff;
  assert.equal((await api(after)).freeUntil, 0); assert.equal(ent(), null);
});
await test("구독 중이면 미뤄 두었다가 끝난 뒤 30일. 자동 결제가 꺼져 있으면 바로 뒤에 이어 붙임", async () => {
  now = LAUNCH + DAY; const end = LAUNCH + 12 * DAY;
  put("entitlements/u1", { webUntil: end, plusUntil: end, renews: true }); assert.equal((await api(after)).freeUntil, 0); assert.equal(ent().plusUntil, end);
  put("entitlements/u1", { webUntil: end, plusUntil: end, renews: false }); assert.equal((await api(after)).freeUntil, end + 30 * DAY); assert.equal(ent().plusUntil, end + 30 * DAY); assert.equal(ent().webUntil, end);
  docs.clear(); put("entitlements/u1", { playUntil: end, plusUntil: end }); assert.equal((await api(after)).freeUntil, 0);
  now = end + DAY; assert.equal((await api(after)).freeUntil, end + 30 * DAY);
});
await test("계정을 지우면 회원 기록도 지움. 웹 멤버십 기록은 결제를 멈추는 쪽이 지움", async () => {
  now = LAUNCH + DAY; await api(after); assert.equal((await api(after, "/tokens/forget")).status, 200); assert.equal(docs.size, 0);
  put("entitlements/u1", { webUntil: now + DAY }); await api(after, "/tokens/forget"); assert.ok(ent());
});
console.log(`사전가입 시험 ${count}개 통과`);
