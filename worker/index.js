// nihongodic.com Worker: 정적 사이트(public/)는 그대로 내주고, /api/* 만 여기서 처리한다 (wrangler.jsonc 의 run_worker_first).
//
// 단어 한 장 웹 멤버십 (토스페이먼츠 자동결제, 12월 18일 준비. 결제 키를 넣기 전에는 /api/pay/* 가 503 "준비 중")
//   GET  /api/pay/me          내 멤버십 상태 + 카드 등록에 쓸 customerKey
//   POST /api/pay/subscribe   { plan, authKey, customerKey }  카드 등록(빌링키 발급) → 첫 결제 → 계정에 플러스 기록
//   POST /api/pay/cancel      다음 결제부터 멈춤 (이미 낸 기간은 끝까지 씀)
//   POST /api/pay/resume      멈춘 멤버십 다시 켜기 (남은 기간이 끝나는 날부터 다시 결제)
//   POST /api/pay/play        { token }  앱 Play 플러스 구독을 확인해 계정에 기록 (앱 구독 = 웹에서도 플러스)
//   매일 01:00 UTC(10:00 KST) scheduled: 결제일이 된 멤버십을 청구. 실패하면 하루 뒤 다시, 3번 실패하면 멈춘다.
// 모든 요청은 로그인한 Firebase 사용자만 (Authorization: Bearer <ID 토큰>). 금액은 서버의 PLANS 로만 정한다.
//
// Firestore (서비스 계정으로 REST 사용, 클라이언트 규칙과 무관):
//   entitlements/{uid}  플러스 기록. 본인만 읽고 아무도 못 쓴다(firestore.rules). 페이지(/shared/plusweb.js)가 plusUntil 을 읽는다
//     plusUntil(ms) = max(webUntil, playUntil), webUntil, playUntil, plan, renews(자동 결제 켜짐), card("신한 ****1234")
//   billing/{uid}       빌링키·다음 결제일 (클라이언트 접근 불가)
//     billingKey, customerKey, plan, nextChargeAt(ms, 멈추면 지움), fails, card
//   billing/{uid}/payments/{orderId}  결제 기록 (금액·paymentKey·시각)
//
// 비밀 값 (Cloudflare 대시보드 → Workers → nihongodic → 설정 → 변수와 비밀, 또는 wrangler secret put):
//   TOSS_SECRET_KEY  토스페이먼츠 "API 개별 연동 키"의 시크릿 키 (자동결제 계약이 된 상점)
//   GOOGLE_SA        Firebase 서비스 계정 JSON 전체 (Firestore 쓰기, Play 구독 확인에도 같은 계정. Play Console 에 초대 필요)
//   CUSTOMER_SALT    아무 긴 임의 문자열 (customerKey 를 uid 에서 추측할 수 없게)

const PROJECT = "nihongodic";
const PACKAGE = "com.nihongodic.tango";
const PLAY_PRODUCT = "tango_plus";
const PLANS = {
  // 웹은 앱(Play 월 ₩2,900·연 ₩19,900)보다 싸게: Play 수수료(구독 15%)와 카드 수수료(약 3%대) 차이만큼 (12월 18일 사용자 요청)
  monthly: { amount: 2500, months: 1, name: "단어 한 장 플러스 (월간)" },
  yearly: { amount: 16900, months: 12, name: "단어 한 장 플러스 (연간)" },
};
const ORIGINS = ["https://nihongodic.com", "https://www.nihongodic.com", "https://appassets.androidplatform.net"];
const TOSS = "https://api.tosspayments.com/v1";
const FS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const MAX_FAILS = 3;
const DAY = 86400000;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    const origin = request.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Max-Age": "600",
      Vary: "Origin",
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    try {
      const res = await route(url.pathname, request, env);
      return json(res.body, res.status || 200, cors);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e && e.stack || e);
      return json({ error: e instanceof HttpError ? e.message : "서버 오류가 났어요. 잠시 뒤에 다시 해 주세요." , code: e.code || "" }, status, cors);
    }
  },

  async scheduled(event, env, ctx) {
    if (!configured(env)) return;
    ctx.waitUntil(renewDue(env));
  },
};

class HttpError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code || ""; } }
const json = (body, status, headers) => new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const configured = (env) => !!(env.TOSS_SECRET_KEY && env.GOOGLE_SA && env.CUSTOMER_SALT);

