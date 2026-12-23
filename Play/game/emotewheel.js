'use strict';
/* Picking an emote (browser only). Hold the emote key (Y) for the wheel, point with the mouse or press 1-9, 0, -, =, let go to play.
   A quick tap repeats the last one. While the wheel is open the mouse does not turn the camera. */
const WHEEL={open:false,x:0,y:0,at:0,sel:-1,last:0,tap:.25,dead:28,max:120,keys:'1234567890-='};
const WHEELN=EMOTES.filter(e=>!e.price).length; // the free ones come first in EMOTES; dances from the shop are on B
const wheelOk=()=>S&&!S.over&&!paused&&S.p&&canEmote(S.p);
function wheelBuild(){const el=document.createElement('div');el.id='wheel';el.hidden=true;const n=WHEELN;
 el.innerHTML=EMOTES.slice(0,n).map((e,i)=>{const a=i/n*TURN;return`<div class="we" style="left:${(50+41*Math.sin(a)).toFixed(2)}%;top:${(50-41*Math.cos(a)).toFixed(2)}%"><i>${e.icon}</i><span>${e.name}</span><b>${WHEEL.keys[i]}</b></div>`}).join('')+'<div class="wc0"><strong></strong><small></small></div>';
 document.body.appendChild(el);return el}
let wheelEl=null;
function wheelShow(){if(!wheelEl)wheelEl=wheelBuild();wheelEl.querySelectorAll('.we').forEach((d,i)=>d.classList.toggle('on',i===WHEEL.sel));const e=EMOTES[WHEEL.sel];
 wheelEl.querySelector('strong').textContent=e?e.name:'Emotes';wheelEl.querySelector('small').textContent=e?'let go to play':'point with the mouse'}
function wheelOpen(){WHEEL.open=true;WHEEL.x=WHEEL.y=0;WHEEL.sel=-1;WHEEL.at=performance.now();mouse.l=mouse.r=false;wheelShow();wheelEl.hidden=false}
function wheelClose(play){if(!WHEEL.open)return;WHEEL.open=false;wheelEl.hidden=true;if(!play)return;let i=WHEEL.sel;if(i<0&&performance.now()-WHEEL.at<WHEEL.tap*1000)i=WHEEL.last;if(i>=0)playEmote(i)}
function playEmote(i){const e=EMOTES[i];if(!e)return;if(!wheelOk()){toast('You can only emote while standing');return}WHEEL.last=i;
 if(emote(S.p,e.id)&&S.net&&typeof act==='function')act('emote',{e:i})} // a server that does not know emotes yet just says no: then only you see it
// B: the dance chosen in the shop; again while dancing: the next one you own
const DANCES=EMOTES.filter(e=>e.price),danceOwned=id=>!!(LK.dances&&LK.dances[id]);
function dance(){const own=DANCES.filter(e=>danceOwned(e.id));if(!own.length){toast('Buy a dance in the shop first, then press '+KEYNAME(SET.keys.dance));return}
 const now=S.p.emo&&own.findIndex(e=>e.id===S.p.emo.id),e=now>=0&&now!==null?own[(now+1)%own.length]:own.find(e=>e.id===LK.dance)||own[0],last=WHEEL.last;playEmote(emoteAt(e.id));WHEEL.last=last}
const wheelKey=e=>canonKey(e.key.toLowerCase(),SET.keys);
addEventListener('keydown',e=>{if(e.target&&/input|textarea|select/i.test(e.target.tagName))return;if(WHEEL.open){const i=WHEEL.keys.indexOf(e.key);if(e.key.length===1&&i>=0&&i<WHEELN){e.preventDefault();e.stopImmediatePropagation();WHEEL.sel=i;wheelClose(true);return}if(e.key==='Escape')wheelClose(false)}
 if(wheelKey(e)===DEFAULTS.keys.dance&&!e.repeat&&S&&!S.over&&!paused&&!S.p.dead){dance();return}
 if(wheelKey(e)!==DEFAULTS.keys.emote||e.repeat||WHEEL.open||!S||S.over||paused)return;if(wheelOk())wheelOpen()},true);
addEventListener('keyup',e=>{if(WHEEL.open&&wheelKey(e)===DEFAULTS.keys.emote)wheelClose(true)},true);
addEventListener('blur',()=>wheelClose(false));
addEventListener('mousemove',e=>{if(!WHEEL.open)return;e.stopImmediatePropagation();
 if(document.pointerLockElement){WHEEL.x+=e.movementX;WHEEL.y+=e.movementY;const l=Math.hypot(WHEEL.x,WHEEL.y);if(l>WHEEL.max){WHEEL.x*=WHEEL.max/l;WHEEL.y*=WHEEL.max/l}}else{WHEEL.x=e.clientX-innerWidth/2;WHEEL.y=e.clientY-innerHeight/2}
 const n=WHEELN;WHEEL.sel=Math.hypot(WHEEL.x,WHEEL.y)<WHEEL.dead?-1:(Math.round(Math.atan2(WHEEL.x,-WHEEL.y)/TURN*n)+n)%n;wheelShow()},true);
addEventListener('mousedown',e=>{if(!WHEEL.open)return;e.preventDefault();e.stopImmediatePropagation();wheelClose(WHEEL.sel>=0)},true);
