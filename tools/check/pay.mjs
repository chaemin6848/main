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
let docs, calls, mode, rebills = 0, tick = 0;
const val = (v) => v && ("integerValue" in v ? Number(v.integerValue) : "booleanValue" in v ? v.booleanValue : v.stringValue);
const get = (p) => docs.has(p) ? Object.fromEntries(Object.entries(docs.get(p).fields).map(([k, v]) => [k, val(v)])) : null;
const out = (p) => ({ name: `projects/nihongodic/databases/(default)/documents/${p}`, ...docs.get(p) });
const J = (b, status = 200) => new Response(JSON.stringify(b), { status });
globalThis.fetch = async (u, o = {}) => {
  const url = new URL(u);
  if (url.pathname.endsWith("securetoken@system.gserviceaccount.com")) return J({ keys: [jwk] });
  if (url.host === "oauth2.googleapis.com") return J({ access_token: "t", expires_in: 1e9 });
  if (url.host === "identitytoolkit.googleapis.com") return J({ users: ["adminuser", "userone1", "usertwo2"].map((u) => ({ localId: u, email: u + "@x.kr", providerUserInfo: [{}] })).concat({ localId: "anonymous" }) });
  if (url.host === "firestore.googleapis.com") {
    const p = url.pathname.split("/documents")[1].replace(/^\//, ""), body = o.body && JSON.parse(o.body);
    if (url.pathname.endsWith(":runQuery")) {
      const q = body.structuredQuery, f = q.where && q.where.fieldFilter;
      if (!f) return J([...docs.keys()].filter((k) => k.startsWith(q.from[0].collectionId + "/")).map((k) => ({ document: out(k) })));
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
  if (!["rebillRegist", "payrequest"].includes(q.cmd)) {
    assert.equal(q.linkkey, "LK"); assert.equal(q.hash, sha("shop" + q.requestdate + "RK"));
    const d = new Date(now + 9 * HOUR).toISOString().replace(/\D/g, "").slice(0, 14); assert.equal(q.requestdate, d);
  }
  if (mode === "lost") throw new Error("timeout");
  if (mode === "no" || mode === q.cmd) return new Response("state=0&errno=70001&errorMessage=" + encodeURIComponent("거절"));
  const pay = "&errorMessage=&payurl=" + encodeURIComponent("https://www.payapp.kr/L/abc");
  if (q.cmd === "rebillRegist") return new Response(`state=1&rebill_no=${++rebills}${pay}`);
  if (q.cmd === "payrequest") return new Response(`state=1&mul_no=9000${pay}`);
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
async function note(id, data, kind = "paid", inUrl = false) {
  const r = await send(new Request(`https://nihongodic.com/api/pay/payapp/${kind}${inUrl ? "?o=" + id : ""}`, { method: "POST", body: new URLSearchParams({ userid: "shop", linkkey: "LK", linkval: "LV", ...(inUrl ? {} : { var1: id }), ...data }).toString() }));
  return r.text();
}
const payNote = (id, mul = "1", price = "2500", extra = {}, inUrl) => note(id, { pay_state: "4", price, mul_no: mul, card_name: "신한", card_num: "1234-56**-****-7890", responsedate: "20270110", hash: sha("shop20270110RK").toUpperCase(), ...extra }, "paid", inUrl);
async function cron() { const wait = []; await worker.scheduled({}, env, { waitUntil: (p) => wait.push(p) }); await Promise.all(wait); }
const count = (cmd) => calls.filter((c) => c.cmd === cmd).length;
const lastId = () => calls.filter((c) => c.cmd === "rebillRegist" || c.cmd === "payrequest").at(-1).var1;
const form = (plan = "monthly") => ({ plan, name: "홍길동", phone: "010-1234-5678" });
async function join1(plan) { const r = await api("/subscribe", form(plan)); assert.equal(r.status, 200, r.error); const id = lastId(); assert.equal(await payNote(id, plan === "yearly" ? "9000" : "1", plan === "yearly" ? "16900" : "2500"), "SUCCESS"); return id; }
const at = (m, d, h = 1, min = 5) => Date.UTC(2027, m - 1, d, h, min);   // 1시 = 한국 오전 10시

let n = 0;
async function test(name, fn) { docs = new Map(); calls = []; mode = "ok"; now = Date.UTC(2027, 0, 10, 3); await fn(); n++; console.log("  ✓", name); }

await test("비밀 값이 없으면 503, 로그인 안 하면 401", async () => {
  assert.equal((await api("/me", null, "u1", {})).status, 503);
  assert.equal((await send(new Request("https://nihongodic.com/api/pay/me"))).status, 401);
});
await test("월간 가입: 정기결제 등록 → 결제 통보 → 플러스, 통보가 겹쳐도 한 달만", async () => {
  const r = await api("/subscribe", form()), q = calls[0], id = lastId();
  assert.equal(r.payurl, "https://www.payapp.kr/L/abc");
  assert.equal(q.cmd, "rebillRegist"); assert.equal(q.goodprice, "2500"); assert.equal(q.rebillCycleType, "Month"); assert.equal(q.rebillCycleMonth, "9"); assert.equal(q.rebillExpire, "2032-01-10");
  assert.ok(!JSON.stringify(calls).includes("u1") && !/홍길동|01012345678/.test(JSON.stringify([...docs])), "계정 식별값을 보내거나 이름·전화번호를 저장하면 안 됨");
  assert.equal(await note(id, { pay_state: "1", price: "2500", mul_no: "1" }), "SUCCESS");
  assert.equal((await api("/me")).signup.status, "card"); assert.equal((await api("/me")).plusUntil, 0);
  assert.deepEqual(await Promise.all([payNote(id), payNote(id)]), ["SUCCESS", "SUCCESS"]); await payNote(id);
  const me = await api("/me");
  assert.equal(me.signup.status, "paid"); assert.equal(me.plusUntil, Date.UTC(2027, 1, 10, 3)); assert.equal(me.renews, true); assert.equal(me.card, "신한 ****7890");
  assert.equal(me.nextChargeAt, at(2, 9, 1, 0)); assert.equal((await api("/subscribe", form())).code, "active");
});
if (/const PAY_OPEN = false/.test(source)) await test("닫혀 있으면 키가 있어도 시험 계정 말고는 가입할 수 없음", async () => {
  assert.equal((await api("/subscribe", form(), "u2")).code, "closed"); assert.equal((await api("/me", null, "u2")).canJoin, false); assert.equal(calls.length, 0); assert.equal(docs.size, 0);
  assert.equal((await api("/subscribe", form(), "u1", { ...env, PAY_TESTERS: "" })).code, "closed"); assert.equal((await api("/me")).canJoin, true);
});
await test("연간은 16,900원을 한 번 결제하고 1년 뒤 끝남", async () => {
  await join1("yearly"); assert.equal(calls[0].cmd, "payrequest"); assert.equal(calls[0].price, "16900");
  const me = await api("/me"); assert.equal(me.plusUntil, Date.UTC(2028, 0, 10, 3)); assert.equal(me.renews, false); assert.equal(me.canResume, false); assert.equal(me.plan, "yearly");
  assert.equal((await api("/cancel", {})).status, 404);
  now = me.plusUntil + DAY; await cron(); assert.equal(get("billing/u1").card, undefined); assert.equal(count("rebillCancel"), 0);
  assert.equal((await api("/subscribe", form("yearly"))).status, 200);
});
await test("입력 확인: 요금제·이름·전화번호", async () => {
  for (const b of [{ ...form(), plan: "constructor" }, { ...form(), name: " " }, { ...form(), phone: "02-123-4567" }]) assert.equal((await api("/subscribe", b)).status, 400);
  assert.equal(calls.length, 0);
});
await test("가짜 통보와 금액이 다른 통보는 반영하지 않음", async () => {
  await api("/subscribe", form()); const id = lastId();
  assert.equal(await payNote(id, "1", "2500", { linkval: "x" }), "FAIL"); assert.equal(await payNote(id, "1", "2500", { hash: "x" }), "FAIL"); assert.equal(await payNote(id, "1", "2500", { userid: "y" }), "FAIL");
  assert.equal(await payNote(id, "1", "1000"), "SUCCESS"); assert.equal((await api("/me")).plusUntil, 0);
});
await test("페이앱이 거절하면 오류 번호를 보여 주고, 다시 가입할 수 있음", async () => {
  mode = "no"; const r = await api("/subscribe", form()); assert.equal(r.status, 402); assert.equal(r.error, "거절 (페이앱 오류 70001)");
  mode = "lost"; assert.equal((await api("/subscribe", form())).code, "unknown");
  mode = "ok"; await join1(); assert.ok((await api("/me")).plusUntil > now);
});
await test("월말 가입은 28일에 결제, 매달 결제마다 한 달씩 이어짐(1년)", async () => {
  now = Date.UTC(2027, 0, 31, 3); const id = await join1(); assert.equal(calls[0].rebillCycleMonth, "28");
  for (let m = 2; m <= 13; m++) {
    const me = await api("/me"); assert.equal(me.nextChargeAt, at(m, 28, 1, 0)); assert.ok(me.plusUntil > me.nextChargeAt, "결제 전에 끊기면 안 됨");
    now = at(m, 28); assert.equal(await payNote(id, `m${m}`, "2500", {}, m % 2 === 0), "SUCCESS"); await payNote(id, `m${m}`);
  }
  assert.ok((await api("/me")).plusUntil < at(14, 28) + 7 * DAY, "겹친 통보로 더 늘면 안 됨");
});
await test("다음 달 결제 실패: 정기결제를 끝내고 낸 기간까지만", async () => {
  const id = await join1(), until = (await api("/me")).plusUntil; now = at(2, 9);
  assert.equal(await note(id, { pay_state: "99" }, "fail"), "SUCCESS");
  const me = await api("/me"); assert.equal(me.plusUntil, until); assert.equal(me.renews, false); assert.equal(me.canResume, false); assert.equal(count("rebillCancel"), 1);
  now = until + DAY; await cron(); await join1(); assert.equal((await api("/me")).renews, true);
});
await test("결제 통보가 3일 넘게 없으면 정기결제를 멈춤", async () => {
  await join1(); now = at(2, 11); await cron(); assert.equal((await api("/me")).renews, true);
  now = at(2, 13); await cron(); assert.equal((await api("/me")).renews, false); assert.equal(count("rebillCancel"), 1);
});
await test("해지·다시 켜기: 결제일 전까지만, 기간이 끝나면 정기결제 해지", async () => {
  await join1(); const { plusUntil: until, nextChargeAt } = await api("/me");
  assert.equal((await api("/cancel", {})).plusUntil, until); let me = await api("/me"); assert.equal(me.renews, false); assert.equal(me.canResume, true); assert.equal(count("rebillStop"), 1);
  await api("/resume", {}); me = await api("/me"); assert.equal(me.nextChargeAt, nextChargeAt); assert.equal(count("rebillStart"), 1); await api("/cancel", {});
  now = at(2, 9); assert.equal((await api("/me")).canResume, false); assert.equal((await api("/resume", {})).code, "expired");
  now = until + DAY; await cron(); assert.equal(count("rebillCancel"), 1); assert.equal(get("billing/u1").rebillNo, undefined);
});
await test("해지가 페이앱에서 안 되면 해지됐다고 하지 않음, 일시정지만 안 되면 아예 해지", async () => {
  await join1();
  for (mode of ["no", "lost"]) { assert.ok((await api("/cancel", {})).status >= 400); assert.equal((await api("/me")).renews, true); }
  mode = "rebillStop"; assert.equal((await api("/cancel", {})).status, 200); const me = await api("/me"); assert.equal(me.renews, false); assert.equal(me.canResume, false); assert.equal(count("rebillCancel"), 2);
});
await test("해지한 뒤에 결제 통보가 와도 자동 결제를 다시 켜지 않음", async () => {
  const id = await join1(); await api("/cancel", {}); now = at(2, 9); await payNote(id, "2");
  const me = await api("/me"); assert.equal(me.renews, false); assert.equal(me.plusUntil, Date.UTC(2027, 2, 10, 3));
});
await test("환불하면 멤버십이 끝나고 자동 결제도 멈춤. 지난달 환불은 이번 달을 건드리지 않음", async () => {
  for (const st of ["9", "70"]) { docs.clear(); calls.length = 0; now = at(1, 10, 3, 0); const id = await join1(); now = at(2, 9); await payNote(id, "2");
    const { plusUntil } = await api("/me"); await note(id, { pay_state: st, price: "2500", mul_no: "1" }); assert.equal((await api("/me")).plusUntil, plusUntil);
    await note(id, st === "70" ? { pay_state: st, mul_no: "55", orig_mul_no: "2" } : { pay_state: st, mul_no: "2" });
    const me = await api("/me"); assert.ok(me.plusUntil < plusUntil && me.plusUntil <= Date.UTC(2027, 1, 10, 3)); assert.equal(me.renews, false); assert.equal(count("rebillCancel"), 1); }
  docs.clear(); const y = await join1("yearly"); now += DAY; await note(y, { pay_state: "9", mul_no: "9000" }); assert.ok((await api("/me")).plusUntil <= now);
});
await test("요금제를 바꿔 다시 가입하면 앞 요청을 거두고, 못 거둔 것을 나중에 결제하면 새 것만 이어짐", async () => {
  await api("/subscribe", form()); const a = lastId(); mode = "rebillCancel"; await api("/subscribe", form()); const b = lastId(); mode = "ok";
  assert.equal(count("rebillCancel"), 1); await payNote(b, "1"); const nob = get("billing/u1").rebillNo; await payNote(a, "2");
  assert.notEqual(get("billing/u1").rebillNo, nob); assert.equal(calls.at(-1).cmd, "rebillCancel"); assert.equal(calls.at(-1).rebill_no, nob); assert.equal((await api("/me")).plusUntil, Date.UTC(2027, 2, 10, 3));
  await payNote(b, "3"); assert.equal(calls.at(-1).rebill_no, nob); assert.equal((await api("/me")).renews, true); assert.equal((await api("/me")).plusUntil, Date.UTC(2027, 3, 10, 3));
});
await test("계정 삭제: 정기결제를 해지하고, 못 하면 삭제하지 않음", async () => {
  const id = await join1(); mode = "lost"; assert.ok((await api("/close", {})).status >= 400); assert.ok(get("billing/u1"));
  mode = "ok"; assert.equal((await api("/close", {})).ok, true); assert.equal(get("billing/u1"), null); assert.equal(get("entitlements/u1"), null);
  const c = count("rebillCancel"); now = at(2, 9); await payNote(id, "2"); assert.equal(get("entitlements/u1"), null); assert.equal(count("rebillCancel"), c + 1);
});
await test("결제하지 않고 나간 가입은 하루 뒤 거둠. 못 거두면 남겨서 늦은 결제도 반영", async () => {
  await api("/subscribe", form("yearly")); let id = lastId(); now += 2 * DAY; await cron(); assert.equal(get(`payOrders/${id}`), null); assert.equal(calls.at(-1).cancelmode, "ready"); assert.equal((await api("/me")).signup, null);
  await api("/subscribe", form()); id = lastId(); mode = "no"; now += 2 * DAY; await cron(); mode = "ok"; assert.equal(get(`payOrders/${id}`).status, "left"); await payNote(id); assert.ok((await api("/me")).plusUntil > now);
});
/* ---- 관리 페이지의 플러스 탭 (/api/admin/plus) ---- */
const U = "userone1";
async function admin(path = "", body, uid = "adminuser") {
  const r = await send(new Request(`https://nihongodic.com/api/admin/plus${path}`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${await token(uid)}` }, body: body && JSON.stringify(body) }));
  return { status: r.status, ...(await r.json()) };
}
const asAdmin = () => docs.set("users/adminuser", { fields: { role: { stringValue: "admin" } }, updateTime: "t0" });
const give = (id, days, uid = U) => admin("/give", { id, uid, days, note: "시험" });
const joinU = async () => { assert.equal((await api("/subscribe", form(), U)).status, 200); const id = lastId(); await payNote(id); return id; };
await test("플러스 관리는 관리자만, 입력 확인", async () => {
  asAdmin();
  for (const [p, b] of [[""], ["/give", { id: "give0001", uid: U, days: 30 }], ["/end", { uid: U }], ["/stop", { uid: U }]]) assert.equal((await admin(p, b, U)).status, 403);
  for (const d of [0, -1, 1.5, 367, "30"]) assert.equal((await give("give0001", d)).status, 400);
  assert.equal((await give("give0001", 30, "a/b")).status, 400); assert.equal(get(`entitlements/${U}`), null);
});
await test("플러스 주기: 같은 번호로 다시 보내도 한 번만, 더 주면 이어 붙음, 거두면 바로 끝남", async () => {
  asAdmin(); const end = now + 30 * DAY;
  assert.equal((await give("give0001", 30)).until, end); now += HOUR; assert.equal((await give("give0001", 30)).until, end); assert.equal((await give("give0001", 7)).status, 409);
  let me = await api("/me", null, U); assert.deepEqual([me.plusUntil, me.giftUntil, me.renews], [end, end, false]);
  assert.equal((await give("give0002", 7)).until, end + 7 * DAY);
  assert.equal((await admin("/end", { uid: U })).status, 200); assert.equal((await api("/me", null, U)).plusUntil, 0); assert.equal((await admin("/end", { uid: U })).status, 409);
  await give("give0002", 7); assert.equal((await api("/me", null, U)).plusUntil, 0, "거둔 뒤 예전 요청이 다시 와도 살아나면 안 됨");
});
await test("결제 중인 사람에게 주면 낸 기간 뒤에 붙고 다음 결제도 그 뒤로 이어짐. 거두어도 낸 기간은 남음", async () => {
  asAdmin(); const id = await joinU(), web = (await api("/me", null, U)).plusUntil;
  assert.equal((await give("give0001", 10)).until, web + 10 * DAY); assert.equal((await api("/me", null, U)).renews, true);
  await admin("/end", { uid: U }); assert.equal((await api("/me", null, U)).plusUntil, web);
  await give("give0002", 10); now = at(2, 9); await payNote(id, "2"); assert.equal((await api("/me", null, U)).webUntil, Date.UTC(2027, 2, 20, 3));
});
await test("자동 결제 멈추기: 낸 기간은 그대로, 페이앱이 안 되면 멈췄다고 하지 않음", async () => {
  asAdmin(); assert.equal((await admin("/stop", { uid: U })).status, 409); await joinU(); const until = (await api("/me", null, U)).plusUntil;
  mode = "lost"; assert.equal((await admin("/stop", { uid: U })).status, 502); assert.equal((await api("/me", null, U)).renews, true);
  mode = "ok"; assert.equal((await admin("/stop", { uid: U })).until, until); const me = await api("/me", null, U); assert.deepEqual([me.renews, me.plusUntil, me.canResume], [false, until, true]);
});
await test("목록: 상태·결제·기록이 보이고 익명 계정은 빠짐, 계정이 없어도 플러스 기록이 있으면 보임", async () => {
  asAdmin(); await joinU(); await give("give0001", 5, "usertwo2"); await give("give0002", 5, "ghostuser");
  const d = await admin(), u = (x) => d.users.find((y) => y.uid === x);
  assert.equal(d.users.length, 4); assert.equal(u("adminuser").plus, undefined); assert.equal(u("ghostuser").gone, true);
  assert.equal(u(U).bill.plan, "monthly"); assert.equal(u(U).bill.next, at(2, 9, 1, 0)); assert.ok(u(U).plus.web > now); assert.equal(u("usertwo2").plus.gift, now + 5 * DAY);
  assert.deepEqual([d.orders.length, d.orders[0].status, d.orders[0].amount], [1, "paid", 2500]); assert.equal(d.logs.length, 2); assert.ok(!JSON.stringify(d).includes("rebillNo"));
});
console.log(`결제 시험 ${n}개 통과`);
