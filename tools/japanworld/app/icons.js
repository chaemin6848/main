// EJU 종합과목 앱 아이콘을 만든다. 사용: node tools/japanworld/app/icons.js
// 사이트 파비콘과 같은 모양: 분홍(#ffb3c6) 바탕에 먹색 '総'
// 결과: android/japanworld/src/main/res/mipmap-*/ic_launcher.png (옛 안드로이드), ic_launcher_foreground.png (적응형 아이콘 앞 그림)
//       android/japanworld/store/play-icon-512.png, feature-1024x500.png (Play 스토어 등록용, 사이트에 올리지 않는다)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '../../../android/japanworld');
const RES = path.join(ROOT, 'src/main/res'), STORE = path.join(ROOT, 'store');
const PINK = '#ffb3c6', INK = '#1c211d', PAPER = '#f8f7f2';
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const glyph = (s, k) => `<text x="${s / 2}" y="${s / 2}" dy=".36em" font-family="Noto Sans JP, sans-serif" font-weight="900" font-size="${s * k}" text-anchor="middle" fill="${INK}">総</text>`;
// 옛 안드로이드·스토어용: 바탕까지 그린 아이콘
const icon = (s, round) => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" ${round ? `rx="${s * .2}"` : ''} fill="${PINK}"/>${glyph(s, round ? .62 : .5)}</svg>`;
// 적응형 아이콘 앞 그림(108dp, 바탕은 투명). 가운데 66dp 안에 들어가게
const fg = s => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">${glyph(s, .42)}</svg>`;
const feature = () => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500" viewBox="0 0 1024 500">
  <rect width="1024" height="500" fill="${PAPER}"/>
  <rect x="120" y="130" width="240" height="240" rx="48" fill="${PINK}" stroke="${INK}" stroke-width="5"/>
  <text x="240" y="250" dy=".36em" font-family="Noto Sans JP, sans-serif" font-weight="900" font-size="150" text-anchor="middle" fill="${INK}">総</text>
  <text x="430" y="225" font-family="Noto Sans KR, sans-serif" font-weight="900" font-size="72" fill="${INK}">EJU 종합과목</text>
  <text x="433" y="290" font-family="Noto Sans KR, sans-serif" font-weight="500" font-size="30" fill="#6c736b">핵심 개념 87개 · 플래시 카드 244문항</text>
  <text x="433" y="335" font-family="Noto Sans KR, sans-serif" font-weight="500" font-size="30" fill="#6c736b">정치 · 경제 · 국제 · 지리 · 역사</text>
</svg>`;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.setContent('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@900&family=Noto+Sans+KR:wght@500;900&display=swap"><body style="margin:0"></body>');
  await p.waitForTimeout(1500);
  const shot = async (svg, w, h, file) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate(s => { document.body.innerHTML = s; }, svg);
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(200);
    await p.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
  };
  for (const [d, k] of Object.entries(DENS)) {
    const s = Math.round(48 * k), f = Math.round(108 * k);
    await shot(icon(s, true), s, s, path.join(RES, `mipmap-${d}`, 'ic_launcher.png'));
    await shot(fg(f), f, f, path.join(RES, `mipmap-${d}`, 'ic_launcher_foreground.png'));
  }
  await shot(icon(512, false), 512, 512, path.join(STORE, 'play-icon-512.png'));   // Play 스토어 아이콘은 모서리를 스토어가 깎는다
  await shot(feature(), 1024, 500, path.join(STORE, 'feature-1024x500.png'));
  await b.close(); console.log('아이콘을 만들었습니다:', RES, STORE);
})();
