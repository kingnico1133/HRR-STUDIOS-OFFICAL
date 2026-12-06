(function(){
"use strict";
const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const fine=window.matchMedia("(hover:hover) and (pointer:fine)").matches;
const firstKey="hrr-premium-first-visit-v1";
let firstVisit=false, introMode="first";
try{firstVisit=!localStorage.getItem(firstKey);if(firstVisit)localStorage.setItem(firstKey,"1");const saved=JSON.parse(localStorage.getItem("hrr-experience-v1")||"{}");if(["first","every","off"].includes(saved.intro))introMode=saved.intro}catch(e){firstVisit=true}
const gameWindow=document.querySelector(".hero .game-window");
if(gameWindow){
 if(introMode==="every"||(introMode==="first"&&firstVisit)){
  const intro=document.createElement("div");intro.className="hrr-first-visit";intro.setAttribute("role","dialog");intro.setAttribute("aria-label","Welcome to HRR Studios");
  intro.innerHTML='<div class="hrr-intro-inner"><div class="hrr-intro-mark" aria-hidden="true">H.</div><div class="hrr-intro-kicker">A NEW KIND OF INDEPENDENT STUDIO</div><h2 class="hrr-intro-title">Welcome to HRR Studios.</h2><div class="hrr-intro-sub">Ideas into experiences.</div><div class="hrr-intro-line"></div><div class="hrr-first-visit-note">YOUR FIRST LOOK AT <span>VOID BREACH</span> IS WAITING.</div></div>';
  document.body.appendChild(intro);
  const finish=()=>{intro.classList.add("leaving");setTimeout(()=>intro.remove(),900)};
  window.setTimeout(finish,reduced?900:2700);
  intro.addEventListener("click",finish,{once:true});
 }else{
  const frame=gameWindow.querySelector("iframe");
  if(frame){const card=document.createElement("div");card.className="hrr-return-card";card.innerHTML='<div class="hrr-return-card-inner"><div class="hrr-return-symbol">H.</div><div class="hrr-card-kicker">HRR STUDIOS / PROJECT 001</div><h3>VOID BREACH</h3><p>Your first-look preview lives on this device. Jump into the full experience whenever you’re ready.</p><a href="void-breach.html">LAUNCH FULL GAME ↗</a></div>';frame.replaceWith(card)}
 }
}
if(fine&&!reduced){
 const cursor=document.createElement("div");cursor.className="hrr-cursor";cursor.innerHTML='<div class="hrr-cursor-dot"></div><div class="hrr-cursor-ring"></div>';document.body.appendChild(cursor);
 window.addEventListener("pointermove",e=>{cursor.style.transform="translate3d("+e.clientX+"px,"+e.clientY+"px,0)"},{passive:true});
 const hover=e=>{const target=e.target.closest("a,button,[role=button],.hrr-project-card");cursor.classList.toggle("is-hover",!!target)};
 document.addEventListener("pointerover",hover,{passive:true});document.addEventListener("pointerout",hover,{passive:true});
 document.querySelectorAll(".button,.hrr-card-link,.brand,.nav-links a,.hrr-settings-trigger").forEach(el=>{
  el.addEventListener("pointermove",e=>{const r=el.getBoundingClientRect(),dx=(e.clientX-r.left-r.width/2)/r.width,dy=(e.clientY-r.top-r.height/2)/r.height;el.style.setProperty("--hrr-mx",(dx*10)+"px");el.style.setProperty("--hrr-my",(dy*8)+"px")},{passive:true});
  el.addEventListener("pointerleave",()=>{el.style.setProperty("--hrr-mx","0px");el.style.setProperty("--hrr-my","0px")});
 });
 document.querySelectorAll(".hrr-project-card,.game-window").forEach(card=>{
  card.addEventListener("pointermove",e=>{const r=card.getBoundingClientRect(),px=(e.clientX-r.left)/r.width,py=(e.clientY-r.top)/r.height;card.style.setProperty("--spot-x",(px*100)+"%");card.style.setProperty("--spot-y",(py*100)+"%");card.style.transform="perspective(1100px) rotateX("+((.5-py)*2.2)+"deg) rotateY("+((px-.5)*3)+"deg) translateY(-3px)"},{passive:true});
  card.addEventListener("pointerleave",()=>{card.style.transform="";card.style.setProperty("--spot-x","50%");card.style.setProperty("--spot-y","50%")});
 });
}
let sequence="",last=0;
const toast=document.createElement("div");toast.className="hrr-easter-toast";toast.textContent="YOU FOUND THE SIGNAL. HRR // 001";document.body.appendChild(toast);
function revealEgg(){toast.classList.add("show");window.setTimeout(()=>toast.classList.remove("show"),2600)}
document.addEventListener("keydown",e=>{if(e.key.length!==1)return;const now=Date.now();sequence=now-last>1300?e.key.toLowerCase():sequence+e.key.toLowerCase();last=now;if(sequence.endsWith("hrr")){revealEgg();sequence=""}});
const mark=document.querySelector(".brand-mark,.wordmark .mark");
if(mark){let taps=0,timer;mark.addEventListener("click",e=>{taps++;clearTimeout(timer);timer=setTimeout(()=>taps=0,1200);if(taps>=5){e.preventDefault();taps=0;revealEgg()}})}
document.querySelectorAll(".hero h1,.hrr-gallery h2,.project h2,.about h2,h1").forEach((el,i)=>{el.classList.add("hrr-headline-reveal");el.style.setProperty("--headline-delay",Math.min(i,4)*120+"ms")});
const headlineObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add("is-in");headlineObserver.unobserve(entry.target)}}),{threshold:.15});
document.querySelectorAll(".hrr-headline-reveal").forEach(el=>headlineObserver.observe(el));
const wipe=document.createElement("div");wipe.className="hrr-page-wipe";wipe.setAttribute("aria-hidden","true");document.body.appendChild(wipe);
document.addEventListener("click",e=>{const a=e.target.closest("a");if(!a||reduced||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.target==="_blank"||a.hasAttribute("download"))return;const href=a.getAttribute("href");if(!href||href.startsWith("#")||href.startsWith("mailto:")||href.startsWith("tel:"))return;let u;try{u=new URL(href,location.href)}catch(_){return}if(u.origin!==location.origin||u.pathname===location.pathname)return;e.preventDefault();wipe.classList.add("active");setTimeout(()=>location.href=u.href,260)});
})();