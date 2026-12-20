// 단어 한 장 아이콘을 만든다. 사용: node tools/tango/app/icons.js
// 원본: tools/tango/app/logo.png (1024×1024, 남색 바탕에 'あ' 카드와 말풍선). 로고를 바꾸면 이 파일만 갈아 끼우고 다시 돌린다.
// 결과
//  - 사이트: public/japanese/icon/ (파비콘 32, apple-touch 180, manifest 192·512·maskable 512)
//  - 앱(android/tango 가 있을 때만): res/mipmap-*/ic_launcher.png (옛 안드로이드), ic_launcher_foreground.png (적응형 아이콘 앞 그림)
//    store/play-icon-512.png, feature-1024x500.png (Play 스토어 등록용, 사이트에 올리지 않는다)
// 공유 이미지(og)는 tools/og/build.js 가 public/japanese/icon/icon-512.png 를 가져다 쓴다.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const SRC = path.join(__dirname, 'logo.png');
const SITE = path.join(__dirname, '../../../public/japanese/icon');
const ROOT = path.join(__dirname, '../../../android/tango');
const RES = path.join(ROOT, 'src/main/res'), STORE = path.join(ROOT, 'store');
const NAVY = '#1f395c', SKY = '#7cc0f7', WHITE = '#ffffff';
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const LOGO = 'data:image/png;base64,' + fs.readFileSync(SRC).toString('base64');
// 원본에서 그림(카드+말풍선)의 가운데. 말풍선 때문에 원본 가운데보다 조금 오른쪽
const CX = 548, CY = 511;
// side = 결과 한 변에 담을 원본 픽셀 수. 880 이면 그림이 꽉 차고, 클수록 둘레에 남색 여백이 생긴다
const crop = (s, side, radius = 0) => {
  const k = s / side;
  return `<div style="position:relative;width:${s}px;height:${s}px;overflow:hidden;background:${NAVY};border-radius:${radius * s}px">
    <img src="${LOGO}" style="position:absolute;width:${1024 * k}px;height:${1024 * k}px;left:${s / 2 - CX * k}px;top:${s / 2 - CY * k}px"></div>`;
};
const feature = () => `<div style="width:1024px;height:500px;background:${NAVY};display:flex;align-items:center;gap:56px;padding-left:96px;box-sizing:border-box;font-family:'Noto Sans KR',sans-serif">
  ${crop(300, 880, .22)}
  <div><div style="font-size:84px;font-weight:900;color:${WHITE};letter-spacing:-.04em;line-height:1.1">단어 한 장</div>
  <div style="width:120px;height:10px;border-radius:5px;background:${SKY};margin:22px 0 26px"></div>
  <div style="font-size:30px;font-weight:500;color:#c9d6e8;line-height:1.5">JLPT N5~N1 단어 8,000개 · 오프라인<br>뜻 보고 일본어로 · 읽어주기 · 매일 복습 알림</div></div></div>`;

(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ deviceScaleFactor: 1 });
  await p.setContent('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@500;900&display=swap"><body style="margin:0"></body>');
  await p.waitForTimeout(1500);
  const shot = async (html, w, h, file) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate(s => { document.body.innerHTML = s; }, html);
    await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]));
    await p.waitForTimeout(100);
    await p.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
  };
  // 사이트: 작은 아이콘은 그림을 꽉 채우고, maskable 은 가운데 80% 동그라미 안에 그림이 들어가게 여백을 둔다
  for (const s of [32, 180, 192, 512]) await shot(crop(s, 880), s, s, path.join(SITE, `icon-${s}.png`));
  await shot(crop(512, 1200), 512, 512, path.join(SITE, 'maskable-512.png'));
  if (fs.existsSync(ROOT)) {
    for (const [d, k] of Object.entries(DENS)) {
      const s = Math.round(48 * k), f = Math.round(108 * k);
      await shot(crop(s, 920, .2), s, s, path.join(RES, `mipmap-${d}`, 'ic_launcher.png'));
      // 적응형: 108dp 캔버스 중 가장 작은 동그라미 마스크(지름 66dp)에도 말풍선이 잘리지 않게(1640px = 108dp)
      await shot(crop(f, 1640), f, f, path.join(RES, `mipmap-${d}`, 'ic_launcher_foreground.png'));
    }
    await shot(crop(512, 880), 512, 512, path.join(STORE, 'play-icon-512.png'));   // Play 스토어 아이콘은 모서리를 스토어가 깎는다
    await shot(feature(), 1024, 500, path.join(STORE, 'feature-1024x500.png'));
  }
  await b.close(); console.log('아이콘을 만들었습니다:', SITE, fs.existsSync(ROOT) ? RES : '(앱 폴더 없음)');
})();
