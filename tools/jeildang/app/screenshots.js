// 제1당 플레이 스토어 스크린샷: 앱(window.JDAndroid) 화면을 휴대폰 크기(360×640 @3배 = 1080×1920, 9:16)로 띄워 장면별로 찍는다.
// 먼저 public/ 을 8766 포트로 띄운다:  (cd public && python3 -m http.server 8766)
// 사용: node tools/jeildang/app/screenshots.js <언어 ko|ja|en> <나라 ''|kr|jp|us|uk|fr> <출력 폴더> [배율 1|3]
//   예) node tools/jeildang/app/screenshots.js ja jp android/store/screenshots/ja
// 장면: 1 첫 화면 · 2 국회(의석) · 3 결과 보고 · 4 이번 분기 사건 · 5 행동(예상 의석) · 6 국가 상태 · 7 재보궐 개표 결과
let chromium;try{({chromium}=require('playwright'))}catch(e){({chromium}=require('/opt/node22/lib/node_modules/playwright'))}
const [L,COUNTRY,OUT,SCALE]=[process.argv[2]||'ko',process.argv[3]||'',process.argv[4]||'.',+(process.argv[5]||3)];
const NAME={ko:'해람미래당',ja:'未来改革党',en:'Future Party'}[L];
(async()=>{
  const b=await chromium.launch();
  const ctx=await b.newContext({viewport:{width:360,height:640},deviceScaleFactor:SCALE,isMobile:true,hasTouch:true,locale:{ko:'ko-KR',ja:'ja-JP',en:'en-US'}[L]});
  await ctx.addInitScript(()=>{window.JDAndroid={showBanner(){},privacyOptionsRequired(){return false},adFreeState(){return JSON.stringify({owned:false})},version(){return'1.1.14'},hasGoogle(){return false},googleSignIn(){},restorePurchases(){},privacyOptions(){},buyAdFree(){}};
    try{localStorage.setItem('party1:guide-off','true');localStorage.setItem('jd-sfx','0');localStorage.setItem('jd-music','0')}catch(e){}});
  const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  const shot=async n=>{await pg.waitForTimeout(500);await pg.screenshot({path:`${OUT}/${L}-${n}.png`});console.log('찍음',`${L}-${n}.png`)};
  const toTop=async sel=>{await pg.evaluate(q=>{const e=typeof q==='string'?document.querySelector(q):null;if(e)window.scrollBy(0,e.getBoundingClientRect().top-135)},sel);await pg.waitForTimeout(300)};
  const voteAll=async()=>{for(let k=0;k<12;k++){const v=await pg.$('[data-a="vote"][data-v="yes"][aria-pressed="false"]');if(!v)break;await v.click().catch(()=>{});await pg.waitForTimeout(100)}if(await pg.$('#pm-pick'))await pg.selectOption('#pm-pick',{index:1}).catch(()=>{})};
  let gotElection=false;
  const close=async()=>{if(!gotElection&&await pg.$('[data-a="skip-count"]')){await pg.click('[data-a="skip-count"]').catch(()=>{});await pg.waitForTimeout(900);await pg.evaluate(()=>{const m=document.querySelector('#modal');if(m){m.querySelectorAll('*').forEach(e=>{if(e.scrollHeight>e.clientHeight)e.scrollTop=0});m.scrollTop=0}});await pg.waitForTimeout(300);await shot('7-election');gotElection=true}
    for(const k of['tut-skip','tut-off','tut-close','skip-count','close-modal'])if(await pg.$(`[data-a="${k}"]`)){await pg.click(`[data-a="${k}"]`).catch(()=>{});await pg.waitForTimeout(300)}};
  await pg.goto(`http://localhost:8766/jeildang/?lang=${L}`,{waitUntil:'load'});await pg.waitForTimeout(1800);
  await shot('1-home');
  await pg.fill('#pf-name',NAME).catch(()=>{});
  await pg.click('[data-a="solo"]');await pg.waitForTimeout(900);
  if(COUNTRY){await pg.selectOption('#set-country',COUNTRY).catch(e=>console.log('나라 선택 실패',e.message.slice(0,60)));await pg.waitForTimeout(600)}
  await pg.click('[data-a="start"]');await pg.waitForTimeout(2000);await close();
  // 몇 분기 진행해서 판을 채운다
  for(let r=0;r<2;r++){
    await close();
    for(let k=0;k<10;k++){const v=await pg.$('[data-a="vote"][data-v="yes"][aria-pressed="false"]');if(!v)break;await v.click().catch(()=>{});await pg.waitForTimeout(100)}
    if(await pg.$('#pm-pick'))await pg.selectOption('#pm-pick',{index:1}).catch(()=>{});
    for(const a of['rally','talent','policy']){const e=await pg.$(`[data-a="add"][data-v="${a}"]:not([disabled])`);if(e){await e.click().catch(()=>{});await pg.waitForTimeout(150)}}
    const sub=await pg.$('[data-a="submit"]:not([disabled])');if(!sub)break;await sub.click().catch(()=>{});await pg.waitForTimeout(2500);
  }
  await close();
  // 장면: 국회(의석), 결재(결과 보고·사건·행동·국가 상태)
  const tab=async v=>{const t=await pg.$(`[data-a="tab"][data-v="${v}"]`);if(t){await t.click().catch(()=>{});await pg.waitForTimeout(600)}};
  await tab('decide');await voteAll();
  for(const a of['rally','talent','shift']){const e=await pg.$(`[data-a="add"][data-v="${a}"]:not([disabled])`);if(e){await e.click().catch(()=>{});await pg.waitForTimeout(250)}}
  await tab('house');await pg.evaluate(()=>window.scrollTo(0,0));await shot('2-house');
  await tab('decide');await pg.evaluate(()=>window.scrollTo(0,0));await toTop('#report-panel');await shot('3-report');
  await toTop('#event-panel');await shot('4-event');
  await toTop('#actions-panel');await shot('5-actions');
  await pg.evaluate(()=>{const h=[...document.querySelectorAll('h2')].find(x=>/국가 상태|国の状態|State of the nation/.test(x.textContent));if(h)window.scrollBy(0,h.getBoundingClientRect().top-150)});await shot('6-nation');
  // 3분기 말 재보궐 결과
  await pg.evaluate(()=>window.scrollTo(0,0));const sub2=await pg.$('[data-a="submit"]:not([disabled])');if(sub2){await sub2.click().catch(()=>{});await pg.waitForTimeout(3000)}
  await close();
  console.log('ERR',errs.join(' | ')||'none');await b.close();
})();
