/* 메인 화면: 게임 고르기 + 각 게임 세이브 진행률 (같은 사이트 브라우저 저장소에서 읽기만 함) */
(function(){
"use strict";
const LANGS=["ko","ja","en"], LKEY="dex-lang";
const GAMES=[
 {id:"frlg",key:"frlg-dex-helper-v1",max:150,skip:[],vers:[["fr",{ko:"파이어레드",ja:"ファイアレッド",en:"FireRed"}],["lg",{ko:"리프그린",ja:"リーフグリーン",en:"LeafGreen"}]],
  region:{ko:"관동도감",ja:"カントー図鑑",en:"Kanto Dex"},
  sub:{ko:"3세대 · 151종 중 150종 목표 (뮤 제외)",ja:"第3世代・151匹中150匹が目標（ミュウ除く）",en:"Gen 3 · 150 of 151 (Mew excluded)"}},
 {id:"rs",key:"rs-dex-helper-v1",max:200,skip:[],vers:[["ru",{ko:"루비",ja:"ルビー",en:"Ruby"}],["sa",{ko:"사파이어",ja:"サファイア",en:"Sapphire"}]],
  region:{ko:"호연도감",ja:"ホウエン図鑑",en:"Hoenn Dex"},
  sub:{ko:"3세대 · 202종 중 200종 목표 (지라치·테오키스 제외)",ja:"第3世代・202匹中200匹が目標（ジラーチ・デオキシス除く）",en:"Gen 3 · 200 of 202 (Jirachi & Deoxys excluded)"}},
 {id:"dp",key:"dp-dex-helper-v1",max:151,skip:[151],vers:[["d",{ko:"다이아몬드",ja:"ダイヤモンド",en:"Diamond"}],["p",{ko:"펄",ja:"パール",en:"Pearl"}]],
  region:{ko:"신오도감",ja:"シンオウ図鑑",en:"Sinnoh Dex"},
  sub:{ko:"4세대 · 151종 중 150종 목표 (마나피 제외)",ja:"第4世代・151匹中150匹が目標（マナフィ除く）",en:"Gen 4 · 150 of 151 (Manaphy excluded)"}},
 {id:"hgss",key:"hgss-dex-helper-v1",max:256,skip:[255,256],vers:[["hg",{ko:"하트골드",ja:"ハートゴールド",en:"HeartGold"}],["ss",{ko:"소울실버",ja:"ソウルシルバー",en:"SoulSilver"}]],
  region:{ko:"성도도감",ja:"ジョウト図鑑",en:"Johto Dex"},
  sub:{ko:"4세대 · 256종 중 254종 목표 (뮤·세레비 제외)",ja:"第4世代・256匹中254匹が目標（ミュウ・セレビィ除く）",en:"Gen 4 · 254 of 256 (Mew & Celebi excluded)"}},
 // 5세대는 내부 번호 = 도감 번호 + 1 (비크티니 000번). skip = 이벤트 한정 (비크티니·케르디오·메로엣타·게노세크트)
 {id:"bw",key:"bw-dex-helper-v1",max:156,skip:[1,154,155,156],vers:[["b",{ko:"블랙",ja:"ブラック",en:"Black"}],["w",{ko:"화이트",ja:"ホワイト",en:"White"}]],
  region:{ko:"하나도감",ja:"イッシュ図鑑",en:"Unova Dex"},
  sub:{ko:"5세대 · 156종 중 152종 목표 (이벤트 한정 4종 제외)",ja:"第5世代・156匹中152匹が目標（配布限定4匹除く）",en:"Gen 5 · 152 of 156 (4 event-only excluded)"}},
 {id:"b2w2",key:"b2w2-dex-helper-v1",max:301,skip:[1,299,300,301],vers:[["b2",{ko:"블랙2",ja:"ブラック2",en:"Black 2"}],["w2",{ko:"화이트2",ja:"ホワイト2",en:"White 2"}]],
  region:{ko:"하나도감",ja:"イッシュ図鑑",en:"Unova Dex"},
  sub:{ko:"5세대 · 301종 중 297종 목표 (이벤트 한정 4종 제외)",ja:"第5世代・301匹中297匹が目標（配布限定4匹除く）",en:"Gen 5 · 297 of 301 (4 event-only excluded)"}},
 // 칼로스는 센트럴·코스트·마운틴을 이어 붙여 내부 번호 1~457. skip = 디안시·후파·볼케니온
 {id:"xy",key:"xy-dex-helper-v1",max:457,skip:[151,152,153],vers:[["x",{ko:"X",ja:"X",en:"X"}],["y",{ko:"Y",ja:"Y",en:"Y"}]],
  region:{ko:"칼로스도감",ja:"カロス図鑑",en:"Kalos Dex"},
  sub:{ko:"6세대 · 457종 중 454종 목표 (이벤트 한정 3종 제외)",ja:"第6世代・457匹中454匹が目標（配布限定3匹除く）",en:"Gen 6 · 454 of 457 (3 event-only excluded)"}},
 {id:"oras",key:"oras-dex-helper-v1",max:211,skip:[210],vers:[["or",{ko:"오메가루비",ja:"オメガルビー",en:"Omega Ruby"}],["as",{ko:"알파사파이어",ja:"アルファサファイア",en:"Alpha Sapphire"}]],
  region:{ko:"호연도감",ja:"ホウエン図鑑",en:"Hoenn Dex"},
  sub:{ko:"6세대 · 211종 중 210종 목표 (지라치 제외)",ja:"第6世代・211匹中210匹が目標（ジラーチ除く）",en:"Gen 6 · 210 of 211 (Jirachi excluded)"}},
 // 버전이 하나뿐인 게임(solo)은 계정 동기화 칸을 맞추려고 빈 두 번째 키 "_x" 를 둔다
 {id:"rb",key:"rb-dex-helper-v1",max:151,skip:[151],vers:[["r",{ko:"레드",ja:"赤",en:"Red"}],["b",{ko:"블루",ja:"青",en:"Blue"}]],
  region:{ko:"관동도감",ja:"カントー図鑑",en:"Kanto Dex"},
  sub:{ko:"1세대 · 151종 중 150종 목표 (뮤 제외)",ja:"第1世代・151匹中150匹が目標（ミュウ除く）",en:"Gen 1 · 150 of 151 (Mew excluded)"}},
 {id:"yellow",key:"yellow-dex-helper-v1",max:151,skip:[151],solo:true,vers:[["y",{ko:"피카츄",ja:"ピカチュウ",en:"Yellow"}],["_x",{ko:"",ja:"",en:""}]],
  region:{ko:"관동도감",ja:"カントー図鑑",en:"Kanto Dex"},
  sub:{ko:"1세대 · 151종 중 150종 목표 (뮤 제외)",ja:"第1世代・151匹中150匹が目標（ミュウ除く）",en:"Gen 1 · 150 of 151 (Mew excluded)"}},
 {id:"gs",key:"gs-dex-helper-v1",max:251,skip:[250,251],vers:[["g",{ko:"골드",ja:"金",en:"Gold"}],["s",{ko:"실버",ja:"銀",en:"Silver"}]],
  region:{ko:"성도도감",ja:"ジョウト図鑑",en:"Johto Dex"},
  sub:{ko:"2세대 · 251종 중 249종 목표 (뮤·세레비 제외)",ja:"第2世代・251匹中249匹が目標（ミュウ・セレビィ除く）",en:"Gen 2 · 249 of 251 (Mew & Celebi excluded)"}},
 {id:"crystal",key:"crystal-dex-helper-v1",max:251,skip:[250,251],solo:true,vers:[["c",{ko:"크리스탈",ja:"クリスタル",en:"Crystal"}],["_x",{ko:"",ja:"",en:""}]],
  region:{ko:"성도도감",ja:"ジョウト図鑑",en:"Johto Dex"},
  sub:{ko:"2세대 · 251종 중 249종 목표 (뮤·세레비 제외)",ja:"第2世代・251匹中249匹が目標（ミュウ・セレビィ除く）",en:"Gen 2 · 249 of 251 (Mew & Celebi excluded)"}},
 {id:"emerald",key:"emerald-dex-helper-v1",max:202,skip:[201,202],solo:true,vers:[["e",{ko:"에메랄드",ja:"エメラルド",en:"Emerald"}],["_x",{ko:"",ja:"",en:""}]],
  region:{ko:"호연도감",ja:"ホウエン図鑑",en:"Hoenn Dex"},
  sub:{ko:"3세대 · 202종 중 200종 목표 (지라치·테오키스 제외)",ja:"第3世代・202匹中200匹が目標（ジラーチ・デオキシス除く）",en:"Gen 3 · 200 of 202 (Jirachi & Deoxys excluded)"}},
 {id:"pt",key:"pt-dex-helper-v1",max:210,skip:[],solo:true,vers:[["pt",{ko:"플라티나",ja:"プラチナ",en:"Platinum"}],["_x",{ko:"",ja:"",en:""}]],
  region:{ko:"신오도감",ja:"シンオウ図鑑",en:"Sinnoh Dex"},
  sub:{ko:"4세대 · 210종 모두 목표",ja:"第4世代・210匹すべてが目標",en:"Gen 4 · all 210"}},
 {id:"sm",key:"sm-dex-helper-v1",max:302,skip:[301,302],vers:[["s",{ko:"썬",ja:"サン",en:"Sun"}],["m",{ko:"문",ja:"ムーン",en:"Moon"}]],
  region:{ko:"알로라도감",ja:"アローラ図鑑",en:"Alola Dex"},
  sub:{ko:"7세대 · 302종 중 300종 목표 (마기아나·마샤도 제외)",ja:"第7世代・302匹中300匹が目標（マギアナ・マーシャドー除く）",en:"Gen 7 · 300 of 302 (Magearna & Marshadow excluded)"}},
 {id:"usum",key:"usum-dex-helper-v1",max:403,skip:[401,402,403],vers:[["us",{ko:"울트라썬",ja:"ウルトラサン",en:"Ultra Sun"}],["um",{ko:"울트라문",ja:"ウルトラムーン",en:"Ultra Moon"}]],
  region:{ko:"알로라도감",ja:"アローラ図鑑",en:"Alola Dex"},
  sub:{ko:"7세대 · 403종 중 400종 목표 (이벤트 한정 3종 제외)",ja:"第7世代・403匹中400匹が目標（配布限定3匹除く）",en:"Gen 7 · 400 of 403 (3 event-only excluded)"}},
 {id:"lgpe",key:"lgpe-dex-helper-v1",max:153,skip:[151],vers:[["lp",{ko:"레츠고 피카츄",ja:"ピカチュウ",en:"Let's Go, Pikachu!"}],["le",{ko:"레츠고 이브이",ja:"イーブイ",en:"Let's Go, Eevee!"}]],
  region:{ko:"관동도감",ja:"カントー図鑑",en:"Kanto Dex"},
  sub:{ko:"7세대 · 153종 중 152종 목표 (뮤 제외)",ja:"第7世代・153匹中152匹が目標（ミュウ除く）",en:"Gen 7 · 152 of 153 (Mew excluded)"}},
 {id:"swsh",key:"swsh-dex-helper-v1",max:400,skip:[],vers:[["sw",{ko:"소드",ja:"ソード",en:"Sword"}],["sh",{ko:"실드",ja:"シールド",en:"Shield"}]],
  region:{ko:"가라르도감",ja:"ガラル図鑑",en:"Galar Dex"},
  sub:{ko:"8세대 · 400종 모두 목표",ja:"第8世代・400匹すべてが目標",en:"Gen 8 · all 400"}},
 {id:"bdsp",key:"bdsp-dex-helper-v1",max:151,skip:[151],vers:[["bd",{ko:"브릴리언트다이아몬드",ja:"ブリリアントダイヤモンド",en:"Brilliant Diamond"}],["sp",{ko:"샤이닝펄",ja:"シャイニングパール",en:"Shining Pearl"}]],
  region:{ko:"신오도감",ja:"シンオウ図鑑",en:"Sinnoh Dex"},
  sub:{ko:"8세대 · 151종 중 150종 목표 (마나피 제외)",ja:"第8世代・151匹中150匹が目標（マナフィ除く）",en:"Gen 8 · 150 of 151 (Manaphy excluded)"}},
 {id:"sv",key:"sv-dex-helper-v1",max:400,skip:[],vers:[["sc",{ko:"스칼렛",ja:"スカーレット",en:"Scarlet"}],["vi",{ko:"바이올렛",ja:"バイオレット",en:"Violet"}]],
  region:{ko:"팔데아도감",ja:"パルデア図鑑",en:"Paldea Dex"},
  sub:{ko:"9세대 · 400종 모두 목표",ja:"第9世代・400匹すべてが目標",en:"Gen 9 · all 400"}}
];
const T={
 ko:{title:"포켓몬 도감 채우기 도우미 | 레드·블루부터 스칼렛·바이올렛까지 20개 게임",h1:"도감 도우미",lead:"버전 세이브를 오가며 도감을 채우는 순서를 정리해 줘요. 버전이 하나뿐인 게임은 세이브 하나로 써요. 게임을 고르세요.",
  go:"도감 채우러 가기",fresh:"아직 기록 없음",howT:"이렇게 써요",
  how:["버전마다 세이브 두 개를 함께 체크해요. 한쪽에만 있는 포켓몬은 교환할 목록으로 묶여요.","'할 일' 탭이 받기 · 교환 진화 · 진화 · 버전 전용 · 잡기 순으로 지금 할 일을 보여줘요.","기록은 이 기기 브라우저에 저장돼요. 오른쪽 위에서 로그인하면 다른 기기와 자동으로 동기화돼요. 로그인 없이 옮길 땐 각 화면 아래 백업 코드를 쓰세요."],login:"로그인",
  site:"← nihongodic으로 돌아가기",privacy:"개인정보처리방침",credit:"비공식 팬 제작 도구입니다. 포켓몬 관련 권리는 Nintendo · Creatures · GAME FREAK에 있습니다."},
 ja:{title:"ポケモン図鑑埋めヘルパー | 赤・緑からスカーレット・バイオレットまで20作",h1:"図鑑ヘルパー",lead:"バージョンごとのセーブを行き来して図鑑を埋める順番をまとめます。1バージョンだけのゲームはセーブ1つで使えます。ゲームを選んでください。",
  go:"図鑑を埋めに行く",fresh:"まだ記録なし",howT:"使い方",
  how:["バージョンごとに2つのセーブをまとめてチェックします。片方にしかいないポケモンは交換リストにまとまります。","「やること」タブが 受け取る・通信進化・進化・バージョン限定・捕まえる の順に今できることを表示します。","記録はこの端末のブラウザに保存されます。右上からログインすると、ほかの端末と自動で同期されます。ログインせずに移すときは各画面下のバックアップコードを使ってください。"],login:"ログイン",
  site:"← nihongodicに戻る",privacy:"プライバシーポリシー",credit:"非公式のファン制作ツールです。ポケモンに関する権利は Nintendo・Creatures・GAME FREAK に帰属します。"},
 en:{title:"Pokédex Completion Helper | 20 games from Red & Blue to Scarlet & Violet",h1:"Dex Helper",lead:"Plans the order for filling your Pokédex by trading between versions. Single-version games use one save. Pick a game.",
  go:"Start filling the Dex",fresh:"No checks yet",howT:"How it works",
  how:["Track both version saves side by side. Pokémon only one save has are grouped into a trade list.","The \"To do\" tab lists what you can do now: receive, trade evolutions, evolve, version exclusives, then catch.","Checks are stored in this browser. Sign in at the top right to sync them across your devices automatically, or use the backup code at the bottom of each game page."],login:"Log in",
  site:"← Back to nihongodic",privacy:"Privacy Policy",credit:"Unofficial fan-made tool. Pokémon and related names are trademarks of Nintendo, Creatures and GAME FREAK."}
};
const lsGet=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function detect(){const s=lsGet(LKEY);if(LANGS.includes(s))return s;if(/bot|crawl|spider|slurp|yeti|daum|facebookexternalhit|embedly|preview/i.test(navigator.userAgent||""))return"ko";const l=(navigator.language||"").toLowerCase();return l.startsWith("ko")?"ko":l.startsWith("ja")?"ja":"en"}
let lang=(window.ND&&LANGS.includes(ND.lang))?ND.lang:detect(); // 공통 메뉴(nav.js)의 언어를 따른다
function counts(g){
  let s=null;try{s=JSON.parse(lsGet(g.key)||"null")}catch(e){}
  return g.vers.map(([k])=>{const o=s&&s[k]||{};let c=0;for(let n=1;n<=g.max;n++)if(o[n]&&!g.skip.includes(n))c++;return c});
}
function render(){
  const t=T[lang];
  document.documentElement.lang=lang;document.title=t.title;
  document.querySelectorAll("[data-i]").forEach(el=>{const v=t[el.dataset.i];if(typeof v==="string")el.textContent=v});
  document.querySelectorAll("#langSeg button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.l===lang));
  document.getElementById("privLink").href="/privacy?lang="+lang;
  document.getElementById("how").innerHTML=t.how.map(x=>`<li>${esc(x)}</li>`).join("");
  if(cloud)cloud.setLang();else acctBtn.textContent=t.login;
  GAMES.forEach(g=>{
    g.goal=g.max-g.skip.length;
    const c=counts(g),a=document.querySelector(`.game[data-game="${g.id}"]`);
    const [v0,v1]=g.vers.map(v=>v[1][lang]);
    a.innerHTML=`<div class="gtitle"><h2><b>${esc(v0)}</b>${g.solo?"":` · <i>${esc(v1)}</i>`}</h2><span>${esc(g.region[lang])}</span></div>`+
      `<p>${esc(g.sub[lang])}${c[0]+c[1]?"":` · ${esc(t.fresh)}`}</p>`+
      `<div class="meters"${g.solo?' style="grid-template-columns:1fr"':""}>`+(g.solo?c.slice(0,1):c).map((n,i)=>`<div class="meter v${i}"><div class="mrow"><span>${esc(i?v1:v0)}</span><b>${n} / ${g.goal}</b></div><div class="bar"><i style="width:${n/g.goal*100}%"></i></div></div>`).join("")+`</div>`+
      `<span class="go">${esc(t.go)} <span aria-hidden="true">→</span></span>`;
  });
}
/* 계정: Google 로그인하면 네 게임의 체크 기록을 계정과 맞춘다 (cloud.js, 페이지가 다 뜬 뒤에 불러옴) */
let cloud=null;
const acctBtn=document.querySelector("#acct button");
const readS=g=>{let s=null;try{s=JSON.parse(lsGet(g.key)||"null")}catch(e){}return s&&typeof s==="object"?s:null};
const adapters=GAMES.map(g=>{const keys=g.vers.map(v=>v[0]);return{id:g.id,keys,
  get:()=>{const s=readS(g)||{};return keys.map(k=>s[k]||{})},
  set:pair=>{const s=readS(g)||{};keys.forEach((k,i)=>s[k]=pair[i]);lsSet(g.key,JSON.stringify(s));render()}}});
function loadCloud(){
  return loadCloud.p||(loadCloud.p=import("/pokemon/cloud.js").then(m=>(cloud=m.mount({box:document.getElementById("acct"),lang:()=>lang,games:adapters})),e=>{loadCloud.p=null;throw e}));
}
acctBtn.addEventListener("click",()=>{if(cloud)return;acctBtn.textContent="…";loadCloud().then(c=>c.open(),()=>{acctBtn.textContent=T[lang].login})});
if(document.readyState==="complete")setTimeout(()=>loadCloud().catch(()=>{}),0);
else window.addEventListener("load",()=>loadCloud().catch(()=>{}));
document.getElementById("langSeg").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;lang=b.dataset.l;lsSet(LKEY,lang);render()});
// 뒤로 가기로 돌아왔을 때 진행률 다시 읽기
window.addEventListener("pageshow",render);
render();
})();
