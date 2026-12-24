// 질문 AI 시험: questions.json 의 질문을 variants.mjs 의 방식마다 물어보고 채점해 results/ 에 남긴다.
// 실행: ANTHROPIC_API_KEY=… node tools/ask-eval/eval.mjs "variants=base,now sets=dev,test reps=2"
//   GitHub 에서는 run.txt 첫 줄이 그 인자다(.github/workflows/ask-eval.yml). 질문 하나에 Haiku 약 ₩0.7, Sonnet 약 ₩8.6
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { VARIANTS, dict, tidy, bad } from "./variants.mjs";
import { grade } from "./grade.mjs";
import { runpodEndpoint, loraSpec, SPEC } from "./runpod-endpoint.mjs";

// 공개 모델: OPEN_URL 에 llama-server 같은 OpenAI 방식 서버 주소를 주면 거기에 묻는다. OPEN_NAME 은 결과에 적을 이름
const arg = Object.fromEntries((process.argv[2] || "").trim().split(/\s+/).filter(Boolean).map((s) => s.split("=")));
// host=runpod: 서비스와 같은 RunPod 서버리스의 Gemma 에게 묻는다 (키 RUNPOD_API_KEY. RUNPOD_ENDPOINT_ID 가 없으면 만들어 쓴다)
// lora=1: 추가 학습한 파일을 붙인 서버에 원래 모델과 학습본을 같은 조건으로 묻는다 (키 HF_TOKEN). only=lora3 을 더하면 원래 모델과 그 학습본만
const POD = arg.host === "runpod";
let hide = [process.env.HF_TOKEN, process.env.RUNPOD_API_KEY];   // 결과와 기록은 공개된다. 키와 비공개 저장소 이름은 가린다
const safe = (s) => hide.map((x) => (x || "").trim()).filter(Boolean).reduce((t, x) => t.replaceAll(x, "***"), String(s));
const stopPod = (e) => { e = new Error(safe(e.message)); console.log("RunPod:", e.message); mkdirSync(new URL("./results/", import.meta.url), { recursive: true }); writeFileSync(new URL("./results/runpod-error.md", import.meta.url), `${new Date().toISOString()} ${e.message}\n`); process.exit(0); };
if (POD && !process.env.RUNPOD_API_KEY) stopPod(new Error("저장소 비밀 값 RUNPOD_API_KEY 가 없음"));
if (POD && arg.lora && !process.env.HF_TOKEN) stopPod(new Error("저장소 비밀 값 HF_TOKEN 이 없음"));
const LORA = POD && arg.lora ? await loraSpec().catch(stopPod) : null;
if (LORA) hide = [...LORA.secret.sort((a, b) => b.length - a.length), ...hide];
const OPEN = POD ? `https://api.runpod.ai/v2/${await runpodEndpoint(LORA ? LORA.spec : SPEC).catch(stopPod)}` : process.env.OPEN_URL, NAME = POD ? "gemma-runpod" : process.env.OPEN_NAME || "open";
// RunPod 은 켜진 시간만큼 낸다. 질문당 원은 0 으로 두고 콘솔의 사용액을 본다
if (OPEN) VARIANTS[NAME] = { open: true, system: VARIANTS.now.system, price: { in: 0, out: 0 } };
for (const name of LORA ? LORA.names : []) VARIANTS[name] = { ...VARIANTS[NAME], lora: name };
async function runpod(body, wait) {
  const head = { Authorization: `Bearer ${process.env.RUNPOD_API_KEY.trim()}`, "content-type": "application/json" };
  const until = Date.now() + wait;
  let r = await fetch(`${OPEN}/run`, { method: "POST", headers: head, body: JSON.stringify({ input: { openai_route: "/v1/chat/completions", openai_input: body } }) });
  if (!r.ok) throw new Error(`runpod ${r.status} ${(await r.text()).slice(0, 200)}`);
  let b = await r.json();
  while (["IN_QUEUE", "IN_PROGRESS"].includes(b.status) && Date.now() < until) {
    await new Promise((s) => setTimeout(s, 500));
    r = await fetch(`${OPEN}/status/${b.id}`, { headers: head });
    if (!r.ok) throw new Error(`runpod ${r.status}`);
    b = await r.json();
  }
  const out = Array.isArray(b.output) ? b.output[0] : b.output;
  if (b.status !== "COMPLETED" || !out || !out.choices) {
    if (b.id) await fetch(`${OPEN}/cancel/${b.id}`, { method: "POST", headers: head }).catch(() => {});
    throw new Error(`runpod ${b.status} ${JSON.stringify((out && out.error) || b.error || "").slice(0, 400)}`);
  }
  return out;
}
if (POD) {   // 먼저 깨운다. 처음에는 모델을 내려받느라 오래 걸린다. 안 켜지면 문제를 묻지 않는다
  const t = Date.now();
  try { await runpod({ messages: [{ role: "user", content: "안녕" }], max_tokens: 5, chat_template_kwargs: { enable_thinking: false } }, 20 * 60000); console.log("켜지는 데", Math.round((Date.now() - t) / 1000), "초"); }
  catch (e) { stopPod(new Error(`서버가 안 켜짐: ${e.message}`)); }
}

const names = OPEN ? [NAME, ...(LORA ? LORA.names.filter((n) => !arg.only || arg.only.split(",").includes(n)) : [])] : (arg.variants || "now").split(","), sets = (arg.sets || "dev").split(","), reps = Number(arg.reps || 1);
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
    const body = { ...(v.lora ? { model: v.lora } : LORA ? { model: SPEC.env.MODEL_NAME } : {}), messages: ask, max_tokens: POD ? 900 : 700, chat_template_kwargs: { enable_thinking: false }, ...(POD ? {} : { temperature: 0.3, seed: 1 }) };   // RunPod 에는 서버(gemmaRunpod)와 똑같이 보낸다
    const r = POD ? null : await fetch(`${OPEN}/v1/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(290000), body: JSON.stringify(body) });
    const b = POD ? await runpod(body, 60000) : await r.json(), c = b.choices && b.choices[0];
    if (!c) return { error: `${r ? r.status : ""} ${JSON.stringify(b).slice(0, 200)}` };
    console.log(item.id, Date.now() - t, "ms");
    return { ms: Date.now() - t, stop: c.finish_reason === "stop" ? "end_turn" : c.finish_reason, text: (c.message.content || "").replace(/<think>[\s\S]*?<\/think>/, "").trim(), inTok: b.usage.prompt_tokens, outTok: b.usage.completion_tokens };
  } catch (e) { return { error: safe(e).slice(0, 200) }; }
}

const jobs = names.flatMap((name) => items.flatMap((item) => Array.from({ length: reps }, (_, rep) => ({ name, item, rep }))));
const rows = new Array(jobs.length);
let next = 0;
await Promise.all(Array.from({ length: POD ? 4 : OPEN ? 1 : 12 }, async () => {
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
