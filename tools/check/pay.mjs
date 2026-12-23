// 웹 멤버십 결제(worker/index.js)를 가짜 페이앱·Firestore 로 끝까지 돌려 본다. 진짜 결제와 네트워크는 쓰지 않는다.
//   node tools/check/pay.mjs
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { createHash, webcrypto } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const file = join(mkdtempSync(join(tmpdir(), "pay-")), "worker.mjs");
const source = readFileSync(new URL("../../worker/index.js", import.meta.url));
writeFileSync(file, source);
const worker = (await import(file)).default;

const sha = (s) => createHash("sha256").update(s).digest("hex");
const b64 = (x) => Buffer.from(x).toString("base64url");
const rsa = await webcrypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const pem = Buffer.from(await webcrypto.subtle.exportKey("pkcs8", rsa.privateKey)).toString("base64");
const jwk = { ...(await webcrypto.subtle.exportKey("jwk", rsa.publicKey)), kid: "k" };
const env = {
  PAY_TESTERS: "u1", PAYAPP_USERID: "shop", PAYAPP_LINKKEY: "LK", PAYAPP_LINKVAL: "LV", PAYAPP_REQUESTKEY: "RK",
  GOOGLE_SA: JSON.stringify({ client_email: "x@y", private_key: `-----BEGIN PRIVATE KEY-----\n${pem}\n-----END PRIVATE KEY-----` }),
};

let now = Date.UTC(2027, 0, 10, 3);
Date.now = () => now;
const HOUR = 3600000, DAY = 24 * HOUR;

