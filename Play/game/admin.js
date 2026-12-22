'use strict';
/* Hidden admin panel. Press "/" to open the command box, then type:  /admin login <code>
   The code is kept only as a SHA-256 fingerprint, so it is not readable in this file, but this is a cheat code, not security:
   everything here runs in the player's own browser.
   Cheats that change a match work in offline matches only; online, the server decides health, ammo and hits and ignores them.
   Credits, unlocks and battle-pass XP change this browser's own save (the shop is local; nothing online uses them).
   Other commands: /admin (reopen after logging in), /admin logout. */
const ADMIN={hash:'1ccfca58fab8976c024e9a88dbdb88a1276c38bff47eab0785a6c69a9701e4ba',on:false,
 cheats:{god:false,ammo:false,rapid:false,oneshot:false,speed:false,jump:false,freeze:false,invis:false},speedK:1.8,jumpK:1.8,rapidK:.3};
// SHA-256 (FIPS 180-4), small and synchronous, so it also works where crypto.subtle is missing (plain http on a network address)
function sha256hex(str){const K=[],H=[];let n=2,c=0;const fr=x=>(x-Math.floor(x))*4294967296|0;
 while(c<64){let p=true;for(let d=2;d*d<=n;d++)if(n%d===0){p=false;break}if(p){if(c<8)H[c]=fr(Math.pow(n,1/2));K[c]=fr(Math.pow(n,1/3));c++}n++}
 const b=Array.from(new TextEncoder().encode(str)),L=b.length*8;b.push(0x80);while(b.length%64!==56)b.push(0);for(let i=7;i>=0;i--)b.push(i>3?0:(L>>>(i*8))&255);
 const r=(x,k)=>(x>>>k)|(x<<(32-k)),W=new Array(64);
 for(let o=0;o<b.length;o+=64){for(let i=0;i<16;i++)W[i]=(b[o+i*4]<<24)|(b[o+i*4+1]<<16)|(b[o+i*4+2]<<8)|b[o+i*4+3];
  for(let i=16;i<64;i++){const s0=r(W[i-15],7)^r(W[i-15],18)^(W[i-15]>>>3),s1=r(W[i-2],17)^r(W[i-2],19)^(W[i-2]>>>10);W[i]=(W[i-16]+s0+W[i-7]+s1)|0}
  let[a,b2,c2,d,e,f,g,h]=H;for(let i=0;i<64;i++){const t1=(h+(r(e,6)^r(e,11)^r(e,25))+((e&f)^(~e&g))+K[i]+W[i])|0,t2=((r(a,2)^r(a,13)^r(a,22))+((a&b2)^(a&c2)^(b2&c2)))|0;h=g;g=f;f=e;e=(d+t1)|0;d=c2;c2=b2;b2=a;a=(t1+t2)|0}
  [a,b2,c2,d,e,f,g,h].forEach((v,i)=>H[i]=(H[i]+v)|0)}
 return H.map(v=>(v>>>0).toString(16).padStart(8,'0')).join('')}

// ---- the command box
function adminCmd(text){const t=text.trim(),m=t.match(/^\/admin(?:\s+(\w+))?(?:\s+(.+))?$/i);if(!m)return false;const verb=(m[1]||'').toLowerCase();
 if(verb==='login'){if(sha256hex((m[2]||'').trim())===ADMIN.hash){ADMIN.on=true;adminPanel(true);adminToast('Admin panel unlocked')}else adminToast('Unknown command');return true}
 if(verb==='logout'){ADMIN.on=false;for(const k in ADMIN.cheats)ADMIN.cheats[k]=false;adminPanel(false);adminToast('Logged out; cheats off');return true}
 if(!verb&&ADMIN.on){adminPanel(true);return true}
 adminToast('Unknown command');return true}
function adminToast(s){if(S&&!S.over&&typeof toast==='function')toast(s);else if(typeof toastMenu==='function')toastMenu(s)}
function adminBox(){let el=document.getElementById('cmdbox');if(el){el.hidden=false;el.querySelector('input').focus();return}
 el=document.createElement('div');el.id='cmdbox';el.innerHTML='<input spellcheck="false" autocomplete="off" placeholder="Type a command">';document.body.appendChild(el);const inp=el.querySelector('input');
 inp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){const v=inp.value;inp.value='';el.hidden=true;inp.blur();if(v.trim())adminCmd(v.startsWith('/')?v:'/'+v)}else if(e.key==='Escape'){inp.value='';el.hidden=true;inp.blur()}});
 inp.addEventListener('blur',()=>setTimeout(()=>{el.hidden=true},120));if(document.exitPointerLock)document.exitPointerLock();inp.focus()}
