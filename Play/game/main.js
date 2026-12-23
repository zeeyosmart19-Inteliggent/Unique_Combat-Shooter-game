'use strict';
/* Frame loop, camera, HUD, input and synthesized sound. Drawing lives in render.js. */
let keys={},mouse={l:false,r:false},look={dx:0,dy:0},CAM={eye:[500,170,0],fwd:[-1,-.3,0],fov:1.02},lastT=0,bigMap=false;
// ---------- sound (all synthesized with WebAudio)
const AU={c:null,
 init(){if(this.c){if(this.c.state==='suspended')this.c.resume();return}try{this.c=new(window.AudioContext||window.webkitAudioContext)()}catch(e){return}const c=this.c;this.m=c.createGain();this.m.connect(c.destination);this.bus={};for(const b of['sfx','music','amb']){this.bus[b]=c.createGain();this.bus[b].connect(this.m)}this.volume();
  const n=c.createBuffer(1,c.sampleRate*2,c.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;this.nb=n;this.windL=this.loop(500);this.stormL=this.loop(170);this.seaL=this.loop(650)},
 volume(){if(!this.c)return;this.m.gain.value=SET.master*.65;this.bus.sfx.gain.value=SET.sfx;this.bus.music.gain.value=SET.music;this.bus.amb.gain.value=SET.ambience},
 loop(f){const c=this.c,s=c.createBufferSource();s.buffer=this.nb;s.loop=true;const fl=c.createBiquadFilter();fl.type='lowpass';fl.frequency.value=f;const g=c.createGain();g.gain.value=0;s.connect(fl);fl.connect(g);g.connect(this.bus.amb);s.start();return{g,fl}},
 sp(pos){if(!pos)return[1,0,0];const e=CAM.eye,dx=pos[0]-e[0],dy=pos[1]-e[1],dz=pos[2]-e[2],d=Math.hypot(dx,dy,dz),r=V3.norm(V3.cross(CAM.fwd,[0,1,0]));return[1/(1+d*.04),d>.5?clamp((dx*r[0]+dz*r[2])/d,-1,1)*.8:0,d]},
 out(g,pan){const c=this.c,to=this.bus.sfx;if(c.createStereoPanner){const p=c.createStereoPanner();p.pan.value=pan;g.connect(p);p.connect(to)}else g.connect(to)},
 noise(pos,{f=1000,q=1,type='lowpass',dur=.2,vol=1,att=.002,delay=0}){if(!this.c)return;const[k,pan,d]=this.sp(pos),v=vol*k;if(v<.008)return;const c=this.c,t=c.currentTime+delay,s=c.createBufferSource();s.buffer=this.nb;s.playbackRate.value=rnd(.9,1.1);
  const fl=c.createBiquadFilter();fl.type=type;fl.frequency.value=f*(d>70?.45:1);fl.Q.value=q;const g=c.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+att);g.gain.exponentialRampToValueAtTime(.0004,t+dur);s.connect(fl);fl.connect(g);this.out(g,pan);s.start(t,Math.random()*1.5);s.stop(t+dur+.05)},
 tone(pos,{f0=440,f1=f0,dur=.15,vol=.5,type='sine',delay=0}){if(!this.c)return;const[k,pan]=this.sp(pos),v=vol*k;if(v<.008)return;const c=this.c,t=c.currentTime+delay,o=c.createOscillator();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+dur);
  const g=c.createGain();g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0004,t+dur);o.connect(g);this.out(g,pan);o.start(t);o.stop(t+dur+.05)},
 shot(k,p,mine){const v=mine?.9:1;[()=>{this.noise(p,{f:2600,dur:.12,vol:.8*v});this.tone(p,{f0:180,f1:60,dur:.08,vol:.5*v})},()=>{this.noise(p,{f:2000,dur:.16,vol:.9*v});this.tone(p,{f0:140,f1:45,dur:.1,vol:.6*v})},
  ()=>{this.noise(p,{f:3200,dur:.08,vol:.6*v});this.tone(p,{f0:220,f1:80,dur:.05,vol:.35*v})},()=>{this.noise(p,{f:1300,dur:.35,vol:1.1*v});this.tone(p,{f0:110,f1:35,dur:.18,vol:.8*v})},
  ()=>{this.noise(p,{f:1700,dur:.6,vol:1.2*v});this.tone(p,{f0:95,f1:30,dur:.25,vol:.9*v});this.noise(p,{f:900,dur:.8,vol:.25*v,delay:.12})},
  ()=>{this.noise(p,{f:1500,dur:.4,vol:1.15*v});this.tone(p,{f0:120,f1:38,dur:.2,vol:.85*v});this.noise(p,{f:700,dur:.5,vol:.2*v,delay:.08})},
  ()=>{this.noise(p,{f:2200,dur:.14,vol:.85*v});this.tone(p,{f0:120,f1:50,dur:.09,vol:.6*v})},
  ()=>{this.noise(p,{f:600,q:.7,dur:.7,vol:.9*v});this.tone(p,{f0:260,f1:90,dur:.5,vol:.35*v,type:'sawtooth'})},
  ()=>{this.noise(p,{f:1900,dur:.3,vol:1*v});this.tone(p,{f0:105,f1:36,dur:.16,vol:.8*v});this.noise(p,{f:800,dur:.5,vol:.18*v,delay:.1})},
  ()=>{this.noise(p,{f:1500,dur:.55,vol:1.5*v});this.tone(p,{f0:85,f1:28,dur:.3,vol:1*v});this.noise(p,{f:1300,dur:.5,vol:1*v,delay:.07})},
  ()=>{this.noise(p,{f:2400,dur:.07,vol:.7*v});this.tone(p,{f0:150,f1:70,dur:.05,vol:.4*v})},
  ()=>{this.tone(p,{f0:130,f1:40,dur:.28,vol:1*v});this.noise(p,{f:500,dur:.3,vol:.8*v});this.noise(p,{f:2400,dur:.06,vol:.4*v})}][k]()},
 engine(on,sp,boost,boat){if(!this.c)return;if(!this.eng){if(!on)return;const c=this.c,o=c.createOscillator(),o2=c.createOscillator(),fl=c.createBiquadFilter(),g=c.createGain();o.type='sawtooth';o2.type='square';fl.type='lowpass';fl.frequency.value=380;g.gain.value=0;o.connect(fl);o2.connect(fl);fl.connect(g);g.connect(this.bus.sfx);o.start();o2.start();this.eng={o,o2,fl,g}}
  const e=this.eng,t=this.c.currentTime;if(!on){e.g.gain.setTargetAtTime(0,t,.08);return}const f=(boat?38:48)+Math.abs(sp)*(boat?2.2:3.1)+(boost?10:0);e.o.frequency.setTargetAtTime(f,t,.06);e.o2.frequency.setTargetAtTime(f*.5,t,.06);e.fl.frequency.setTargetAtTime(280+Math.abs(sp)*22,t,.1);e.g.gain.setTargetAtTime(.1+Math.min(.1,Math.abs(sp)*.004),t,.08)},
 boom(p){this.noise(p,{f:420,dur:1.6,vol:2.2,att:.004});this.tone(p,{f0:70,f1:22,dur:1,vol:1.4});this.noise(p,{f:2200,dur:.25,vol:.8});this.noise(p,{f:250,dur:2.4,vol:.5,delay:.15})},
 hit(head){this.tone(null,{f0:head?1700:1250,dur:.07,vol:.25,type:'triangle'});if(head)this.tone(null,{f0:2300,dur:.09,vol:.2,type:'triangle',delay:.05})},
 elim(){[660,880,1320].forEach((f,i)=>this.tone(null,{f0:f,dur:.18,vol:.22,type:'triangle',delay:i*.07}))},
 win(){[523,659,784,1046,1318].forEach((f,i)=>this.tone(null,{f0:f,dur:.5,vol:.2,type:'triangle',delay:i*.14}))},
 setWind(v){if(this.windL)this.windL.g.gain.setTargetAtTime(v*.35,this.c.currentTime,.2)},
 ambient(){if(!this.c||!S)return;const p=S.p,R=S.ring,dS=Math.abs(Math.hypot(p.x-R.x,p.z-R.z)-R.r);this.stormL.g.gain.setTargetAtTime(clamp(1-dS/60,0,1)*.4,this.c.currentTime,.3);
  const g=ground(p.x,p.z);this.seaL.g.gain.setTargetAtTime(clamp(1-(g-0)/12,0,1)*.12,this.c.currentTime,.5)}};
