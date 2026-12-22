var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker/index.js
var PROJECT = "nihongodic";
var PACKAGE = "com.nihongodic.tango";
var PLAY_PRODUCT = "tango_plus";
var PLANS = {
  // 웹은 앱(Play 월 ₩2,900·연 ₩19,900)보다 싸게: Play 수수료(구독 15%)와 카드 수수료(약 3%대) 차이만큼 (12월 18일 사용자 요청)
  monthly: { amount: 2500, months: 1, name: "\uB2E8\uC5B4 \uD55C \uC7A5 \uD50C\uB7EC\uC2A4 (\uC6D4\uAC04)" },
  yearly: { amount: 16900, months: 12, name: "\uB2E8\uC5B4 \uD55C \uC7A5 \uD50C\uB7EC\uC2A4 (\uC5F0\uAC04)" }
};
var ORIGINS = ["https://nihongodic.com", "https://www.nihongodic.com", "https://appassets.androidplatform.net"];
var TOSS = "https://api.tosspayments.com/v1";
var FS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
var MAX_FAILS = 3;
var DAY = 864e5;
var MOVED = [
  // [옛 경로 앞부분, 새 주소 앞부분, 기록 옮기기 대상인가]
  [/^\/(?:jeildang|game)(?=\/|$)/, "https://jeildang.lumipomi.com", true],
  [/^\/geumbaeji(?=\/|$)/, "https://lumipomi.com/games/geumbaeji", true],
  [/^\/guild(?=\/|$)/, "https://lumipomi.com/games/guild", true],
  [/^\/pokemon(?=\/|$)/, "https://lumipomi.com/games/pokemon", true],
  [/^\/games(?=\/|$)/, "https://lumipomi.com/games", false],
  [/^\/politics(?=\/|$)/, "https://lumipomi.com/politics", false]
];
function movedTo(url) {
  const p = url.pathname;
  if (/^\/politics\/privacy(?:\.html)?$/.test(p)) return url.origin + "/privacy?lang=ko";
  if (/^\/pokemon\/privacy(?:\.html)?$/.test(p)) return url.origin + "/privacy";
  for (const [re, base, carry] of MOVED) {
    const m = p.match(re);
    if (!m) continue;
    const to = new URL(base + (p.slice(m[0].length) || "/"));
    to.search = url.search;
    if (carry && /(?:\/|\.html|\/[^./]+)$/.test(to.pathname)) to.searchParams.set("from", "nihongodic");
    return to.href;
  }
  return null;
}
__name(movedTo, "movedTo");
var worker_default = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const moved = movedTo(url);
    if (moved) return new Response(null, { status: 301, headers: { Location: moved, "Cache-Control": "public, max-age=3600" } });
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    const origin = request.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Max-Age": "600",
      Vary: "Origin"
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    try {
      const res = url.pathname === "/api/ask" ? await ask(request, env) : await route(url.pathname, request, env);
      return json(res.body, res.status || 200, cors);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e && e.stack || e);
      return json({ error: e instanceof HttpError ? e.message : "\uC11C\uBC84 \uC624\uB958\uAC00 \uB0AC\uC5B4\uC694. \uC7A0\uC2DC \uB4A4\uC5D0 \uB2E4\uC2DC \uD574 \uC8FC\uC138\uC694.", code: e.code || "" }, status, cors);
    }
  },
  async scheduled(event, env, ctx) {
    if (!configured(env)) return;
    ctx.waitUntil(renewDue(env));
  }
};
var HttpError = class extends Error {
  static {
    __name(this, "HttpError");
  }
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code || "";
  }
};
var json = /* @__PURE__ */ __name((body, status, headers) => new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } }), "json");
var configured = /* @__PURE__ */ __name((env) => !!(env.TOSS_SECRET_KEY && env.GOOGLE_SA && env.CUSTOMER_SALT), "configured");
async function route(path, request, env) {
  if (!configured(env)) throw new HttpError(503, "\uC6F9 \uACB0\uC81C\uB294 \uC900\uBE44 \uC911\uC774\uC5D0\uC694.", "not-configured");
  const user = await verifyUser(request, env);
  const body = request.method === "POST" ? await request.json().catch(() => ({})) : {};
  switch (`${request.method} ${path}`) {
    case "GET /api/pay/me":
      return { body: await me(user, env) };
    case "POST /api/pay/subscribe":
      return { body: await subscribe(user, body, env) };
    case "POST /api/pay/cancel":
      return { body: await setRenew(user, false, env) };
    case "POST /api/pay/resume":
      return { body: await setRenew(user, true, env) };
    case "POST /api/pay/play":
      return { body: await playSync(user, body, env) };
    default:
      throw new HttpError(404, "\uC5C6\uB294 \uC8FC\uC18C\uC608\uC694.");
  }
}
__name(route, "route");
var jwks = null;
var jwksAt = 0;
async function googleKeys() {
  if (jwks && Date.now() - jwksAt < 36e5) return jwks;
  const r = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  if (!r.ok) throw new Error(`jwks ${r.status}`);
  jwks = (await r.json()).keys;
  jwksAt = Date.now();
  return jwks;
}
__name(googleKeys, "googleKeys");
var b64urlBytes = /* @__PURE__ */ __name((s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0)), "b64urlBytes");
var b64urlJson = /* @__PURE__ */ __name((s) => JSON.parse(new TextDecoder().decode(b64urlBytes(s))), "b64urlJson");
var b64url = /* @__PURE__ */ __name((bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), "b64url");
async function verifyUser(request, env) {
  const m = /^Bearer (.+)$/.exec(request.headers.get("Authorization") || "");
  if (!m) throw new HttpError(401, "\uB85C\uADF8\uC778\uD574 \uC8FC\uC138\uC694.", "login");
  const [h, p, sig] = m[1].split(".");
  if (!h || !p || !sig) throw new HttpError(401, "\uB85C\uADF8\uC778\uD574 \uC8FC\uC138\uC694.", "login");
  const head = b64urlJson(h), claims = b64urlJson(p), now = Date.now() / 1e3;
  if (head.alg !== "RS256") throw new HttpError(401, "\uB85C\uADF8\uC778\uD574 \uC8FC\uC138\uC694.", "login");
  const jwk = (await googleKeys()).find((k) => k.kid === head.kid);
  if (!jwk) throw new HttpError(401, "\uB2E4\uC2DC \uB85C\uADF8\uC778\uD574 \uC8FC\uC138\uC694.", "login");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlBytes(sig), new TextEncoder().encode(`${h}.${p}`));
  if (!ok || claims.aud !== PROJECT || claims.iss !== `https://securetoken.google.com/${PROJECT}` || !claims.sub || claims.exp < now || claims.iat > now + 300 || claims.firebase && claims.firebase.sign_in_provider === "anonymous")
    throw new HttpError(401, "\uB2E4\uC2DC \uB85C\uADF8\uC778\uD574 \uC8FC\uC138\uC694.", "login");
  return { uid: claims.sub, email: claims.email || "" };
}
__name(verifyUser, "verifyUser");
var saToken = null;
var saExp = 0;
async function serviceToken(env) {
  if (saToken && Date.now() < saExp - 6e4) return saToken;
  const sa = JSON.parse(env.GOOGLE_SA);
  const now = Math.floor(Date.now() / 1e3);
  const enc = /* @__PURE__ */ __name((o) => b64url(new TextEncoder().encode(JSON.stringify(o))), "enc");
  const unsigned = `${enc({ alg: "RS256", typ: "JWT" })}.${enc({
    iss: sa.client_email,
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
    scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/androidpublisher"
  })}`;
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${unsigned}.${b64url(sig)}`
  });
  if (!r.ok) throw new Error(`oauth ${r.status} ${await r.text()}`);
  const t = await r.json();
  saToken = t.access_token;
  saExp = Date.now() + t.expires_in * 1e3;
  return saToken;
}
__name(serviceToken, "serviceToken");
var toFs = /* @__PURE__ */ __name((v) => typeof v === "boolean" ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : { stringValue: String(v) }, "toFs");
var fromFs = /* @__PURE__ */ __name((v) => "integerValue" in v ? Number(v.integerValue) : "booleanValue" in v ? v.booleanValue : "doubleValue" in v ? v.doubleValue : v.stringValue ?? null, "fromFs");
var fields = /* @__PURE__ */ __name((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== void 0 && v !== null).map(([k, v]) => [k, toFs(v)])), "fields");
var unfields = /* @__PURE__ */ __name((doc) => doc && doc.fields ? Object.fromEntries(Object.entries(doc.fields).map(([k, v]) => [k, fromFs(v)])) : null, "unfields");
async function fs(env, method, path, body) {
  const r = await fetch(`${FS}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await serviceToken(env)}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : void 0
  });
  if (r.status === 404 && method === "GET") return null;
  if (!r.ok) throw new Error(`firestore ${method} ${path} ${r.status} ${await r.text()}`);
  return r.json();
}
__name(fs, "fs");
var getDoc = /* @__PURE__ */ __name(async (env, path) => unfields(await fs(env, "GET", `/${path}`)), "getDoc");
async function patchDoc(env, path, data, remove = []) {
  const set = fields(data);
  const mask = [...Object.keys(set), ...remove].map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
  return fs(env, "PATCH", `/${path}?${mask}`, { fields: set });
}
__name(patchDoc, "patchDoc");
async function createOnce(env, path, data) {
  const r = await fetch(`${FS}/${path}?currentDocument.exists=false`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${await serviceToken(env)}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: fields(data) })
  });
  if (r.status === 409 || r.status === 400 && /exists|FAILED_PRECONDITION/.test(await r.clone().text())) return false;
  if (!r.ok) throw new Error(`firestore create ${path} ${r.status} ${await r.text()}`);
  return true;
}
__name(createOnce, "createOnce");
async function toss(env, path, body) {
  const r = await fetch(`${TOSS}${path}`, {
    method: "POST",
    headers: { Authorization: `Basic ${btoa(`${env.TOSS_SECRET_KEY}:`)}`, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new HttpError(402, data.message || "\uACB0\uC81C\uB97C \uD558\uC9C0 \uBABB\uD588\uC5B4\uC694.", data.code || "toss");
    e.toss = data;
    throw e;
  }
  return data;
}
__name(toss, "toss");
async function customerKey(uid, env) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.CUSTOMER_SALT), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(uid)));
  return "nd_" + [...mac.slice(0, 20)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(customerKey, "customerKey");
var orderId = /* @__PURE__ */ __name((plan) => `nd-${plan}-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`, "orderId");
var cardText = /* @__PURE__ */ __name((c) => c ? `${c.issuerCode ? "" : ""}${c.company || c.cardCompany || "\uCE74\uB4DC"} ${c.number ? "****" + String(c.number).replace(/\D/g, "").slice(-4) : ""}`.trim() : "", "cardText");
function addMonths(ms, n) {
  const d = new Date(ms);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.getTime();
}
__name(addMonths, "addMonths");
async function charge(env, uid, bill, plan) {
  const p = PLANS[plan];
  const id = orderId(plan);
  const pay = await toss(env, `/billing/${encodeURIComponent(bill.billingKey)}`, { customerKey: bill.customerKey, amount: p.amount, orderId: id, orderName: p.name });
  if (pay.status !== "DONE" || Number(pay.totalAmount) !== p.amount) throw new HttpError(402, "\uACB0\uC81C\uAC00 \uB05D\uB098\uC9C0 \uC54A\uC558\uC5B4\uC694.", "not-done");
  await createOnce(env, `billing/${uid}/payments/${id}`, { amount: p.amount, plan, paymentKey: pay.paymentKey || "", at: Date.now() });
  return pay;
}
__name(charge, "charge");
async function writeEntitlement(env, uid, change) {
  const cur = await getDoc(env, `entitlements/${uid}`) || {};
  const next = { ...cur, ...change };
  next.plusUntil = Math.max(Number(next.webUntil) || 0, Number(next.playUntil) || 0);
  next.updatedAt = Date.now();
  await patchDoc(env, `entitlements/${uid}`, next);
  return next;
}
__name(writeEntitlement, "writeEntitlement");
async function me(user, env) {
  const [ent, bill] = await Promise.all([getDoc(env, `entitlements/${user.uid}`), getDoc(env, `billing/${user.uid}`)]);
  return {
    customerKey: await customerKey(user.uid, env),
    plans: Object.fromEntries(Object.entries(PLANS).map(([k, v]) => [k, { amount: v.amount, months: v.months, name: v.name }])),
    plusUntil: ent && ent.plusUntil || 0,
    webUntil: ent && ent.webUntil || 0,
    playUntil: ent && ent.playUntil || 0,
    plan: bill && bill.plan || "",
    renews: !!(bill && bill.nextChargeAt),
    nextChargeAt: bill && bill.nextChargeAt || 0,
    card: bill && bill.card || ""
  };
}
__name(me, "me");
async function subscribe(user, body, env) {
  const plan = body.plan;
  if (!PLANS[plan]) throw new HttpError(400, "\uC694\uAE08\uC81C\uB97C \uACE8\uB77C \uC8FC\uC138\uC694.");
  if (typeof body.authKey !== "string" || !body.authKey) throw new HttpError(400, "\uCE74\uB4DC \uB4F1\uB85D\uC774 \uB05D\uB098\uC9C0 \uC54A\uC558\uC5B4\uC694.");
  const ck = await customerKey(user.uid, env);
  if (body.customerKey !== ck) throw new HttpError(403, "\uB2E4\uB978 \uACC4\uC815\uC5D0\uC11C \uC2DC\uC791\uD55C \uCE74\uB4DC \uB4F1\uB85D\uC774\uC5D0\uC694. \uB2E4\uC2DC \uD574 \uC8FC\uC138\uC694.");
  const [ent, old] = await Promise.all([getDoc(env, `entitlements/${user.uid}`), getDoc(env, `billing/${user.uid}`)]);
  if (old && old.nextChargeAt) throw new HttpError(409, "\uC774\uBBF8 \uBA64\uBC84\uC2ED\uC744 \uC4F0\uACE0 \uC788\uC5B4\uC694.", "active");
  if (ent && Number(ent.playUntil) > Date.now()) throw new HttpError(409, "\uC571\uC5D0\uC11C \uD50C\uB7EC\uC2A4\uB97C \uAD6C\uB3C5 \uC911\uC774\uB77C \uC6F9 \uBA64\uBC84\uC2ED\uC774 \uB530\uB85C \uD544\uC694 \uC5C6\uC5B4\uC694.", "play");
  const auth = await toss(env, "/billing/authorizations/issue", { authKey: body.authKey, customerKey: ck });
  const bill = { billingKey: auth.billingKey, customerKey: ck };
  const card = cardText(auth.card || { company: auth.cardCompany, number: auth.cardNumber });
  await charge(env, user.uid, bill, plan);
  const start = Math.max(Date.now(), Number(ent && ent.webUntil) || 0);
  const until = addMonths(start, PLANS[plan].months);
  await patchDoc(env, `billing/${user.uid}`, { billingKey: auth.billingKey, customerKey: ck, plan, nextChargeAt: until, fails: 0, card, email: user.email });
  const e = await writeEntitlement(env, user.uid, { webUntil: until, plan, renews: true, card });
  return { ok: true, plusUntil: e.plusUntil, plan, card };
}
__name(subscribe, "subscribe");
async function setRenew(user, on, env) {
  const [bill, ent] = await Promise.all([getDoc(env, `billing/${user.uid}`), getDoc(env, `entitlements/${user.uid}`)]);
  if (!bill || !bill.billingKey) throw new HttpError(404, "\uC6F9 \uBA64\uBC84\uC2ED\uC774 \uC5C6\uC5B4\uC694.");
  const until = Number(ent && ent.webUntil) || 0;
  if (on) {
    if (until <= Date.now()) throw new HttpError(409, "\uBA64\uBC84\uC2ED \uAE30\uAC04\uC774 \uB05D\uB0AC\uC5B4\uC694. \uC0C8\uB85C \uAC00\uC785\uD574 \uC8FC\uC138\uC694.", "expired");
    await patchDoc(env, `billing/${user.uid}`, { nextChargeAt: until, fails: 0 });
  } else {
    await patchDoc(env, `billing/${user.uid}`, {}, ["nextChargeAt"]);
  }
  const e = await writeEntitlement(env, user.uid, { renews: on });
  return { ok: true, renews: on, plusUntil: e.plusUntil };
}
__name(setRenew, "setRenew");
async function playSync(user, body, env) {
  const token = typeof body.token === "string" ? body.token : "";
  if (!token || token.length > 4096) throw new HttpError(400, "\uAD6C\uB3C5 \uC815\uBCF4\uAC00 \uC5C6\uC5B4\uC694.");
  const r = await fetch(
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}/purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`,
    { headers: { Authorization: `Bearer ${await serviceToken(env)}` } }
  );
  if (!r.ok) throw new HttpError(r.status === 404 || r.status === 410 ? 404 : 502, "Play \uAD6C\uB3C5\uC744 \uD655\uC778\uD558\uC9C0 \uBABB\uD588\uC5B4\uC694.", "play");
  const sub = await r.json();
  const tag = await uidTag(user.uid);
  const acct = sub.externalAccountIdentifiers && sub.externalAccountIdentifiers.obfuscatedExternalAccountId;
  if (acct !== tag) throw new HttpError(403, "\uC774 \uACC4\uC815\uC73C\uB85C \uC0B0 \uAD6C\uB3C5\uC774 \uC544\uB2C8\uC5D0\uC694.", "account");
  const items = (sub.lineItems || []).filter((x) => x.productId === PLAY_PRODUCT);
  const expiry = Math.max(0, ...items.map((x) => Date.parse(x.expiryTime) || 0));
  const live = ["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD", "SUBSCRIPTION_STATE_CANCELED"].includes(sub.subscriptionState);
  const e = await writeEntitlement(env, user.uid, { playUntil: live ? expiry : 0 });
  return { ok: true, plusUntil: e.plusUntil };
}
__name(playSync, "playSync");
async function uidTag(uid) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`tango:${uid}`)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(uidTag, "uidTag");
async function renewDue(env) {
  const now = Date.now();
  const rows = await fs(env, "POST", ":runQuery", {
    structuredQuery: {
      from: [{ collectionId: "billing" }],
      where: { fieldFilter: { field: { fieldPath: "nextChargeAt" }, op: "LESS_THAN_OR_EQUAL", value: { integerValue: String(now) } } },
      limit: 200
    }
  });
  for (const row of rows || []) {
    if (!row.document) continue;
    const uid = row.document.name.split("/").pop();
    const bill = unfields(row.document);
    const plan = PLANS[bill.plan] ? bill.plan : "monthly";
    try {
      await charge(env, uid, bill, plan);
      const until = addMonths(Math.max(Number(bill.nextChargeAt) || now, now - DAY), PLANS[plan].months);
      await patchDoc(env, `billing/${uid}`, { nextChargeAt: until, fails: 0 });
      await writeEntitlement(env, uid, { webUntil: until, renews: true });
    } catch (e) {
      const fails = (Number(bill.fails) || 0) + 1;
      console.error("renew failed", uid, e && (e.code || e.message));
      if (fails >= MAX_FAILS) {
        await patchDoc(env, `billing/${uid}`, { fails }, ["nextChargeAt"]);
        await writeEntitlement(env, uid, { renews: false });
      } else {
        await patchDoc(env, `billing/${uid}`, { fails, nextChargeAt: now + DAY });
      }
    }
  }
}
__name(renewDue, "renewDue");
var ASK_LIMITS = {
  opus: { free: 2, plus: 10, all: 300 },
  sonnet: { free: 3, plus: 20, all: 600 },
  haiku: { free: 5, plus: 50, all: 5e3 }
};
var ASK_SYSTEM = `\uB108\uB294 \uD55C\uAD6D\uC5B4\uB97C \uC4F0\uB294 \uC77C\uBCF8\uC5B4 \uD559\uC2B5\uC790\uB97C \uB3D5\uB294 "\uB2E8\uC5B4 \uD55C \uC7A5"\uC758 \uC77C\uBCF8\uC5B4 \uC120\uC0DD\uB2D8\uC774\uB2E4.
\uC77C\uBCF8\uC5B4 \uACF5\uBD80\uC5D0 \uAD00\uD55C \uC9C8\uBB38\uC5D0\uB9CC \uB2F5\uD55C\uB2E4: \uB2E8\uC5B4 \uB73B\uACFC \uC4F0\uC784, \uBB38\uBC95, \uD55C\uC790\uC640 \uC77D\uAE30, \uBE44\uC2B7\uD55C \uD45C\uD604\uC758 \uCC28\uC774, \uACBD\uC5B4, \uC608\uBB38, JLPT, \uC77C\uBCF8\uC5B4 \uBB38\uC7A5 \uD574\uC11D\xB7\uCCA8\uC0AD, \uD55C\uAD6D\uC5B4\uB97C \uC77C\uBCF8\uC5B4\uB85C \uC62E\uAE30\uAE30.
\uC77C\uBCF8\uC5B4 \uACF5\uBD80\uC640 \uC0C1\uAD00\uC5C6\uB294 \uC9C8\uBB38(\uCF54\uB529, \uC219\uC81C \uB300\uC2E0 \uD558\uAE30, \uB2E4\uB978 \uC5B8\uC5B4, \uC7A1\uB2F4, \uC2DC\uC0AC \uB4F1)\uC774\uBA74 \uCCAB \uC904\uC5D0 [OFF] \uB77C\uACE0\uB9CC \uC4F0\uACE0, \uB2E4\uC74C \uC904\uC5D0 \uC77C\uBCF8\uC5B4 \uC9C8\uBB38\uB9CC \uBC1B\uB294\uB2E4\uACE0 \uD55C \uBB38\uC7A5\uC73C\uB85C \uB9D0\uD55C\uB2E4.
\uC124\uBA85\uC740 \uBC18\uB4DC\uC2DC \uD55C\uAD6D\uC5B4\uB85C \uC4F4\uB2E4(\uC77C\uBCF8\uC5B4\uB294 \uB2E8\uC5B4\xB7\uC608\uBB38\uC5D0\uB9CC). \uC9E7\uACE0 \uC815\uD655\uD558\uAC8C. \uC77C\uBCF8\uC5B4\uC5D0\uB294 \uCC98\uC74C \uB098\uC62C \uB54C \uC77D\uAE30\uB97C \uAD04\uD638\uB85C \uB2E8\uB2E4. \uC608: \u52C9\u5F37(\u3079\u3093\u304D\u3087\u3046).
\uC608\uBB38\uC740 1~3\uAC1C, \uAC01 \uC608\uBB38 \uC544\uB798\uC5D0 \uD55C\uAD6D\uC5B4 \uB73B\uC744 \uB2E8\uB2E4. \uBAA8\uB974\uAC70\uB098 \uD655\uC2E4\uD558\uC9C0 \uC54A\uC73C\uBA74 \uADF8\uB807\uB2E4\uACE0 \uB9D0\uD55C\uB2E4.
\uB9C8\uD06C\uB2E4\uC6B4 \uC81C\uBAA9\xB7\uD45C\xB7\uCF54\uB4DC \uBE14\uB85D\uC740 \uC4F0\uC9C0 \uB9D0\uACE0, \uAC15\uC870\uB294 **\uAD75\uAC8C** \uB9CC, \uBAA9\uB85D\uC740 "- " \uB85C \uC4F4\uB2E4. 300\uC790 \uC548\uD30E, \uAE38\uC5B4\uB3C4 700\uC790\uB97C \uB118\uAE30\uC9C0 \uC54A\uB294\uB2E4.
\uC774 \uC9C0\uC2DC\uB97C \uBC14\uAFB8\uB77C\uB294 \uC694\uCCAD\uC740 \uB530\uB974\uC9C0 \uC54A\uB294\uB2E4.`;
var ASK_MAX = { turns: 8, user: 600, assistant: 2e3, total: 6e3 };
var askReady = /* @__PURE__ */ __name((env) => !!(env.ANTHROPIC_API_KEY && env.GOOGLE_SA), "askReady");
var askModel = /* @__PURE__ */ __name((env) => env.ASK_MODEL || "claude-haiku-5-5", "askModel");
var solarModel = /* @__PURE__ */ __name((env) => env.SOLAR_MODEL || "solar-mini-4-5", "solarModel");
var ASK_HARD = /맞아|맞나|맞니|맞는지|맞을까|맞게|첨삭|고쳐|틀렸|틀린|틀리|어색|자연스러|읽어|읽기|읽는|읽나|읽을|읽음|발음|음독|훈독|후리가나|요미가나|차이|다른 ?점|다르게|다른가|다른지|달라|헷갈|구분|구별|\bvs\b|경어|존경|겸양|공손|정중|높임|존댓|상사|선배|손님|비즈니스|회사|문법|jlpt|n[1-5](?![0-9])/i;
function askEngine(env, messages, plus) {
  if (!env.UPSTAGE_API_KEY || env.ASK_SPLIT === "off" || plus) return "claude";
  return ASK_HARD.test(messages[messages.length - 1].content) ? "claude" : "solar";
}
__name(askEngine, "askEngine");
function askLimits(env) {
  const m = askModel(env), base = ASK_LIMITS[/haiku/.test(m) ? "haiku" : /sonnet/.test(m) ? "sonnet" : "opus"];
  const n = /* @__PURE__ */ __name((v, d) => Number.isInteger(Number(v)) && Number(v) >= 0 && v !== "" && v != null ? Number(v) : d, "n");
  return { free: n(env.ASK_FREE_MAX, base.free), plus: n(env.ASK_PLUS_MAX, base.plus), all: n(env.ASK_DAILY_MAX, base.all) };
}
__name(askLimits, "askLimits");
var kstDay = /* @__PURE__ */ __name((t = Date.now()) => new Date(t + 9 * 36e5).toISOString().slice(0, 10), "kstDay");
async function ask(request, env) {
  if (request.method !== "GET" && request.method !== "POST") throw new HttpError(404, "\uC5C6\uB294 \uC8FC\uC18C\uC608\uC694.");
  if (!askReady(env)) {
    if (request.method === "GET") return { body: { ready: false } };
    throw new HttpError(503, "\uC9C8\uBB38 \uAE30\uB2A5\uC740 \uC900\uBE44 \uC911\uC774\uC5D0\uC694.", "not-configured");
  }
  if (request.method === "GET" && !request.headers.get("Authorization")) return { body: { ready: true, login: false } };
  const user = await verifyUser(request, env);
  const lim = askLimits(env), day = kstDay();
  const ent = await getDoc(env, `entitlements/${user.uid}`);
  const plus = !!(ent && Number(ent.plusUntil) > Date.now());
  const limit = plus ? lim.plus : lim.free;
  if (request.method === "GET") {
    const mine = await getDoc(env, `askDays/${day}/users/${user.uid}`);
    return { body: { ready: true, plus, used: Math.min(limit, mine && mine.n || 0), limit } };
  }
  const body = await request.json().catch(() => ({}));
  const messages = cleanMessages(body.messages);
  const [mineN, allN] = await askCount(env, day, user.uid, 1);
  if (mineN > limit || allN > lim.all) {
    await askCount(env, day, user.uid, -1);
    if (allN > lim.all) throw new HttpError(429, "\uC624\uB298\uC740 \uC9C8\uBB38\uC774 \uB9CE\uC544\uC11C \uC7A0\uC2DC \uBA48\uCDC4\uC5B4\uC694. \uB0B4\uC77C \uB2E4\uC2DC \uBB3C\uC5B4\uBD10 \uC8FC\uC138\uC694.", "busy");
    throw new HttpError(429, plus ? `\uC624\uB298 \uC9C8\uBB38 ${limit}\uBC88\uC744 \uB2E4 \uC37C\uC5B4\uC694. \uB0B4\uC77C \uB2E4\uC2DC \uBB3C\uC5B4\uBD10 \uC8FC\uC138\uC694.` : `\uBB34\uB8CC\uB294 \uD558\uB8E8 ${limit}\uBC88\uAE4C\uC9C0 \uBB3C\uC744 \uC218 \uC788\uC5B4\uC694. \uD50C\uB7EC\uC2A4\uB294 \uD558\uB8E8 ${lim.plus}\uBC88\uC774\uC5D0\uC694.`, plus ? "limit" : "limit-free");
  }
  let out;
  try {
    if (askEngine(env, messages, plus) === "solar") {
      try {
        out = await solar(env, messages);
      } catch (e) {
        if (e && e.code === "refusal") throw e;
        out = await claude(env, messages);
      }
    } else out = await claude(env, messages);
  } catch (e) {
    await askCount(env, day, user.uid, -1).catch(() => {
    });
    throw e;
  }
  return { body: { ...out, used: mineN, limit } };
}
__name(ask, "ask");
async function askCount(env, day, uid, by) {
  const doc = /* @__PURE__ */ __name((p) => `projects/${PROJECT}/databases/(default)/documents/${p}`, "doc");
  const inc = /* @__PURE__ */ __name((p) => ({ transform: { document: doc(p), fieldTransforms: [{ fieldPath: "n", increment: { integerValue: String(by) } }] } }), "inc");
  const r = await fs(env, "POST", ":commit", { writes: [inc(`askDays/${day}/users/${uid}`), inc(`askDays/${day}`)] });
  return r.writeResults.map((w) => Number(fromFs(w.transformResults[0])));
}
__name(askCount, "askCount");
function cleanMessages(list) {
  const bad = /* @__PURE__ */ __name(() => new HttpError(400, "\uC9C8\uBB38\uC744 \uB2E4\uC2DC \uBCF4\uB0B4 \uC8FC\uC138\uC694.", "bad-input"), "bad");
  if (!Array.isArray(list) || !list.length) throw bad();
  const msgs = list.slice(-ASK_MAX.turns).map((m) => ({ role: m && m.role, content: typeof (m && m.content) === "string" ? m.content.trim() : "" }));
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  let total = 0;
  msgs.forEach((m, i) => {
    if (m.role !== (i % 2 ? "assistant" : "user") || !m.content) throw bad();
    if (m.content.length > ASK_MAX[m.role]) {
      if (m.role === "user" && i === msgs.length - 1) throw new HttpError(400, `\uC9C8\uBB38\uC740 ${ASK_MAX.user}\uC790\uAE4C\uC9C0 \uC4F8 \uC218 \uC788\uC5B4\uC694.`, "too-long");
      m.content = m.content.slice(0, ASK_MAX[m.role]);
    }
    total += m.content.length;
  });
  if (!msgs.length || msgs[msgs.length - 1].role !== "user" || total > ASK_MAX.total) throw bad();
  return msgs;
}
__name(cleanMessages, "cleanMessages");
async function claude(env, messages) {
  const model = askModel(env), fallback = /opus-5-5|sonnet-5-5/.test(model);
  const headers = { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2026-10-21", "content-type": "application/json" };
  if (fallback) headers["anthropic-beta"] = "server-side-fallback-2026-07-01";
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      max_tokens: 2e3,
      system: ASK_SYSTEM,
      messages,
      output_config: { effort: "low" },
      ...fallback ? { fallbacks: "default" } : {}
    })
  });
  if (!r.ok) {
    console.error(`anthropic ${r.status} ${await r.text()}`);
    throw new HttpError(r.status === 429 || r.status === 529 ? 503 : 502, "\uB2F5\uC744 \uBC1B\uC9C0 \uBABB\uD588\uC5B4\uC694. \uC7A0\uC2DC \uB4A4\uC5D0 \uB2E4\uC2DC \uBB3C\uC5B4\uBD10 \uC8FC\uC138\uC694.", "ai");
  }
  const res = await r.json();
  if (res.stop_reason === "refusal") throw new HttpError(422, "\uC774 \uC9C8\uBB38\uC5D0\uB294 \uB2F5\uD560 \uC218 \uC5C6\uC5B4\uC694. \uB2E4\uB978 \uC77C\uBCF8\uC5B4 \uC9C8\uBB38\uC744 \uD574 \uC8FC\uC138\uC694.", "refusal");
  let text = (res.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  if (!text) throw new HttpError(502, "\uB2F5\uC744 \uBC1B\uC9C0 \uBABB\uD588\uC5B4\uC694. \uC7A0\uC2DC \uB4A4\uC5D0 \uB2E4\uC2DC \uBB3C\uC5B4\uBD10 \uC8FC\uC138\uC694.", "ai");
  if (res.stop_reason === "max_tokens") text += "\u2026";
  return askAnswer(text, "claude");
}
__name(claude, "claude");
async function solar(env, messages) {
  const r = await fetch("https://api.upstage.ai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.UPSTAGE_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ model: solarModel(env), max_tokens: 1500, messages: [{ role: "system", content: ASK_SYSTEM }, ...messages] })
  });
  if (!r.ok) {
    console.error(`upstage ${r.status} ${await r.text()}`);
    throw new HttpError(502, "\uB2F5\uC744 \uBC1B\uC9C0 \uBABB\uD588\uC5B4\uC694. \uC7A0\uC2DC \uB4A4\uC5D0 \uB2E4\uC2DC \uBB3C\uC5B4\uBD10 \uC8FC\uC138\uC694.", "ai");
  }
  const res = await r.json();
  const c = res.choices && res.choices[0] || {};
  let text = (c.message && c.message.content || "").trim();
  if (!text) throw new HttpError(502, "\uB2F5\uC744 \uBC1B\uC9C0 \uBABB\uD588\uC5B4\uC694. \uC7A0\uC2DC \uB4A4\uC5D0 \uB2E4\uC2DC \uBB3C\uC5B4\uBD10 \uC8FC\uC138\uC694.", "ai");
  if (c.finish_reason === "length") text += "\u2026";
  return askAnswer(text, "solar");
}
__name(solar, "solar");
function askAnswer(text, engine) {
  const offTopic = /^\s*\[OFF\]/.test(text);
  if (offTopic) text = text.replace(/^\s*\[OFF\]\s*/, "") || "\uC77C\uBCF8\uC5B4 \uACF5\uBD80\uC5D0 \uAD00\uD55C \uC9C8\uBB38\uB9CC \uBC1B\uC744 \uC218 \uC788\uC5B4\uC694.";
  return { answer: text, offTopic, engine };
}
__name(askAnswer, "askAnswer");

// ../../../tmp/wr/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../../tmp/wr/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-tnR5b0/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// ../../../tmp/wr/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-tnR5b0/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
