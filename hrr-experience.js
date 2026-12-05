(function(){
"use strict";
const KEY="hrr-experience-v1",defaults={motion:"cinematic",sound:true};
let settings={...defaults};
try{settings={...defaults,...JSON.parse(localStorage.getItem(KEY)||"{}")}}catch(e){}
if(!["off","soft","cinematic"].includes(settings.motion))settings.motion=defaults.motion;
settings.sound=!!settings.sound;
const root=document.documentElement;
let audioReady=false,audio=null;
const reduced=()=>window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function persist(){try{localStorage.setItem(KEY,JSON.stringify(settings))}catch(e){}}
function tone(freq=620,duration=.045,volume=.018){if(!settings.sound||!audioReady)return;try{audio=audio||new(window.AudioContext||window.webkitAudioContext)();if(audio.state==="suspended")audio.resume();const osc=audio.createOscillator(),gain=audio.createGain();osc.type="sine";osc.frequency.value=freq;gain.gain.setValueAtTime(volume,audio.currentTime);gain.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+duration);osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(audio.currentTime+duration)}catch(e){}}
function unlockAudio(){audioReady=true;window.removeEventListener("pointerdown",unlockAudio);window.removeEventListener("keydown",unlockAudio)}
window.addEventListener("pointerdown",unlockAudio,{once:true});window.addEventListener("keydown",unlockAudio,{once:true});
function apply(){root.dataset.hrrMotion=reduced()?"off":settings.motion;persist()}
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
const loader=document.createElement("div");loader.className="hrr-loader";loader.setAttribute("role","status");loader.setAttribute("aria-label","Loading HRR Studios");loader.innerHTML='<div class="hrr-loader-inner"><div class="hrr-loader-mark">H.</div><div class="hrr-loader-name">HRR STUDIOS</div><div class="hrr-loader-line"></div></div>';document.body.appendChild(loader);
let loaderDone=false;function dismissLoader(){if(loaderDone)return;loaderDone=true;loader.classList.add("done");setTimeout(()=>loader.remove(),550)}
if(document.readyState==="complete")requestAnimationFrame(dismissLoader);else window.addEventListener("load",dismissLoader,{once:true});setTimeout(dismissLoader,2200);
const trigger=document.createElement("button");trigger.className="hrr-settings-trigger";trigger.type="button";trigger.setAttribute("aria-label","Open experience settings");trigger.setAttribute("aria-expanded","false");trigger.textContent="⚙";document.body.appendChild(trigger);
const panel=document.createElement("section");panel.className="hrr-settings-panel";panel.hidden=true;panel.setAttribute("aria-label","Website experience settings");panel.innerHTML='<div class="hrr-settings-head"><strong>EXPERIENCE SETTINGS</strong><button class="hrr-settings-close" type="button" aria-label="Close settings">×</button></div><div class="hrr-setting"><label for="hrr-motion">Animation level</label><select id="hrr-motion"><option value="off">Off — minimal movement</option><option value="soft">Soft — subtle transitions</option><option value="cinematic">Cinematic — full experience</option></select><small>Your choice is saved on this device. Reduced-motion accessibility settings always take priority.</small></div><div class="hrr-setting hrr-switch"><label for="hrr-sound">Sound effects</label><input id="hrr-sound" type="checkbox"></div><p class="hrr-settings-note">Sound is on by default. Browsers require a tap or key press before audio can play.</p><button class="hrr-settings-reset" type="button">Reset settings</button>';document.body.appendChild(panel);
const motion=panel.querySelector("#hrr-motion"),sound=panel.querySelector("#hrr-sound");
function sync(){motion.value=settings.motion;sound.checked=settings.sound;apply()}
function openPanel(open){panel.hidden=!open;trigger.setAttribute("aria-expanded",String(open));if(open)motion.focus()}
trigger.addEventListener("click",()=>{openPanel(panel.hidden);tone(680)});panel.querySelector(".hrr-settings-close").addEventListener("click",()=>openPanel(false));
motion.addEventListener("change",()=>{settings.motion=motion.value;sync();tone(560)});
sound.addEventListener("change",()=>{settings.sound=sound.checked;persist();tone(740)});
panel.querySelector(".hrr-settings-reset").addEventListener("click",()=>{settings={...defaults};sync();tone(520)});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!panel.hidden){openPanel(false);trigger.focus()}});
document.addEventListener("click",e=>{const el=e.target.closest("a,button");if(el&&el!==trigger&&!panel.contains(el))tone(el.matches(".button-primary,.primary")?820:620,.035,.012)});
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