// 공유 미리보기 이미지(og:image, 1200×630)를 만든다. 카카오톡에 링크를 붙이면 뜨는 그림이다.
// 사용: node tools/og/build.js <글꼴 폴더>
//   글꼴 폴더: npm의 @fontsource/noto-sans-kr, noto-sans-jp, zen-maru-gothic 패키지를 풀어 둔 곳 (kr/package, jp/package, zen/package)
// 결과: public/shared/og/<이름>.png  — 페이지의 <meta property="og:image">가 이 파일을 가리킨다.
// 일부만 다시 만들 때: node tools/og/build.js <글꼴 폴더> japanese en-japanese
// 모양은 로고와 같다: 남색 무대 위에 기울인 카드 한 장과 하늘색 말풍선.
//   카톡은 이 그림을 폭 250px쯤으로 줄이고 위아래를 조금(2:1) 자른다. 글은 크고 짧게, 가장자리에는 아무것도 두지 않는다.
// images.json 항목: title(줄바꿈 \n), sub, card(카드 글자), ruby(카드 위 읽기), bubble(말풍선 글. ""이면 빈 말풍선, 없으면 말풍선도 없음),
//   accent(카드 색, 없으면 흰색), back(뒤에 겹친 카드 색들), icon(단어 한 장 로고를 이름 옆에), img(카드에 글자 대신 넣을 그림, public 아래 경로),
//   wordmark(이름 글자 대신 LUMI ai 글자 로고),
//   mark(왼쪽 위 사이트 이름, 없으면 nihongodic), lang, out(다른 저장 폴더, public 기준)
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const fontDir = path.resolve(process.argv[2] || "");
const out = path.join(__dirname, "../../public/shared/og");
const IMAGES = require("./images.json");
const ONLY = process.argv.slice(3);
const PUB = path.join(__dirname, "../../public");
const WORDMARK = fs.readFileSync(path.join(PUB, "../lumipomi/site/ai/index.html"), "utf8").match(/<svg class="wordmark".*?<\/svg>/)[0];   // 화면의 글자 로고와 같은 그림

