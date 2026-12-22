// 헷갈리기 쉬운 한자 표 만들기: public/japanese/kanji/similar.json  { "土": "士…" }
// 사용: node tools/kanji/similar.js   (tools/kanji/build.js 로 획 자료를 바꾸었거나 shared/kanjiwrite.js 의 채점 폭을 바꾼 뒤 돌린다. 6분쯤)
// 글자 A 의 획을 그대로 쓴 것이 B 로도 맞다고 나오면, B 를 채점할 때 A 와 견주게 적어 둔다(가장 닮은 4자까지).
const fs = require("fs"), path = require("path"), os = require("os");
const { chromium } = require("playwright");
const DIR = path.join(__dirname, "../../public/japanese/kanji"), JS = path.join(__dirname, "../../public/shared/kanjiwrite.js");
const all = {};
for (let i = 0; i < 32; i++) Object.assign(all, JSON.parse(fs.readFileSync(path.join(DIR, `k${String(i).padStart(2, "0")}.json`), "utf8")));
const PARTS = Math.max(1, Math.min(4, os.cpus().length));
(async () => {
  const b = await chromium.launch();
  const parts = await Promise.all(Array.from({ length: PARTS }, async (_, part) => {
    const p = await (await b.newContext()).newPage();
    await p.setContent('<svg id="s" viewBox="0 0 109 109"></svg>');
    await p.addScriptTag({ path: JS });
    return p.evaluate(({ all, part, PARTS }) => {
      const K = window.NDKanjiWrite, svg = document.getElementById("s"), ref = {};
      for (const c in all) { ref[c] = K._measure(all[c], svg); svg.replaceChildren(); }
      const keys = Object.keys(ref), out = {};
      keys.forEach((c, i) => {
        if (i % PARTS !== part) return;
        const list = [];
        keys.forEach((o) => {
          const d = ref[o].length - ref[c].length;
          if (o === c || d < -2 || d > 1) return;
          const r = K._judgeSoft(ref[o].map((g) => g.pts), ref[c], false);
          if (r) list.push([o, r.cost]);
        });
        if (list.length) out[c] = list.sort((x, y) => x[1] - y[1]).slice(0, 4).map((x) => x[0]).join("");
      });
      return out;
    }, { all, part, PARTS });
  }));
  await b.close();
  const out = Object.assign({}, ...parts), sorted = {};
  Object.keys(out).sort().forEach((c) => { sorted[c] = out[c]; });
  fs.writeFileSync(path.join(DIR, "similar.json"), JSON.stringify(sorted));
  console.log(`${Object.keys(sorted).length}자에 헷갈리는 글자를 적었어요`);
})();
