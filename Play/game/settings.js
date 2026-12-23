'use strict';
/* Settings screen, pause, gamepad, sound captions, hit direction and music. Saved in this browser only. */
const SET_KEY='uc_settings_v1';
let SET=cleanSettings((()=>{try{return JSON.parse(localStorage.getItem(SET_KEY))}catch(_){return null}})());
const RAR_NORMAL=RAR.map(r=>r.c.slice()),RAR_CB=[[.75,.75,.75],[.35,.7,.9],[0,.45,.7],[.9,.6,0],[.95,.9,.25]];
let paused=false;
function saveSettings(){localStorage.setItem(SET_KEY,JSON.stringify(SET));applySettings()}
function applySettings(){Q.sens=SET.sens;AU.volume();setLight(LIGHTING[SET.light]);
 RAR.forEach((r,i)=>r.c=(SET.colorblind?RAR_CB:RAR_NORMAL)[i]||r.c);
 // Ultra: full Retina resolution (up to 2x) and a 3072 shadow map; High: 1.5x and 2048; Fast: 1x and 1024. The frame pacer still lowers resolution when frames get slow.
 const qt=SET.quality,hi=qt!=='fast';if(Q.tier!==qt){Q.tier=qt;Q.hi=hi;Q.ultra=qt==='ultra';Q.scale=Math.min(devicePixelRatio||1,qt==='ultra'?2:qt==='high'?1.5:1);POST.ms=hi?4:2;POST.ao=POST.rays=hi;makeShadow(qt==='ultra'?3072:hi?2048:1024);PACE.wait=8;PACE.top=0;paceSet(Q.paced?0:paceLoad(),!!Q.paced);Q.paced=true;if(TEXRES)makeTextures(hi?1024:512)}
 for(const id of['vit','right','tr','feed','compass','hdg','prompt','msg','toast','big','chan','veh','caps','team'])if($(id))$(id).style.zoom=SET.uiScale;
 $('dmg').style.display=SET.damageNumbers?'':'none';$('hurt').style.filter=$('storm').style.filter=`opacity(${SET.flash})`;
 document.body.classList.toggle('calm',SET.reducedMotion);if($('qual'))$('qual').textContent='Graphics: '+({ultra:'Ultra',high:'High'}[SET.quality]||'Fast')}
const KEYNAME=k=>k===' '?'Space':k.length===1?k.toUpperCase():k;
function settingsHTML(){const slider=(k,label,step=.05)=>`<label>${label}<input type="range" data-k="${k}" min="${RANGES[k][0]}" max="${RANGES[k][1]}" step="${step}" value="${SET[k]}"><b>${Math.round(SET[k]*100)/100}</b></label>`;
 const check=(k,label)=>`<label class="ck"><input type="checkbox" data-k="${k}" ${SET[k]?'checked':''}>${label}</label>`;
 const select=(k,label,opts)=>`<label>${label}<select data-k="${k}">${opts.map(([v,n])=>`<option value="${v}" ${SET[k]===v?'selected':''}>${n}</option>`).join('')}</select></label>`;
 return `<div class="sgrid"><div><h3>CONTROLS</h3>${slider('sens','Look sensitivity')}${check('invertX','Invert look left/right')}${check('invertY','Invert look up/down')}${check('toggleAim','Aim: click to toggle')}${check('toggleSprint','Sprint: press to toggle')}${check('holdCrouch','Crouch: hold instead of toggle')}
 <h3>BOTS</h3>${select('botLevel','Bot difficulty',Object.entries(BOT_LEVELS).map(([k,l])=>[k,l.name]))}
 <h3>KEYS <small>click, then press a key</small></h3><div class="kgrid">${Object.keys(SET.keys).map(a=>`<span>${a}</span><button class="alt" data-bind="${a}">${KEYNAME(SET.keys[a])}</button>`).join('')}</div></div>
 <div><h3>ACCESSIBILITY</h3>${slider('uiScale','Interface size')}${check('colorblind','Colour-blind friendly rarity colours')}${check('reducedMotion','Reduced motion (no camera shake)')}${slider('flash','Screen flash strength')}${check('damageNumbers','Damage numbers')}${check('captions','Sound captions')}
 <h3>SOUND</h3>${slider('master','Master')}${slider('sfx','Effects')}${slider('music','Music')}${slider('ambience','Ambience')}
 <h3>PICTURE</h3>${slider('fov','Field of view',.02)}${select('light','Time and weather',Object.entries(LIGHTING).map(([k,l])=>[k,l.name]))}${select('quality','Quality',[['ultra','Ultra'],['high','High'],['fast','Fast']])}
 <p><button class="alt" id="s-reset">Reset to defaults</button></p></div></div>`}