// ---------- HUD helpers
let toastH,bigH;function toast(t){$('toast').textContent=t;$('toast').style.opacity=1;clearTimeout(toastH);toastH=setTimeout(()=>$('toast').style.opacity=0,1600)}
function showBig(t){$('big').textContent=t;$('big').style.opacity=1;clearTimeout(bigH);bigH=setTimeout(()=>$('big').style.opacity=0,2600)}
function showMsg(t){$('msg').textContent=t||'';$('msg').style.opacity=t?1:0}
function lockPointer(){try{const r=cv.requestPointerLock&&cv.requestPointerLock();if(r&&r.catch)r.catch(()=>{})}catch(_){}}
function unlockPointer(){if(document.pointerLockElement)document.exitPointerLock()}
function showPass(){const xp=xpLoad(),t=Math.min(100,Math.floor(xp/PASS.xpPerTier)),into=(xp%PASS.xpPerTier)/PASS.xpPerTier;$('pass').innerHTML=`<div class="pt"><span>BATTLE PASS</span><b>TIER ${t}</b><span>${Math.round(into*PASS.xpPerTier)} / ${PASS.xpPerTier} XP</span></div><div class="pb"><i style="width:${t>=100?100:into*100}%"></i></div>`}
const PICK_SVG='M8 6c6-3 14-3 20 2l-2 2c-4-3-8-4-12-3l10 18-3 2-10-18c-1 2-2 4-2 6l-3-1c0-3 1-6 2-8z';
function slotsHTML(p){const pk=`<div class="slot pk${p.cur===0&&!S.build?' on':''}" style="--r:#8899aa"><span class="k">F</span><svg viewBox="0 0 36 28"><path d="${PICK_SVG}"/></svg></div>`;
 return pk+p.slots.slice(1).map((s,j)=>{const i=j+1,on=i===p.cur&&!S.build,r=s?RAR[s.r]:null,col=r?`rgb(${r.c.map(v=>v*255|0)})`:'#8899aa',g=s&&GUN[s.n];
 return `<div class="slot${on?' on':''}" style="--r:${col}"><span class="k">${i}</span>${g?`${typeof ICONS!=='undefined'&&ICONS[s.n]?`<img src="${ICONS[s.n]}">`:''}<span class="nm">${g.cls}</span><span class="am">${s.ammo}</span>`:''}</div>`}).join('')}