function fontCss() {
  let css = "";
  for (const [fam, dir] of [["Noto Sans KR", "kr"], ["Noto Sans JP", "jp"], ["Zen Maru Gothic", "zen"]])
    for (const w of [700, 900]) {
      const p = path.join(fontDir, dir, "package");
      css += fs.readFileSync(path.join(p, w + ".css"), "utf8")
        .replace(/font-family: '[^']+'/g, "font-family: '" + fam + "'")
        .replace(/url\(\.\/files\//g, "url(file://" + path.join(p, "files") + "/");
    }
  return css;
}

function html(img, css) {
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const mark = img.mark ?? "nihongodic";
  const len = [...img.card].length;
  return `<!doctype html><html lang="${img.lang || "ko"}"><meta charset="utf-8"><style>${css}
  *{box-sizing:border-box;margin:0}
  body{width:1200px;height:630px;background:#1f395c;color:#fff;font-family:${img.lang === "ja" ? "'Noto Sans JP','Noto Sans KR'" : "'Noto Sans KR','Noto Sans JP'"},sans-serif;position:relative;overflow:hidden}
  .text{position:absolute;left:72px;top:0;height:630px;display:flex;flex-direction:column;justify-content:center;white-space:nowrap}
  .mark{display:flex;align-items:center;gap:14px;font-weight:700;font-size:34px;color:#a9d9ff;margin-bottom:26px}
  .mark img{width:64px;height:64px;border-radius:15px;border:3px solid #7cc6ff}
  h1{font-weight:900;letter-spacing:-.04em;line-height:1.18}
  .wordmark{display:block;width:540px;height:130px;fill:none;stroke:#fff;stroke-width:18;stroke-linecap:round;stroke-linejoin:round}
  .wordmark .dot{fill:#7cc4ff;stroke:#7cc4ff;stroke-width:5.5}h1:has(.wordmark)+p{margin-top:44px}
  p{margin-top:26px;font-size:41px;font-weight:700;color:#d3e9ff;letter-spacing:-.02em}
  .deck{position:absolute;right:96px;top:122px;width:310px;height:400px}
  .card{position:absolute;inset:0;border-radius:44px;border:10px solid #0f2340;background:#fff;color:#1f395c;transform:rotate(-7deg);
    display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:'Zen Maru Gothic','Noto Sans KR',sans-serif;font-weight:900;line-height:1.1;overflow:hidden}
  .card b{font-weight:900;font-size:${len > 1 ? 124 : 200}px}
  .card small{font-size:46px;font-weight:700;margin-bottom:6px}
  .card img{width:260px;margin-top:56px}
  .say{position:absolute;right:-62px;top:-58px}
  .say svg{position:absolute;left:36px;top:84px;overflow:visible}
  .bubble{position:relative;min-width:176px;height:124px;padding:0 34px;border-radius:62px;background:#7cc6ff;border:10px solid #0f2340;color:#0f2340;
    display:grid;place-items:center;font-size:54px;font-weight:900;letter-spacing:-.03em;white-space:nowrap;line-height:1}
  </style><body>
  <div class="text">${mark ? `<div class="mark">${img.icon ? `<img src="file://${path.join(PUB, "japanese/icon/icon-192.png")}">` : ""}${esc(mark)}</div>` : ""}
  <h1>${img.wordmark ? WORDMARK : img.title.split("\n").map(esc).join("<br>")}</h1><p>${esc(img.sub)}</p></div>
  <div class="deck">${(img.back || []).map((c, i, a) => `<div class="card" style="background:${c};transform:translate(${-12 * (a.length - i)}px,${8 * (a.length - i)}px) rotate(${-7 - 6 * (a.length - i)}deg)"></div>`).join("")}
  <div class="card" style="background:${img.accent || "#fff"}">${img.img ? `<img src="file://${path.join(PUB, img.img)}">` : `${img.ruby ? `<small>${esc(img.ruby)}</small>` : ""}<b>${esc(img.card)}</b>`}</div>
  ${img.bubble === undefined ? "" : `<div class="say"><svg width="70" height="70"><path d="M12 0 L4 62 L64 20 V0z" fill="#7cc6ff" stroke="#0f2340" stroke-width="10" stroke-linejoin="round"/></svg>
    <div class="bubble">${esc(img.bubble)}</div><svg width="70" height="70"><path d="M16.5 10 L10 51 L52 22 V10z" fill="#7cc6ff"/></svg></div>`}</div>`;
}

// 제목은 카드에 닿지 않는 한 가장 크게(가장 큰 것 148px)
function fit(max) {
  const h = document.querySelector("h1"), text = document.querySelector(".text"), lines = h.innerHTML.split("<br>").length;
  let size = lines > 1 ? 112 : 148;
  for (;; size -= 2) { h.style.fontSize = size + "px"; if (text.offsetWidth <= max || size <= 60) return [size, text.offsetWidth]; }
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const css = fontCss();
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  for (const [name, img] of Object.entries(IMAGES)) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    const tmp = path.join(require("os").tmpdir(), "og-" + name + ".html");
    fs.writeFileSync(tmp, html(img, css));
    await page.goto("file://" + tmp);
    await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]));
    await page.waitForTimeout(150);
    const max = 660 - 45 * (img.back || []).length;   // 뒤에 겹친 카드만큼 왼쪽으로 나온다
    const [size, width] = await page.evaluate(fit, max);
    if (width > max) console.warn("글이 카드에 닿는다:", name, width);
    await page.screenshot({ path: path.join(img.out ? path.join(PUB, img.out) : out, name + ".png") });
    fs.unlinkSync(tmp);
    console.log("og", name, size + "px");
  }
  await b.close();
})();