function bindSettings(el){const draw=()=>{el.innerHTML=settingsHTML();bindSettings(el)};
 el.querySelectorAll('[data-k]').forEach(i=>i.oninput=()=>{const k=i.dataset.k;SET[k]=i.type==='checkbox'?i.checked:i.type==='range'?+i.value:i.value;SET=cleanSettings(SET);if(i.type==='range')i.nextElementSibling.textContent=SET[k];saveSettings()});
 el.querySelectorAll('[data-bind]').forEach(b=>b.onclick=()=>{b.textContent='press a key…';const h=e=>{e.preventDefault();e.stopImmediatePropagation();removeEventListener('keydown',h,true);const k=e.key.toLowerCase(),a=b.dataset.bind;
   if(k!=='escape'){if('123456'.includes(k)||k==='shift'&&a!=='crouch')toastMenu(`${KEYNAME(k)} is already used by the game`);else{const other=Object.keys(SET.keys).find(x=>x!==a&&SET.keys[x]===k);if(other)SET.keys[other]=SET.keys[a];SET.keys[a]=k;saveSettings()}}draw()};addEventListener('keydown',h,true)});
 const r=el.querySelector('#s-reset');if(r)r.onclick=()=>{SET=cleanSettings({mode:SET.mode});saveSettings();draw()}}
// ---------- pause (offline, so the match really stops)
let pausedAt=0;
function setPaused(v){if(v&&(!S||S.over))return;if(v)pausedAt=performance.now();paused=v;$('pause').hidden=!v;if(v){keys={};mouse.l=mouse.r=false;unlockPointer();$('pbody').innerHTML='';AU.c&&AU.c.suspend()}else{AU.c&&AU.c.resume();lockPointer()}}
function initPause(){$('p-resume').onclick=()=>setPaused(false);$('p-set').onclick=()=>{$('pbody').innerHTML=settingsHTML();bindSettings($('pbody'))};
 $('p-quit').onclick=()=>{setPaused(false);unlockPointer();leaveMatch()};
 addEventListener('keydown',e=>{if((e.key==='Escape'||e.key.toLowerCase()==='p')&&S&&!S.over&&!(e.key==='Escape'&&paused&&performance.now()-pausedAt<400)){e.preventDefault();setPaused(!paused)}});
 document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&S&&!S.over&&!paused)setPaused(true)})}
