// 단어 한 장 앱 아이콘을 만든다. 사용: node tools/tango/app/icons.js
// 사이트 파비콘(public/japanese/IMG_2029.jpg)과 같은 모양: 종이색(#f8f7f2) 바탕에 먹색 동그라미 'あ'
// 결과: android/tango/src/main/res/mipmap-*/ic_launcher.png (옛 안드로이드), ic_launcher_foreground.png (적응형 아이콘 앞 그림)
//       android/tango/store/play-icon-512.png, feature-1024x500.png (Play 스토어 등록용, 사이트에 올리지 않는다)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '../../../android/tango');
const RES = path.join(ROOT, 'src/main/res'), STORE = path.join(ROOT, 'store');
const PAPER = '#f8f7f2', INK = '#1c211d', LIME = '#dfff70', MUTED = '#6c736b';
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
// 동그라미 あ. k = 지름이 한 변에서 차지하는 비율
const mark = (s, k, cx = s / 2, cy = s / 2) => `<circle cx="${cx}" cy="${cy}" r="${s * k / 2 - s * k * .045}" fill="none" stroke="${INK}" stroke-width="${s * k * .09}"/>
  <text x="${cx}" y="${cy}" dy=".35em" font-family="Noto Sans JP, sans-serif" font-weight="700" font-size="${s * k * .56}" text-anchor="middle" fill="${INK}">あ</text>`;
// 옛 안드로이드·스토어용: 바탕까지 그린 아이콘
const icon = (s, round) => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" ${round ? `rx="${s * .2}"` : ''} fill="${PAPER}"/>${mark(s, round ? .72 : .62)}</svg>`;
// 적응형 아이콘 앞 그림(108dp, 바탕은 투명). 가운데 66dp 안에 들어가게
const fg = s => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">${mark(s, .52)}</svg>`;
const feature = () => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500" viewBox="0 0 1024 500">
  <rect width="1024" height="500" fill="${PAPER}"/>
  ${mark(1000, .24, 240, 250)}
  <rect x="426" y="158" width="372" height="40" fill="${LIME}"/>
  <text x="430" y="190" font-family="Noto Sans KR, sans-serif" font-weight="900" font-size="78" fill="${INK}">단어 한 장</text>
  <text x="433" y="268" font-family="Noto Sans KR, sans-serif" font-weight="500" font-size="30" fill="${MUTED}">JLPT N5~N1 단어 8,000개 · 오프라인</text>
  <text x="433" y="313" font-family="Noto Sans KR, sans-serif" font-weight="500" font-size="30" fill="${MUTED}">뜻 보고 일본어로 · 읽어주기 · 매일 복습 알림</text>
</svg>`;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.setContent('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@700&family=Noto+Sans+KR:wght@500;900&display=swap"><body style="margin:0"></body>');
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
