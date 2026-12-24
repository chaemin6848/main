// 학습 자료 3차: 약한 종류인 경어·작문만. 질문과 답을 공개 모델 gpt-oss-120b(Apache 2.0)가 처음부터 쓴다(Gemma 초안을 쓰지 않는다).
//   질문 쓰기 → 거르기(시험·앞의 질문과 겹침) → 서비스와 같은 지시문으로 답 쓰기 → 모양 검사 → 서로 다른 두 검사 → 의심받으면 고쳐 쓰고 다시 두 검사
// 쓰는 모델과 검사하는 모델이 같으므로 검사는 두 번 다 지나야 통과(checked: "자동")한다. 사람이 읽는 것을 대신하지는 못한다.
//   node tools/tutor-model/write.mjs                          씨앗만 세고 멈춤(돈이 안 듦)
//   RUNPOD_API_KEY=… OUT=written.jsonl node tools/tutor-model/write.mjs
//   RUNPOD_API_KEY=… node tools/tutor-model/write.mjs --clean  서버가 남아 있으면 지우고, 없는지 확인
//   MAX_MINUTES(기본 45): 서버를 만든 때부터 이 시간이 지나면 하던 것도 멈춘다(H100 한 시간 약 $5.9)
// 저장소가 공개라 질문·답은 기록에 찍지 않는다. .github/workflows/tutor-write.yml 이 부른다.
import { readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";
import { grade } from "../ask-eval/grade.mjs";
import { VARIANTS, tidy, bad, dict } from "../ask-eval/variants.mjs";

const root = new URL("../../", import.meta.url), read = (p) => readFileSync(new URL(p, root), "utf8");
const KEY = (process.env.RUNPOD_API_KEY || "").trim();
const REST = process.env.RUNPOD_REST || "https://api.runpod.io/v2/serverless", RUN = process.env.RUNPOD_RUN || "https://api.runpod.ai/v2";   // 시험할 때만 바꾼다
const MAX = Number(process.env.MAX_MINUTES || 45) * 60000, PAR = Number(process.env.PAR || 32);
const SPEC = {
  name: "tutor-writer",
  image: "runpod/worker-v1-vllm:v2.33.1",
  type: "QUEUE",
  gpu: { pools: ["ADA_80_PRO"], count: 1, minCudaVersion: "12.8" },   // H100 80GB
  workers: { min: 0, max: 1, idleTimeout: 60, initTimeout: 2400 },
  scaling: { type: "QUEUE_DELAY", queueDelay: 1 },
  flashboot: "FLASHBOOT",
  timeout: 600000,
  disk: 120,
  env: { MODEL_NAME: "openai/gpt-oss-120b", MAX_MODEL_LEN: "12288", MAX_CONCURRENCY: String(PAR) },
};
const sleep = (ms) => new Promise((s) => setTimeout(s, ms));

// ── 씨앗 ──────────────────────────────────────────────
let s = 20261225;
const rand = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (list, n) => { const a = [...list], out = []; while (a.length && out.length < n) out.push(a.splice(Math.floor(rand() * a.length), 1)[0]); return out; };

const EXAM = JSON.parse(read("tools/ask-eval/questions.json"));
// 시험의 경어·작문 문제가 정답으로 보는 말. 질문이나 답에 나오면 버린다
const TESTED = EXAM.filter((q) => ["경어", "작문"].includes(q.kind)).flatMap((q) => q.must).filter((m) => !/윗사람/.test(m)).map((m) => new RegExp(m));
// 시험의 경어·작문 질문이 「」 안에 보여 준 말
const QUOTED = EXAM.filter((q) => ["경어", "작문"].includes(q.kind)).flatMap((q) => [...q.q.matchAll(/「([^」]+)」/g)].map((m) => m[1]));
const examText = EXAM.map((q) => q.q).join("\n");
const bare = (x) => x.replace(/[〜～]|[(（].*?[)）]/g, "").replace(/ます$|です$|ません$/, "");
const fresh = (x) => { const b = bare(x); return !(b.length > 1 && examText.includes(b)) && !TESTED.some((t) => t.test(x)); };

const w = {};
vm.runInNewContext(read("public/japanese/grammar.js"), { window: w });
vm.runInNewContext(read("public/japanese/vocab-core.js"), { window: w });
const LEVELS = ["N5", "N4", "N3", "N2", "N1"], GRAMMAR = {}, VOCAB = {};
for (const lv of LEVELS) GRAMMAR[lv] = [], VOCAB[lv] = [];
for (const g of w.NDGrammar.words()) if (fresh(g.word)) GRAMMAR[`N${g.level.slice(1)}`].push(g.word.replace(/～/g, "〜"));
for (const v of w.JLPT_VOCABULARY) {
  const word = String(v.word).split(";")[0].trim();
  if (VOCAB[v.level] && word && !/[～〜(（]/.test(word) && fresh(word)) VOCAB[v.level].push(word);
}

// 경어: 어떤 자리에서(SCENE) 무엇이 헷갈리나(POINT). 구체적인 말은 모델이 고른다
const EASY = ["식당이나 카페에서 점원이 손님에게 하는 말", "호텔 프런트에서 오가는 말", "역이나 공항의 안내 방송", "학교 선생님에게 부탁하거나 여쭙는 말", "처음 만난 어른에게 하는 자기소개",
  "옷가게나 편의점 계산대에서 듣는 말", "병원 접수처에서 듣는 말", "이웃 어른의 집에 초대받았을 때", "아르바이트 면접", "택배를 받거나 음식을 주문하는 전화"];
const WORK = ["거래처를 찾아갔을 때", "회사 전화로 용건을 전할 때", "거래처에 자료를 보내는 메일", "회의 날짜를 맞추는 메일", "상사에게 일의 진행을 보고할 때", "상사나 선배에게 모르는 것을 물을 때",
  "손님을 회의실로 안내할 때", "거래처 사람 앞에서 우리 회사 사람의 행동을 말할 때", "거래처 사람의 가족이나 회사를 말할 때", "발표나 회의에서 설명할 때", "취업 면접", "대학 교수님에게 보내는 메일", "손님의 문의에 답할 때",
  "주문이나 예약을 받을 때", "부탁을 거절하거나 제안을 사양할 때", "도움을 받은 사람에게 감사를 전할 때", "거래처와 식사하는 자리", "선물이나 명함을 주고받을 때", "가게나 회사의 안내문", "새 부서나 새 회사에서 하는 인사", "행사에서 손님을 맞을 때", "상사와 함께 거래처를 만날 때"];
const POINT = ["상대를 높이는 존경어와 나를 낮추는 겸양어 가운데 어느 쪽을 써야 하는지", "우리 쪽 사람과 바깥 사람 가운데 누구를 높이고 누구를 낮추는지", "경어로 바꾸면 아예 다른 단어가 되는 동사", "お나 ご를 붙여 만드는 경어의 모양",
  "경어를 겹쳐 써서 지나치게 높인 말이 맞는지", "사물이나 내 쪽의 일을 잘못 높인 말이 맞는지", "그냥 정중한 말과 존경어·겸양어의 차이", "부탁하거나 허락을 구하는 말들의 정중함 차이", "허락받아 한다는 뜻의 겸양 표현을 써도 되는 자리인지", "한국어 높임말을 그대로 옮기면 어색해지는 점"];
const SHAPE = ["그 자리에서 쓸 일본어 문장이나 표현 하나를 「」 안에 보여 주고 써도 되는지 묻는다. 맞는 말일 수도, 틀린 말일 수도 있다. 틀렸다면 틀렸다는 사실을 말하지 않는다", "한국어로 하고 싶은 말을 큰따옴표 안에 넣고 경어로 어떻게 말하는지 묻는다. 일본어는 쓰지 않는다", "일본어 표현 두 개를 각각 「」 안에 넣고 그 자리에서 무엇이 다른지 묻는다"];
const VOICE = ["친구에게 말하는 반말", "처음 만난 사람에게 쓰는 정중한 말", "가게나 식당에서 하는 정중한 말", "메신저로 친한 사람에게 보내는 말", "선생님이나 선배에게 하는 정중한 말", "일기나 짧은 글에 쓰는 문체"];

const seeds = [];   // [종류, 급수, 씨앗, 질문을 어떻게 만들지]
// ROUND=2: 1차에서 모자란 만큼만, 1차와 겹치지 않는 씨앗으로 더 쓴다. id 는 m2501 부터
const ROUND = Number(process.env.ROUND || 1), used = new Set(), left = (list, key = String) => list.filter((x) => !used.has(key(x)));
let turn = 0;
function plan(honor, half1, half2) {
seeds.length = 0;
for (const [lv, n] of honor) {
  const scenes = lv === "N5" || lv === "N4" ? EASY : lv === "N3" ? [...WORK, ...EASY.slice(3, 9)] : WORK;
  const pairs = pick(left(scenes.flatMap((a) => POINT.map((b) => [a, b])), (x) => lv + x.join("/")), n);
  for (const x of pairs) used.add(lv + x.join("/"));
  for (const [scene, point] of pairs) seeds.push(["경어", lv, `${scene} / ${point}`, `자리: ${scene}. 헷갈리는 점: ${point}. ${lv} 수준에서 배울 만한 일본어 경어에 관한 질문. ${SHAPE[turn++ % 3]}`]);
}
for (const lv of LEVELS) {
  const from = [...pick(left(GRAMMAR[lv]), half1).map((g) => [g, `일본어로 옮기면 문법 「${g}」이 필요한`]), ...pick(left(VOCAB[lv]), half2).map((v) => [v, `일본어로 옮기면 「${v}」를 쓸 만한`])];
  for (const [x] of from) used.add(x);
  from.forEach(([seed, what], i) => seeds.push(["작문", lv, seed, `${what} 자연스러운 일상의 한국어 문장 하나를 큰따옴표 안에 넣고, 일본어(${VOICE[i % VOICE.length]})로 어떻게 말하는지 묻는 질문. 한국어를 낱말대로 옮기면 어색해지기 쉬운 문장이 좋다. 한국어 문장의 말투(반말·존댓말)도 거기에 맞춘다. 일본어, 문법 이름, 힌트는 쓰지 않는다`]));
}
}
plan([["N5", 12], ["N4", 38], ["N3", 53], ["N2", 53], ["N1", 54]], 19, 18);
if (ROUND === 2) plan([["N5", 7], ["N4", 22], ["N3", 30], ["N2", 30], ["N1", 31]], 6, 6);
const FIRST = ROUND === 2 ? 2501 : 2001;
const tally = (list, f) => Object.entries(list.reduce((o, x) => ((o[f(x)] = (o[f(x)] || 0) + 1), o), {})).sort().map(([a, b]) => `${a} ${b}`).join(", ");
console.log(`씨앗 ${seeds.length}개: ${tally(seeds, (x) => `${x[0]} ${x[1]}`)}`);

// ── RunPod ────────────────────────────────────────────
if (!KEY) { console.log("RUNPOD_API_KEY 가 없어 여기서 멈춤"); process.exit(0); }
const head = { Authorization: `Bearer ${KEY}`, "content-type": "application/json" };
async function api(method, body, id = "") {
  const r = await fetch(`${REST}${id}`, { method, headers: head, body: body && JSON.stringify(body) }), t = await r.text();
  if (!r.ok) throw new Error(`서버리스 ${method} ${r.status} ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : {};
}
async function mine() {
  const list = await api("GET"), all = Array.isArray(list) ? list : list.data || list.items || list.endpoints || list.serverless;
  if (!Array.isArray(all)) throw new Error("서버 목록 모양이 다름");
  return all.filter((e) => String(e.name).startsWith(SPEC.name)).map((e) => e.id);
}
async function clean() {   // 지우고, 목록에서 사라졌는지까지 본다
  for (let t = 0; t < 5; t++) {
    try {
      const left = await mine();
      if (!left.length) { console.log(`확인: RunPod 에 ${SPEC.name} 서버가 없음`); return true; }
      for (const id of left) await api("DELETE", undefined, `/${id}`);
    } catch (e) { console.log("서버 정리 다시 시도", e.message); }
    await sleep(t ? 5000 : 1000);
  }
  console.log(`서버를 지웠는지 확인하지 못함. RunPod 콘솔에서 ${SPEC.name} 를 지워 주세요`);
  return false;
}
if (process.argv.includes("--clean")) process.exit((await clean()) ? 0 : 1);

const start = Date.now(), END = start + MAX, late = () => Date.now() > END;
let BASE = "";
const use = { in: 0, out: 0 };
async function ask(messages, max_tokens, reasoning_effort, temperature, wait = 8 * 60000) {
  const until = Math.min(Date.now() + wait, END);
  let r, b;
  for (let t = 0; ; t++) {   // 보내기: 잠깐 막힌 것은 다시
    r = await fetch(`${BASE}/run`, { method: "POST", headers: head, body: JSON.stringify({ input: { openai_route: "/v1/chat/completions", openai_input: { model: SPEC.env.MODEL_NAME, messages, max_tokens, reasoning_effort, temperature } } }) }).catch(() => null);
    if (r && r.ok) break;
    if (t >= 4 || late() || (r && r.status < 500 && r.status !== 429)) throw new Error(`runpod ${r ? r.status : "연결"}`);
    await sleep(2000 * (t + 1));
  }
  b = await r.json();
  const id = b.id;
  while (["IN_QUEUE", "IN_PROGRESS"].includes(b.status) && Date.now() < until) {
    await sleep(1500);
    r = await fetch(`${BASE}/status/${id}`, { headers: head }).catch(() => null);
    if (r && r.ok) b = await r.json();
    else if (r && r.status < 500 && r.status !== 429) throw new Error(`runpod ${r.status}`);
  }
  const o = Array.isArray(b.output) ? b.output[0] : b.output, c = o && o.choices && o.choices[0];
  if (b.status !== "COMPLETED" || !c) {
    await fetch(`${BASE}/cancel/${id}`, { method: "POST", headers: head }).catch(() => {});
    throw new Error(late() ? "시간 한도" : `runpod ${b.status}`);
  }
  use.in += (o.usage && o.usage.prompt_tokens) || 0; use.out += (o.usage && o.usage.completion_tokens) || 0;
  if (c.finish_reason === "length") throw new Error("답이 잘림");
  return (c.message.content || "").trim();
}

// ── 쓰기와 검사 ────────────────────────────────────────
const ASK = (how, level) => `한국어를 쓰는 일본어 학습자(${level})가 휴대폰 채팅창에 선생님에게 보낼 질문을 하나만 쓴다.
질문 내용: ${how}
- 실제 사람이 짧게 치듯이 한국어로 한 문장, 많아도 두 문장. 60자 안팎.
- 한국어로 자연스럽게. 일본어를 쓴다면 「」 안에만 쓴다.
- 답이나 설명, 인사, 번호는 쓰지 않는다. 질문 전체를 따옴표로 감싸지 않는다. 질문만 쓴다.`;
const CHECK = /const TUTOR_CHECK = `([\s\S]*?)`;/.exec(read("worker/index.js"))[1];   // 첫째 검사: 관리 페이지와 같은 글
const JSON_ONLY = `출력은 JSON 하나뿐이다. 잘못이 없으면 {"ok":true}, 있으면 {"ok":false,"why":"무엇이 틀렸고 무엇이 맞는지 한국어로 한두 문장"}. why 는 반드시 한국어로 쓴다.`;
const CHECK2 = {   // 둘째 검사: 종류마다 틀리기 쉬운 곳만 하나씩 짚는다
  경어: `너는 일본 회사에서 신입 사원의 경어를 가르치는 까다로운 강사다. 한국어를 쓰는 학습자의 질문과 거기에 쓴 답을 읽고, 답에 나온 일본어 표현을 하나씩 확인한다.
- 그 말의 동작을 누가 하는지, 듣는 사람이 누구인지, 우리 쪽인지 바깥 쪽인지 먼저 정한다. 존경어와 겸양어를 거꾸로 쓰지 않았는지, 바깥 사람 앞에서 우리 쪽 사람을 높이지 않았는지 본다.
- 경어의 모양이 맞는지, 실제로 쓰지 않는 말이거나 잘못 겹친 경어를 맞다고 하지 않았는지, 널리 받아들여지는 말을 틀렸다고 하지 않았는지 본다.
- 존경어·겸양어·정중어라는 이름을 맞게 붙였는지, 예문의 한국어 뜻과 한자 읽기가 맞는지, 질문한 자리에 맞는 답인지 본다.
말투나 길이, 덜 다룬 내용은 문제로 보지 않는다. ${JSON_ONLY}`,
  작문: `너는 한국어와 일본어를 모두 모국어처럼 하는 번역가다. 한국어를 쓰는 학습자가 한국어 문장을 일본어로 옮겨 달라고 했고, 선생님이 답했다. 옮긴 일본어를 한국어 원문과 낱말마다 견준다.
- 빠지거나 더해진 뜻이 없는지, 때(과거·지금·앞으로), 하고 싶은 말의 세기, 주고받는 방향이 원문과 같은지 본다.
- 질문에서 바란 말투(반말, 정중한 말, 글말)인지 본다.
- 일본 사람이 그 자리에서 실제로 그렇게 말하는지, 한국어를 낱말대로 옮긴 어색한 말이 아닌지, 조사와 동사 활용, 한자 읽기가 맞는지 본다.
- 답에 덧붙인 설명과 예문, 예문의 한국어 뜻도 맞는지 본다.
말투나 길이, 덜 다룬 내용은 문제로 보지 않는다. ${JSON_ONLY}`,
};
const effort = () => "medium";   // 1차에서 경어를 high 로 썼더니 생각이 길어 164개 중 79개가 답을 못 끝냈다
async function verdict(system, q, a) {
  for (let t = 0; t < 2; t++) {
    const text = await ask([{ role: "system", content: system }, { role: "user", content: `[질문]\n${q}\n\n[답]\n${a}` }], 4000, "medium");
    try {
      const j = JSON.parse(/\{[\s\S]*\}/.exec(text)[0]);
      if (typeof j.ok === "boolean") return j.ok ? "" : String(j.why || "틀린 곳이 있음").slice(0, 400);
    } catch { /* JSON 이 아니면 한 번 더 */ }
  }
  throw new Error("검사 답을 읽지 못함");
}
function shape(a) {   // 서비스의 답 모양. 어긋난 것을 말로 돌려준다
  const v = grade({ must: [], not: [], off: false }, a, dict), f = v.fails.filter((x) => x !== "설명이 일본어");
  if (bad(a)) f.push("한국어 설명이 모자람");
  if (a.length > 1500) f.push("너무 김");
  return { fails: f, readings: v.badReadings };
}
const tested = (r, a = "") => TESTED.some((t) => t.test(r.q) || t.test(a)) || QUOTED.some((x) => r.q.includes(x));

async function writeAnswer(r) {
  const m = [{ role: "user", content: r.q }], sys = { role: "system", content: VARIANTS.now.system(m, r.level) };
  const whys = [];
  let a = tidy(await ask([sys, ...m], 6000, effort(r.kind), 0.7)), first = a, sh, why;
  for (let t = 0; ; t++) {
    sh = shape(a);
    if (sh.fails.length) why = `답의 모양이 지시문과 다르다: ${sh.fails.join(", ")}`;
    else {
      const got = await Promise.all([verdict(CHECK, r.q, a), verdict(CHECK2[r.kind], r.q, a)]);
      why = got.filter(Boolean).join(" ");
    }
    if (!why || t >= 2) break;
    whys.push(why);
    a = tidy(await ask([sys, ...m, { role: "assistant", content: a }, { role: "user", content: `검수에서 위의 답에 이런 문제가 있다고 했다: ${why}\n지적이 맞으면 틀린 곳을 바로잡은 답 전체를 다시 쓴다. 지적이 틀렸으면 원래 답을 그대로 쓴다. 지시문의 답하는 법(첫 문장에서 바로 답, 200자 안팎, 예문과 한국어 뜻, 한자 읽기)을 지킨다. 답만 쓰고 고쳤다는 말은 하지 않는다.` }], 6000, effort(r.kind), 0.7));
  }
  if (why) whys.push(why);
  const why0 = why ? "고쳐도 의심받음" : tested(r, a) ? "시험에 나온 말이 들어 있음" : "";
  // 관리 화면은 a0 을 "Gemma 원래 답"으로 보여 주므로, 처음 쓴 답은 first 에 따로 둔다
  return { id: r.id, kind: r.kind, q: r.q, a, level: r.level, source: "gpt-oss", by: "gpt-oss-120b", fixed: false, rewritten: a !== first, first: a !== first ? first : undefined, whys, notes: sh.readings.map((b) => `읽기 확인: ${b}`), status: why0 ? "drop" : "ok", checked: why0 ? "" : "자동", reason: why0, seed: r.seed };
}

const grams = (x) => { const t = x.replace(/[\s\p{P}\p{S}]/gu, ""), g = new Set(); for (let i = 0; i < t.length - 1; i++) g.add(t.slice(i, i + 2)); return g; };
const overlap = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n || 1); };
const core = (q) => { const t = [...q.matchAll(/["“]([^"”]+)["”]|「([^」]+)」/g)].map((m) => m[1] || m[2]).join(" "); return grams(t.length >= 4 ? t : q); };   // 따옴표 안의 말만. "일본어로 어떻게 말해요?" 같은 틀은 모두 같아서 뺀다
const each = (list, fn) => { const q = [...list]; return Promise.all(Array.from({ length: PAR }, async () => { for (let x; (x = q.shift()) !== undefined;) await fn(x); })); };
const out = [], minutes = () => Math.round((Date.now() - start) / 60000);

let failed = false;
try {
  let id = (await mine())[0];
  if (!id) {   // 지운 서버의 이름은 한동안 다시 못 쓰므로 뒤에 시각을 붙인다
    const spec = { ...SPEC, name: `${SPEC.name}-${Date.now().toString(36)}` };
    id = (await api("POST", spec).catch((e) => { if (!/ 409 /.test(e.message)) throw e; return api("POST", { ...spec, flashboot: "OFF" }); })).id;
  }
  BASE = `${RUN}/${id}`;
  await ask([{ role: "user", content: "hi" }], 200, "low", 1, MAX);
  console.log("켜지는 데", Math.round((Date.now() - start) / 1000), "초");

  // 1. 질문
  const rows = [];
  await each(seeds.map((x, i) => [i, ...x]), async ([i, kind, level, seed, how]) => {
    try {
      const q = (await ask([{ role: "user", content: ASK(how, level) }], 2500, "low", 1)).replace(/^선생님[,\s]*/, "").trim();
      rows.push({ id: `m${FIRST + i}`, kind, level, seed, q });
    } catch (e) { out.push({ id: `m${FIRST + i}`, kind, level, seed, q: "", a: "", status: "wait", reason: e.message.slice(0, 80) }); }
  });
  const exam = EXAM.filter((q) => !q.history).map((q) => [grams(q.q), core(q.q)]), before = JSON.parse(read("public/admin/tutor-drafts.json")).map((r) => core(r.q)), kept = [], todo = [];
  for (const r of rows.sort((a, b) => a.id.localeCompare(b.id))) {
    const g = core(r.q), marks = r.q.match(/「[^」]+」/g) || [];
    const no = !/[가-힣]/.test(r.q) || r.q.length > 200 || /\n/.test(r.q) ? "질문 모양"
      : marks.length > 1 && new Set(marks).size === 1 ? "같은 말끼리 견줌"
      : r.kind === "작문" && /[ぁ-んァ-ヶ]/.test(r.q) ? "작문 질문에 일본어가 보임"
      : exam.some(([all, c]) => overlap(grams(r.q), all) >= 0.45 || overlap(g, c) >= 0.5) ? "시험 질문과 비슷함"
      : tested(r) ? "시험에 나온 말이 들어 있음"
      : before.some((e) => overlap(g, e) >= 0.7) || kept.some((k) => overlap(g, k) >= 0.6) ? "앞의 질문과 거의 같음" : "";
    if (no) out.push({ ...r, a: "", status: "drop", reason: no }); else { kept.push(g); todo.push(r); }
  }
  console.log(`질문 ${rows.length}/${seeds.length}, 답을 쓸 것 ${todo.length} (${tally(todo, (r) => r.kind)}) · ${minutes()}분`);

  // 2. 답. 처음 12개에서 통과가 하나도 없으면 무언가 잘못된 것이므로 멈춘다
  let done = 0, stop = false;
  const one = async (r) => {
    if (late() || stop) { out.push({ ...r, a: "", status: "wait", reason: stop ? "처음 답이 모두 떨어져 멈춤" : "시간 한도" }); return; }
    try { out.push(await writeAnswer(r)); } catch (e) { out.push({ ...r, a: "", status: "wait", reason: e.message.slice(0, 80) }); }
    if (++done % 25 === 0) console.log(`${done}개 · ${minutes()}분`);
  };
  const step = Math.max(1, Math.floor(todo.length / 12)), probe = todo.filter((_, i) => i % step === 0).slice(0, 12), rest = todo.filter((r) => !probe.includes(r));
  await each(probe, one);
  const ids = new Set(probe.map((r) => r.id)), good = out.filter((r) => ids.has(r.id) && r.status === "ok").length;
  console.log(`먼저 쓴 ${probe.length}개 가운데 통과 ${good}`);
  stop = !good;
  await each(rest, one);
  failed = stop;
} catch (e) { failed = true; console.log("멈춤:", e.message); }
finally {
  writeFileSync(process.env.OUT || "/tmp/written.jsonl", out.sort((a, b) => a.id.localeCompare(b.id)).map((r) => JSON.stringify(r) + "\n").join(""));
  const min = (Date.now() - start) / 60000;
  if (!(await clean())) failed = true;
  const n = (st, k) => out.filter((r) => r.status === st && (!k || r.kind === k));
  for (const k of ["경어", "작문"]) console.log(`${k}: 통과 ${n("ok", k).length} (고쳐 쓴 것 ${n("ok", k).filter((r) => r.rewritten).length}) · 버림 ${n("drop", k).length} · 못 함 ${n("wait", k).length} | 급수 ${tally(n("ok", k), (r) => r.level)}`);
  console.log(`버린 까닭: ${tally(n("drop"), (r) => r.reason)}\n못 한 까닭: ${tally(n("wait"), (r) => r.reason)}`);
  console.log(`서버 켜진 시간 약 ${min.toFixed(1)}분(어림 $${(min / 60 * 5.89).toFixed(2)}), 토큰 입력 ${use.in} 출력 ${use.out}`);
}
process.exit(failed ? 1 : 0);
