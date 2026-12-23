'use strict';
/* Menu: PLAY / LOCKER / SHOP. The locker keeps your six-slot loadout, owned weapons and outfit in localStorage.
   Credits are earned in matches and spent here. In-game credits only: there is no real-money purchase anywhere. */
const LK_KEY='uc_locker_v1';
const LK_DEFAULT={credits:2000,owned:{pistol:0,smg:0,ar:0,pump:0,burst:0,dmr:0},slots:['ar','pump','smg','burst','dmr','pistol'],outfit:'coast',masks:{},mask:null,skins:{},dances:{},dance:null};
let LK=(()=>{try{const v=JSON.parse(localStorage.getItem(LK_KEY));if(v&&v.owned&&Array.isArray(v.slots)&&v.slots.length===6)return Object.assign({},LK_DEFAULT,v)}catch(_){}return JSON.parse(JSON.stringify(LK_DEFAULT))})();
const ICONS={},PORTRAITS={};
let portraitsStarted=false;
// the locker shows the converted characters (they replaced the older outfits); the older ones stay only for bots and as fallbacks
const skinOwned=id=>typeof DEFAULT_MODEL==='undefined'||id===DEFAULT_MODEL||!!(LK.skins&&LK.skins[id]);
const lockerOutfits=()=>typeof MODEL_OUTFITS!=='undefined'&&MODEL_OUTFITS.length?OUTFITS.filter(o=>o.model&&skinOwned(o.id)):OUTFITS.slice();
if(!LK.skins)LK.skins={};if(!LK.dances)LK.dances={};
// a saved outfit the player never picked themself (an old one, or Scarlet set by an earlier version) becomes the default soldier
if(typeof MODEL_OUTFITS!=='undefined'&&MODEL_OUTFITS.length&&(!MODEL_OUTFITS.some(o=>o.id===LK.outfit)||!LK.picked||!skinOwned(LK.outfit)))LK.outfit=MODEL_OUTFITS[0].id;
if(!LK.masks)LK.masks={};if(LK.mask&&!(typeof maskOK==='function'&&maskOK(LK.mask)&&LK.masks[LK.mask]))LK.mask=null;
// every character keeps its own mask (LK.maskBy: character -> mask). LK.mask stays the mask of the character worn, which matches and online play read.
// Saves from before keep their one mask on the character they had on.
if(!LK.maskBy){LK.maskBy={};if(LK.mask)LK.maskBy[LK.outfit]=LK.mask}
function syncMask(){const m=LK.maskBy[LK.outfit]||null;LK.mask=m&&typeof maskOK==='function'&&maskOK(m)&&LK.masks[m]?m:null}
syncMask();
const PREVIEWS={}; // locker preview images, by character and mask
const credit=c=>c?`${c.title} by ${String(c.author||'').replace(/\s*\(.*$/,'')} · ${c.license}`:'';
// one character drawn into an image (data URL): view 'body' for portraits, 'head' for the locker preview of its mask. Null if drawing failed.
function unitImage(oid,mask,W,H,view){const tex=gl.createTexture(),rb=gl.createRenderbuffer(),fb=gl.createFramebuffer();let url=null;gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.bindRenderbuffer(gl.RENDERBUFFER,rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,W,H);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);
 try{const look=makeLook(oid,true);look.mask=mask||null;const head=view==='head',u={look,anim:{ph:0,swing:0,kick:0},state:'ground',vx:0,vz:0,x:0,y:0,z:0,yaw:Math.PI-(head?.55:.45),pitch:0,crouch:false,air:false,dead:false,slots:[{n:'pickaxe'},{n:'ar',r:2,ammo:30}],cur:head?0:1,ads:false,chan:null};
  const eye=head?[-.1,1.68,-4]:[0,1.25,-4],hw=head?.3:.6,VP=M4.mul(M4.ortho(-hw,hw,-hw*H/W,hw*H/W,.1,10),M4.look(eye,head?[-.1,1.52,0]:[0,.98,0])) /* head view: framed a little to the character's left so the pickaxe in its right hand stays out of the picture */,px=new Uint8Array(W*H*4);
  gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);use(PM);setU(PM,'uHDR',0);
  for(const[n,v]of[['uVP',VP],['uSun',V3.norm([.4,.6,-.7])],['uSunC',[2.6,2.45,2.2]],['uAmb',LIGHTING.day.amb],['uGnd',LIGHTING.day.gnd],['uSkyH',LIGHTING.day.skyH],['uSkyZ',LIGHTING.day.skyZ],['uEye',eye],['uT',0],['uFog',0],['uExp',1],['uStorm',[0,0,1e6]],['uShOn',0],['uAlpha',1],['uWind',0],['uFlash',[0,0,0,0]]])setU(PM,n,v);
  hiBudget=1;FLATFLOOR=true;drawUnit(PM,u,0,0);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,px);const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),img=g.createImageData(W,H);for(let y=0;y<H;y++)img.data.set(px.subarray((H-1-y)*W*4,(H-y)*W*4),y*W*4);g.putImageData(img,0,0);url=c.toDataURL()}
 catch(e){console.error('character image '+oid,e)}finally{FLATFLOOR=false}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fb);gl.deleteRenderbuffer(rb);gl.deleteTexture(tex);gl.enable(gl.CULL_FACE);setLight(LIGHTING[SET.light]);return url}