function leaveMatch(){S.over=true;document.body.classList.remove('playing');$('menu').hidden=false;$('hud').hidden=true;$('res').innerHTML='';AU.engine(false,0);AU.setWind(0);showPass()}
// ---------- gamepad: standard layout. Left stick move, right stick look, triggers aim and fire.
const PAD={was:[]};
function pollPad(dt){const g=navigator.getGamepads&&[...navigator.getGamepads()].find(p=>p&&p.connected);if(!g)return;const dz=v=>Math.abs(v)<.18?0:v,btn=i=>!!(g.buttons[i]&&g.buttons[i].pressed),edge=i=>btn(i)&&!PAD.was[i];
 if(edge(9)&&S&&!S.over)setPaused(!paused);
 if(S&&!S.over&&!paused){const ax=dz(g.axes[0]),ay=dz(g.axes[1]);if(ax||ay||PAD.moving){keys.a=ax<-.35;keys.d=ax>.35;keys.w=ay<-.35;keys.s=ay>.35;PAD.moving=!!(ax||ay)}
  look.dx+=dz(g.axes[2])*dt*900;look.dy+=dz(g.axes[3])*dt*700;
  if(btn(7)||PAD.was[7])mouse.l=btn(7);if(btn(6)||PAD.was[6])mouse.r=btn(6);if(btn(10)||PAD.was[10])keys.shift=btn(10);
  const tap={0:'jump',2:'reload',3:'use',1:'crouch',13:'heal',12:'map',8:'build',11:'pickaxe'};
  for(const i in tap)if(edge(+i))dispatchEvent(new KeyboardEvent('keydown',{key:SET.keys[tap[i]]}));else if(!btn(+i)&&PAD.was[i])dispatchEvent(new KeyboardEvent('keyup',{key:SET.keys[tap[i]]}));
  if(edge(4)||edge(5))dispatchEvent(new WheelEvent('wheel',{deltaY:edge(5)?1:-1}))}
 PAD.was=g.buttons.map(b=>b.pressed)}
// ---------- captions and the direction you were hit from
const capList=[];
function relDir(x,z){const p=S.p,a=Math.atan2(x-p.x,z-p.z)-p.yaw,d=Math.atan2(Math.sin(a),Math.cos(a));return Math.abs(d)<.8?'ahead':Math.abs(d)>2.35?'behind':d>0?'left':'right'}
function caption(text,pos){if(!S||!SET.captions)return;const t=pos?`${text} · ${relDir(pos[0],pos[2])}`:text,old=capList.find(c=>c.t===t);if(old){old.at=S.t;return}capList.unshift({t,at:S.t});capList.length=Math.min(capList.length,4)}
function drawCaptions(){const h=capList.filter(c=>S.t-c.at<1.6&&S.t>=c.at).map(c=>`<div>${c.t}</div>`).join('');if($('caps').innerHTML!==h)$('caps').innerHTML=h;
 const el=$('dirhit'),show=S.hurtFrom&&S.t-S.hurtT<1.2&&!S.p.dead;el.style.opacity=show?clamp(1.2-(S.t-S.hurtT),0,1):0;
 if(show){const p=S.p,a=Math.atan2(S.hurtFrom[0]-p.x,S.hurtFrom[1]-p.z)-p.yaw;el.style.transform=`rotate(${-a}rad)`}}
// ---------- music: a small original generator that follows the moment
const MUSIC={t:0,step:0,state:'menu',
 pick(){if(!S||S.over)return'menu';if(S.p.state!=='ground')return'drop';if(S.t-S.hurtT<6||S.t-S.hitT<6)return'fight';if(S.ring.i>=4)return'final';return'calm'},
 tick(dt){if(!AU.c||SET.music<=0||paused)return;this.t-=dt;if(this.t>0)return;this.state=this.pick();
  const M={menu:[.5,[0,7,12,7,3,10,15,10],196,'triangle',.07],drop:[.28,[0,4,7,12,7,4],220,'triangle',.08],calm:[1.1,[0,7,10,12,5,3],147,'sine',.05],fight:[.2,[0,0,3,0,5,0,6,5],98,'sawtooth',.045],final:[.24,[0,1,0,7,0,1,8,7],110,'square',.035]}[this.state];
  const[gap,notes,root,type,vol]=M;this.t=gap;const n=notes[this.step++%notes.length],f=root*Math.pow(2,n/12),c=AU.c,t=c.currentTime,o=c.createOscillator(),g=c.createGain(),lp=c.createBiquadFilter();
  o.type=type;o.frequency.value=f;lp.type='lowpass';lp.frequency.value=1400;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.02);g.gain.exponentialRampToValueAtTime(.0004,t+gap*2.4);o.connect(lp);lp.connect(g);g.connect(AU.bus.music);o.start(t);o.stop(t+gap*2.5)}};
