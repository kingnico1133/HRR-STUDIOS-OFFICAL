(function(){
"use strict";
const KEY="hrr-experience-v1",defaults={motion:"cinematic",intro:"first",theme:"system"};
let settings={...defaults};
try{settings={...defaults,...JSON.parse(localStorage.getItem(KEY)||"{}")}}catch(e){}
if(!["off","soft","cinematic"].includes(settings.motion))settings.motion=defaults.motion;
if(!["first","every","off"].includes(settings.intro))settings.intro=defaults.intro;
if(!["system","light","dark"].includes(settings.theme))settings.theme=defaults.theme;

const root=document.documentElement;
let audioReady=false,audio=null;
const reduced=()=>window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function persist(){try{localStorage.setItem(KEY,JSON.stringify(settings))}catch(e){}}
function apply(){root.dataset.hrrMotion=reduced()?"off":settings.motion;applyTheme();persist()}
const colorScheme=window.matchMedia("(prefers-color-scheme: light)");
function applyTheme(){const effective=settings.theme==="system"?(colorScheme.matches?"light":"dark"):settings.theme;root.dataset.hrrTheme=effective;root.dataset.hrrThemeChoice=settings.theme;document.documentElement.style.colorScheme=effective;const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute("content",effective==="light"?"#f2f4f7":"#09090b");const favicon=document.querySelector('link[rel="icon"][type="image/svg+xml"]:not([media])');if(favicon)favicon.href=effective==="light"?"./assets/hrr-studios-icon-light.svg?v=5":"./assets/hrr-studios-icon-dark.svg?v=7";const themeIcon=document.querySelector(".hrr-theme-icon");if(themeIcon){themeIcon.textContent=effective==="light"?"☀":"☾";themeIcon.setAttribute("aria-label",effective==="light"?"Light appearance":"Dark appearance");themeIcon.classList.remove("is-changing");void themeIcon.offsetWidth;themeIcon.classList.add("is-changing");}}
if(colorScheme.addEventListener)colorScheme.addEventListener("change",()=>{if(settings.theme==="system"){root.classList.add("hrr-theme-transitioning");applyTheme();window.setTimeout(()=>root.classList.remove("hrr-theme-transitioning"),750)}});else if(colorScheme.addListener)colorScheme.addListener(()=>{if(settings.theme==="system"){root.classList.add("hrr-theme-transitioning");applyTheme();window.setTimeout(()=>root.classList.remove("hrr-theme-transitioning"),750)}});
apply();
const atmosphere=document.createElement("div");atmosphere.className="hrr-atmosphere";atmosphere.setAttribute("aria-hidden","true");atmosphere.innerHTML='<i class="hrr-orb one"></i><i class="hrr-orb two"></i><i class="hrr-grain"></i>';document.body.prepend(atmosphere);
const glow=document.createElement("div");glow.className="hrr-pointer-glow";glow.setAttribute("aria-hidden","true");document.body.appendChild(glow);
const progress=document.createElement("div");progress.className="hrr-progress";progress.innerHTML="<span></span>";document.body.appendChild(progress);
const progressBar=progress.firstElementChild;
let scrollQueued=false;
function updateScroll(){const max=document.documentElement.scrollHeight-innerHeight;progressBar.style.transform="scaleX("+ (max>0?scrollY/max:0)+")";scrollQueued=false}
window.addEventListener("scroll",()=>{if(!scrollQueued){scrollQueued=true;requestAnimationFrame(updateScroll)}},{passive:true});updateScroll();
if(matchMedia("(hover:hover) and (pointer:fine)").matches&&!reduced()){
 let px=innerWidth/2,py=innerHeight/2,gx=px,gy=py;
 window.addEventListener("pointermove",e=>{px=e.clientX;py=e.clientY},{passive:true});
 function moveGlow(){gx+=(px-gx)*.12;gy+=(py-gy)*.12;glow.style.left=gx+"px";glow.style.top=gy+"px";requestAnimationFrame(moveGlow)}moveGlow();
}
const trigger=document.createElement("button");trigger.className="hrr-settings-trigger";trigger.type="button";trigger.setAttribute("aria-label","Open experience settings");trigger.setAttribute("aria-expanded","false");trigger.textContent="⚙";document.body.appendChild(trigger);
const panel=document.createElement("section");panel.className="hrr-settings-panel";panel.hidden=true;panel.setAttribute("aria-label","Website experience settings");panel.innerHTML='<div class="hrr-settings-head"><strong>EXPERIENCE SETTINGS</strong><button class="hrr-settings-close" type="button" aria-label="Close settings">×</button></div><div class="hrr-setting"><label for="hrr-theme"><span class="hrr-theme-icon" aria-hidden="true">☾</span> Appearance</label><select id="hrr-theme"><option value="system">System — match my device</option><option value="light">Light mode</option><option value="dark">Dark mode</option></select><small>Choose the website appearance. Your selection is saved on this device.</small></div><div class="hrr-setting"><label for="hrr-motion">Animation level</label><select id="hrr-motion"><option value="off">Off — minimal movement</option><option value="soft">Soft — subtle transitions</option><option value="cinematic">Cinematic — full experience</option></select><small>Your choice is saved on this device. Reduced-motion accessibility settings always take priority.</small></div><div class="hrr-setting"><label for="hrr-intro-mode">HRR welcome intro</label><select id="hrr-intro-mode"><option value="first">First visit only</option><option value="every">Every time I visit</option><option value="off">Never show it</option></select><small>Controls the animated HRR logo welcome screen. VOID BREACH preview remains a first-visit feature.</small></div><button class="hrr-settings-reset" type="button">Reset settings</button>';document.body.appendChild(panel);
const theme=panel.querySelector("#hrr-theme"),motion=panel.querySelector("#hrr-motion"),introMode=panel.querySelector("#hrr-intro-mode");
function sync(){theme.value=settings.theme;motion.value=settings.motion;introMode.value=settings.intro;apply()}
function openPanel(open){panel.hidden=!open;trigger.setAttribute("aria-expanded",String(open));if(open)motion.focus()}
trigger.addEventListener("click",()=>openPanel(panel.hidden));panel.querySelector(".hrr-settings-close").addEventListener("click",()=>openPanel(false));
theme.addEventListener("change",()=>{root.classList.add("hrr-theme-transitioning");settings.theme=theme.value;sync();window.setTimeout(()=>root.classList.remove("hrr-theme-transitioning"),750)});
motion.addEventListener("change",()=>{settings.motion=motion.value;sync()});
introMode.addEventListener("change",()=>{settings.intro=introMode.value;sync()});

panel.querySelector(".hrr-settings-reset").addEventListener("click",()=>{settings={...defaults};sync()});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!panel.hidden){openPanel(false);trigger.focus()}});
const revealItems=document.querySelectorAll(".project,.about,.updates,.footer,.hrr-project-card,.hrr-gallery-head,.game-window,.project-header");
revealItems.forEach((el,i)=>{el.classList.add("hrr-reveal");el.style.setProperty("--hrr-delay",Math.min(i%5,4)*85+"ms")});
if("IntersectionObserver"in window){const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add("visible");observer.unobserve(entry.target)}}),{threshold:.08,rootMargin:"0px 0px -35px 0px"});revealItems.forEach(el=>observer.observe(el))}else revealItems.forEach(el=>el.classList.add("visible"));
if(!reduced()&&matchMedia("(hover:hover) and (pointer:fine)").matches){
 document.querySelectorAll(".button,.btn,.primary,.hrr-settings-trigger").forEach(el=>{
  el.addEventListener("pointermove",e=>{const r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;const strength=el.classList.contains("hrr-settings-trigger")?5:8;el.style.setProperty("--hrr-mx",(x*strength)+"px");el.style.setProperty("--hrr-my",(y*strength)+"px")});
  el.addEventListener("pointerleave",()=>{el.style.setProperty("--hrr-mx","0px");el.style.setProperty("--hrr-my","0px")});
 });
 document.querySelectorAll(".hrr-project-card,.game-window").forEach(card=>{
  card.addEventListener("pointermove",e=>{const r=card.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;card.style.setProperty("--spot-x",(x*100)+"%");card.style.setProperty("--spot-y",(y*100)+"%");if(settings.motion==="cinematic"){card.style.transform="perspective(900px) rotateX("+((.5-y)*3)+"deg) rotateY("+((x-.5)*4)+"deg) translateY(-4px)"}});
  card.addEventListener("pointerleave",()=>{card.style.transform="";card.style.setProperty("--spot-x","50%");card.style.setProperty("--spot-y","50%")});
 });
}
const wipe=document.createElement("div");wipe.className="hrr-page-wipe";wipe.setAttribute("aria-hidden","true");document.body.appendChild(wipe);
document.addEventListener("click",e=>{const link=e.target.closest("a");if(!link||reduced()||settings.motion==="off"||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;const href=link.getAttribute("href");if(!href||href.startsWith("#")||href.startsWith("mailto:")||href.startsWith("tel:")||link.target==="_blank"||link.hasAttribute("download"))return;let url;try{url=new URL(href,location.href)}catch(_){return}if(url.origin!==location.origin||url.pathname===location.pathname&&url.hash)return;e.preventDefault();wipe.classList.add("active");setTimeout(()=>location.href=url.href,230)});
sync();
})();