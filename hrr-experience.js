(function(){
"use strict";
const KEY="hrr-experience-v1";
const defaults={motion:"cinematic",sound:true};
let settings={...defaults};
try{settings={...defaults,...JSON.parse(localStorage.getItem(KEY)||"{}")}}catch(e){}
const validMotion=["off","soft","cinematic"];
if(!validMotion.includes(settings.motion))settings.motion=defaults.motion;
settings.sound=!!settings.sound;
document.documentElement.dataset.hrrMotion=settings.motion;
let audioReady=false,ctx=null;
function persist(){try{localStorage.setItem(KEY,JSON.stringify(settings))}catch(e){}}
function tone(freq=620,duration=.045,volume=.025){if(!settings.sound||!audioReady)return;try{ctx=ctx||new(window.AudioContext||window.webkitAudioContext)();if(ctx.state==="suspended")ctx.resume();const o=ctx.createOscillator(),g=ctx.createGain();o.type="sine";o.frequency.value=freq;g.gain.setValueAtTime(volume,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+duration);o.connect(g);g.connect(ctx.destination);o.start();o.stop(ctx.currentTime+duration)}catch(e){}}
function enableAudio(){audioReady=true;if(settings.sound)tone(520,.035,.012);window.removeEventListener("pointerdown",enableAudio);window.removeEventListener("keydown",enableAudio)}
window.addEventListener("pointerdown",enableAudio,{once:true});window.addEventListener("keydown",enableAudio,{once:true});
const loader=document.createElement("div");loader.className="hrr-loader";loader.setAttribute("aria-label","Loading HRR Studios");loader.innerHTML='<div class="hrr-loader-inner"><div class="hrr-loader-mark">H.</div><div class="hrr-loader-name">HRR STUDIOS</div><div class="hrr-loader-line"></div></div>';document.body.appendChild(loader);
function dismissLoader(){loader.classList.add("done");window.setTimeout(()=>loader.remove(),550)}
if(document.readyState==="complete")requestAnimationFrame(dismissLoader);else window.addEventListener("load",dismissLoader,{once:true});
const trigger=document.createElement("button");trigger.className="hrr-settings-trigger";trigger.type="button";trigger.setAttribute("aria-label","Open experience settings");trigger.setAttribute("aria-expanded","false");trigger.textContent="⚙";document.body.appendChild(trigger);
const panel=document.createElement("section");panel.className="hrr-settings-panel";panel.hidden=true;panel.setAttribute("aria-label","Website experience settings");panel.innerHTML='<div class="hrr-settings-head"><strong>EXPERIENCE SETTINGS</strong><button class="hrr-settings-close" type="button" aria-label="Close settings">×</button></div><div class="hrr-setting"><label for="hrr-motion">Animation level</label><select id="hrr-motion"><option value="off">Off — minimal movement</option><option value="soft">Soft — subtle transitions</option><option value="cinematic">Cinematic — full experience</option></select><small>Choose how animated the website feels. Your device reduced-motion preference is always respected.</small></div><div class="hrr-setting hrr-switch"><label for="hrr-sound">Sound effects</label><input id="hrr-sound" type="checkbox"></div><p class="hrr-settings-note">Sound is on by default. Browsers require a tap or key press before they allow audio to play.</p><button class="hrr-settings-reset" type="button">Reset settings</button>';document.body.appendChild(panel);
const motion=panel.querySelector("#hrr-motion"),sound=panel.querySelector("#hrr-sound");
function apply(){const reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;document.documentElement.dataset.hrrMotion=reduced?"off":settings.motion;motion.value=settings.motion;sound.checked=settings.sound;persist()}
function openPanel(open){panel.hidden=!open;trigger.setAttribute("aria-expanded",String(open));if(open)motion.focus()}
trigger.addEventListener("click",()=>{openPanel(panel.hidden);tone(680)});panel.querySelector(".hrr-settings-close").addEventListener("click",()=>openPanel(false));
motion.addEventListener("change",()=>{settings.motion=motion.value;apply();tone(560)});
sound.addEventListener("change",()=>{settings.sound=sound.checked;persist();tone(740)});
panel.querySelector(".hrr-settings-reset").addEventListener("click",()=>{settings={...defaults};apply();tone(520)});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!panel.hidden){openPanel(false);trigger.focus()}});
document.addEventListener("click",e=>{const el=e.target.closest("a,button");if(el&&el!==trigger&&!panel.contains(el))tone(el.matches(".button-primary,.primary")?820:620,.04,.018)});
const reveals=document.querySelectorAll(".project,.about,.updates,.footer,.hrr-project-card");reveals.forEach(el=>el.classList.add("hrr-reveal"));
if("IntersectionObserver"in window){const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add("visible");observer.unobserve(entry.target)}}),{threshold:.08});reveals.forEach(el=>observer.observe(el))}else reveals.forEach(el=>el.classList.add("visible"));
apply();
})();