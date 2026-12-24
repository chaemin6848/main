// 질문 AI 시험: questions.json 의 질문을 variants.mjs 의 방식마다 물어보고 채점해 results/ 에 남긴다.
// 실행: ANTHROPIC_API_KEY=… node tools/ask-eval/eval.mjs "variants=base,now sets=dev,test reps=2"
//   GitHub 에서는 run.txt 첫 줄이 그 인자다(.github/workflows/ask-eval.yml). 질문 하나에 Haiku 약 ₩0.7, Sonnet 약 ₩8.6
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { VARIANTS, dict, tidy, bad } from "./variants.mjs";
import { grade } from "./grade.mjs";

// 공개 모델: OPEN_URL 에 llama-server 같은 OpenAI 방식 서버 주소를 주면 거기에 묻는다. OPEN_NAME 은 결과에 적을 이름
const arg = Object.fromEntries((process.argv[2] || "").trim().split(/\s+/).filter(Boolean).map((s) => s.split("=")));
// host=deepinfra: 서비스와 같은 DeepInfra 의 Gemma 에게 묻는다 (키 DEEPINFRA_API_KEY)
const DEEP = arg.host === "deepinfra";
const OPEN = DEEP ? "https://api.deepinfra.com/v1/openai" : process.env.OPEN_URL, NAME = DEEP ? "gemma-deepinfra" : process.env.OPEN_NAME || "open";
if (OPEN) VARIANTS[NAME] = { open: true, system: VARIANTS.now.system, price: DEEP ? { in: 0.07, out: 0.34 } : { in: 0, out: 0 } };
if (DEEP && !process.env.DEEPINFRA_API_KEY) { console.log("DEEPINFRA_API_KEY 가 없음"); process.exit(1); }

const names = OPEN ? [NAME] : (arg.variants || "now").split(","), sets = (arg.sets || "dev").split(","), reps = Number(arg.reps || 1);
const items = JSON.parse(readFileSync(new URL("./questions.json", import.meta.url), "utf8")).filter((q) => sets.includes(q.set));
const KEY = ((process.env.ANTHROPIC_API_KEY || "").match(/sk-ant-[A-Za-z0-9_-]{20,}/) || [])[0];
if (!KEY && !OPEN) { console.log("ANTHROPIC_API_KEY 가 없음"); process.exit(1); }
const MODEL = "claude-haiku-5-5", PRICE = { in: 0.10, out: 0.50 }, KRW = 1450;

// 서버(claude())와 같이: 비었거나 혼잣말이 섞이면 한 번 더 묻고, 답을 다듬는다. base 는 예전 서버처럼 그대로
async function answer(v, item) {
  const a = await askOnce(v, item);
  if (a.error || v.raw) return a;
  if (bad(a.text)) {
    const b = await askOnce(v, item);
    if (b.error) return b;
    return { ...b, text: tidy(b.text), ms: a.ms + b.ms, inTok: a.inTok + b.inTok, outTok: a.outTok + b.outTok, again: true };
  }
  return { ...a, text: tidy(a.text) };
}
async function askOnce(v, item) {
  const big = /(opus|sonnet)-5-[56]/.test(v.model || MODEL);   // 서버처럼 거절되면 다른 모델로 한 번 더
  const messages = [...(item.history || []).flatMap(([q, a]) => [{ role: "user", content: q }, { role: "assistant", content: a }]), { role: "user", content: item.q }];
  if (v.open) return askOpen(v, item, messages);
  for (let i = 0; ; i++) {
    const t = Date.now();
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "x-api-key": KEY, "anthropic-version": "2026-10-21", "content-type": "application/json", ...(big ? { "anthropic-beta": "server-side-fallback-2026-07-01" } : {}) },
      body: JSON.stringify({ model: v.model || MODEL, max_tokens: v.max || 6000, system: v.system(messages, item.level), messages, output_config: { effort: v.effort }, ...(big ? { fallbacks: "default" } : {}) }),
    });
    const b = await r.json().catch(() => ({}));
    if (r.ok) return { ms: Date.now() - t, model: b.model, stop: b.stop_reason, text: b.content.filter((x) => x.type === "text").map((x) => x.text).join("").trim(), inTok: b.usage.input_tokens, outTok: b.usage.output_tokens };
    if (i === 3 || ![429, 500, 502, 503, 529].includes(r.status)) return { error: `${r.status} ${JSON.stringify(b).slice(0, 200)}` };
    await new Promise((s) => setTimeout(s, 2000 * 2 ** i + Math.random() * 1000));
  }
}