const NUMS=[];for(let i=0;i<24;i++){const d=document.createElement('div');d.className='dn';$('dmg').appendChild(d);NUMS.push(d)}
(function compass(){let h='';for(let d=-360;d<=720;d+=15){const m=((d%360)+360)%360,L={0:'N',90:'E',180:'S',270:'W',45:'NE',135:'SE',225:'SW',315:'NW'}[m];h+=`<span style="left:${(d+360)*4}px" class="${L&&L.length===1?'c':''}">${L||'|'}</span>`}$('cstrip').innerHTML=h})();
function project(p,VP){const x=VP[0]*p[0]+VP[4]*p[1]+VP[8]*p[2]+VP[12],y=VP[1]*p[0]+VP[5]*p[1]+VP[9]*p[2]+VP[13],w=VP[3]*p[0]+VP[7]*p[1]+VP[11]*p[2]+VP[15];if(w<=.1)return null;return[(x/w*.5+.5)*cv.clientWidth,(1-(y/w*.5+.5))*cv.clientHeight]}
let hudSig='';
function hud(VP){const s=S,p=s.p,alive=s.units.filter(u=>!u.dead).length,R=s.ring;$('stormPill').hidden=!STORM_ON;
 $('alive').textContent=alive;$('kills').textContent=p.kills;
 const tl=R.shrink?Math.ceil(STORM[R.i].shrink-(s.t-R.ts)):Math.ceil(R.next-s.t);$('stormT').textContent=(!STORM_ON||R.i>=STORM.length?'--':(R.shrink?'⟲ ':'')+Math.floor(Math.max(0,tl)/60)+':'+String(Math.max(0,tl)%60).padStart(2,'0'));
 $('hpB').style.width=Math.max(0,p.hp)+'%';$('hpT').textContent=Math.ceil(Math.max(0,p.hp));$('shB').style.width=p.sh+'%';$('shT').textContent=Math.ceil(p.sh);
 const sig=JSON.stringify([p.slots,p.cur,s.build,p.mats,p.med,p.cell]);if(sig!==hudSig){hudSig=sig;$('slots').innerHTML=slotsHTML(p);$('mats').textContent=BUILD.infinite?'∞':p.mats;$('meds').textContent=p.med;$('cells').textContent=p.cell;
  $('build').innerHTML=s.build?BUILD.names.map((n,i)=>i?`<span class="${i===s.build?'on':''}">${KEYNAME(SET.keys[BUILD.acts[i]])} ${n}</span>`:'').join('')+`<em>click or hold to place · ${BUILD.cost?BUILD.cost+' wood':'free'} · ${KEYNAME(SET.keys.reload)} rotate · ${KEYNAME(SET.keys.edit)} edit · ${KEYNAME(SET.keys.remove)} take down · 1–6 guns</em>`:''}
 const w=curGun(p);$('ammo').textContent=w?(p.rl>0?'RELOADING':w.ammo+' / '+GUN[w.n].mag):'';
 let pr='';if(s.near&&p.state==='ground'&&!p.dead){if(s.nearK==='loot'){const it=s.near.it,c=it.k==='gun'?RAR[it.r].c:[1,1,1];pr=`<b>E</b> Pick up <span style="color:rgb(${c.map(v=>v*255|0)})">${itemName(it)}</span>`}else if(s.nearK==='veh')pr=`<b>E</b> ${s.near.driver?'Ride in':'Drive'} ${s.near.T.name}`;else if(s.nearK==='door')pr=`<b>E</b> ${s.near.open?'Close':'Open'} door`;else pr='<b>E</b> Hold to open supply crate'}
 if($('prompt').innerHTML!==pr)$('prompt').innerHTML=pr;
 if(p.chan){$('chan').style.opacity=1;$('chanT').textContent=p.chan.k==='food'?(FOOD[p.chan.food]&&FOOD[p.chan.food].potion?'Drinking…':'Eating…'):p.chan.k==='med'?'Using medkit…':p.chan.k==='cell'?'Charging shield…':'Opening…';$('chanB').style.width=(p.chan.t/p.chan.dur*100)+'%'}else $('chan').style.opacity=0;
 const g=w?GUN[w.n]:null,heat=g&&!g.rocket&&!g.pel&&typeof BLOOM!=='undefined'?BLOOM.first+(1-BLOOM.first+BLOOM.max)*Math.min(1,Math.max(0,(p.heat||0)-(s.t-(p.shotT??-9))*BLOOM.cool)):1,spread=g?((p.ads?g.ads:g.hip)*(p.crouch?.7:1)+(p.air?.04:0)+Math.hypot(p.vx,p.vz)*.002)*heat:.01,gap=clamp(spread*cv.clientHeight/(2*Math.tan(CAM.fov/2))*1.2,3,90);
 for(const[i,el]of[...$('cross').children].entries()){if(i===4)continue;const o=[[0,-1],[0,1],[-1,0],[1,0]][i];el.style.transform=`translate(${o[0]*gap}px,${o[1]*gap}px)`}
 $('cross').style.opacity=(p.state==='ground'&&!(p.veh&&!w)&&!(p.ads&&w&&GUN[w.n].scope))?1:0;$('scope').hidden=!(p.ads&&w&&GUN[w.n].scope&&!p.air&&!p.dead);
 const vh=$('veh');if(p.veh&&!p.dead){const v=p.veh;vh.hidden=false;const k=Math.max(0,v.hp/v.max);vh.innerHTML=`<div class=vn>${v.T.name}${w?' · '+GUN[w.n].name:''}</div><div class=vs>${Math.round(Math.hypot(v.vx,v.vz)*3.6)}<small> km/h</small></div><div class=vb><i style="width:${k*100}%;background:${k<.3?'#ff5a4a':k<.6?'#ffc94a':'#5be08a'}"></i></div><div class=vk>SHIFT boost · SPACE brake · E exit · click to shoot, 1-6 weapons</div>`}else vh.hidden=true;
 const ht=s.t-s.hitT;$('hit').style.opacity=ht<.25?1-ht*4:0;$('hit').style.color=s.hitKill?'#ff4545':'#fff';
 $('hurt').style.opacity=clamp(.7-(s.t-s.hurtT)*1.4,0,.7)+clamp((40-p.hp)/80,0,.35);
 $('storm').style.opacity=Math.hypot(p.x-R.x,p.z-R.z)>R.r&&!p.dead?1:0;
 // damage numbers
 let ni=0;for(const d of s.dmgN){if(ni>=NUMS.length)break;const sp=project(d.p,VP);const el=NUMS[ni++];if(!sp){el.style.opacity=0;continue}el.textContent=d.v;el.style.color=d.c;el.style.opacity=1-d.t;el.style.transform=`translate(${sp[0]+d.dx*d.t}px,${sp[1]-d.t*50}px) scale(${1.3-d.t*.4})`}for(;ni<NUMS.length;ni++)NUMS[ni].style.opacity=0;
 // kill feed
 const fh=s.feed.filter(f=>s.t-f.t<7).slice(0,5).map(f=>`<div class="${f.me?'me':''}">${f.s}</div>`).join('');if($('feed').innerHTML!==fh)$('feed').innerHTML=fh;
 // compass
 const hd=((180-p.yaw*180/Math.PI)%360+360)%360;$('cstrip').style.transform=`translateX(${230-(hd+360)*4}px)`;$('hdg').textContent=Math.round(hd)+'°';
 drawMap($('mm'),p,360);if(bigMap)drawMap($('bm'),p,0)}
