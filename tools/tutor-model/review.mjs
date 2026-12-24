// 초안 검사·고치기: 공개 모델 gpt-oss-120b(Apache 2.0)가 Gemma 의 답을 검사하고, 틀린 답은 직접 고쳐 쓴 뒤 다시 검사한다.
// 다시 검사를 지난 것만 통과(checked: "자동"). 두 번 고쳐도 의심받으면 버린다. 사람이 하던 확인을 대신한다.
// RunPod 서버리스에 gpt-oss-120b 서버를 잠깐 만들어 쓰고, 끝나면 지운다(켜진 시간만큼 돈이 든다).
//   RUNPOD_API_KEY=… IN=drafts.jsonl OUT=reviewed.jsonl node tools/tutor-model/review.mjs
//   MAX_MINUTES(기본 45): 서버를 만든 뒤 이 시간이 지나면 남은 것을 두고 멈춘다(H100 한 시간 약 $5.9)
// 저장소가 공개라 질문·답은 기록에 찍지 않는다. .github/workflows/tutor-more.yml 이 부른다.
import { readFileSync, writeFileSync } from "node:fs";
import { grade } from "../ask-eval/grade.mjs";
import { VARIANTS, tidy, bad, dict } from "../ask-eval/variants.mjs";

const root = new URL("../../", import.meta.url), read = (p) => readFileSync(new URL(p, root), "utf8");
const CHECK = /const TUTOR_CHECK = `([\s\S]*?)`;/.exec(read("worker/index.js"))[1];   // 관리 페이지 검사와 같은 글
const KEY = (process.env.RUNPOD_API_KEY || "").trim();
const MAX = Number(process.env.MAX_MINUTES || 45) * 60000;
const SPEC = {
  name: "tutor-gptoss",
  image: "runpod/worker-v1-vllm:v2.33.1",
  type: "QUEUE",
  gpu: { pools: ["ADA_80_PRO"], count: 1, minCudaVersion: "12.8" },   // H100 80GB (한 시간 약 $5.9)
  workers: { min: 0, max: 1, idleTimeout: 60, initTimeout: 2400 },
  scaling: { type: "QUEUE_DELAY", queueDelay: 1 },
  flashboot: "FLASHBOOT",
  timeout: 600000,
  disk: 120,
  env: { MODEL_NAME: "openai/gpt-oss-120b", MAX_MODEL_LEN: "8192", MAX_CONCURRENCY: "32" },
};

// 질문이 비슷한지: 두 글자씩 끊은 조각의 겹침 (publish.mjs 와 같음)
const grams = (s) => { const t = s.replace(/[\s\p{P}\p{S}]/gu, ""), g = new Set(); for (let i = 0; i < t.length - 1; i++) g.add(t.slice(i, i + 2)); return g; };
const overlap = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n || 1); };

