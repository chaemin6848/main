// 첫 화면이 단어 자료보다 먼저 그리는 글(public/japanese/index.html 의 단원 이름·말풍선)이 실제 화면과 같은지 본다.
// 사용: node tools/check/early.js   (다르면 종료 코드 1)
const fs = require("fs"), path = require("path"), vm = require("vm");
const pub = path.join(__dirname, "../../public"), read = (f) => fs.readFileSync(path.join(pub, f), "utf8");
const win = { addEventListener() {} }; win.window = win;
const ctx = vm.createContext(win);
["japanese/vocabulary.js", "japanese/vocab-moves.js", "japanese/lessons.js", "shared/tour.js"].forEach((f) => vm.runInContext(read(f), ctx, { filename: f }));
const lesson = win.NDLessons.build("N5", win.JLPT_VOCABULARY.filter((w) => w.level === "N5"))[0];
const T = win.NDTour.TEXT.ko, real = { bubble: [...T.start, T.level, T.skip], title: lesson.title };
const m = read("japanese/index.html").match(/\}\)\("([^"]*)", (\[.*\])\);/);
const title = m && m[1], bubble = m && JSON.parse(m[2]);
if (!m || JSON.stringify(bubble) !== JSON.stringify(real.bubble) || title !== `N5 · 1단원 ${real.title}`) {
  console.log("문제: index.html 이 먼저 그리는 첫 화면의 글이 실제와 다름", { title, bubble }, real);
  process.exit(1);
}
console.log("먼저 그리는 첫 화면의 단원 이름과 말풍선: 실제와 같음");
