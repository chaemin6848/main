// 문법 단원 자료(public/japanese/grammar.js) 점검. 사용: node tools/check/grammar.js  (smoke.js 도 부른다. 문제가 있으면 종료 코드 1)
//   빈칸 오답이 셋이고 정답(함께 맞는 답 포함)과 겹치지 않는지, 표현·뜻이 겹치지 않는지, 표제어의 한자가 쓰기 자료에 있는지
const fs = require("fs"), path = require("path"), vm = require("vm");
const dir = path.join(__dirname, "../../public/japanese"), win = {}; win.window = win;
vm.runInNewContext(fs.readFileSync(path.join(dir, "grammar.js"), "utf8"), win);
const G = win.NDGrammar, bad = [], keys = new Set(), means = new Set();
G.LEVELS.forEach((lv) => G.lessons(lv).forEach((L) => {
  if (L.words.length < 4) bad.push(`${L.title}: 보기를 만들려면 4개 이상이어야 함`);
  L.words.forEach((w) => {
    const say = (t) => bad.push(`${L.title} ${w.word}: ${t}`), right = [w.blank, ...w.alt];
    if (![w.word, w.reading, w.korean, w.form, w.exampleKorean].every(Boolean)) say("빈 칸이 있음");
    if (new Set(w.wrong).size !== 3 || w.wrong.some((x) => !x || right.includes(x))) say(`빈칸 오답 ${w.wrong.join(",")}`);
    if (keys.has(w.level + w.word + w.reading)) say("표현이 겹침"); keys.add(w.level + w.word + w.reading);
    if (means.has(w.level + w.korean)) say("뜻이 겹침"); means.add(w.level + w.korean);
    for (const ch of w.word) if (/[\u4e00-\u9fff]/.test(ch)) {
      const f = `k${String(ch.codePointAt(0) % 32).padStart(2, "0")}.json`;
      if (!JSON.parse(fs.readFileSync(path.join(dir, "kanji", f), "utf8"))[ch]) say(`한자 ${ch} 획 자료 없음`);
    }
  });
}));
bad.forEach((x) => console.log("문제", x));
console.log(`문법 ${G.words().length}개 점검, 문제 ${bad.length}개`);
if (bad.length) process.exit(1);