const rows = readFileSync(process.env.IN, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const exam = JSON.parse(read("tools/ask-eval/questions.json")).filter((q) => !q.history).map((q) => grams(q.q));
const before = JSON.parse(read("public/admin/tutor-drafts.json")).map((r) => grams(r.q));
const why = {}, todo = [], out = [];
const drop = (r, w) => { (why[w] ||= 0); why[w]++; out.push({ ...r, status: "drop", reason: w }); };
const kept = [];
for (const r of rows.sort((a, b) => a.id.localeCompare(b.id))) {
  r.q = r.q.replace(/^선생님[,\s]*/, "").replace(/「」라고/g, "뭐라고").replace(/\s*「」로?(?=\s|$)/g, "").trim();
  const g = grams(r.q), quoted = r.q.match(/「[^」]+」/g) || [];
  if (!/[가-힣]/.test(r.q) || r.q.length > 200 || /\n/.test(r.q)) drop(r, "질문 모양");
  else if (quoted.length > 1 && new Set(quoted).size === 1) drop(r, "같은 말끼리 견줌");
  else if (/^\[OFF\]/.test(r.a)) drop(r, "주제 밖으로 거절함");
  else if (exam.some((e) => overlap(g, e) >= 0.6)) drop(r, "시험 질문과 거의 같음");
  else if (before.some((e) => overlap(g, e) >= 0.8) || kept.some((k) => overlap(g, k) >= 0.8)) drop(r, "앞의 질문과 거의 같음");
  else { kept.push(g); todo.push(r); }
}
console.log(`검사할 것 ${todo.length}/${rows.length}`, why);
if (!KEY) { console.log("RUNPOD_API_KEY 가 없어 여기서 멈춤"); process.exit(0); }

// RunPod 서버리스 (tools/ask-eval/runpod-endpoint.mjs 와 같은 방식)
const head = { Authorization: `Bearer ${KEY}`, "content-type": "application/json" };
async function api(method, body, id = "") {
  const r = await fetch(`https://api.runpod.io/v2/serverless${id}`, { method, headers: head, body: body && JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) throw new Error(`서버리스 ${method} ${r.status} ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : {};
}
const list = await api("GET"), all = Array.isArray(list) ? list : list.data || list.items || list.endpoints || list.serverless;
if (!Array.isArray(all)) throw new Error("서버 목록 모양이 다름");
let id = (all.find((e) => String(e.name).startsWith(SPEC.name)) || {}).id;
if (!id) id = (await api("POST", SPEC).catch((e) => { if (!/ 409 /.test(e.message)) throw e; return api("POST", { ...SPEC, flashboot: "OFF" }); })).id;
const start = Date.now(), BASE = `https://api.runpod.ai/v2/${id}`;
const late = () => Date.now() - start > MAX;

const use = { in: 0, out: 0 };
async function ask(messages, max_tokens, wait) {
  const until = Date.now() + wait;
  let r = await fetch(`${BASE}/run`, { method: "POST", headers: head, body: JSON.stringify({ input: { openai_route: "/v1/chat/completions", openai_input: { model: SPEC.env.MODEL_NAME, messages, max_tokens, reasoning_effort: "medium" } } }) });
  if (!r.ok) throw new Error(`runpod ${r.status}`);
  let b = await r.json();
  while (["IN_QUEUE", "IN_PROGRESS"].includes(b.status) && Date.now() < until) {
    await new Promise((s) => setTimeout(s, 1000));
    r = await fetch(`${BASE}/status/${b.id}`, { headers: head });
    if (!r.ok) throw new Error(`runpod ${r.status}`);
    b = await r.json();
  }
  const o = Array.isArray(b.output) ? b.output[0] : b.output, c = o && o.choices && o.choices[0];
  if (b.status !== "COMPLETED" || !c) {
    if (b.id) await fetch(`${BASE}/cancel/${b.id}`, { method: "POST", headers: head }).catch(() => {});
    throw new Error(`runpod ${b.status}`);
  }
  use.in += (o.usage && o.usage.prompt_tokens) || 0; use.out += (o.usage && o.usage.completion_tokens) || 0;
  return (c.message.content || "").trim();
}
async function check(q, a) {
  for (let t = 0; t < 2; t++) {
    const text = await ask([{ role: "system", content: CHECK }, { role: "user", content: `[질문]\n${q}\n\n[답]\n${a}` }], 3000, 15 * 60000);
    try {
      const j = JSON.parse(/\{[\s\S]*\}/.exec(text)[0]);
      if (typeof j.ok === "boolean") return { ok: j.ok, why: j.ok ? "" : String(j.why || "틀린 곳이 있음").slice(0, 400) };
    } catch { /* JSON 이 아니면 한 번 더 */ }
  }
  throw new Error("검사 답을 읽지 못함");
}
// 고쳐 쓰기: 서비스와 같은 지시문 아래에서, 검사에서 나온 지적을 받아 답 전체를 다시 쓴다
async function fix(r, a, note) {
  const m = [{ role: "user", content: r.q }];
  const text = tidy(await ask([{ role: "system", content: VARIANTS.now.system(m, r.level) }, ...m, { role: "assistant", content: a },
    { role: "user", content: `검수에서 위의 답에 이런 문제가 있다고 했다: ${note}\n지적이 맞으면 틀린 곳을 바로잡은 답 전체를 다시 쓴다. 지적이 틀렸으면 원래 답을 그대로 쓴다. 지시문의 답하는 법(첫 문장에서 바로 답, 200자 안팎, 예문과 한국어 뜻, 한자 읽기)을 지킨다. 답만 쓰고 고쳤다는 말은 하지 않는다.` }], 4000, 15 * 60000));
  const v = grade({ must: [], not: [], off: false }, text, dict), fails = v.fails.filter((f) => f !== "설명이 일본어");
  if (bad(text)) fails.push("한국어 설명이 모자람");
  return { text, fails };
}

// 서버를 깨운다(처음에는 모델을 받느라 몇 분 걸린다)
try { await ask([{ role: "user", content: "hi" }], 16, 40 * 60000); console.log("켜지는 데", Math.round((Date.now() - start) / 1000), "초"); }
catch (e) { console.log("서버가 켜지지 않음", e.message); await api("DELETE", undefined, `/${id}`).catch(() => {}); process.exit(1); }

let done = 0, stopped = 0;
const work = async () => {
  for (let r; (r = todo.shift());) {
    if (late()) { stopped++; out.push({ ...r, status: "wait", reason: "시간 한도" }); continue; }
    try {
      const notes = (r.notes || []).filter((n) => !n.startsWith("읽기 확인"));
      let a = r.a, c = notes.length ? { ok: false, why: notes.join(" ") } : await check(r.q, r.a);
      const whys = c.ok ? [] : [c.why];
      for (let t = 0; !c.ok && t < 2; t++) {
        const f = await fix(r, a, c.why);
        if (f.fails.length || f.text.length > 1500 || /^\[OFF\]/.test(f.text)) { c = { ok: false, why: `${c.why} (고친 답의 모양: ${f.fails.join(", ") || "길이"})` }; continue; }
        a = f.text; c = await check(r.q, a); if (!c.ok) whys.push(c.why);
      }
      const fixed = a !== r.a, { notes: _n, seed: _s, ...base } = r;
      out.push({ ...base, a, a0: r.a, source: fixed ? "gpt-oss" : "gemma", by: fixed ? "gpt-oss-120b" : r.by, fixed, why: whys, status: c.ok ? "ok" : "drop", checked: c.ok ? "자동" : "", reason: c.ok ? "" : "고쳐도 의심받음" });
    } catch (e) { out.push({ ...r, status: "wait", reason: e.message.slice(0, 80) }); }
    if (++done % 25 === 0) console.log(`${done}개 · ${Math.round((Date.now() - start) / 60000)}분`);
  }
};
await Promise.all(Array.from({ length: 16 }, work));
await api("DELETE", undefined, `/${id}`).catch((e) => console.log("서버를 지우지 못함. RunPod 콘솔에서 tutor-gptoss 를 지워 주세요", e.message));
writeFileSync(process.env.OUT, out.map((r) => JSON.stringify(r) + "\n").join(""));
const n = (f) => out.filter(f).length, min = Math.round((Date.now() - start) / 60000);
console.log(`통과 ${n((r) => r.status === "ok")} (그대로 ${n((r) => r.status === "ok" && !r.fixed)}, gpt-oss 가 고침 ${n((r) => r.status === "ok" && r.fixed)}) · 버림 ${n((r) => r.status === "drop")} · 못 함 ${n((r) => r.status === "wait")}${stopped ? ` (시간 한도로 ${stopped})` : ""}`);
console.log(`서버 켜진 시간 약 ${min}분, 토큰 입력 ${use.in} 출력 ${use.out}`);
