// 학습 자료(data/*.jsonl) 검사. 형식, 출처, 답의 모양, 단어장과 다른 읽기, 시험 질문과 겹침을 본다.
//   node tools/tutor-model/check.mjs                      검사만
//   node tools/tutor-model/check.mjs --out train.jsonl    통과하고 사람이 확인한 것만 서버와 같은 지시문을 붙여 학습 파일로
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { grade } from "../ask-eval/grade.mjs";
import { VARIANTS, dict, bad as mostlyJapanese } from "../ask-eval/variants.mjs";

const SOURCES = ["human", "gemma", "qwen", "tatoeba", "gpt-oss"];
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const dir = process.env.TUTOR_DATA || new URL("./data/", import.meta.url);
const rows = readdirSync(dir).filter((f) => f.endsWith(".jsonl")).flatMap((f) =>
  readFileSync(typeof dir === "string" ? `${dir}/${f}` : new URL(f, dir), "utf8").split("\n").map((l, i) => ({ at: `${f}:${i + 1}`, l })).filter((x) => x.l.trim()));

// 두 질문이 얼마나 겹치나: 두 글자씩 끊은 조각의 겹침 (0~1)
const grams = (s) => { const t = s.replace(/[\s\p{P}\p{S}]/gu, ""), g = new Set(); for (let i = 0; i < t.length - 1; i++) g.add(t.slice(i, i + 2)); return g; };
const overlap = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n || 1); };
const exam = JSON.parse(read("../ask-eval/questions.json")).filter((q) => !q.history).map((q) => ({ id: q.id, g: grams(q.q) }));

const seen = new Map(), good = [];
let bad = 0, waiting = 0;
for (const { at, l } of rows) {
  const errs = [], warns = [];
  let r;
  try { r = JSON.parse(l); } catch { console.log(`✗ ${at} JSON 이 아님`); bad++; continue; }
  for (const k of ["id", "kind", "q", "a", "source"]) if (typeof r[k] !== "string" || !r[k].trim()) errs.push(`${k} 없음`);
  if (!errs.length) {
    if (!SOURCES.includes(r.source)) errs.push(`쓸 수 없는 출처: ${r.source}`);
    if (r.source === "tatoeba" && !r.ref) errs.push("tatoeba 는 ref(문장 번호)가 있어야 함");
    if (r.level && !/^N[1-5]$/.test(r.level)) errs.push(`급수: ${r.level}`);
    if (seen.has(r.id)) errs.push(`id 가 ${seen.get(r.id)} 와 같음`);
    seen.set(r.id, at);
    const g = grams(r.q), near = r.history ? null : exam.find((e) => overlap(g, e.g) >= 0.6);
    if (near) errs.push(`시험 질문 ${near.id} 와 거의 같음`);
    const v = grade({ must: [], not: [], off: r.kind === "주제 밖" }, r.a, dict);
    // 짧은 답은 한글이 적어도 된다. 한국어 설명인지는 서버와 같은 기준으로 본다
    errs.push(...v.fails.filter((f) => f !== "설명이 일본어"));
    if (mostlyJapanese(r.a)) errs.push("한국어 설명이 모자람");
    warns.push(...v.badReadings.map((b) => `읽기 확인: ${b}`));
  }
  for (const e of errs) console.log(`✗ ${at} ${e}`);
  for (const w of warns) console.log(`? ${at} ${w}`);
  if (errs.length) bad++;
  else if (!r.checked) waiting++;
  else good.push(r);
}
console.log(`학습에 쓸 수 있음 ${good.length}, 사람 확인 기다림 ${waiting}, 고쳐야 함 ${bad}`);
const out = process.argv.indexOf("--out");
if (out > 0) {
  writeFileSync(process.argv[out + 1], good.map((r) => {
    const m = [...(r.history || []).flatMap(([q, a]) => [{ role: "user", content: q }, { role: "assistant", content: a }]), { role: "user", content: r.q }];
    return JSON.stringify({ messages: [{ role: "system", content: VARIANTS.now.system(m, r.level) }, ...m, { role: "assistant", content: r.a }] }) + "\n";
  }).join(""));
}
process.exit(bad ? 1 : 0);