async function route(path, request, env) {
  if (!configured(env)) throw new HttpError(503, "웹 결제는 준비 중이에요.", "not-configured");
  const user = await verifyUser(request, env);
  const body = request.method === "POST" ? await request.json().catch(() => ({})) : {};
  switch (`${request.method} ${path}`) {
    case "GET /api/pay/me": return { body: await me(user, env) };
    case "POST /api/pay/subscribe": return { body: await subscribe(user, body, env) };
    case "POST /api/pay/cancel": return { body: await setRenew(user, false, env) };
    case "POST /api/pay/resume": return { body: await setRenew(user, true, env) };
    case "POST /api/pay/play": return { body: await playSync(user, body, env) };
    default: throw new HttpError(404, "없는 주소예요.");
  }
}

/* ---------- 로그인 확인: Firebase ID 토큰 (RS256, Google 공개키) ---------- */
let jwks = null, jwksAt = 0;
async function googleKeys() {
  if (jwks && Date.now() - jwksAt < 3600000) return jwks;
  const r = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  if (!r.ok) throw new Error(`jwks ${r.status}`);
  jwks = (await r.json()).keys; jwksAt = Date.now();
  return jwks;
}
const b64urlBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function verifyUser(request, env) {
  const m = /^Bearer (.+)$/.exec(request.headers.get("Authorization") || "");
  if (!m) throw new HttpError(401, "로그인해 주세요.", "login");
  const [h, p, sig] = m[1].split(".");
  if (!h || !p || !sig) throw new HttpError(401, "로그인해 주세요.", "login");
  const head = b64urlJson(h), claims = b64urlJson(p), now = Date.now() / 1000;
  if (head.alg !== "RS256") throw new HttpError(401, "로그인해 주세요.", "login");
  const jwk = (await googleKeys()).find((k) => k.kid === head.kid);
  if (!jwk) throw new HttpError(401, "다시 로그인해 주세요.", "login");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlBytes(sig), new TextEncoder().encode(`${h}.${p}`));
  if (!ok || claims.aud !== PROJECT || claims.iss !== `https://securetoken.google.com/${PROJECT}` || !claims.sub
    || claims.exp < now || claims.iat > now + 300 || (claims.firebase && claims.firebase.sign_in_provider === "anonymous"))
    throw new HttpError(401, "다시 로그인해 주세요.", "login");
  return { uid: claims.sub, email: claims.email || "" };
}

