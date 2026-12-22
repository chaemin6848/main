// 첫 화면이 먼저 그리는 오늘의 한 장(public/japanese/index.html 의 단어 목록)이 실제 N5 1단원과 같은지 본다.
// 사용: node tools/check/today.js   (다르면 종료 코드 1)
const fs = require("fs"), path = require("path"), vm = require("vm");
const dir = path.join(__dirname, "../../public/japanese");
const win = { addEventListener() {} }; win.window = win;
const ctx = vm.createContext(win);
["vocabulary.js", "vocab-moves.js", "lessons.js"].forEach((f) => vm.runInContext(fs.readFileSync(path.join(dir, f), "utf8"), ctx, { filename: f }));
const words = win.JLPT_VOCABULARY.filter((w) => w.level === "N5");
const real = win.NDLessons.build("N5", words)[0].words.filter((w) => /[가-힣]/.test(w.korean || ""))
  .map((w) => [w.word, w.reading, w.korean.split(/[,，、/;；]/).map((m) => m.trim()).filter(Boolean)[0]]);
const m = fs.readFileSync(path.join(dir, "index.html"), "utf8").match(/\}\)\((\[\[.*\]\])\);/);
const early = m ? JSON.parse(m[1]) : null;
if (JSON.stringify(early) !== JSON.stringify(real)) {
  console.log("문제: index.html 의 오늘의 한 장 목록이 N5 1단원과 다름. 아래로 바꾼다\n" + JSON.stringify(real));
  process.exit(1);
}
console.log(`오늘의 한 장 목록 ${real.length}개, N5 1단원과 같음`);