function renderPortraits(){if(portraitsStarted||!WORLD_READY)return;portraitsStarted=true;const queue=typeof MODEL_OUTFITS!=='undefined'&&MODEL_OUTFITS.length?OUTFITS.filter(o=>o.model):OUTFITS.slice(),W=160,H=272;
 const next=()=>{const o=queue.shift();if(!o)return;if(S&&!S.over){queue.unshift(o);setTimeout(next,1500);return}
  if(o.model&&typeof modelReady==='function'&&!modelReady({model:o.model})&&!modelFailed(o.model)){queue.push(o);setTimeout(next,250);return}
  const url=unitImage(o.id,null,W,H,'body');if(url)PORTRAITS[o.id]=url;
  const card=document.querySelector(`.of[data-o="${o.id}"]`);if(card&&PORTRAITS[o.id]){const im=card.querySelector('img');if(im)im.src=PORTRAITS[o.id];else card.insertAdjacentHTML('afterbegin',`<img src="${PORTRAITS[o.id]}">`)}const si=document.querySelector(`[data-skimg="${o.id}"]`);if(si&&PORTRAITS[o.id])si.src=PORTRAITS[o.id];setTimeout(next,30)};next()}
// the locker's preview: the character worn, head and shoulders, wearing the mask chosen for it (drawn once its files have loaded)
function lockerPreview(){const img=$('mprevimg');if(!img)return;const key=LK.outfit+'|'+(LK.mask||'');if(PREVIEWS[key]){img.src=PREVIEWS[key];return}
 const o=OUTFITS.find(x=>x.id===LK.outfit),wait=!WORLD_READY||(S&&!S.over)||(o&&o.model&&!modelReady({model:o.model})&&!modelFailed(o.model))||(LK.mask&&typeof maskMeshes==='function'&&!maskMeshes()&&MDL.masks!==false);
 if(wait){setTimeout(()=>{if($('mprevimg')&&$('mprevimg').offsetParent)lockerPreview()},300);return}
 const url=unitImage(LK.outfit,LK.mask,240,300,'head');if(url){PREVIEWS[key]=url;img.src=url}}
