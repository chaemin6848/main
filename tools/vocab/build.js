// 단어 한 장(/japanese/)이 빨리 열리도록 단어 자료를 둘로 나눈다. 원본은 public/japanese/vocabulary.js 하나뿐이고 아래 두 파일은 생성물이다.
//   vocab-core.js   표기·읽기·한국어 뜻·급수 (모든 단어). 화면을 그리는 데 필요한 만큼만. window.JLPT_VOCABULARY 를 원본과 같은 순서로 만든다
//   vocab-detail.js 영어 뜻·예문·출처. 화면이 뜬 뒤에 받아 같은 단어 객체에 채우고 "nd:vocab-detail" 을 알린다
// 사용: node tools/vocab/build.js          (vocabulary.js 를 고친 뒤)
//       node tools/vocab/build.js --check  (두 파일이 원본과 맞는지. 다르면 종료 코드 1. tools/check/smoke.js 가 부른다)
// 예문의 source: "Tatoeba"(sourceId 는 그 문장 번호, 우리말 뜻은 고친 것도 있다) · "Reviewed"(예전에 고친 것) · "AI"(2026-12-25 검토 때 새로 쓴 것, sourceId 없음).
//   "AI" 예문은 모델을 가르칠 때 정답으로 쓰지 않는다. N5 예문은 N5·N4 한자 밖의 말을 되도록 가나로 쓴다
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
const dir = path.join(__dirname, "../../public/japanese");
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const src = read("vocabulary.js"), win = {}; win.window = win;
vm.runInNewContext(src, win);
const V = win.JLPT_VOCABULARY, ID = crypto.createHash("sha1").update(src).digest("hex").slice(0, 10);
const DETAIL = ["english", "example", "exampleKorean", "source", "sourceId"], CORE = ["word", "reading", "korean", "level"];
V.forEach((w) => {
  Object.keys(w).forEach((k) => { if (!CORE.includes(k) && !DETAIL.includes(k)) throw new Error("모르는 항목: " + k); });
  if (/[\t\n]/.test(w.word + w.reading + w.korean) || !/^N[1-5]$/.test(w.level)) throw new Error("넣을 수 없는 단어: " + w.word);
});
const NOTE = "/* 생성물: tools/vocab/build.js 가 vocabulary.js 로 만든다. 직접 고치지 않는다 */\n";
// 한 줄 = 급수 숫자 + 표기 \t 뜻 [\t 읽기]. 읽기가 표기와 같으면 뺀다
const lines = V.map((w) => w.level[1] + w.word + "\t" + w.korean + (w.reading === w.word ? "" : "\t" + w.reading)).join("\n");
const core = `${NOTE}window.JLPT_VOCABULARY = ${JSON.stringify(lines)}.split("\\n").map(function (s) { var p = s.slice(1).split("\\t"); return { word: p[0], reading: p.length > 2 ? p[2] : p[0], korean: p[1], level: "N" + s[0] }; });\nwindow.JLPT_VOCABULARY.id = "${ID}";\n`;
const cols = {}; DETAIL.forEach((k) => { cols[k] = V.map((w) => (w[k] === undefined ? 0 : w[k])); });
const detail = `${NOTE}(function (id, cols) {
  var v = window.JLPT_VOCABULARY;
  if (!v || v.id !== id) return;   // 배포 사이에 두 파일의 판이 어긋나면 채우지 않는다
  Object.keys(cols).forEach(function (k) { cols[k].forEach(function (x, i) { if (x !== 0) v[i][k] = x; }); });
  window.dispatchEvent(new CustomEvent("nd:vocab-detail"));
})("${ID}", ${JSON.stringify(cols)});\n`;
if (process.argv.includes("--check")) {
  const w = { CustomEvent: class {}, dispatchEvent() {} }; w.window = w;
  let ok = false;
  try {
    vm.createContext(w); vm.runInContext(read("vocab-core.js"), w); vm.runInContext(read("vocab-detail.js"), w);
    const flat = (x) => [...CORE, ...DETAIL].map((k) => x[k]);
    ok = read("vocab-core.js") === core && read("vocab-detail.js") === detail && JSON.stringify([...w.JLPT_VOCABULARY].map(flat)) === JSON.stringify(V.map(flat));
  } catch (e) {}
  if (!ok) { console.log("문제: vocab-core.js·vocab-detail.js 가 vocabulary.js 와 다름. node tools/vocab/build.js 를 돌린다"); process.exit(1); }
  console.log(`나눈 단어 자료 ${V.length}개, 원본과 같음`);
} else {
  fs.writeFileSync(path.join(dir, "vocab-core.js"), core); fs.writeFileSync(path.join(dir, "vocab-detail.js"), detail);
  console.log(`단어 ${V.length}개를 나눔`);
}