function drawMap(cvs,p,span){const c=cvs.getContext('2d'),W=cvs.width,R=S.ring;let k,ox,oz;
 if(span){k=W/span;ox=p.x-span/2;oz=p.z-span/2;c.drawImage(mapCanvas,(ox+HALF)/CR,(oz+HALF)/CR,span/CR,span/CR,0,0,W,W)}else{k=W/(HALF*2);ox=-HALF;oz=-HALF;c.drawImage(mapCanvas,0,0,W,W)}
 const X=x=>(x-ox)*k,Z=z=>(z-oz)*k;
 c.save();if(STORM_ON){c.fillStyle='rgba(110,40,190,.45)';c.beginPath();c.rect(0,0,W,W);c.moveTo(X(R.x)+R.r*k,Z(R.z));c.arc(X(R.x),Z(R.z),R.r*k,0,Math.PI*2,true);c.fill('evenodd');c.strokeStyle='#c88cff';c.lineWidth=2;c.beginPath();c.arc(X(R.x),Z(R.z),R.r*k,0,7);c.stroke();
 if(R.i<STORM.length){c.strokeStyle='#fff';c.lineWidth=1.5;c.setLineDash([5,4]);c.beginPath();c.arc(X(R.tx),Z(R.tz),R.tr*k,0,7);c.stroke();c.setLineDash([])}}
 if(S.ship){const sh=S.ship;c.strokeStyle='rgba(255,255,255,.8)';c.lineWidth=2;c.setLineDash([8,6]);c.beginPath();c.moveTo(X(sh.x),Z(sh.z));c.lineTo(X(sh.x+sh.dx*1800),Z(sh.z+sh.dz*1800));c.stroke();c.setLineDash([]);c.fillStyle='#ffb36b';c.beginPath();c.arc(X(sh.x),Z(sh.z),4,0,7);c.fill()}
 if(!span){c.font='bold 12px system-ui';c.textAlign='center';for(const t of POI){c.fillStyle='rgba(0,0,0,.6)';c.fillText(t.n,X(t.x)+1,Z(t.z)-9);c.fillStyle='#fff';c.fillText(t.n,X(t.x),Z(t.z)-10)}}
 c.fillStyle='#ff5050';for(const b of S.units)if(b.bot&&!b.dead&&b.ping&&S.t-b.ping<2.5){c.globalAlpha=1-(S.t-b.ping)/2.5;c.beginPath();c.arc(X(b.x),Z(b.z),4,0,7);c.fill()}c.globalAlpha=1;
 for(const v of S.vehicles){if(v.dead)continue;c.fillStyle=v.driver?(v.driver===p?'#fff':'#ff5050'):v.T.boat?'#4aa3ff':'#ffe08a';const q=span?5:4;c.fillRect(X(v.x)-q/2,Z(v.z)-q/2,q,q)}
 c.translate(X(p.x),Z(p.z));c.rotate(Math.PI-p.yaw);c.fillStyle='#fff';c.strokeStyle='#0B1622';c.lineWidth=2;c.beginPath();c.moveTo(0,-8);c.lineTo(-6,6);c.lineTo(0,3);c.lineTo(6,6);c.closePath();c.stroke();c.fill();c.restore()}