/* ---- 가짜 Firestore 와 페이앱 ---- */
let docs, calls, mode, tick = 0;
const val = (v) => v && ("integerValue" in v ? Number(v.integerValue) : "booleanValue" in v ? v.booleanValue : v.stringValue);
const get = (p) => docs.has(p) ? Object.fromEntries(Object.entries(docs.get(p).fields).map(([k, v]) => [k, val(v)])) : null;
const out = (p) => ({ name: `projects/nihongodic/databases/(default)/documents/${p}`, ...docs.get(p) });
const J = (b, status = 200) => new Response(JSON.stringify(b), { status });
globalThis.fetch = async (u, o = {}) => {
  const url = new URL(u);
  if (url.pathname.endsWith("securetoken@system.gserviceaccount.com")) return J({ keys: [jwk] });
  if (url.host === "oauth2.googleapis.com") return J({ access_token: "t", expires_in: 1e9 });
  if (url.host === "firestore.googleapis.com") {
    const p = url.pathname.split("/documents")[1].replace(/^\//, ""), body = o.body && JSON.parse(o.body);
    if (url.pathname.endsWith(":runQuery")) {
      const q = body.structuredQuery, f = q.where.fieldFilter;
      return J([...docs.keys()].filter((k) => k.startsWith(q.from[0].collectionId + "/") && val(docs.get(k).fields[f.field.fieldPath]) <= Number(f.value.integerValue)).map((k) => ({ document: out(k) })));
    }
    if (o.method === "GET") return docs.has(p) ? J(out(p)) : J({}, 404);
    if (o.method === "DELETE") { docs.delete(p); return J({}); }
    const cur = docs.get(p), ex = url.searchParams.get("currentDocument.exists"), ut = url.searchParams.get("currentDocument.updateTime");
    if (ex === "false" && cur) return J({ error: { status: "ALREADY_EXISTS" } }, 409);
    if (ut && (!cur || cur.updateTime !== ut)) return J({ error: { status: "FAILED_PRECONDITION" } }, 400);
    const mask = url.searchParams.getAll("updateMask.fieldPaths");
    const fields = mask.length ? { ...(cur ? cur.fields : {}) } : {};
    for (const k of mask) delete fields[k];
    docs.set(p, { fields: { ...fields, ...body.fields }, updateTime: `t${++tick}` });
    return J(out(p));
  }
  assert.equal(url.href, "https://api.payapp.kr/oapi/v2");
  const q = Object.fromEntries(new URLSearchParams(o.body));
  calls.push(q);
  assert.equal(q.userid, "shop");
  if (q.cmd !== "billRequest") {
    assert.equal(q.linkkey, "LK"); assert.equal(q.hash, sha("shop" + q.requestdate + "RK"));
    const d = new Date(now + 9 * HOUR).toISOString().replace(/\D/g, "").slice(0, 14); assert.equal(q.requestdate, d);
  }
  if (q.cmd === "billRequest") return new Response("state=1&errorMessage=&payurl=" + encodeURIComponent("https://www.payapp.kr/L/abc"));
  if (q.cmd === "billPay") {
    if (mode === "no") return new Response("state=0&errno=70001&errorMessage=" + encodeURIComponent("한도 초과"));
    if (mode === "lost") throw new Error("timeout");
    return new Response("state=1&mul_no=777&price=" + q.price);
  }
  return new Response("state=1");
};

/* ---- 부르기 ---- */
const token = async (uid) => {
  const t = Math.floor(now / 1000), s = `${b64(JSON.stringify({ alg: "RS256", kid: "k" }))}.${b64(JSON.stringify({ aud: "nihongodic", iss: "https://securetoken.google.com/nihongodic", sub: uid, exp: t + 3000, iat: t }))}`;
  return `${s}.${b64(await webcrypto.subtle.sign("RSASSA-PKCS1-v1_5", rsa.privateKey, Buffer.from(s)))}`;
};
async function send(req, e = env) { const wait = [], r = await worker.fetch(req, e, { waitUntil: (p) => wait.push(p) }); await Promise.all(wait); return r; }
async function api(path, body, uid = "u1", e = env) {
  const r = await send(new Request(`https://nihongodic.com/api/pay${path}`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${await token(uid)}` }, body: body && JSON.stringify(body) }), e);
  return { status: r.status, ...(await r.json()) };
}
async function note(kind, data) {
  const r = await send(new Request(`https://nihongodic.com/api/pay/payapp/${kind}`, { method: "POST", body: new URLSearchParams({ userid: "shop", linkkey: "LK", linkval: "LV", ...data }).toString() }));
  return r.text();
}
const cardNote = (id, enc = "ENC", extra = {}) => note("bill", { responsedate: "20270110", hash: sha("shop20270110RK").toUpperCase(), var1: id, encBill: enc, card_name: "신한", cardno: "1234-56**-****-7890", ...extra });
async function cron() { const wait = []; await worker.scheduled({}, env, { waitUntil: (p) => wait.push(p) }); await Promise.all(wait); }
const count = (cmd) => calls.filter((c) => c.cmd === cmd).length;
const lastId = () => calls.filter((c) => c.cmd === "billRequest").at(-1).var1;
const form = (plan = "monthly") => ({ plan, name: "홍길동", phone: "010-1234-5678" });
async function join1(plan) { const r = await api("/subscribe", form(plan)); assert.equal(r.status, 200, r.error); const id = lastId(); await cardNote(id); return id; }

let n = 0;
async function test(name, fn) { docs = new Map(); calls = []; mode = "ok"; now = Date.UTC(2027, 0, 10, 3); await fn(); n++; console.log("  ✓", name); }

await test("비밀 값이 없으면 503, 로그인 안 하면 401", async () => {
  assert.equal((await api("/me", null, "u1", {})).status, 503);
  assert.equal((await send(new Request("https://nihongodic.com/api/pay/me"))).status, 401);
});
await test("가입: 카드 등록 → 첫 결제 → 플러스, 같은 통보가 겹쳐도 한 번만 결제", async () => {
  const r = await api("/subscribe", form());
  assert.equal(r.payurl, "https://www.payapp.kr/L/abc");
  const id = lastId();
  assert.ok(!JSON.stringify(calls).includes("u1") && !JSON.stringify([...docs]).includes("홍길동"), "계정 식별값을 보내거나 이름을 저장하면 안 됨");
  assert.equal((await api("/me")).signup.status, "card");
  assert.deepEqual(await Promise.all([cardNote(id), cardNote(id)]), ["SUCCESS", "SUCCESS"]);
  await cardNote(id);
  assert.equal(count("billPay"), 1);
  assert.equal(calls.find((c) => c.cmd === "billPay").price, "2500");
  const me = await api("/me");
  assert.equal(me.signup.status, "paid"); assert.equal(me.plusUntil, Date.UTC(2027, 1, 10, 3)); assert.equal(me.renews, true); assert.equal(me.card, "신한 ****7890");
  assert.equal(await note("paid", { var1: id, pay_state: "4", price: "2500", mul_no: "777" }), "SUCCESS");
  assert.equal((await api("/me")).plusUntil, me.plusUntil);
  assert.equal((await api("/subscribe", form())).code, "active");
});
if (/const PAY_OPEN = false/.test(source)) await test("닫혀 있으면 키가 있어도 시험 계정 말고는 가입할 수 없음", async () => {
  assert.equal((await api("/subscribe", form(), "u2")).code, "closed"); assert.equal((await api("/me", null, "u2")).canJoin, false); assert.equal(calls.length, 0); assert.equal(docs.size, 0);
  assert.equal((await api("/subscribe", form(), "u1", { ...env, PAY_TESTERS: "" })).code, "closed"); assert.equal((await api("/me")).canJoin, true);
});
await test("연간은 16,900원에 12개월", async () => {
  await join1("yearly"); assert.equal(calls.find((c) => c.cmd === "billPay").price, "16900");
  assert.equal((await api("/me")).plusUntil, Date.UTC(2028, 0, 10, 3));
});
await test("입력 확인: 요금제·이름·전화번호", async () => {
  for (const b of [{ ...form(), plan: "constructor" }, { ...form(), name: " " }, { ...form(), phone: "02-123-4567" }]) assert.equal((await api("/subscribe", b)).status, 400);
  assert.equal(calls.length, 0);
});
await test("가짜 통보는 거절", async () => {
  await api("/subscribe", form()); const id = lastId();
  assert.equal(await cardNote(id, "E", { linkval: "x" }), "FAIL"); assert.equal(await cardNote(id, "E", { hash: "x" }), "FAIL"); assert.equal(await cardNote(id, "E", { hash: "" }), "FAIL");
  assert.equal(await note("paid", { var1: id, pay_state: "4", price: "2500", linkval: "" }), "FAIL");
  assert.equal(count("billPay"), 0); assert.equal((await api("/me")).plusUntil, 0);
});
await test("첫 결제 거절: 플러스 없음, 등록 키·전화번호 삭제, 다시 가입 가능", async () => {
  mode = "no"; await join1();
  const me = await api("/me"); assert.equal(me.signup.status, "failed"); assert.equal(me.signup.error, "한도 초과 (페이앱 오류 70001)"); assert.equal(me.plusUntil, 0);
  assert.equal(count("billDelete"), 1); assert.equal(get("billing/u1").encBill, undefined); assert.equal(get("billing/u1").phone, undefined);
  mode = "ok"; await join1(); assert.ok((await api("/me")).plusUntil > now);
});
await test("첫 결제 답을 못 받음: 다시 청구하지 않고 결제 통보로 맞춤", async () => {
  mode = "lost"; const id = await join1();
  assert.equal((await api("/me")).signup.status, "charging"); assert.equal((await api("/subscribe", form())).code, "pending");
  await cardNote(id); assert.equal(count("billPay"), 1);
  assert.equal(await note("paid", { var1: id, pay_state: "4", price: "2500", mul_no: "9" }), "SUCCESS");
  assert.ok((await api("/me")).plusUntil > now); assert.equal(get("billing/u1").endsAt, undefined);
});
await test("금액이 다른 결제 통보는 반영하지 않음", async () => {
  mode = "lost"; const id = await join1(); await note("paid", { var1: id, pay_state: "4", price: "1000" });
  assert.equal((await api("/me")).plusUntil, 0);
});
await test("늦은 카드 등록·다시 시작한 가입의 예전 카드 등록은 결제하지 않음", async () => {
  await api("/subscribe", form()); const a = lastId(); await api("/subscribe", form("yearly")); const b = lastId();
  await cardNote(a, "OLD"); assert.equal(count("billPay"), 0); assert.equal(count("billDelete"), 1);
  now += 2 * HOUR; await cardNote(b, "LATE"); assert.equal(count("billPay"), 0); assert.equal((await api("/me")).signup.status, "failed");
});
await test("자동 갱신: 결제일에 한 번, 겹쳐 돌아도 한 번", async () => {
  await join1(); await cron(); assert.equal(count("billPay"), 1);
  now = Date.UTC(2027, 1, 11, 1); await Promise.all([cron(), cron()]); await cron();
  assert.equal(count("billPay"), 2); assert.equal((await api("/me")).plusUntil, Date.UTC(2027, 2, 10, 3));
});
await test("갱신 실패: 하루에 한 번씩 3번 뒤 멈추고 카드 정보 삭제", async () => {
  await join1(); mode = "no"; now = Date.UTC(2027, 1, 11, 1);
  for (let i = 0; i < 5; i++) { await cron(); now += DAY; }
  assert.equal(count("billPay"), 4); const me = await api("/me"); assert.equal(me.renews, false); assert.equal(me.canResume, false);
  assert.equal(get("billing/u1").encBill, undefined); assert.equal(get("billing/u1").phone, undefined);
});
await test("갱신 답을 못 받음: 그날 다시 청구하지 않고, 통보가 오면 반영", async () => {
  await join1(); mode = "lost"; now = Date.UTC(2027, 1, 11, 1); await cron(); await cron(); assert.equal(count("billPay"), 2);
  await note("paid", { var1: calls.filter((c) => c.cmd === "billPay").at(-1).var1, pay_state: "4", price: "2500", mul_no: "5" });
  now += DAY; await cron(); assert.equal(count("billPay"), 2); assert.equal((await api("/me")).plusUntil, Date.UTC(2027, 2, 10, 3));
});
await test("해지하면 더 청구하지 않고 기간 끝까지 쓰고, 끝나면 카드 정보 삭제. 다시 켜기 가능", async () => {
  await join1(); const until = (await api("/me")).plusUntil;
  assert.equal((await api("/cancel", {})).plusUntil, until); assert.equal((await api("/me")).renews, false);
  await api("/resume", {}); assert.equal((await api("/me")).nextChargeAt, until); await api("/cancel", {});
  now = until + DAY; await cron(); assert.equal(count("billPay"), 1); assert.equal(count("billDelete"), 1); assert.equal(get("billing/u1").encBill, undefined);
});
await test("환불(페이앱에서 취소)하면 멤버십이 끝나고 자동 결제도 멈춤", async () => {
  for (const st of ["9", "70"]) { docs.clear(); const id = await join1("yearly"); now += DAY; await note("paid", { var1: id, pay_state: st, price: "16900" });
    const me = await api("/me"); assert.ok(me.plusUntil <= now); assert.equal(me.renews, false); }
});
await test("계정 삭제: 등록 키를 지우고 다시 청구하지 않음", async () => {
  await join1(); assert.equal((await api("/close", {})).ok, true); now += 60 * DAY; await cron();
  assert.equal(count("billPay"), 1); assert.equal(count("billDelete"), 1); assert.equal(get("billing/u1"), null); assert.equal(get("entitlements/u1"), null);
});
await test("카드를 등록하지 않고 나간 가입은 하루 뒤 지움", async () => {
  await api("/subscribe", form()); const id = lastId(); now += 2 * DAY; await cron(); assert.equal(get(`payOrders/${id}`), null); assert.equal((await api("/me")).signup, null);
});
console.log(`결제 시험 ${n}개 통과`);
