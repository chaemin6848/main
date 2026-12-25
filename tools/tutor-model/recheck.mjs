// gpt-oss 가 쓰고 스스로 검사해 통과시킨 답을 다른 회사의 공개 모델 Qwen3.8 27B(Apache 2.0)로 다시 검사한다. 답은 고치지 않고, 의심되는 것만 고른다.
// 먼저 검사기부터 시험한다. 틀린 답을 못 잡으면 거기서 멈춘다.
//   이미 아는 틀린 답 KNOWN · 프로그램이 일부러 망가뜨린 답(읽기, 높임 방향, 뜻 뒤집기) · 맞는 답(문법 단원 예문)
//   IN="1.jsonl 2.jsonl" node tools/tutor-model/recheck.mjs                    시험 문제만 만들어 보고 멈춤(돈이 안 듦)
//   RUNPOD_API_KEY=… IN=… OUT=rechecked.jsonl node tools/tutor-model/recheck.mjs    (--clean 은 남은 서버 지우기)
// 저장소가 공개라 질문·답·지적한 글은 기록에 찍지 않는다. 번호와 개수만 찍는다. .github/workflows/tutor-recheck.yml 이 부른다.
import { readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";
import { dict } from "../ask-eval/variants.mjs";
import { CHECK, CHECK2 } from "./checks.mjs";
import { serverless } from "./runpod.mjs";

const KEY = (process.env.RUNPOD_API_KEY || "").trim(), MAX = Number(process.env.MAX_MINUTES || 60) * 60000, PAR = 48;
const PRICE = 2.99;   // A100 80GB 한 시간(달러). runpod.io/serverless/gpu-pricing 2026-12-25
const SPEC = {
  name: "tutor-recheck",
  image: "runpod/worker-v1-vllm:v2.33.1",
  type: "QUEUE",
  gpu: { pools: ["AMPERE_80"], count: 1, minCudaVersion: "12.8" },
  workers: { min: 0, max: 1, idleTimeout: 60, initTimeout: 1500 },
  scaling: { type: "QUEUE_DELAY", queueDelay: 1 },
  flashboot: "FLASHBOOT",
  timeout: 600000,
  disk: 120,
  env: { MODEL_NAME: "Qwen/Qwen3.8-27B", MAX_MODEL_LEN: "16384", MAX_CONCURRENCY: String(PAR), LIMIT_MM_PER_PROMPT: '{"image":0,"audio":0,"video":0}' },
};
const pod = serverless(SPEC, KEY, MAX);
if (process.argv.includes("--clean")) process.exit((await pod.clean()) ? 0 : 1);

// 검사할 것. SKIP: 앞의 자료와 겹치거나 답에 일본어가 거의 없어 이미 뺀 것
const SKIP = ["m2507", "m2535", "m2536", "m2550"], KNOWN = ["m2201", "m2661", "m2285"];
const rows = process.env.IN.split(" ").flatMap((f) => readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))).filter((r) => r.status === "ok" && !SKIP.includes(r.id));