// ---------- camera
// Behind the player: how far back and to the side, on foot, aiming, and in the air. Far enough back to see the feet.
// Moving straight back keeps the crosshair on the same line, so aiming (and the server's own sum, net/host.js serverEye) is not affected.
const CAMVIEW={back:4,side:.72,emoBack:3.9,aimBack:1.5,aimSide:.55,air:7.5,ease:11,ruleBack:3.2,clear:6};
function updateCam(dt,t){let eye,fwd,fov=1.02;
 if(inLobby())({eye,fwd,fov}=lobbyCam(t));
 else if(!S||S.over&&$('hud').hidden){const a=t*.025;eye=[Math.cos(a)*540,175,Math.sin(a)*540];fwd=V3.norm(V3.sub([Math.cos(a+.6)*80,10,Math.sin(a+.6)*80],eye))}
 else{const p=S.p;
  if(p.dead){const k=S.spect&&!S.spect.dead?S.spect:S.killer&&!S.killer.dead?S.killer:p,a=S.t*.35,c=[k.x,k.y+1.4,k.z];eye=[c[0]+Math.cos(a)*6,c[1]+2.5,c[2]+Math.sin(a)*6];fwd=V3.norm(V3.sub(c,eye))}
  else if(p.state==='ship'&&S.ship){const sh=S.ship;fwd=camFwd(p);eye=V3.sub([sh.x,sh.y-4,sh.z],V3.mul(fwd,75));eye[1]+=8}
  else if(p.veh){const v=p.veh;fwd=camFwd(p);const pv=[v.x,v.y+1.5,v.z],want=V3.add(pv,V3.add(V3.mul(fwd,-v.T.cd),[0,.7,0])),d=V3.sub(want,pv),l=V3.len(d),dn=V3.mul(d,1/l);
   const sc=castSolids(pv,dn,l),tc=castTerrain(pv,dn,l),tt=Math.min(sc.b&&sc.b.veh===v?l:sc.t,tc,l);eye=V3.add(pv,V3.mul(dn,Math.max(.4,tt-.25)));eye[1]=Math.max(eye[1],ground(eye[0],eye[2])+.3);fov=1.04+Math.min(.2,Math.hypot(v.vx,v.vz)*.0065)+(v.boost&&v.th>0?.07:0)}
  else{fwd=camFwd(p);const scoped=p.ads&&curGun(p)&&GUN[curGun(p).n].scope&&!p.air,pv=[p.x,p.y+(p.state!=='ground'?1.3:p.crouch&&!p.air?1.2:1.62),p.z],r=[-Math.cos(p.yaw),0,Math.sin(p.yaw)];
   if(scoped){eye=V3.add(pv,V3.mul(fwd,.35));fov=GUN[curGun(p).n].scope}
   else{const V=CAMVIEW,gr=p.state==='ground',k=1-Math.exp(-dt*V.ease),jump=CAM.back===undefined||!CAM.at||Math.hypot(CAM.at[0]-p.x,CAM.at[1]-p.y,CAM.at[2]-p.z)>12;CAM.at=[p.x,p.y,p.z]; // glide between running, aiming and gliding
    const db=p.emo?V.emoBack:gr?(p.ads?V.aimBack:V.back):V.air,ds=p.emo?0:gr?(p.ads?V.aimSide:V.side):0;CAM.back=jump?db:CAM.back+(db-CAM.back)*k;CAM.side=jump?ds:CAM.side+(ds-CAM.side)*k;S.camBack=Math.max(0,CAM.back-V.ruleBack);
    const want=V3.add(V3.add(pv,V3.mul(r,CAM.side)),V3.add(V3.mul(fwd,-CAM.back),[0,.22,0])),d=V3.sub(want,pv),l=V3.len(d),dn=V3.mul(d,1/l);
    const free=Math.min(castSolids(pv,dn,l).t,castTerrain(pv,dn,l),l)/l;CAM.free=jump||free<CAM.free?free:CAM.free+(free-CAM.free)*(1-Math.exp(-dt*V.clear)); // a wall behind stops it at once; it eases back out afterwards
    eye=V3.add(pv,V3.mul(dn,Math.max(.15,l*CAM.free-.2)));eye[1]=Math.max(eye[1],ground(eye[0],eye[2])+.25);fov=p.ads?SET.fov*.78:p.state==='fall'?SET.fov+.13:SET.fov}}}
 if(S&&S.shake>0&&!SET.reducedMotion){const k=S.shake*S.shake;eye=V3.add(eye,[rnd(-1,1)*k*.3,rnd(-1,1)*k*.3,rnd(-1,1)*k*.3]);fwd=V3.norm(V3.add(fwd,[rnd(-1,1)*k*.02,rnd(-1,1)*k*.02,rnd(-1,1)*k*.02]))}
 CAM.fov+= (fov-CAM.fov)*Math.min(1,dt*(fov<.3||CAM.fov<.3?30:12));CAM.eye=eye;CAM.fwd=fwd;if(S)S.camEye=eye}