function lkSave(){localStorage.setItem(LK_KEY,JSON.stringify(LK));const c=$('cred');if(c)c.textContent=LK.credits.toLocaleString()}
function lockerAddCredits(n){LK.credits+=Math.max(0,n|0);lkSave()}
const rarCss=r=>`rgb(${RAR[r].c.map(v=>v*255|0)})`;
// ---------- offscreen renders of every weapon (side view) and outfit (front view)
function renderIcons(){const W=360,H=160,FH=160,tex=gl.createTexture(),rb=gl.createRenderbuffer(),fb=gl.createFramebuffer();
 gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,FH,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.bindRenderbuffer(gl.RENDERBUFFER,rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,W,FH);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);
 const px=new Uint8Array(W*FH*4),cvs=document.createElement('canvas'),c2=cvs.getContext('2d');
 const shot=(w,h,drawFn,VP,eye,sun)=>{gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);use(PM);setU(PM,'uHDR',0);
  setU(PM,'uVP',VP);setU(PM,'uSun',sun);setU(PM,'uSunC',[2.6,2.45,2.2]);setU(PM,'uEye',eye);setU(PM,'uT',0);setU(PM,'uFog',0);setU(PM,'uExp',1);setU(PM,'uStorm',[0,0,1e6]);setU(PM,'uShOn',0);setU(PM,'uAlpha',1);setU(PM,'uWind',0);setU(PM,'uFlash',[0,0,0,0]);
  drawFn();gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,px);cvs.width=w;cvs.height=h;const img=c2.createImageData(w,h);for(let y=0;y<h;y++)img.data.set(px.subarray((h-1-y)*w*4,(h-y)*w*4),y*w*4);c2.putImageData(img,0,0);return cvs.toDataURL()};
 try{for(const id of GUNS){const m=MB.w[id],[a,b]=m.bb,cz=(a[2]+b[2])/2,cy=(a[1]+b[1])/2,hz=(b[2]-a[2])/2*1.08,hy=Math.max((b[1]-a[1])/2*1.1,hz*H/W);const eye=[-3,cy,cz];
   const VP=M4.mul(M4.ortho(-hz,hz,-hy,hy,.1,10),M4.look(eye,[0,cy,cz]));ICONS[id]=shot(W,H,()=>{drawMesh(PM,m,ID4);if(MB.acc[id])drawMesh(PM,MB.acc[id],ID4,RAR[LK.owned[id]!=null?LK.owned[id]:2].c)},VP,eye,V3.norm([-.6,.7,.35]))}
}
 catch(e){console.error('icon render failed',e)}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fb);gl.deleteRenderbuffer(rb);gl.deleteTexture(tex);gl.enable(gl.CULL_FACE);uiRender()}
// ---------- menu
let uiTab='play',uiSel=null;
function uiInit(){for(const b of document.querySelectorAll('#tabs button'))b.onclick=()=>{uiTab=b.dataset.t;uiRender()};lkSave();uiRender()}
function statBars(g){const dmg=g.dmg*(g.pel||1),rows=[['Damage',Math.min(1,dmg/120)],['Fire rate',Math.min(1,(1/g.rate)/14)],['Range',Math.min(1,g.range/520)],['Magazine',Math.min(1,g.mag/100)]];
 return rows.map(([n,v])=>`<div class="st"><span>${n}</span><i><b style="width:${Math.round(v*100)}%"></b></i></div>`).join('')}
function uiRender(){document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===uiTab));for(const t of['play','locker','shop','career','settings'])$('t-'+t).hidden=uiTab!==t;$('menu').classList.toggle('wide',uiTab!=='play');
 if(uiTab==='locker')renderLocker();if(uiTab==='shop')renderShop();if(uiTab==='career')renderCareer();if(uiTab==='settings'){$('t-settings').innerHTML=settingsHTML();bindSettings($('t-settings'))}}
