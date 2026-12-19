/* 도감 도우미 광고 (Google AdSense). 화면 아래(백업 코드 위)에 광고 칸 하나.
   - 광고가 안 채워지면(승인 전·재고 없음) 칸을 통째로 숨긴다.
   - 자동 광고는 AdSense 사이트 설정(lumipomi.com)에서 켜면 이 스크립트만으로 나온다.
   - SLOT 은 AdSense 디스플레이 광고 단위 번호. 도감 전용 단위를 만들면 여기만 바꾸면 된다. */
(function(){
"use strict";
const CLIENT="ca-pub-4141948233538670", SLOT="8959334366";
const LABEL={ko:"광고",ja:"広告",en:"Ad"};
function lang(){const l=document.documentElement.lang;return LABEL[l]?l:"ko"}
function add(){
  const wrap=document.querySelector(".wrap");if(!wrap||document.getElementById("dexAd"))return;
  const s=document.createElement("script");s.async=true;s.crossOrigin="anonymous";
  s.src=`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`;
  document.head.append(s);
  const box=document.createElement("div");box.id="dexAd";box.className="dex-ad";
  const label=document.createElement("p");label.className="dex-ad-label";label.textContent=LABEL[lang()];
  const ins=document.createElement("ins");ins.className="adsbygoogle";ins.style.display="block";
  ins.setAttribute("data-ad-client",CLIENT);ins.setAttribute("data-ad-slot",SLOT);
  ins.setAttribute("data-ad-format","auto");ins.setAttribute("data-full-width-responsive","true");
  box.append(label,ins);
  const before=wrap.querySelector(".foot")||wrap.querySelector(".legal");
  if(before)wrap.insertBefore(box,before);else wrap.append(box);
  const obs=new MutationObserver(()=>{const st=ins.getAttribute("data-ad-status");if(!st)return;obs.disconnect();if(st!=="filled")box.remove()});
  obs.observe(ins,{attributes:true,attributeFilter:["data-ad-status"]});
  // 언어를 바꾸면 '광고' 글자도 바꾼다
  new MutationObserver(()=>{label.textContent=LABEL[lang()]}).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
  try{(window.adsbygoogle=window.adsbygoogle||[]).push({})}catch(e){}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",add);else add();
})();