// ── 검사기 시험 ────────────────────────────────────────
let s = 20261225;
const rand = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const shuffle = (list) => { const a = [...list], out = []; while (a.length) out.push(a.splice(Math.floor(rand() * a.length), 1)[0]); return out; };
const words = [...dict.words].map(([w, hits]) => [w, hits.map((h) => h.reading)]).filter(([w, r]) => r.length === 1 && /^[ぁ-ん]+$/.test(r[0]) && /^[一-龯]+$/.test(w)).map(([w, r]) => [w, r[0]]);
const reading = new Map(words);
const SWAP = [["申します", "おっしゃいます"], ["伺います", "いらっしゃいます"], ["参ります", "いらっしゃいます"], ["いたします", "なさいます"], ["いただけます", "いただきます"], ["召し上が", "いただ"]];
const BREAK = {
  // 한 단어의 읽기를 같은 한자로 시작하는 다른 단어의 읽기로
  읽기(r) {
    for (const m of shuffle([...r.a.matchAll(/([一-龯]{2,})[(（]([ぁ-ん]+)[)）]/g)])) {
      if (reading.get(m[1]) !== m[2]) continue;
      const other = shuffle(words.filter(([w, y]) => w.length === m[1].length && w[0] === m[1][0] && w !== m[1] && y !== m[2]))[0];
      if (other) return r.a.replaceAll(m[0], m[0].replace(m[2], other[1]));
    }
    return "";
  },
  // 나를 낮추는 말과 상대를 높이는 말을 뒤바꿈
  높임(r) {
    const pair = r.kind === "경어" && SWAP.find(([a]) => r.a.includes(a));
    return pair ? r.a.replaceAll(pair[0], pair[1]) : "";
  },
  // 일본어만 "~해요"를 "~하지 않아요"로. 한국어 뜻은 그대로라 서로 어긋난다
  뜻(r) {
    const a = r.kind === "작문" ? r.a.replace(/(ました|ます)(?=[*。\n(（]|$)/gm, "ません") : r.a;
    return a === r.a ? "" : a;
  },
};
const quiz = [];
for (const [name, broken] of Object.entries(BREAK)) {
  let n = 0;
  for (const r of shuffle(rows.filter((x) => !KNOWN.includes(x.id)))) {
    const a = n < 8 ? broken(r) : "";
    if (a) quiz.push({ id: `${name}${++n}`, set: name, kind: r.kind, q: r.q, a });
  }
}
const w = {};
vm.runInNewContext(readFileSync(new URL("../../public/japanese/grammar.js", import.meta.url), "utf8"), { window: w });
shuffle(w.NDGrammar.words()).slice(0, 20).forEach((g, i) => quiz.push({ id: `맞음${i + 1}`, set: "맞는 답", kind: "작문", q: `"${g.exampleKorean}" 일본어로 어떻게 말해요?`, a: `**${g.example}**라고 해요.\n${g.word}는 "${g.korean}"라는 뜻이에요.` }));
for (const id of KNOWN) for (let t = 1; t <= 3; t++) {
  const r = rows.find((x) => x.id === id);
  if (r) quiz.push({ id: `${id}-${t}`, set: id, kind: r.kind, q: r.q, a: r.a });
}
const sets = [...new Set(quiz.map((x) => x.set))], size = (n) => quiz.filter((x) => x.set === n).length;
console.log(`다시 검사할 것 ${rows.length}개 · 검사기 시험 ${quiz.length}개 (${sets.map((n) => `${n} ${size(n)}`).join(", ")})`);
if (process.env.SHOW) writeFileSync(process.env.SHOW, quiz.map((x) => JSON.stringify(x) + "\n").join(""));
if (!KEY) { console.log("RUNPOD_API_KEY 가 없어 여기서 멈춤"); process.exit(0); }

// ── 검사 ──────────────────────────────────────────────
async function verdict(system, r) {   // 의심하면 까닭, 아니면 ""
  let effort = "medium", last = "";
  for (let t = 0; t < 3; t++) {
    try {
      const text = await pod.ask({ messages: [{ role: "system", content: system }, { role: "user", content: `[질문]\n${r.q}\n\n[답]\n${r.a}` }], max_tokens: 10000, temperature: 0.6, top_p: 0.95, top_k: 20, chat_template_kwargs: { enable_thinking: true, reasoning_effort: effort } });
      const j = JSON.parse(/\{[\s\S]*\}/.exec(text.split("</think>").pop())[0]);
      if (typeof j.ok === "boolean") return j.ok ? "" : String(j.why || "틀린 곳이 있음").slice(0, 400);
    } catch (e) {
      last = e.message;
      if (/시간 한도/.test(last)) break;
      if (/잘림/.test(last)) effort = "low";
    }
  }
  throw new Error(last || "검사 답을 읽지 못함");
}
const out = [], minutes = () => (Date.now() - pod.start) / 60000;
async function run(list) {
  const q = [...list];
  await Promise.all(Array.from({ length: PAR / 2 }, async () => {
    for (let r; (r = q.shift());) {
      try {
        const [a, b] = await Promise.all([verdict(CHECK, r), verdict(CHECK2[r.kind], r)]);
        out.push({ id: r.id, set: r.set, mark: (a ? "가" : "") + (b ? "나" : ""), why: [a, b] });
      } catch (e) { out.push({ id: r.id, set: r.set, mark: "?", why: [e.message.slice(0, 80)] }); }
      if (out.length % 50 === 0) console.log(`${out.length}개 · ${minutes().toFixed(1)}분`);
    }
  }));
}
let failed = false;
try {
  await pod.open();
  await pod.ask({ messages: [{ role: "user", content: "hi" }], max_tokens: 5000, chat_template_kwargs: { enable_thinking: false } }, 25 * 60000);
  console.log("켜지는 데", Math.round(minutes() * 60), "초");
  await run(quiz);
  const hit = (n) => out.filter((x) => x.set === n && /[가나]/.test(x.mark)).length;
  console.log(`검사기 시험(의심한 것/전체): ${sets.map((n) => `${n} ${hit(n)}/${size(n)}`).join(", ")}`);
  const broken = Object.keys(BREAK), sum = (f) => broken.reduce((n, b) => n + f(b), 0);
  if (sum(hit) < sum(size) * 0.6) { failed = true; console.log("일부러 틀린 답을 60%도 못 잡아 여기서 멈춤"); }
  else await run(rows);
} catch (e) { failed = true; console.log("멈춤:", e.message); }
finally {
  writeFileSync(process.env.OUT || "/tmp/rechecked.jsonl", out.map((r) => JSON.stringify(r) + "\n").join(""));
  const min = minutes(), real = out.filter((x) => /^m\d{4}$/.test(x.id)).sort((a, b) => a.id.localeCompare(b.id));
  if (!(await pod.clean())) failed = true;
  // 번호만 찍는다. 가 = 일반 검사가 의심, 나 = 경어·작문 검사가 의심
  for (const m of ["", "가", "나", "가나", "?"]) {
    const l = real.filter((x) => x.mark === m);
    console.log(`결과 [${m || "통과"}] ${l.length}: ${l.map((x) => x.id).join(" ")}`);
  }
  console.log(`서버 켜진 시간 약 ${min.toFixed(1)}분(어림 $${(min / 60 * PRICE).toFixed(2)}), 토큰 입력 ${pod.use.in} 출력 ${pod.use.out}`);
}
process.exit(failed ? 1 : 0);
