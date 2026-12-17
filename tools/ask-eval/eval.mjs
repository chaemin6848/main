// 질문 챗봇 모델 비교: 같은 일본어 질문을 Claude Haiku 5.5 와 Upstage Solar Mini 에 묻고
// 답·토큰·걸린 시간·비용을 results/ 에 남긴다. 키는 GitHub Actions 비밀 값(환경 변수)에서만 읽는다.
// 실행: ANTHROPIC_API_KEY=… UPSTAGE_API_KEY=… node tools/ask-eval/eval.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const KRW = 1450;
// 1M 토큰당 달러 (입력, 출력). Solar Mini 는 정가와 지금 할인가를 둘 다 적는다.
const PRICE = {
  haiku: { in: 0.10, out: 0.50 },
  solar: { in: 0.10, out: 0.40 },
  solarSale: { in: 0.03, out: 0.12 },
};

// 서버(worker/index.js)와 같은 지시문을 그대로 쓴다
const worker = readFileSync(join(root, "worker", "index.js"), "utf8");
const m = worker.match(/const ASK_SYSTEM = `([\s\S]*?)`;/);
if (!m) throw new Error("ASK_SYSTEM 을 찾지 못함");
const SYSTEM = m[1];
const questions = JSON.parse(readFileSync(join(here, "questions.json"), "utf8"));

// 비밀 값에 줄바꿈·설명 글이 같이 들어가도 키 부분만 쓴다 (값은 어디에도 찍지 않음)
const pickKey = (raw, re) => {
  if (!raw) return "";
  const hit = String(raw).match(re);
  if (hit) return hit[0];
  const lines = String(raw).split(/\s+/).filter(Boolean);
  return lines.length === 1 ? lines[0] : "";
};
const ANTHROPIC_API_KEY = pickKey(process.env.ANTHROPIC_API_KEY, /sk-ant-[A-Za-z0-9_-]{20,}/);
const UPSTAGE_API_KEY = pickKey(process.env.UPSTAGE_API_KEY, /up_[A-Za-z0-9_-]{16,}/);
if (process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim().split(/\s+/).length > 1)
  console.log(`ANTHROPIC_API_KEY 비밀 값에 줄이 여러 개 있음 → ${ANTHROPIC_API_KEY ? "sk-ant- 로 시작하는 부분만 씀" : "키 모양을 찾지 못함"}`);
const missing = [!ANTHROPIC_API_KEY && "ANTHROPIC_API_KEY", !UPSTAGE_API_KEY && "UPSTAGE_API_KEY"].filter(Boolean);
if (missing.length) {
  console.log(`비밀 값이 없거나 키 모양이 아님: ${missing.join(", ")}`);
  process.exit(process.env.ANTHROPIC_API_KEY || process.env.UPSTAGE_API_KEY ? 1 : 0);
}

async function haiku(q) {
  const t = Date.now();
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2026-10-21", "content-type": "application/json" },
    body: JSON.stringify({
      model: "claude-haiku-5-5", max_tokens: 2000, system: SYSTEM,
      messages: [{ role: "user", content: q }],
      output_config: { effort: "low" },
    }),
  });
  const ms = Date.now() - t;
  const body = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, ms, error: `${r.status} ${JSON.stringify(body).slice(0, 300)}` };
  const text = (body.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  return {
    ok: true, ms, model: body.model, stop: body.stop_reason, text,
    inTok: body.usage?.input_tokens || 0, outTok: body.usage?.output_tokens || 0,
  };
}

async function upstage(model, q, max = 2000) {
  const t = Date.now();
  const r = await fetch("https://api.upstage.ai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${UPSTAGE_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      model, max_tokens: max,
      messages: [{ role: "system", content: SYSTEM }, { role: "user", content: q }],
    }),
  });
  const ms = Date.now() - t;
  const body = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, ms, status: r.status, error: `${r.status} ${JSON.stringify(body).slice(0, 300)}` };
  const c = body.choices?.[0] || {};
  return {
    ok: true, ms, model: body.model, stop: c.finish_reason, text: (c.message?.content || "").trim(),
    inTok: body.usage?.prompt_tokens || 0, outTok: body.usage?.completion_tokens || 0,
    reasoningTok: body.usage?.completion_tokens_details?.reasoning_tokens || 0,
  };
}