function weaponCard(id,extra=''){const g=GUN[id],r=LK.owned[id];return`<div class="wc" draggable="${r!=null}" data-id="${id}" style="--r:${r!=null?rarCss(r):'#55606c'}">${ICONS[id]?`<img src="${ICONS[id]}">`:''}<div class="wn">${g.name}</div><div class="wk">${r!=null?RAR[r].n+' · ':''}${g.cls}</div>${extra}</div>`}
function renderLocker(){const el=$('t-locker');renderPortraits();
 el.innerHTML=`<h3>LOADOUT <small>drag weapons into the six slots, or click a weapon and then a slot · F always holds the pickaxe</small></h3>
 <div id="lslots">${LK.slots.map((id,i)=>`<div class="ls${uiSel&&uiSel.slot===i?' sel':''}" data-slot="${i}"><span class="k">${i+1}</span>${weaponCard(id)}</div>`).join('')}</div>
 <h3>ARMORY <small>${Object.keys(LK.owned).length} of ${GUNS.length} weapons owned · buy more in the shop</small></h3>
 <div id="armory">${GUNS.filter(id=>LK.owned[id]!=null).map(id=>`<div class="aw${uiSel&&uiSel.id===id?' sel':''}">${weaponCard(id,LK.slots.includes(id)?`<div class="eq">SLOT ${LK.slots.indexOf(id)+1}</div>`:'')}</div>`).join('')}</div>
 <h3>OUTFIT <small>${lockerOutfits().length} of ${typeof MODEL_OUTFITS!=='undefined'&&MODEL_OUTFITS.length?MODEL_OUTFITS.length:OUTFITS.length} characters owned · buy more in the shop</small></h3><div id="outfits">${lockerOutfits().map(o=>`<div class="of${LK.outfit===o.id?' on':''}" data-o="${o.id}" title="${o.model?credit(o.model.credit):''}">${PORTRAITS[o.id]?`<img src="${PORTRAITS[o.id]}">`:''}<span>${o.name}</span>${typeof MASKS!=='undefined'&&LK.maskBy[o.id]&&LK.masks[LK.maskBy[o.id]]?`<em>${(MASKS.find(m=>m.id===LK.maskBy[o.id])||{}).name||''}</em>`:''}</div>`).join('')}</div>
 ${typeof MASKS!=='undefined'&&MASKS.length?`<h3>MASK FOR ${String((OUTFITS.find(o=>o.id===LK.outfit)||{}).name||'').toUpperCase()} <small>pick a character above, then its mask · every character keeps its own · ${Object.keys(LK.masks).length} of ${MASKS.length} owned · buy masks in the shop</small></h3><div id="mrow"><div id="mprev"><img id="mprevimg" alt=""></div><div id="masks"><div class="mk${!LK.mask?' on':''}" data-m=""><b>No mask</b></div>${MASKS.filter(m=>LK.masks[m.id]).map(m=>`<div class="mk${LK.mask===m.id?' on':''}" data-m="${m.id}">${typeof MASK_ICONS!=='undefined'&&MASK_ICONS[m.id]?`<img src="${MASK_ICONS[m.id]}">`:''}<b>${m.name}</b></div>`).join('')}</div></div>`:''}
 ${typeof MODEL_OUTFITS!=='undefined'&&MODEL_OUTFITS.length?`<p class="credits">Characters and masks are Creative Commons Attribution 4.0 models, converted for this game: ${[...new Map(MODEL_OUTFITS.map(o=>[o.model.credit.url,o.model.credit])).values(),SKIN_MODELS.maskCredit].filter(Boolean).map(credit).join(' · ')}.</p>`:''}`;
 const assign=(slot,id)=>{const j=LK.slots.indexOf(id);if(j>=0)LK.slots[j]=LK.slots[slot];LK.slots[slot]=id;uiSel=null;lkSave();renderLocker()};
 el.querySelectorAll('.wc[draggable=true]').forEach(c=>{c.ondragstart=e=>{e.dataTransfer.setData('text/plain',c.dataset.id);e.dataTransfer.effectAllowed='move'}});
 el.querySelectorAll('.ls').forEach(s=>{const i=+s.dataset.slot;s.ondragover=e=>{e.preventDefault();s.classList.add('over')};s.ondragleave=()=>s.classList.remove('over');
  s.ondrop=e=>{e.preventDefault();const id=e.dataTransfer.getData('text/plain');if(GUN[id]&&LK.owned[id]!=null)assign(i,id)};
  s.onclick=()=>{if(uiSel&&uiSel.id)assign(i,uiSel.id);else if(uiSel&&uiSel.slot!=null&&uiSel.slot!==i)assign(i,LK.slots[uiSel.slot]);else{uiSel=uiSel&&uiSel.slot===i?null:{slot:i};renderLocker()}}});
 el.querySelectorAll('.aw .wc').forEach(c=>c.onclick=()=>{const id=c.dataset.id;if(uiSel&&uiSel.slot!=null)assign(uiSel.slot,id);else{uiSel=uiSel&&uiSel.id===id?null:{id};renderLocker()}});
 el.querySelectorAll('.of').forEach(o=>o.onclick=()=>{LK.outfit=o.dataset.o;LK.picked=1;syncMask();lkSave();renderLocker()});
 el.querySelectorAll('.mk').forEach(m=>m.onclick=()=>{LK.maskBy[LK.outfit]=m.dataset.m||null;syncMask();lkSave();renderLocker()});
 lockerPreview();if(typeof maskIcons==='function'&&MASKS.length&&Object.keys(LK.masks).length&&!Object.keys(MASK_ICONS).length&&WORLD_READY){if(maskIcons())renderLocker();else setTimeout(()=>{if($('t-locker')&&$('t-locker').offsetParent)renderLocker()},500)}}