addEventListener('keydown',e=>{if(e.key==='/'&&!(e.target&&/input|textarea|select/i.test(e.target.tagName))){e.preventDefault();e.stopImmediatePropagation();if(document.exitPointerLock)document.exitPointerLock();adminBox()}},true);

// ---- the panel
const offlineOnly=()=>{if(S&&S.net){adminToast('Online the server decides this: offline matches only');return false}return true};
const inMatch=()=>{if(!S||S.over||!S.p){adminToast('Start a match first');return false}return offlineOnly()};
const ADMIN_ACTIONS={
 credits:v=>{const n=Math.floor(+v);if(!(n>0)||n>1e9){adminToast('Type an amount from 1 to 1,000,000,000');return}LK.credits+=n;lkSave();if(typeof renderShop==='function'&&$('t-shop')&&!$('t-shop').hidden)renderShop();adminToast(`+${n.toLocaleString()} ◆ credits`)},
 xp:v=>{const n=Math.floor(+v);if(!(n>0)||n>1e8){adminToast('Type an amount from 1 to 100,000,000');return}const k='uc_xp3d';localStorage.setItem(k,(+localStorage.getItem(k)||0)+n);adminToast(`+${n.toLocaleString()} battle pass XP`)},
 unlock:()=>{for(const id of GUNS)LK.owned[id]=Math.max(LK.owned[id]??0,4);if(typeof MODEL_OUTFITS!=='undefined')for(const o of MODEL_OUTFITS)LK.skins[o.id]=1;if(typeof MASKS!=='undefined')for(const m of MASKS)LK.masks[m.id]=1;lkSave();adminToast('All weapons (Legendary), skins and masks unlocked')},
 heal:()=>{if(!inMatch())return;S.p.hp=100;S.p.sh=100;adminToast('Health and shield full')},
 legendary:()=>{if(!inMatch())return;for(const s of S.p.slots)if(GUN[s.n]){s.r=4;s.ammo=GUN[s.n].mag}adminToast('Loadout upgraded to Legendary')},
 teleport:()=>{if(!inMatch())return;const p=S.p,e=S.camEye||[p.x,p.y+1.6,p.z],f=camFwd(p),r=cast(e,f,600,p),d=Math.min(r.t,600)-1.5,x=e[0]+f[0]*d,z=e[2]+f[2]*d;
  p.x=x;p.z=z;p.y=Math.max(ground(x,z),e[1]+f[1]*d);p.vx=p.vz=p.vy=0;adminToast(`Teleported ${Math.round(d)} m`)},
 elim:()=>{if(!inMatch())return;let n=0;const wn=(S.p.slots[S.p.cur]||{}).n||'pickaxe';for(const u of S.units)if(u.bot&&!u.dead&&(u.team==null||u.team!==S.p.team)){hurt(u,99999,S.p,true,wn);n++}adminToast(`Eliminated ${n} bots`)},
 drop:()=>{if(!inMatch())return;if(typeof callDrop!=='function'){adminToast('No supply drops in this mode');return}const d=callDrop();if(d){d.x=S.p.x+6;d.z=S.p.z+6;adminToast('Supply drop incoming next to you')}},
 light:()=>{const ks=Object.keys(LIGHTING),i=(ks.indexOf(SET.light)+1)%ks.length;SET.light=ks[i];setLight(LIGHTING[SET.light]);adminToast('Time of day: '+SET.light)}};
const ADMIN_TOGGLES=[['god','God mode','Take no damage'],['ammo','Infinite ammo','Never reload'],['rapid','Rapid fire','Fire about 3 times faster'],['oneshot','One-shot kills','Any hit eliminates'],
 ['speed','Speed boost','Move 1.8 times faster'],['jump','Super jump','Jump much higher'],['freeze','Freeze bots','Bots stand still and hold fire'],['invis','Invisible to bots','Bots do not see you']];