// ---------- loop
// a copy of the game in a window nobody is using draws rarely, so it does not take the graphics card from the one being played
const IDLE={menu:200,play:100,drawn:0};
function frame(now){const away=!document.hasFocus(),busy=S&&!S.over&&!paused;if(away&&!busy&&now-lastT<IDLE.menu){requestAnimationFrame(frame);return}
 const t=now/1000,dt=Math.min(.05,(now-lastT)/1000||.016),draw=!away||!busy||now-IDLE.drawn>=IDLE.play;if(!away)pace((now-lastT)/1000||.016);lastT=now;
 try{pollPad(dt);MUSIC.tick(dt);if(S&&!S.over)step(dt);else if(S&&S.over){S.t+=dt;for(const q of S.parts)q.life-=dt}
  if(S&&S.p&&S.p.veh&&!S.over){const v=S.p.veh;AU.engine(true,Math.hypot(v.vx,v.vz),v.boost&&v.th>0,!!v.T.boat)}else AU.engine(false,0);
  updateCam(dt,t);if(draw){IDLE.drawn=now;const VP=render(t,dt);if(S&&!$('hud').hidden)hud(VP)}AU.ambient()}catch(e){console.error(e);$('err').textContent='Error: '+e.message;$('err').hidden=false}
 requestAnimationFrame(frame)}