async function askOpen(v, item, messages) {
  const t = Date.now();
  try {
    const ask = [{ role: "system", content: v.system(messages, item.level) }, ...messages];
    const r = await fetch(DEEP ? `${OPEN}/chat/completions` : `${OPEN}/v1/chat/completions`, {
      method: "POST", headers: { "content-type": "application/json", ...(DEEP ? { Authorization: `Bearer ${process.env.DEEPINFRA_API_KEY.trim()}` } : {}) }, signal: AbortSignal.timeout(DEEP ? 25000 : 290000),
      // DeepInfra 에는 서버(gemmaDeepinfra)와 똑같이 보낸다
      body: JSON.stringify(DEEP ? { model: "google/gemma-4-26B-A4B-it", max_tokens: 900, reasoning_effort: "none", messages: ask } : { messages: ask, max_tokens: 700, temperature: 0.3, seed: 1, chat_template_kwargs: { enable_thinking: false } }),
    });
    const b = await r.json(), c = b.choices && b.choices[0];
    if (!c) return { error: `${r.status} ${JSON.stringify(b).slice(0, 200)}` };
    console.log(item.id, Date.now() - t, "ms");
    return { ms: Date.now() - t, stop: c.finish_reason === "stop" ? "end_turn" : c.finish_reason, text: (c.message.content || "").replace(/<think>[\s\S]*?<\/think>/, "").trim(), inTok: b.usage.prompt_tokens, outTok: b.usage.completion_tokens };
  } catch (e) { return { error: String(e).slice(0, 200) }; }
}

const jobs = names.flatMap((name) => items.flatMap((item) => Array.from({ length: reps }, (_, rep) => ({ name, item, rep }))));
const rows = new Array(jobs.length);
let next = 0;
await Promise.all(Array.from({ length: DEEP ? 4 : OPEN ? 1 : 12 }, async () => {
  while (next < jobs.length) {
    const i = next++, { name, item, rep } = jobs[i], v = VARIANTS[name], used = v.pick ? v.pick(item.q) : name, a = await answer(VARIANTS[used], item);
    const g = a.error ? { fails: [`오류 ${a.error}`], chars: 0, badReadings: [] } : grade(item, a.text, dict);
    rows[i] = { variant: name, used, id: item.id, set: item.set, kind: item.kind, q: item.q, rep, ...a, ...g };
  }
}));

const avg = (l, f) => l.reduce((s, x) => s + f(x), 0) / (l.length || 1);
const table = names.flatMap((name) => sets.map((set) => {
  const l = rows.filter((r) => r.variant === name && r.set === set), ok = l.filter((r) => !r.error), ans = ok.filter((r) => !/^\s*\[OFF\]/.test(r.text));
  return { variant: name, set, pass: `${l.filter((r) => !r.fails.length).length}/${l.length}`, chars: Math.round(avg(ans, (r) => r.chars)), ms: Math.round(avg(ok, (r) => r.ms)), krw: +avg(ok, (r) => { const p = VARIANTS[r.used].price || PRICE; return (r.inTok * p.in + r.outTok * p.out) / 1e6 * KRW; }).toFixed(2), badReadings: l.reduce((s, r) => s + r.badReadings.length, 0) };
}));
console.table(table);
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19), dir = new URL("./results/", import.meta.url);
mkdirSync(dir, { recursive: true });
let md = `# 질문 AI 시험 ${stamp} (${OPEN ? NAME : MODEL}, ${reps}번씩)\n\n| 방식 | 문항 | 통과 | 평균 글자 | 평균 ms | 질문당 원 | 단어장과 다른 읽기 |\n|---|---|---|---|---|---|---|\n`;
for (const t of table) md += `| ${t.variant} | ${t.set} | ${t.pass} | ${t.chars} | ${t.ms} | ${t.krw} | ${t.badReadings} |\n`;
for (const item of items) {
  md += `\n## ${item.id} [${item.kind}] ${item.q.replace(/\n/g, " / ")}\n`;
  for (const r of rows.filter((x) => x.id === item.id)) md += `\n**${r.variant}#${r.rep + 1}** ${r.fails.length ? "✗ " + r.fails.join(" · ") : "✓"} (${r.chars}자${r.stop && r.stop !== "end_turn" ? " " + r.stop : ""}${r.again ? " 다시 물음" : ""})${r.badReadings.length ? " 읽기? " + r.badReadings.join(", ") : ""}\n\n${r.text || r.error}\n`;
}
writeFileSync(new URL(`${stamp}${OPEN ? "-" + NAME : ""}.md`, dir), md);
