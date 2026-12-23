// drafts/part*.jsonl 에서 쓸 만한 초안만 골라 관리 페이지의 학습 자료 탭이 여는 public/admin/tutor-drafts.json 으로 모은다.
//   node tools/tutor-model/publish.mjs
import { readFileSync, writeFileSync, readdirSync } from "node:fs";

const dir = new URL("./drafts/", import.meta.url);
const rows = readdirSync(dir).filter((f) => f.endsWith(".jsonl")).flatMap((f) => readFileSync(new URL(f, dir), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)));
const grams = (s) => { const t = s.replace(/[\s\p{P}\p{S}]/gu, ""), g = new Set(); for (let i = 0; i < t.length - 1; i++) g.add(t.slice(i, i + 2)); return g; };
const overlap = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n || 1); };
const exam = JSON.parse(readFileSync(new URL("../ask-eval/questions.json", import.meta.url), "utf8")).filter((q) => !q.history).map((q) => grams(q.q));
const kept = [], why = {};
const drop = (r, w) => { (why[w] ||= []).push(r.id); };
for (const r of rows.sort((a, b) => a.id.localeCompare(b.id))) {
  // Gemma 는 질문마다 "선생님,"으로 시작하고 빈 「」를 남기기도 한다. 실제 질문에는 없는 모양이라 뗀다
  r.q = r.q.replace(/^선생님[,\s]*/, "").replace(/「」라고/g, "뭐라고").replace(/\s*「」로?(?=\s|$)/g, "").trim();
  const g = grams(r.q), quoted = r.q.match(/「[^」]+」/g) || [];
  if (!/[가-힣]/.test(r.q) || r.q.length > 200 || /\n/.test(r.q)) drop(r, "질문 모양");
  else if (quoted.length > 1 && new Set(quoted).size === 1) drop(r, "같은 말끼리 견줌");
  else if (/^\[OFF\]/.test(r.a)) drop(r, "주제 밖으로 거절함");
  else if (exam.some((e) => overlap(g, e) >= 0.6)) drop(r, "시험 질문과 거의 같음");
  else if (kept.some((k) => overlap(g, k.g) >= 0.8)) drop(r, "앞의 질문과 거의 같음");
  else if (r.notes.some((n) => !n.startsWith("읽기 확인"))) drop(r, "답 모양");
  else kept.push({ r, g });
}
// 어느 종류부터 봐도 고르게 섞이도록 종류마다 하나씩 돌아가며 놓는다
const kinds = {};
for (const { r: { seed, ...r } } of kept) (kinds[r.kind] ||= []).push(r);
const out = [];
for (let i = 0; out.length < kept.length; i++) for (const k of Object.values(kinds)) if (k[i]) out.push(k[i]);
writeFileSync(new URL("../../public/admin/tutor-drafts.json", import.meta.url), "[\n" + out.map((r) => JSON.stringify(r)).join(",\n") + "\n]\n");
console.log(`모은 초안 ${out.length}/${rows.length}`, Object.fromEntries(Object.entries(why).map(([k, v]) => [k, v.join(" ")])));