// ---------- input
addEventListener('keydown',e=>{const k=canonKey(e.key.toLowerCase(),SET.keys);if(k===' '||k.startsWith('arrow')||k==='tab')e.preventDefault();if(e.repeat&&k!=='w'&&k!=='a'&&k!=='s'&&k!=='d')return;keys[k]=true;if(e.key==='Shift')keys.shift=true;if(!S||S.over)return;const p=S.p;
 if(k===DEFAULTS.keys.map){bigMap=!bigMap;$('bigmap').hidden=!bigMap}
 if(p.state!=='ground')return;
 if(p.veh){if('123456'.includes(k)&&k&&p.slots[+k]){if(p.cur!==+k){p.cur=+k;p.rl=0;p.burstQ=0;p.cd=Math.max(p.cd,.25)}}if(k==='f'){p.cur=0;p.rl=0;p.burstQ=0}return}
 const bi=k.length===1?BUILD.keys.indexOf(k):-1;
 // Z X C V U N M: straight into build mode with that piece; 1-6 (below): straight back to that gun, ready to fire
 if(k==='q'){S.build=S.build?0:1;p.chan=null}else if(bi>=0){S.build=bi+1;p.chan=null;S.buildCd=0}
 else if(S.build&&k==='r'){keys.r=false;p.buildRot=((p.buildRot||0)+1)%4}
 else if(k==='t'){keys.t=false;const b=aimedPiece(p);if(!b||b.owner!==p&&!b.mine)toast('Look at a piece you built to take it down');else if(typeof NET!=='undefined'&&NET.live)netRemove(b);else demolish(p,b)}
 else if('123456'.includes(k)&&k&&p.slots[+k]){const was=S.build;S.build=0;if(p.cur!==+k){p.cur=+k;p.rl=0;p.burstQ=0;p.cd=Math.max(p.cd,BUILD.swap)}else if(was)p.cd=Math.max(p.cd,BUILD.swap*.5)}
 if(k==='f'){S.build=0;p.cur=0;p.rl=0;p.burstQ=0}if(k==='control'){p.crouch=SET.holdCrouch?true:!p.crouch}if(k==='j')Q.grass=!Q.grass;if(k===DEFAULTS.keys.edit){const b=editTarget(p);if(!b)toast('Look at a piece you built to edit it');else{const s=(pieceState(b)+1)%pieceStates(b);if(typeof NET!=='undefined'&&NET.live)netEdit(b,s);else setPiece(b,s);toast(pieceShape(b));AU.impact([(b.x0+b.x1)/2,b.y0+1,(b.z0+b.z1)/2],'wood')}}});