/* ---------- 서비스 계정 토큰 (Firestore·Play) ---------- */
let saToken = null, saExp = 0;
async function serviceToken(env) {
  if (saToken && Date.now() < saExp - 60000) return saToken;
  const sa = JSON.parse(env.GOOGLE_SA);
  const now = Math.floor(Date.now() / 1000);
  const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = `${enc({ alg: "RS256", typ: "JWT" })}.${enc({
    iss: sa.client_email, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
    scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/androidpublisher",
  })}`;
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${unsigned}.${b64url(sig)}`,
  });
  if (!r.ok) throw new Error(`oauth ${r.status} ${await r.text()}`);
  const t = await r.json();
  saToken = t.access_token; saExp = Date.now() + t.expires_in * 1000;
  return saToken;
}

/* ---------- Firestore REST (값은 문자열·정수·참거짓만 쓴다. 시각은 ms 정수) ---------- */
const toFs = (v) => typeof v === "boolean" ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : { stringValue: String(v) };
const fromFs = (v) => "integerValue" in v ? Number(v.integerValue) : "booleanValue" in v ? v.booleanValue : "doubleValue" in v ? v.doubleValue : v.stringValue ?? null;
const fields = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, toFs(v)]));
const unfields = (doc) => (doc && doc.fields ? Object.fromEntries(Object.entries(doc.fields).map(([k, v]) => [k, fromFs(v)])) : null);

async function fs(env, method, path, body) {
  const r = await fetch(`${FS}${path}`, {
    method, headers: { Authorization: `Bearer ${await serviceToken(env)}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 404 && method === "GET") return null;
  if (!r.ok) throw new Error(`firestore ${method} ${path} ${r.status} ${await r.text()}`);
  return r.json();
}
const getDoc = async (env, path) => unfields(await fs(env, "GET", `/${path}`));
// 칸 일부만 고친다. remove 에 든 칸은 지운다
async function patchDoc(env, path, data, remove = []) {
  const set = fields(data);
  const mask = [...Object.keys(set), ...remove].map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
  return fs(env, "PATCH", `/${path}?${mask}`, { fields: set });
}
// 없을 때만 만든다 (같은 결제를 두 번 기록하지 않게). 이미 있으면 false
async function createOnce(env, path, data) {
  const r = await fetch(`${FS}/${path}?currentDocument.exists=false`, {
    method: "PATCH", headers: { Authorization: `Bearer ${await serviceToken(env)}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: fields(data) }),
  });
  if (r.status === 409 || r.status === 400 && /exists|FAILED_PRECONDITION/.test(await r.clone().text())) return false;
  if (!r.ok) throw new Error(`firestore create ${path} ${r.status} ${await r.text()}`);
  return true;
}

/* ---------- 토스페이먼츠 ---------- */
async function toss(env, path, body) {
  const r = await fetch(`${TOSS}${path}`, {
    method: "POST",
    headers: { Authorization: `Basic ${btoa(`${env.TOSS_SECRET_KEY}:`)}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new HttpError(402, data.message || "결제를 하지 못했어요.", data.code || "toss"); e.toss = data; throw e; }
  return data;
}
async function customerKey(uid, env) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.CUSTOMER_SALT), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(uid)));
  return "nd_" + [...mac.slice(0, 20)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const orderId = (plan) => `nd-${plan}-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;
const cardText = (c) => (c ? `${c.issuerCode ? "" : ""}${c.company || c.cardCompany || "카드"} ${c.number ? "****" + String(c.number).replace(/\D/g, "").slice(-4) : ""}`.trim() : "");
function addMonths(ms, n) { const d = new Date(ms); d.setUTCMonth(d.getUTCMonth() + n); return d.getTime(); }

async function charge(env, uid, bill, plan) {
  const p = PLANS[plan];
  const id = orderId(plan);
  const pay = await toss(env, `/billing/${encodeURIComponent(bill.billingKey)}`, { customerKey: bill.customerKey, amount: p.amount, orderId: id, orderName: p.name });
  if (pay.status !== "DONE" || Number(pay.totalAmount) !== p.amount) throw new HttpError(402, "결제가 끝나지 않았어요.", "not-done");
  await createOnce(env, `billing/${uid}/payments/${id}`, { amount: p.amount, plan, paymentKey: pay.paymentKey || "", at: Date.now() });
  return pay;
}

// 계정 플러스 기록을 다시 계산해 쓴다 (웹·Play 중 늦게 끝나는 쪽)
async function writeEntitlement(env, uid, change) {
  const cur = (await getDoc(env, `entitlements/${uid}`)) || {};
  const next = { ...cur, ...change };
  next.plusUntil = Math.max(Number(next.webUntil) || 0, Number(next.playUntil) || 0);
  next.updatedAt = Date.now();
  await patchDoc(env, `entitlements/${uid}`, next);
  return next;
}

/* ---------- 엔드포인트 ---------- */
async function me(user, env) {
  const [ent, bill] = await Promise.all([getDoc(env, `entitlements/${user.uid}`), getDoc(env, `billing/${user.uid}`)]);
  return {
    customerKey: await customerKey(user.uid, env),
    plans: Object.fromEntries(Object.entries(PLANS).map(([k, v]) => [k, { amount: v.amount, months: v.months, name: v.name }])),
    plusUntil: (ent && ent.plusUntil) || 0, webUntil: (ent && ent.webUntil) || 0, playUntil: (ent && ent.playUntil) || 0,
    plan: (bill && bill.plan) || "", renews: !!(bill && bill.nextChargeAt), nextChargeAt: (bill && bill.nextChargeAt) || 0,
    card: (bill && bill.card) || "",
  };
}

async function subscribe(user, body, env) {
  const plan = body.plan;
  if (!PLANS[plan]) throw new HttpError(400, "요금제를 골라 주세요.");
  if (typeof body.authKey !== "string" || !body.authKey) throw new HttpError(400, "카드 등록이 끝나지 않았어요.");
  const ck = await customerKey(user.uid, env);
  if (body.customerKey !== ck) throw new HttpError(403, "다른 계정에서 시작한 카드 등록이에요. 다시 해 주세요.");
  const [ent, old] = await Promise.all([getDoc(env, `entitlements/${user.uid}`), getDoc(env, `billing/${user.uid}`)]);
  if (old && old.nextChargeAt) throw new HttpError(409, "이미 멤버십을 쓰고 있어요.", "active");
  if (ent && Number(ent.playUntil) > Date.now()) throw new HttpError(409, "앱에서 플러스를 구독 중이라 웹 멤버십이 따로 필요 없어요.", "play");
  const auth = await toss(env, "/billing/authorizations/issue", { authKey: body.authKey, customerKey: ck });
  const bill = { billingKey: auth.billingKey, customerKey: ck };
  const card = cardText(auth.card || { company: auth.cardCompany, number: auth.cardNumber });
  await charge(env, user.uid, bill, plan);
  // 남은 기간(멈춘 뒤 다시 가입 등)이 있으면 그 끝에서 이어 붙인다
  const start = Math.max(Date.now(), Number(ent && ent.webUntil) || 0);
  const until = addMonths(start, PLANS[plan].months);
  await patchDoc(env, `billing/${user.uid}`, { billingKey: auth.billingKey, customerKey: ck, plan, nextChargeAt: until, fails: 0, card, email: user.email });
  const e = await writeEntitlement(env, user.uid, { webUntil: until, plan, renews: true, card });
  return { ok: true, plusUntil: e.plusUntil, plan, card };
}

async function setRenew(user, on, env) {
  const [bill, ent] = await Promise.all([getDoc(env, `billing/${user.uid}`), getDoc(env, `entitlements/${user.uid}`)]);
  if (!bill || !bill.billingKey) throw new HttpError(404, "웹 멤버십이 없어요.");
  const until = Number(ent && ent.webUntil) || 0;
  if (on) {
    if (until <= Date.now()) throw new HttpError(409, "멤버십 기간이 끝났어요. 새로 가입해 주세요.", "expired");
    await patchDoc(env, `billing/${user.uid}`, { nextChargeAt: until, fails: 0 });
  } else {
    await patchDoc(env, `billing/${user.uid}`, {}, ["nextChargeAt"]);
  }
  const e = await writeEntitlement(env, user.uid, { renews: on });
  return { ok: true, renews: on, plusUntil: e.plusUntil };
}

async function playSync(user, body, env) {
  const token = typeof body.token === "string" ? body.token : "";
  if (!token || token.length > 4096) throw new HttpError(400, "구독 정보가 없어요.");
  const r = await fetch(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}/purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`,
    { headers: { Authorization: `Bearer ${await serviceToken(env)}` } });
  if (!r.ok) throw new HttpError(r.status === 404 || r.status === 410 ? 404 : 502, "Play 구독을 확인하지 못했어요.", "play");
  const sub = await r.json();
  // 앱이 결제할 때 넘긴 계정 표시(uid 해시)와 같은 계정인지 본다. 표시가 없는 예전 구매는 받지 않는다
  const tag = await uidTag(user.uid);
  const acct = sub.externalAccountIdentifiers && sub.externalAccountIdentifiers.obfuscatedExternalAccountId;
  if (acct !== tag) throw new HttpError(403, "이 계정으로 산 구독이 아니에요.", "account");
  const items = (sub.lineItems || []).filter((x) => x.productId === PLAY_PRODUCT);
  const expiry = Math.max(0, ...items.map((x) => Date.parse(x.expiryTime) || 0));
  const live = ["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD", "SUBSCRIPTION_STATE_CANCELED"].includes(sub.subscriptionState);
  const e = await writeEntitlement(env, user.uid, { playUntil: live ? expiry : 0 });
  return { ok: true, plusUntil: e.plusUntil };
}
// Billing.java hash(): SHA-256("tango:" + uid) 의 16진수 64자
async function uidTag(uid) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`tango:${uid}`)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* ---------- 정기 청구 ---------- */
async function renewDue(env) {
  const now = Date.now();
  const rows = await fs(env, "POST", ":runQuery", {
    structuredQuery: {
      from: [{ collectionId: "billing" }],
      where: { fieldFilter: { field: { fieldPath: "nextChargeAt" }, op: "LESS_THAN_OR_EQUAL", value: { integerValue: String(now) } } },
      limit: 200,
    },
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