function renderShop(){renderPortraits();if(typeof maskIcons==='function'&&MASKS.length&&!Object.keys(MASK_ICONS).length&&WORLD_READY&&!maskIcons())setTimeout(()=>{if($('t-shop')&&$('t-shop').offsetParent)renderShop()},400);const el=$('t-shop');
 el.innerHTML=`<h3>WEAPON SHOP <small>spend credits from matches: ${CREDITS.perElim} per elimination, ${CREDITS.perMin} per minute survived, up to ${CREDITS.place[0][1]} for placing · no real money</small></h3>
 <div id="shop">${GUNS.map(id=>{const g=GUN[id],r=LK.owned[id];let act;if(r==null)act=`<button class="buy" data-b="${id}" ${LK.credits<g.price?'disabled':''}>BUY · ${g.price.toLocaleString()} ◆</button>`;
  else if(r<4){const c=UPG[r+1];act=`<button class="buy up" data-u="${id}" ${LK.credits<c?'disabled':''}>UPGRADE TO ${RAR[r+1].n.toUpperCase()} · ${c.toLocaleString()} ◆</button>`}else act=`<div class="max">MAX RARITY</div>`;
  return`<div class="sc">${weaponCard(id)}<div class="sd">${g.desc}</div>${statBars(g)}${act}</div>`}).join('')}</div>
 ${typeof MODEL_OUTFITS!=='undefined'&&MODEL_OUTFITS.length?`<h3>SKINS <small>3D characters · bought with match credits · ${MODEL_OUTFITS.filter(o=>skinOwned(o.id)).length} of ${MODEL_OUTFITS.length} owned</small></h3><div id="skshop">${MODEL_OUTFITS.map(o=>`<div class="sc kc" style="--r:${rarCss(o.rarity)}"><img class="ki" data-skimg="${o.id}" ${PORTRAITS[o.id]?`src="${PORTRAITS[o.id]}"`:''}><div class="wn">${o.name}</div><div class="wk">${RAR[o.rarity]?RAR[o.rarity].n:''}</div><div class="sd">${o.tag||''}</div><div class="cr">${credit(o.model.credit)}</div>${skinOwned(o.id)?`<div class="max">${o.id===DEFAULT_MODEL?'FREE · ':''}OWNED${LK.outfit===o.id?' · WEARING':''}</div>`:`<button class="buy" data-kb="${o.id}" ${LK.credits<skinPrice(o)?'disabled':''}>BUY · ${skinPrice(o).toLocaleString()} ◆</button>`}</div>`).join('')}</div>`:''}
 <h3>DANCES <small>real recorded moves · press ${KEYNAME(SET.keys.dance)} in a match to dance, again for the next one you own</small></h3><div id="dshop">${EMOTES.filter(e=>e.price).map(e=>`<div class="sc mc"><div class="di">${e.icon}</div><div class="wn">${e.name}</div><div class="sd">${e.about}</div>${LK.dances[e.id]?`<button class="buy up" data-de="${e.id}" ${LK.dance===e.id?'disabled':''}>${LK.dance===e.id?'ON '+KEYNAME(SET.keys.dance):'PUT ON '+KEYNAME(SET.keys.dance)}</button>`:`<button class="buy" data-db="${e.id}" ${LK.credits<e.price?'disabled':''}>BUY · ${e.price.toLocaleString()} ◆</button>`}</div>`).join('')}</div>
 ${typeof MASKS!=='undefined'&&MASKS.length?`<h3>MASKS <small>wear one over any character · ${credit(SKIN_MODELS.maskCredit)}</small></h3><div id="mshop">${MASKS.map(m=>`<div class="sc mc">${typeof MASK_ICONS!=='undefined'&&MASK_ICONS[m.id]?`<img class="mi" src="${MASK_ICONS[m.id]}">`:''}<div class="wn">${m.name}</div><div class="sd">${m.fit==='head'?'Covers the whole head':'Covers the face'}</div>${LK.masks[m.id]?`<div class="max">OWNED · wear it from the locker</div>`:`<button class="buy" data-mb="${m.id}" ${LK.credits<m.price?'disabled':''}>BUY · ${m.price.toLocaleString()} ◆</button>`}</div>`).join('')}</div>`:''}`;
 el.querySelectorAll('[data-b]').forEach(b=>b.onclick=()=>{const id=b.dataset.b,g=GUN[id];if(LK.credits<g.price||LK.owned[id]!=null)return;LK.credits-=g.price;LK.owned[id]=0;lkSave();toastMenu(`Bought ${g.name}. Put it in a slot in the locker.`);renderShop()});
 el.querySelectorAll('[data-kb]').forEach(b=>b.onclick=()=>{const o=MODEL_OUTFITS.find(x=>x.id===b.dataset.kb);if(!o||skinOwned(o.id)||LK.credits<skinPrice(o))return;LK.credits-=skinPrice(o);LK.skins[o.id]=1;LK.outfit=o.id;LK.picked=1;syncMask();lkSave();toastMenu(`Bought ${o.name}. You are wearing it; change it in the locker.`);renderShop()});
 el.querySelectorAll('[data-mb]').forEach(b=>b.onclick=()=>{const m=MASKS.find(x=>x.id===b.dataset.mb);if(!m||LK.masks[m.id]||LK.credits<m.price)return;LK.credits-=m.price;LK.masks[m.id]=1;LK.maskBy[LK.outfit]=m.id;syncMask();lkSave();toastMenu(`Bought the ${m.name}. Your ${(OUTFITS.find(o=>o.id===LK.outfit)||{}).name||'character'} is wearing it; give it to any character in the locker.`);renderShop()});
 el.querySelectorAll('[data-db]').forEach(b=>b.onclick=()=>{const e=EMOTES[emoteAt(b.dataset.db)];if(!e||LK.dances[e.id]||LK.credits<e.price)return;LK.credits-=e.price;LK.dances[e.id]=1;LK.dance=e.id;lkSave();toastMenu(`Bought ${e.name}. Press ${KEYNAME(SET.keys.dance)} in a match to dance.`);renderShop()});
 el.querySelectorAll('[data-de]').forEach(b=>b.onclick=()=>{LK.dance=b.dataset.de;lkSave();renderShop()});
 el.querySelectorAll('[data-u]').forEach(b=>b.onclick=()=>{const id=b.dataset.u,r=LK.owned[id],c=UPG[r+1];if(r>=4||LK.credits<c)return;LK.credits-=c;LK.owned[id]=r+1;lkSave();toastMenu(`${GUN[id].name} is now ${RAR[r+1].n}`);renderShop()})}
let tmH;function toastMenu(t){const e=$('mtoast');e.textContent=t;e.style.opacity=1;clearTimeout(tmH);tmH=setTimeout(()=>e.style.opacity=0,2200)}