addEventListener('keyup',e=>{if(SET.holdCrouch&&S&&S.p&&canonKey(e.key.toLowerCase(),SET.keys)==='control')S.p.crouch=false;keys[canonKey(e.key.toLowerCase(),SET.keys)]=false;if(e.key==='Shift')keys.shift=false});
addEventListener('blur',()=>{keys={};mouse.l=mouse.r=false});
cv.addEventListener('mousedown',e=>{if(e.button===0)mouse.l=true;if(e.button===2)mouse.r=SET.toggleAim?!mouse.r:true;if(S&&!S.over&&!document.pointerLockElement)lockPointer()});
addEventListener('mouseup',e=>{if(e.button===0)mouse.l=false;if(e.button===2&&!SET.toggleAim)mouse.r=false});
cv.addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('mousemove',e=>{if(!S||S.over)return;if(document.pointerLockElement||e.buttons){look.dx+=e.movementX;look.dy+=e.movementY}});
addEventListener('wheel',e=>{if(!S||S.over)return;if(S.build){const n=BUILD.names.length-1;S.build=(S.build-1+(e.deltaY>0?1:n-1))%n+1;return}const p=S.p;let i=p.cur<1?1:p.cur;for(let k=0;k<6;k++){i=((i-1+(e.deltaY>0?1:-1)+6)%6)+1;if(p.slots[i])break}p.cur=i;p.rl=0;p.burstQ=0},{passive:true});
$('go').onclick=()=>{$('res').innerHTML='';start()};
if(typeof uiInit==='function')uiInit();
const QNAME={ultra:'Ultra',high:'High',fast:'Fast'};$('qual').onclick=()=>{SET.quality={ultra:'high',high:'fast',fast:'ultra'}[SET.quality]||'ultra';saveSettings();$('qual').textContent='Graphics: '+QNAME[SET.quality]};$('qual').textContent='Graphics: '+(QNAME[SET.quality]||'High');
// ---------- boot: generate the island, then build every chunk
setTimeout(()=>{const t0=performance.now();try{initRender();initActors();installSkins();genWorld();islandTextures();for(const c of chunks.values())buildChunk(c);for(let j=0;j<NCH;j++)for(let i=0;i<NCH;i++){const c=chunkAt(-HALF+i*CH+1,-HALF+j*CH+1);if(c.dirty)buildChunk(c)}}catch(e){console.error(e);$('load').textContent='Could not build the island: '+e.message;return}
 console.log('world built in',Math.round(performance.now()-t0),'ms',solids.length,'solids',trees.length,'trees',HOUSES.length,'buildings');if(typeof renderIcons==='function')renderIcons();$('load').hidden=true;$('go').disabled=false;showPass();requestAnimationFrame(frame)},30);
window.UC={get S(){return S},start,step,CAM,Q,keys,mouse,look};
