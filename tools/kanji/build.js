#!/usr/bin/env node
/* 한자 써 보기 획순 자료 만들기
   node tools/kanji/build.js <KanjiVG kanji 폴더>
   - KanjiVG(https://kanjivg.tagaini.net, CC BY-SA 3.0, Ulrich Apel) 릴리스 zip 의 kanji/ 폴더(05xxx.svg 등)를 받는다
   - npm @madcat/kanjivg 의 dist/main 도 된다(묶음 이름 없이 획만 있음)
   - public/japanese/vocabulary.js·travel.js·grammar.js 표제어에 나오는 한자만 골라, 획(path d)을 순서대로 담아
     public/japanese/kanji/kNN.json (NN = 코드포인트 % 32) 32개 파일로 나눠 쓴다: { "日": ["M31.5,24.5c…", …], … }
   - 단어가 바뀌면(새 한자) 다시 돌린다. 화면 쪽은 /shared/kanjiwrite.js */
const fs = require("fs"), path = require("path");
const src = process.argv[2];
if (!src || !fs.existsSync(src)) { console.error("사용법: node tools/kanji/build.js <KanjiVG kanji 폴더>"); process.exit(1); }
const root = path.join(__dirname, "..", "..");
const vocabText = fs.readFileSync(path.join(root, "public/japanese/vocabulary.js"), "utf8");
const vocab = JSON.parse(vocabText.slice(vocabText.indexOf("["), vocabText.lastIndexOf("]") + 1));
const isKanji = (ch) => /[\u3005\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/.test(ch);
const want = new Set();
const win = {}; win.window = win;
require("vm").runInNewContext(fs.readFileSync(path.join(root, "public/japanese/travel.js"), "utf8"), win);   // 여행 일본어 단원의 단어도
require("vm").runInNewContext(fs.readFileSync(path.join(root, "public/japanese/grammar.js"), "utf8"), win);   // 문법 단원의 표현도
[...vocab, ...win.NDTravel.words(), ...win.NDGrammar.words()].forEach((w) => [...(w.word || "")].forEach((ch) => { if (isKanji(ch)) want.add(ch); }));
const CHUNKS = 32, out = Array.from({ length: CHUNKS }, () => ({})), missing = [];
const short = (d) => d.replace(/(\d+\.\d{2})\d+/g, "$1").replace(/\s+/g, " ").trim();
[...want].sort().forEach((ch) => {
  const cp = ch.codePointAt(0), file = path.join(src, cp.toString(16).padStart(5, "0") + ".svg");
  if (!fs.existsSync(file)) { missing.push(ch); return; }
  const svg = fs.readFileSync(file, "utf8");
  // 획은 StrokePaths 묶음 안의 path 들, 파일에 적힌 순서(= s1, s2 …)가 획순
  const from = svg.indexOf("StrokePaths"), to = svg.indexOf("StrokeNumbers"), body = svg.slice(Math.max(from, 0), to < 0 ? svg.length : to);
  const strokes = [];
  body.replace(/<path\b[^>]*\bid="kvg:[0-9a-f]+-s(\d+)"[^>]*\bd="([^"]+)"/g, (_, n, d) => { strokes.push([Number(n), short(d)]); return _; });
  strokes.sort((a, b) => a[0] - b[0]);
  if (!strokes.length) { missing.push(ch); return; }
  out[cp % CHUNKS][ch] = strokes.map((s) => s[1]);
});
const dir = path.join(root, "public/japanese/kanji");
fs.mkdirSync(dir, { recursive: true });
let total = 0, bytes = 0;
out.forEach((o, i) => { const t = JSON.stringify(o); total += Object.keys(o).length; bytes += t.length; fs.writeFileSync(path.join(dir, `k${String(i).padStart(2, "0")}.json`), t); });
console.log(`한자 ${want.size}자 중 ${total}자 (${Math.round(bytes / 1024)}KB), 자료 없음 ${missing.length}: ${missing.join("")}`);
