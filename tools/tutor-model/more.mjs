// 학습 자료 초안 2차: 공개 모델(Gemma 4 26B, Apache 2.0)이 질문을 만들고 서버와 같은 지시문으로 답한다.
// 1차(drafts.mjs)에서 모자랐던 첨삭을 절반쯤, 급수는 N5~N1 고르게. 씨앗은 사이트의 문법 단원(japanese/grammar.js)과 단어장(vocab-core.js)에서 뽑는다.
//   OPEN_URL=http://127.0.0.1:8080 PART=0 PARTS=20 OUT=/tmp/out.jsonl node tools/tutor-model/more.mjs
//   OPEN_URL 이 없으면 씨앗 개수만 센다.
// 저장소가 공개라 질문·답은 기록(로그)에 찍지 않고, 결과는 .github/workflows/tutor-more.yml 이 암호화해서만 내보낸다.
import { readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";
import { grade } from "../ask-eval/grade.mjs";
import { VARIANTS, tidy, bad, dict } from "../ask-eval/variants.mjs";

const root = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

// 사이트 자료 읽기
const w = {};
vm.runInNewContext(read("public/japanese/grammar.js"), { window: w });
const GRAMMAR = { N5: [], N4: [], N3: [], N2: [], N1: [] };
for (const g of w.NDGrammar.words()) GRAMMAR[`N${g.level.slice(1)}`].push(g.word.replace(/^～/, "〜"));
const VOCAB = { N5: [], N4: [], N3: [], N2: [], N1: [] };
vm.runInNewContext(read("public/japanese/vocab-core.js"), { window: w });
for (const v of w.JLPT_VOCABULARY) {
  const word = String(v.word).split(";")[0].trim();
  if (!VOCAB[v.level] || !word || /[～〜(（]/.test(word)) continue;
  VOCAB[v.level].push({ word, kanji: /[\u4e00-\u9fff]/.test(word) && v.reading !== v.word });
}

// 씨앗을 늘 같게 뽑는다(돌릴 때마다 같은 목록)
let s = 20261224;
const rand = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (list, n) => { const a = [...list], out = []; while (a.length && out.length < n) out.push(a.splice(Math.floor(rand() * a.length), 1)[0]); return out; };

const exam = JSON.parse(read("tools/ask-eval/questions.json")).map((q) => q.q).join("\n");
const bare = (x) => x.replace(/〜|\(.*\)/g, "");
const inExam = (x) => bare(x).length > 1 && exam.includes(bare(x));

// 첨삭에서 흔한 잘못의 갈래. 구체적인 문장은 Gemma 가 만든다
const MISTAKES = ["조사를 잘못 고른", "동사 활용을 잘못한", "자동사와 타동사를 헷갈린", "한국어를 그대로 옮겨서 단어 짝이 어색한", "시제를 잘못 쓴",
  "주고받는 표현의 방향을 헷갈린", "い형용사나 な형용사 활용을 잘못한", "뜻이 비슷한 다른 단어를 잘못 고른", "수동형이나 사역형을 잘못 쓴", "반말과 존댓말이 섞인", "경어를 잘못 쓴"];
const PARTICLE = "は が を に で へ と も から まで より の や か だけ しか".split(" ");

// [종류, 급수, 씨앗, 질문을 어떻게 만들지]
const seeds = [];
for (const lv of ["N5", "N4", "N3", "N2", "N1"]) {
  const gram = GRAMMAR[lv].filter((g) => !inExam(g)), words = VOCAB[lv].filter((v) => !inExam(v.word));
  const kanji = words.filter((v) => v.kanji);
  // 첨삭 105: 문법마다 하나 + 잘못의 갈래 × 단어로 채움. 넷에 하나는 맞는 문장
  const fix = [];
  for (const g of pick(gram, 55)) fix.push([g, `문법 「${g}」`]);
  for (const v of pick(words, 105 - fix.length)) fix.push([v.word, `단어 「${v.word}」`]);
  fix.forEach(([seed, what], i) => {
    const mistake = MISTAKES[i % MISTAKES.length];
    seeds.push(["첨삭", lv, seed, i % 4 === 3
      ? `${what}를 넣어 바르고 자연스럽게 쓴 ${lv} 수준의 일본어 문장 하나를 「」 안에 보여 주고, 맞는지·자연스러운지 묻는 질문`
      : `${what}를 넣은 ${lv} 수준의 일본어 문장 하나를 「」 안에 보여 주고 맞는지 묻는 질문. 문장에는 한국인이 자주 하는, ${mistake} 실수가 하나 들어 있다. 틀렸다는 사실이나 어디가 틀렸는지는 말하지 않는다`]);
  });
  for (const g of pick(gram, 35)) seeds.push(["문법", lv, g, `일본어 문법 「${g}」의 뜻이나 쓰임, 비슷한 문법과의 차이, 헷갈리는 점 가운데 하나를 묻는 질문`]);
  for (const v of pick(words, 15)) seeds.push(["뉘앙스", lv, v.word, `「${v.word}」와 한국인이 헷갈리기 쉬운 비슷한 일본어 단어나 표현 하나를 골라 둘의 차이를 묻는 질문`]);
  for (const v of pick(words, 15)) seeds.push(["해석", lv, v.word, `「${v.word}」가 들어간 짧은 ${lv} 수준 일본어 문장 하나를 「」 안에 보여 주고 무슨 뜻인지, 왜 그렇게 쓰는지 묻는 질문`]);
  pick(words, 15).forEach((v, i) => seeds.push(["작문", lv, v.word, `일본어로 「${v.word}」를 써야 할 만한 일상의 한국어 문장 하나를 큰따옴표 안에 넣고, 일본어로 ${i % 2 ? "친구에게 반말로" : "정중하게"} 어떻게 말하는지 묻는 질문. 일본어는 쓰지 않는다`]));
  for (const v of pick(kanji, 10)) seeds.push(["읽기", lv, v.word, `「${v.word}」를 어떻게 읽는지 묻는 질문. 가끔은 틀린 읽기를 하나 들어 맞느냐고 묻는다`]);
  if (lv === "N5" || lv === "N4") pick(PARTICLE, 5).forEach((p, i) => seeds.push(["조사", lv, p, `일본어 조사 「${p}」의 쓰임 가운데 한국인이 헷갈리는 점 하나를 묻는 질문. 「${words[i * 7].word}」가 들어간 짧은 일본어 예를 하나 넣는다`]));
  else for (const v of pick(words.filter((v) => /[うくぐすつぬぶむる]$/.test(v.word)), 10)) seeds.push(["경어", lv, v.word, `「${v.word}」를 회사나 손님 앞에서 쓸 때의 경어(존경어·겸양어·정중어)에 관한 질문 하나`]);
}

const URL_ = process.env.OPEN_URL, PART = Number(process.env.PART || 0), PARTS = Number(process.env.PARTS || 1);
const count = (k) => Object.entries(seeds.reduce((o, x) => ((o[x[k]] = (o[x[k]] || 0) + 1), o), {})).map(([a, b]) => `${a} ${b}`).join(", ");
if (!URL_) { console.log(`씨앗 ${seeds.length}개\n종류: ${count(0)}\n급수: ${count(1)}`); process.exit(0); }
const mine = seeds.map((x, i) => [i, ...x]).filter(([i]) => i % PARTS === PART);

async function say(messages, temperature, seed) {
  const r = await fetch(`${URL_}/v1/chat/completions`, {
    method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(290000),
    body: JSON.stringify({ messages, max_tokens: 700, temperature, seed, chat_template_kwargs: { enable_thinking: false } }),
  });
  const c = (await r.json()).choices?.[0];
  if (!c || c.finish_reason !== "stop") throw new Error(`답이 끝나지 않음 ${r.status}`);
  return c.message.content.trim();
}
const ASK = (how, level) => `한국어를 쓰는 일본어 학습자(${level})가 휴대폰 채팅창에 선생님에게 보낼 질문을 하나만 쓴다.
질문 내용: ${how}
- 실제 사람이 짧게 치듯이 한국어로 한 문장, 많아도 두 문장. 60자 안팎.
- 한국어로 자연스럽게. 일본어는 「」 안에만.
- 답이나 설명, 인사, 따옴표로 감싸기, 번호는 쓰지 않는다. 질문만 쓴다.`;

const out = process.env.OUT || `/tmp/more-${PART}.jsonl`, rows = [];
let n = 0;
for (const [i, kind, level, seed, how] of mine) {
  const id = `m${String(i + 1).padStart(4, "0")}`;
  try {
    const q = (await say([{ role: "user", content: ASK(how, level) }], 0.8, i + 1)).replace(/^["“]|["”]$/g, "").trim();
    const m = [{ role: "user", content: q }];
    let a, v;
    for (let t = 1; t <= 2; t++) {   // 모양이 어긋나면 한 번 더
      a = tidy(await say([{ role: "system", content: VARIANTS.now.system(m, level) }, ...m], t === 1 ? 0.3 : 0.7, t));
      v = grade({ must: [], not: [], off: false }, a, dict);
      v.fails = v.fails.filter((f) => f !== "설명이 일본어");
      if (bad(a)) v.fails.push("한국어 설명이 모자람");
      if (!v.fails.length && !v.badReadings.length) break;
    }
    rows.push({ id, kind, q, a, level, source: "gemma", by: "gemma-4-26b-a4b", seed, notes: [...v.fails, ...v.badReadings.map((b) => `읽기 확인: ${b}`)] });
    n++;
    console.log(id, kind, level, v.fails.length ? "모양 어긋남" : "ok");   // 내용은 찍지 않는다
  } catch (e) { console.log(id, "실패", String(e).slice(0, 80)); }
  writeFileSync(out, rows.map((r) => JSON.stringify(r) + "\n").join(""));
}
console.log(`${n}/${mine.length}`);