// Solar Mini 4.5 의 정확한 모델 이름을 찾는다: 목록에서 mini 를 찾고, 없으면 후보를 차례로 시험
async function pickSolar() {
  const seen = [];
  try {
    const r = await fetch("https://api.upstage.ai/v1/models", { headers: { Authorization: `Bearer ${UPSTAGE_API_KEY}` } });
    if (r.ok) {
      const j = await r.json();
      for (const x of j.data || []) if (x && x.id) seen.push(String(x.id));
    }
  } catch (e) { /* 목록을 못 받아도 후보로 시험 */ }
  const minis = seen.filter((id) => /solar-mini/i.test(id)).sort().reverse();
  const cands = [...new Set([...minis.filter((id) => /4[.-]?5/.test(id)), "solar-mini4.5", "solar-mini-4.5", "solar-mini4-5", ...minis, "solar-mini4", "solar-mini"])];
  for (const id of cands) {
    const r = await upstage(id, "안녕", 5);
    if (r.ok) return { id, served: r.model, listed: seen };
  }
  throw new Error(`Solar Mini 모델 이름을 찾지 못함. 목록: ${seen.join(", ") || "(없음)"}`);
}

const cost = (p, a) => (a.inTok * p.in + a.outTok * p.out) / 1e6;

const solar = await pickSolar();
console.log(`Solar 모델: ${solar.id} (응답 모델 ${solar.served})`);
const rows = [];
for (const item of questions) {
  const [h, s] = await Promise.all([haiku(item.q), upstage(solar.id, item.q)]);
  rows.push({ ...item, haiku: h, solar: s });
  console.log(`${item.id} haiku ${h.ok ? `${h.ms}ms ${h.inTok}/${h.outTok}` : h.error} | solar ${s.ok ? `${s.ms}ms ${s.inTok}/${s.outTok}` : s.error}`);
}

function sum(key) {
  const ok = rows.map((r) => r[key]).filter((a) => a.ok);
  const tot = (f) => ok.reduce((n, a) => n + f(a), 0);
  const ms = ok.map((a) => a.ms).sort((a, b) => a - b);
  const out = {
    answered: ok.length, failed: rows.length - ok.length,
    inTok: tot((a) => a.inTok), outTok: tot((a) => a.outTok),
    msAvg: Math.round(tot((a) => a.ms) / (ok.length || 1)), msMedian: ms[Math.floor(ms.length / 2)] || 0,
    chars: Math.round(tot((a) => a.text.length) / (ok.length || 1)),
  };
  const per = (p) => (cost(p, { inTok: out.inTok, outTok: out.outTok }) / (ok.length || 1)) * KRW;
  if (key === "haiku") out.krwPerQ = +per(PRICE.haiku).toFixed(3);
  else { out.krwPerQ = +per(PRICE.solar).toFixed(3); out.krwPerQSale = +per(PRICE.solarSale).toFixed(3); }
  return out;
}

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const result = { at: new Date().toISOString(), solarModel: solar, krwPerUsd: KRW, price: PRICE, summary: { haiku: sum("haiku"), solar: sum("solar") }, rows };
const dir = join(here, "results");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, `${stamp}.json`), JSON.stringify(result, null, 2));

// 사람이 읽기 쉬운 판
let md = `# 질문 챗봇 모델 비교 ${result.at}\n\nSolar 모델: ${solar.id} (응답 ${solar.served})\n\n`;
md += "```\n" + JSON.stringify(result.summary, null, 2) + "\n```\n";
for (const r of rows) {
  md += `\n## ${r.id} [${r.kind}] ${r.q}\n`;
  for (const k of ["haiku", "solar"]) {
    const a = r[k];
    md += `\n### ${k} ${a.ok ? `${a.ms}ms 입력 ${a.inTok} 출력 ${a.outTok} ${a.stop}` : "실패"}\n\n${a.ok ? a.text : a.error}\n`;
  }
}
writeFileSync(join(dir, `${stamp}.md`), md);
writeFileSync(join(dir, "latest.txt"), `${stamp}\n`);
console.log(JSON.stringify(result.summary, null, 2));
