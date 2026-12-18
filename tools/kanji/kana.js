#!/usr/bin/env node
/* 가나 쓰기 획순 자료 만들기
   node tools/kanji/kana.js <KanjiVG 폴더>
   - KanjiVG(https://kanjivg.tagaini.net, CC BY-SA 3.0, Ulrich Apel)의 03041.svg~030fa.svg (히라가나·가타카나, 작은 글자 포함)
     (npm @madcat/kanjivg 의 dist/main 폴더처럼 획 path 만 있는 파일도, 원본 kanji/ 폴더도 된다)
   - 획(path d)을 순서대로 public/japanese/kanji/kana.json 한 파일에 쓴다: { "あ": ["M31.01,33c…", …], … }
   - 화면 쪽은 /shared/kanjiwrite.js (가나 글자는 kNN.json 대신 이 파일에서 읽는다) */
const fs = require("fs"), path = require("path");
const src = process.argv[2];
if (!src || !fs.existsSync(src)) { console.error("사용법: node tools/kanji/kana.js <KanjiVG 폴더>"); process.exit(1); }
const root = path.join(__dirname, "..", "..");
const short = (d) => d.replace(/(\d+\.\d{2})\d+/g, "$1").replace(/\s+/g, " ").trim();
const out = {}, missing = [];
const ranges = [[0x3041, 0x3094], [0x30a1, 0x30f4], [0x30fc, 0x30fc]];   // ー(장음)도 (12/18 가나 단어 쓰기)
ranges.forEach(([a, b]) => {
  for (let cp = a; cp <= b; cp++) {
    const ch = String.fromCodePoint(cp), file = path.join(src, cp.toString(16).padStart(5, "0") + ".svg");
    if (!fs.existsSync(file)) { missing.push(ch); continue; }
    const svg = fs.readFileSync(file, "utf8");
    const end = svg.indexOf("StrokeNumbers");
    const body = end > 0 ? svg.slice(0, end) : svg;   // 원본 파일은 획 번호 글자(StrokeNumbers) 앞까지만
    const strokes = [];
    body.replace(/<path\b[^>]*\bid="kvg:[0-9a-f]+-s(\d+)"[^>]*\bd="([^"]+)"/g, (_, n, d) => { strokes.push([Number(n), short(d)]); return _; });
    strokes.sort((x, y) => x[0] - y[0]);
    if (!strokes.length) { missing.push(ch); continue; }
    out[ch] = strokes.map((s) => s[1]);
  }
});
const text = JSON.stringify(out);
fs.writeFileSync(path.join(root, "public/japanese/kanji/kana.json"), text);
console.log(`가나 ${Object.keys(out).length}자 (${Math.round(text.length / 1024)}KB), 자료 없음 ${missing.length}: ${missing.join("")}`);