function adminPanel(show){let el=document.getElementById('adminp');if(!show){if(el)el.hidden=true;return}
 if(!el){el=document.createElement('div');el.id='adminp';document.body.appendChild(el)}el.hidden=false;
 el.innerHTML=`<div class="ah"><b>ADMIN</b><span>cheats in offline matches · /admin logout</span><button data-x>✕</button></div>
 <div class="ar"><label>Diamonds (credits)</label><input type="number" min="1" step="1" value="10000" data-in="credits"><button data-do="credits">ADD</button></div>
 <div class="ar"><label>Battle pass XP</label><input type="number" min="1" step="1" value="20000" data-in="xp"><button data-do="xp">ADD</button></div>
 <div class="ag">${ADMIN_TOGGLES.map(([k,n,d])=>`<label class="at" title="${d}"><input type="checkbox" data-t="${k}" ${ADMIN.cheats[k]?'checked':''}><span>${n}</span></label>`).join('')}</div>
 <div class="ab">${[['heal','Full health + shield'],['legendary','Legendary loadout'],['teleport','Teleport to crosshair'],['elim','Eliminate all bots'],['drop','Supply drop here'],['unlock','Unlock everything'],['light','Change time of day']].map(([k,n])=>`<button data-do="${k}">${n}</button>`).join('')}</div>`;
 el.querySelector('[data-x]').onclick=()=>adminPanel(false);
 el.querySelectorAll('[data-t]').forEach(c=>c.onchange=()=>{const k=c.dataset.t;if(c.checked&&S&&S.net){c.checked=false;offlineOnly();return}ADMIN.cheats[k]=c.checked;adminToast(`${ADMIN_TOGGLES.find(t=>t[0]===k)[1]} ${c.checked?'on':'off'}`)});
 el.querySelectorAll('[data-do]').forEach(b=>b.onclick=()=>{const k=b.dataset.do,inp=el.querySelector(`[data-in="${k}"]`);ADMIN_ACTIONS[k](inp?inp.value:undefined)});
 el.querySelectorAll('input').forEach(i=>i.addEventListener('keydown',e=>e.stopPropagation()))}

// ---- what the toggles do (offline matches; S.net turns them all off)
const cheat=k=>ADMIN.on&&ADMIN.cheats[k]&&S&&!S.net;
const _admHurt=hurt;hurt=function(u,d,by,...r){if(S&&u===S.p&&cheat('god'))return;if(S&&by===S.p&&u!==S.p&&cheat('oneshot'))d=99999;return _admHurt.call(this,u,d,by,...r)};
const _admFire=fire;fire=function(u,aim){if(S&&u===S.p&&cheat('ammo')){const w=u.slots[u.cur];if(w&&GUN[w.n]){w.ammo=Math.max(w.ammo,1);u.rl=0}}const ok=_admFire.call(this,u,aim);
 if(ok&&S&&u===S.p){if(cheat('rapid'))u.cd*=ADMIN.rapidK;if(cheat('ammo')){const w=u.slots[u.cur];if(w&&GUN[w.n])w.ammo=GUN[w.n].mag}}return ok};
const _admWalk=walkSpeed;walkSpeed=function(p,...r){const v=_admWalk.call(this,p,...r);return S&&p===S.p&&cheat('speed')?v*ADMIN.speedK:v};
const _admStep=step;step=function(dt){const s=S,p=s&&s.p,keep=cheat('freeze')?s.units.filter(u=>u.bot&&!u.dead).map(u=>[u,u.x,u.y,u.z]):null;
 _admStep.call(this,dt);
 if(keep)for(const[u,x,y,z]of keep){u.x=x;u.y=y;u.z=z;u.vx=u.vz=0;u.cd=Math.max(u.cd||0,.3);u.burstQ=0}
 if(p){if(cheat('jump')&&p.air&&p.vy>5&&(p._admVy??0)<1)p.vy*=ADMIN.jumpK;p._admVy=p.vy} // a jump has just started: launch it higher
 if(p&&cheat('invis'))for(const u of s.units)if(u.bot){if(u.tgt===p){u.tgt=null;u.seen=0}if(u.lastBy===p)u.lastBy=null;u.heard=null}};
