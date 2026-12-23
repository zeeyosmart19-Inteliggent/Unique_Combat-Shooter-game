'use strict';
/* Online play. The server decides everything; this file sends what you press and draws what the server reports.
   Loaded after modes.js. Does nothing until you join from the PLAY tab. It uses the server the page came from, or, on a page hosted
   elsewhere (GitHub Pages), the server named in game/online.json, which it wakes first (a free cloud server sleeps when nobody plays). */
const NET={base:'',ws:null,id:0,token:null,lobby:null,live:false,units:new Map(),loot:new Map(),pieces:new Map(),buf:[],time:0,sel:0,serverCrouch:null,sent:{},lastSend:0,killerId:0,note:'',ghosts:[]};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const netSend=m=>{if(NET.ws&&NET.ws.readyState===1)NET.ws.send(JSON.stringify(m))};
function netJoin(name,code){if(NET.ws)return;if(!WORLD_READY){NET.note='The island is still being built. Try again in a moment.';renderNet();return}localStorage.setItem('uc_name',name);NET.note='Connecting…';
 const ws=new WebSocket(NET.base?NET.base.replace(/^http/,'ws')+'ws':(location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws');NET.ws=ws;
 ws.onopen=()=>netSend({t:'join',name,code,outfit:LK.outfit,mask:LK.mask||null,token:sessionStorage.getItem('uc_token')});
 ws.onmessage=e=>{const m=JSON.parse(e.data);
  if(m.t==='welcome'){NET.id=m.id;sessionStorage.setItem('uc_token',m.token);NET.note=''}
  else if(m.t==='lobby'){NET.lobby=m;renderNet()}
  else if(m.t==='refused'){NET.note=m.why}
  else if(m.t==='start')netStart(m);
  else if(m.t==='unit'){if(NET.live)netEnter(m.u)}
  else if(m.t==='s'){if(NET.live)netApply(m)}
  else if(m.t==='over')netOver(m)};
 ws.onclose=()=>{NET.ws=null;NET.lobby=null;if(NET.live){netEnd();NET.note='Lost the connection. Join again within 30 seconds to get back into the match.'}else if(NET.note==='Connecting…')NET.note='Could not reach the game server.';renderNet()};
 renderNet()}
function netLeave(){if(!NET.ws)return;netSend({t:'leave'});NET.ws.onclose=null;NET.ws.close();NET.ws=null;NET.lobby=null;NET.live=false;sessionStorage.removeItem('uc_token');renderNet()}
function renderNet(){const el=$('online');if(!el)return;const L=NET.lobby;let h='<h3>ONLINE</h3>';
 if(!NET.ws)h+=`<input id="n-name" maxlength="16" placeholder="Your name" value="${esc(localStorage.getItem('uc_name')||'')}"><input id="n-code" maxlength="16" placeholder="Join code (if any)" size="14"><button class="alt" id="n-join">Join</button>`;
 else if(L){h+=`<div class="who">${L.players.map(p=>`<span>${esc(p.name)}${p.id===L.host?' ★':''}${p.playing?' · playing':''}${L.mode==='duel'&&p.team?' · side '+p.team:''}</span>`).join('')}</div>`;
  // a server from before the online modes sends no mode: it plays its one kind of match
  const M=MODES[L.mode],host=L.host===L.you,me=L.players.find(p=>p.id===L.you)||{},duel=L.mode==='duel';
  if(!M)h+='<p>The online server still runs an older version, without the mode choice.</p>';
  else if(L.running||!host)h+=`<p>${M.icon} <b>${esc(M.name)}</b> · ${esc(M.desc)}</p>`;
  else h+=`<div class="nmodes">${Object.entries(MODES).filter(([,m])=>m.net).map(([k,m])=>`<button class="alt${k===L.mode?' on':''}" data-net="${k}">${m.icon} ${m.name}</button>`).join('')}</div><p>${esc(M.desc)}</p>`;
  if(duel&&!L.running)h+=`<div class="nmodes">${['Any side','Side 1','Side 2'].map((t,i)=>`<button class="alt${(me.team||0)===i?' on':''}" data-side="${i}">${t}</button>`).join('')}</div><p>Practice bots fill the empty places, so both sides are even.</p>`;
  h+=L.running?(M&&M.late?'<button id="n-enter">Join the match</button>':'<p>A match is in progress. You will be in the next one.</p>')+(M&&host?'<button class="alt" id="n-stop">End the match</button>':''):host?`${duel||M&&!M.net[1]?'':`<label>Bots <input id="n-bots" type="number" min="0" max="${M?M.net[1]:39}" value="${L.bots}"></label>`}<button id="n-start">Start match</button>`:'<p>Waiting for ★ to start.</p>';
  h+='<button class="alt" id="n-leave">Leave</button>'}
 if(NET.note)h+=`<p>${esc(NET.note)}</p>`;el.innerHTML=h;
 const on=(id,fn)=>{if($(id))$(id).onclick=fn};
 on('n-join',()=>netJoin($('n-name').value.trim()||'Player',$('n-code').value.trim()));
 const bots=()=>$('n-bots')?{bots:Math.round(+$('n-bots').value)}:{};
 if($('n-bots'))$('n-bots').onchange=()=>netSend({t:'setup',...bots()});
 el.querySelectorAll('[data-net]').forEach(b=>b.onclick=()=>netSend({t:'setup',mode:b.dataset.net}));el.querySelectorAll('[data-side]').forEach(b=>b.onclick=()=>netSend({t:'team',n:+b.dataset.side}));
 on('n-enter',()=>netSend({t:'enter'}));on('n-stop',()=>netSend({t:'stop'}));
 on('n-start',()=>netSend({t:'start',...bots()}));on('n-leave',netLeave)}
// ---------- prediction: walk, fall, glide, drive and shoot on this computer at once, then correct towards the server's answer
const PRED={on:null,veh:null,hist:[],fix:[0,0,0,0],local:false,sent:new Map(),seq:0,jump:false,release:false,sprint:false,shiftWas:false,error:0,differ:0,vel:null};
const PCFG={ground:{ease:8,snap:4,ok:.12},air:{ease:3,snap:40,ok:.25},veh:{ease:5,snap:14,ok:.2},keep:2000,stateWait:1};
// which kind of movement we can work out ourselves: 'foot' (ground, falling, gliding), 'veh' (at the wheel) or null (wait for the server)
const predictable=p=>p.dead||p.state==='ship'?null:p.veh?(p.seat===0&&!p.veh.dead?'veh':null):'foot';
function predReset(){Object.assign(PRED,{on:null,veh:null,hist:[],fix:[0,0,0,0],jump:false,release:false,differ:0})}
function predict(dt){const p=S.p,kind=predictable(p);
 if(!kind){PRED.on=null;PRED.jump=PRED.release=false;return}
 if(PRED.on!==kind||PRED.veh!==p.veh){const jump=PRED.jump;predReset();PRED.on=kind;PRED.veh=p.veh;PRED.jump=jump;
  if(kind==='foot'){const v=PRED.vel||[0,0,0];if(!PRED.local){if(p.to)Object.assign(p,{x:p.to.x,y:p.to.y,z:p.to.z});Object.assign(p,{vx:v[0],vy:v[1],vz:v[2]})}PRED.local=false;Object.assign(p,{slideT:0,wasCrouch:p.crouch})}
  else{const v=p.veh;v.slip=null;if(v.to)Object.assign(v,{x:v.to.x,y:v.to.y,z:v.to.z,yaw:v.to.yaw});Object.assign(v,{vy:0,lvy:0,pty:v.y,air:false})}}
 const o=kind==='veh'?p.veh:p,C=kind==='veh'?PCFG.veh:p.state==='ground'?PCFG.ground:PCFG.air;
 // ease in whatever the server disagreed about, moving the remembered path with it
 const f=PRED.fix,k=Math.min(1,dt*C.ease),d=f.map(v=>v*k);o.x+=d[0];o.y+=d[1];o.z+=d[2];if(kind==='veh')o.yaw+=d[3];for(let i=0;i<4;i++)f[i]-=d[i];for(const h of PRED.hist){h.x+=d[0];h.y+=d[1];h.z+=d[2];h.yaw+=d[3]}
 const on=!paused,key=n=>on&&keys[n]?1:0,mf=key('w')-key('s'),mr=key('d')-key('a'),l=Math.hypot(mf,mr)||1,fx=Math.sin(p.yaw),fz=Math.cos(p.yaw),mx=(fx*mf-fz*mr)/l,mz=(fz*mf+fx*mr)/l;
 if(kind==='veh'){o.th=mf;o.st=mr;o.hb=!!key(' ');o.boost=on&&!!sprinting();o.driver=p;
  const n=Math.max(1,Math.ceil(dt*30-.01));for(let i=0;i<n;i++)vehPhys(o,dt/n);PRED.jump=false}
 else if(p.state==='ground'){groundMove(p,mf||mr?mx:0,mf||mr?mz:0,walkSpeed(p,mf,sprinting()),dt);
  if(S.arena)arenaHold(p);
  if(PRED.jump&&!p.air){PRED.jump=false;p.vy=p.swim?4:7.4;p.air=true;p.crouch=false}
  if(!p.air)for(const q of pads())if(Math.abs(p.x-q.x)<JUMP.radius&&Math.abs(p.z-q.z)<JUMP.radius&&Math.abs(p.y-q.y)<.7){launch(p);break}}
 else{const want=PRED.jump;PRED.jump=false;airMove(p,dt,mx,mz,!!key('w')&&p.state==='fall',want)}
 if(PRED.release)PRED.jump=PRED.release=false;
 const now=performance.now();PRED.hist.push({t:now,x:o.x,y:o.y,z:o.z,yaw:o.yaw,vx:o.vx,vz:o.vz});while(PRED.hist.length&&now-PRED.hist[0].t>PCFG.keep)PRED.hist.shift()}
// compare where the server says we were with where we had ourselves at that moment. srv: {x,y,z,yaw,vx,vz}
function reconcile(srv,ack){const p=S.p,t0=ack&&PRED.sent.get(ack[0]);if(!PRED.on||!t0)return;
 const o=PRED.on==='veh'?p.veh:p,C=PRED.on==='veh'?PCFG.veh:p.state==='ground'?PCFG.ground:PCFG.air;
 const t=t0+Math.max(0,ack[1]-1/60)*1000,H=PRED.hist;let i=H.findIndex(h=>h.t>=t);if(i<0)i=H.length-1;if(i<0||H[0].t>t+50)return;
 const a=H[Math.max(0,i-1)],b=H[i],k=b.t>a.t?clamp((t-a.t)/(b.t-a.t),0,1):1,e=[srv.x-lerp(a.x,b.x,k),srv.y-lerp(a.y,b.y,k),srv.z-lerp(a.z,b.z,k),PRED.on==='veh'?angle(0,srv.yaw-lerp(a.yaw,b.yaw,k),1):0],L=Math.hypot(e[0],e[1],e[2]);
 PRED.error=Math.hypot(e[0],e[2]);
 if(L>C.snap){Object.assign(o,{x:srv.x,y:srv.y,z:srv.z});if(PRED.on==='veh')Object.assign(o,{yaw:srv.yaw,vx:srv.vx,vz:srv.vz});else if(p.state==='ground')p.vx=p.vz=p.vy=0;PRED.hist=[];PRED.fix=[0,0,0,0]}   // thrown or teleported: just go there
 else{PRED.fix=L>C.ok||Math.abs(e[3])>.02?e:[0,0,0,0];
  // a car keeps its speed, so a wrong speed has to be put right too
  if(PRED.on==='veh'){const dx=(srv.vx-lerp(a.vx,b.vx,k))*.35,dz=(srv.vz-lerp(a.vz,b.vz,k))*.35;if(Math.hypot(dx,dz)>.05){o.vx+=dx;o.vz+=dz;for(const h of H){h.vx+=dx;h.vz+=dz}}}}}
// ---------- shooting: flash, tracer, sound, recoil and ammo at once. Hits and damage still come only from the server
const TRIG={acc:0,shots:[],swings:[],click:false,cur:-1,rl:0,rlAt:0};
const trigReset=()=>Object.assign(TRIG,{acc:0,shots:[],swings:[],click:false,cur:-1,rl:0,rlAt:0});
function localReload(){const p=S.p;if(p.rl>0||TRIG.rl>0)return;const was=p.rl;startReload(p);if(p.rl>was){TRIG.rl=p.rl;TRIG.rlAt=performance.now()}}
function trigger(dt){const p=S.p,now=performance.now(),old=t=>now-t<1500;TRIG.shots=TRIG.shots.filter(s=>{if(!old(s.t)&&s.r)s.r.dead=true;return old(s.t)});TRIG.swings=TRIG.swings.filter(old);
 if(p.dead||p.state!=='ground'){p.burstQ=0;return}
 if(TRIG.cur!==p.cur){TRIG.cur=p.cur;TRIG.rl=0;p.burstQ=0;p.cd=Math.max(p.cd||0,.25)}
 if(TRIG.rl>0)TRIG.rl=Math.max(0,TRIG.rl-dt);p.rl=p.rl>0?Math.max(0,p.rl-dt):0;
 // the server's clock runs at 30 steps a second; using the same steps keeps the rate of fire identical
 TRIG.acc=Math.min(.2,TRIG.acc+dt);const h=1/30;while(TRIG.acc>=h){TRIG.acc-=h;p.cd=(p.cd||0)-h;const w=p.slots[p.cur],g=w&&GUN[w.n],down=!paused&&(mouse.l||TRIG.click);
  const aim=()=>{const cd=camFwd(p),eye=S.camEye||eyeOf(p),o=p.veh?V3.add(eye,V3.mul(cd,p.veh.T.cd+2.5)):eye;return V3.add(o,V3.mul(cd,Math.min(cast(o,cd,450,p).t,450)))};
  if(p.burstQ>0){S.aim=aim();tickBurst(p,h)}
  if(!down||S.build){mouse._f=0;continue}
  if(TRIG.click){TRIG.click=false;mouse._f=0}
  if(!g){if(w&&w.n==='pickaxe'&&!p.veh&&p.cd<=0){p.cd=.5;p.anim.swing=1;TRIG.swings.push(now);AU.noise([p.x,p.y+1,p.z],{f:700,type:'bandpass',dur:.15,vol:.25})}continue}
  if(!(g.auto||!mouse._f))continue;
  if(w.ammo<=0){localReload();if(!g.auto)mouse._f=1;continue}
  if(p.rl<=0&&TRIG.rl<=0&&fire(p,S.aim=aim()))mouse._f=1;else if(!g.auto)mouse._f=1}}
const sprinting=()=>SET.toggleSprint?PRED.sprint:!!keys.shift;
// ---------- match start: build the same scene the server is running
const lootFrom=r=>({nid:r[0],x:r[1],y:r[2],z:r[3],it:{k:r[4],n:r[5],r:r[6],amt:r[7],ammo:r[9]<0?null:r[9]},settled:!!r[8],born:-9});
function netPiece(r){const[nid,kind,x0,x1,y0,y1,z0,z1,t,dir,max,born,hp,ed]=r;let b=NET.pieces.get(nid);if(b){if(ed!=null&&ed!==pieceState(b)&&!(performance.now()-(b.edT||-9e9)<1500))setPiece(b,ed);if(b.mine&&S.t-b.born<1&&hp>=max*.35)return;if(hp<b.hp-1)b.flash=S.t;b.hp=hp;return}   // our own piece is a moment ahead while it goes up
 b={nid,kind,x0,x1,y0,y1,z0,z1,t,dir,max,born,hp,piece:true};if(kind===4){b.ax=dir%2;b.k=(y1-y0)/2}sAdd(b);S.pieces.push(b);NET.pieces.set(nid,b);if(ed&&kind!==3&&kind!==4)setPiece(b,ed)}
function netUnit(u){const def=OUTFITS.some(o=>o.id===u.outfit)?u.outfit:'coast',look=makeLook(def,u.id===NET.id);look.mask=typeof maskOK==='function'&&maskOK(u.mask)?u.mask:null;
 return{id:u.id,name:u.name,bot:u.bot,look,x:0,y:200,z:0,vx:0,vy:0,vz:0,yaw:0,pitch:0,hp:100,sh:50,slots:[{n:'pickaxe'}],cur:0,mats:0,med:0,cell:0,kills:0,dmg:0,cd:0,rl:0,chan:null,crouch:false,ads:false,
  anim:{ph:0,swing:0,kick:0},air:false,gb:null,state:'ship',dead:false,deathT:-9,veh:null,seat:0,unsent:true}}
// ---------- modes: what each one looks like here. The server keeps the score and sends it when it changes
function netEnter(u){if(!u||u.id===NET.id)return;const old=NET.units.get(u.id);if(old)return;const n=netUnit(u);n.x=n.z=1e4;NET.units.set(u.id,n);S.units.push(n)}   // someone joined while the match runs
function netOwn(o,first){const p=S.p;if(!o)return;
 for(const[id,kills,lvl,team,zombie,gone]of o.u||[]){const u=NET.units.get(id);if(!u)continue;const was={lvl:u.lvl,zombie:u.zombie};Object.assign(u,{lvl,team,zombie:!!zombie,gone:!!gone});if(u!==p)u.kills=kills;else if(!first){
  if(lvl>was.lvl&&lvl<LADDER.length)levelNote(u);if(zombie&&!was.zombie)showBig('YOU ARE INFECTED · CATCH THE OTHERS')}}
 if(o.s){const mine=p.team===2?[o.s[1],o.s[0]]:o.s,old=S.score,R=o.r,was=S.round;S.score=mine;if(R)S.round={n:R[0],over:R[1]};
  if(R&&!first){if(R[1]&&!was.over)showBig(mine[0]>old[0]?'ROUND WON':mine[1]>old[1]?'ROUND LOST':'DRAW');else if(R[0]>was.n)showBig('ROUND '+R[0])}}}
function netMode(m){const M=MODES[m.mode];S.mode=M?{...M}:{...S.mode,sky:true};S.modeId=M?m.mode:'solo';S.score=[0,0];S.round=m.own&&m.own.r?{n:0,over:0}:null;S.grav=M&&M.gravity||1;
 S.arena=m.arena?{x:m.arena[0],z:m.arena[1],r:m.arena[2]}:null;if(S.arena)S.crates=[];if(!S.mode.storm)S.ship=null;netOwn(m.own,true)}
// started again on the ground (small modes): stand there at once, facing the middle
function netSpawn(e){const p=S.p;Object.assign(p,{x:e.x,y:e.y,z:e.z,yaw:e.yaw,pitch:0,vx:0,vy:0,vz:0,dead:false,air:false,state:'ground',crouch:false,veh:null,seat:0,emo:null,to:{x:e.x,y:e.y,z:e.z,yaw:e.yaw},from:{x:e.x,y:e.y,z:e.z,yaw:e.yaw},unsent:false});
 predReset();PRED.local=true;PRED.vel=[0,0,0];trigReset();S.build=0;S.killer=S.spect=null;S.hurtFrom=null;NET.sent.crouch=false;NET.serverCrouch=null;showMsg(null)}
function netStart(m){NET.id=m.you;const keep={mode:SET.mode,bots:SET.bots};SET.mode='solo';SET.bots=0;
 for(const t of trees)if(t.dead){t.dead=false;t.solid.dead=false;sAdd(t.solid);t.item.alive=true;t.item.c.dirty=true}
 start();SET.mode=keep.mode;SET.bots=keep.bots;
 for(const v of S.vehicles)sDel(v.solid);
 NET.units=new Map(m.units.map(u=>[u.id,netUnit(u)]));NET.loot=new Map();NET.pieces=new Map();NET.buf=[];NET.time=m.time;NET.serverCrouch=null;NET.sel=0;NET.killerId=0;NET.sent={cur:0};NET.live=true;NET.fresh=true;NET.ghosts=[];
 const me=NET.units.get(m.you);for(const u of S.units)freeLook(u.look);
 S.net=true;S.t=m.time;S.p=me;S.units=[...NET.units.values()];netMode(m);S.vehicles=m.vehicles.map(v=>mkVeh(v));S.loot=[];
 for(const r of m.loot){const l=lootFrom(r);NET.loot.set(l.nid,l);S.loot.push(l)}
 resetDoors();netDoors(m.doors);for(const r of m.pieces)netPiece(r);netTrees(m.trees,false);for(const i of m.crates)if(S.crates[i])S.crates[i].open=true;for(const r of m.veh)netVeh(r,true);
 predReset();trigReset();actReset();PRED.sent.clear();PRED.sprint=PRED.shiftWas=false;
 if(S.ship)showMsg('Online match · SPACE to jump from the drop ship');else note5(S.mode.own==='build'?'Build anything you like together · G edits a piece':S.mode.desc)}
// door changes from the server; a door we are still waiting to hear about keeps the way we swung it
function netDoors(list){if(!Array.isArray(list))return;for(const[i,o]of list){const d=DOORS[i];if(d&&!ACT.wait.some(w=>w.a==='door'&&w.i===i))setDoor(d,!!o)}}
function netTrees(list,fx){for(const i of list){const t=trees[i];if(!t||t.dead)continue;t.dead=true;sDel(t.solid);t.item.alive=false;t.item.c.dirty=true;if(fx)burst(t.x,t.y+3,t.z,'leaves',40)}}
function netVeh(r,snap){const v=S.vehicles[r[0]];if(!v)return;const[,x,y,z,yaw,rx,rz,hp,dead,driver,st,vx,vz,boost]=r;
 if(hp<v.hp)v.flash=S.t;if(dead&&!v.dead){v.fireT=0;if(v.T.boat)v.sinkT=0}
 const o=v.slip||{x:0,y:0,z:0,yaw:0};v.from={x:v.x-o.x,y:v.y-o.y,z:v.z-o.z,yaw:v.yaw-o.yaw,rx:v.rx,rz:v.rz};v.age=0;v.to={x,y,z,yaw,rx,rz};v.srv={x,y,z,yaw,vx,vz};v.hp=hp;v.dead=!!dead;v.driver=NET.units.get(driver)||null;
 if(!(PRED.on==='veh'&&PRED.veh===v&&!snap)){v.st=st;v.vx=vx;v.vz=vz;v.boost=!!boost}
 if(snap)Object.assign(v,{x,y,z,yaw,rx,rz});v.moved=2}
// supply drops: a landed one becomes a crate, in the same order as on the server
function netDrops(rows){S.drops=S.drops||[];rows.forEach(([x,y,z,landed,open],i)=>{let d=S.drops[i];if(!d){d=S.drops[i]={x,z,y,landed:false};if(!landed){showBig('SUPPLY DROP INCOMING');AU.tone(null,{f0:520,f1:780,dur:.5,vol:.35,type:'square'})}}
  d.y=y;d.open=!!open;if(landed&&!d.landed){d.landed=true;d.crate=S.crates.length;S.crates.push({x,y,z,yaw:0,open:!!open,drop:true});burst(x,y,z,'dust',30)}else if(d.landed&&open)S.crates[d.crate].open=true})}
// ---------- snapshots
const angle=(a,b,t)=>{let d=b-a;while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;return a+d*t};
function netApply(m){const p=S.p,R=S.ring;NET.time=m.time;NET.alive=m.alive;
 for(const e of m.ev)if(e.e==='did')actAnswer(e,m);
 const seatWait=actWaiting('enter','exit');
 const[rx,rz,rr,ri,sh,next,ts,tx,tz,tr]=m.ring;if(sh&&!R.shrink){showBig('THE STORM IS CLOSING IN')}Object.assign(R,{x:rx,z:rz,r:rr,i:ri,shrink:!!sh,next,ts,tx,tz,tr});
 S.ship=m.ship?{x:m.ship[0],y:m.ship[1],z:m.ship[2],dx:m.ship[3],dz:m.ship[4],sp:30}:null;
 NET.tags=new Map((m.tags||[]).map(([id,...at])=>[id,at]));   // real players too far away to draw
 const seen=new Set();for(const r of m.units){const[id,x,y,z,yaw,pitch,fl,state,wn,wr,veh,seat,emo]=r,u=NET.units.get(id);if(!u)continue;seen.add(id);
  const mine=u===p&&!(fl&4)&&state!=='ship'&&(seatWait||PRED.on&&(PRED.on==='veh'?p.veh===S.vehicles[veh]:veh<0));
  const from=u.unsent?{x,y,z,yaw}:{x:u.x,y:u.y,z:u.z,yaw:u.yaw};u.from=from;u.to={x,y,z,yaw};u.unsent=false;u.age=0;
  if(!mine){u.crouch=!!(fl&1);u.air=!!(fl&2)}if(u!==p)emoteFromCode(u,emo);const dead=!!(fl&4);if(dead&&!u.dead)u.deathT=S.t;u.dead=dead;if(u!==p){u.ads=!!(fl&8)}if(!mine)u.dive=!!(fl&16);if(u!==p)u.state=state;if(u!==p){u.pitch=pitch;if(u.slots.length<2||u.slots[1].n!==wn)u.slots=[{n:'pickaxe'},{n:wn,r:wr,ammo:30}];u.cur=wn==='pickaxe'?0:1}
  if(u!==p||!seatWait){u.veh=veh>=0?S.vehicles[veh]:null;u.seat=seat}if(mine&&!seatWait&&PRED.on==='foot'&&m.self)reconcile({x,y,z},m.self.ack)}
 // anyone out of range is parked out of sight until they come back
 for(const u of S.units)if(!seen.has(u.id)&&!u.dead){u.unsent=true;u.x=u.z=1e4;u.to=null}
 for(const u of S.units){u.drawState=u.state}
 for(const r of m.loot){let l=NET.loot.get(r[0]);if(l){const n=lootFrom(r);l.to=[n.x,n.y,n.z];l.it=n.it;l.settled=n.settled}else{l=lootFrom(r);NET.loot.set(l.nid,l);S.loot.push(l)}}
 for(const id of m.lootGone){const l=NET.loot.get(id);if(l){NET.loot.delete(id);const i=S.loot.indexOf(l);if(i>=0)S.loot.splice(i,1)}}
 for(const r of m.pieces)netPiece(r);
 for(const id of m.piecesGone){const b=NET.pieces.get(id);if(b){NET.pieces.delete(id);sDel(b);S.pieces.splice(S.pieces.indexOf(b),1);burst((b.x0+b.x1)/2,(b.y0+b.y1)/2,(b.z0+b.z1)/2,'chips',24)}}
 netDrops(m.drops);netTrees(m.trees,true);for(const i of m.crates){const c=S.crates[i];ACT.crates=ACT.crates.filter(k=>k.c!==c);if(c&&!c.open){c.open=true;burst(c.x,c.y+.6,c.z,'elim',20)}}
 for(const r of m.veh)netVeh(r,NET.fresh);NET.fresh=false;netDoors(m.doors);
 // who sits where, so passengers ride with the car and full cars offer no seat
 for(const v of S.vehicles)v.seats.fill(null);for(const u of S.units)if(u.veh&&!u.dead)u.veh.seats[u.seat]=u;
 if(!seatWait&&PRED.on==='veh'&&p.veh&&p.veh===PRED.veh&&p.veh.srv&&m.self)reconcile(p.veh.srv,m.self.ack);
 for(const s of m.feed){const me=s.includes(p.name);S.feed.unshift({s:esc(s),t:S.t,me})}S.feed.length=Math.min(S.feed.length,8);
 netOwn(m.own);for(const[id,hp]of m.mates||[]){const u=NET.units.get(id);if(u)u.hp=hp}
 for(const e of m.ev)netEvent(e);
 S.rockets=m.rockets.map(shellRow).filter(Boolean).concat(SHELLS.mine);
 if(m.self)netSelf(m.self)}
function netSelf(s){const p=S.p,was=p.state;PRED.vel=s.v;p.hp=s.hp;p.sh=s.sh;p.slots=s.slots;
 if(TRIG.rl>0&&!(s.rl>0)&&performance.now()-TRIG.rlAt>900)TRIG.rl=0;   // the server never started that reload
 p.mats=s.mats;p.med=s.med;p.cell=s.cell;p.rl=s.rl||TRIG.rl;p.kills=s.kills;p.dmg=s.dmg;if(!PRED.on||was==='ship'||s.state==='ship')p.state=s.state;else if(s.state!==p.state){PRED.differ=PRED.differ||S.t;if(S.t-PRED.differ>PCFG.stateWait){p.state=s.state;p.air=s.air;[p.vx,p.vy,p.vz]=s.v;PRED.differ=0}}else PRED.differ=0;
 if(!PRED.on)p.air=s.air;
 // our weapon choice stands until the server has seen it
 if(s.sel===NET.sel&&p.cur===NET.sent.cur)p.cur=NET.sent.cur=s.cur;
 actSelf(s);
 {const w=p.slots[p.cur];if(w&&GUN[w.n])w.ammo=Math.max(0,w.ammo-TRIG.shots.filter(s=>s.w===w.n).length)}   // shots fired here that the server has not answered yet
 if(!actWaiting('enter','exit')){const veh=s.veh>=0?S.vehicles[s.veh]:null;p.seat=s.seat;if(veh&&!p.veh){p.yaw=veh.yaw;p.pitch=-.16;S.lookT=-9;S.build=0}p.veh=veh}
 if(s.dead&&!p.dead){p.deathT=S.t;S.specT=S.t;S.killer=NET.units.get(NET.killerId)||null;showMsg(S.round?'Out until the next round':'Eliminated · watching')}
 if(s.dead&&s.back!=null)showMsg(`${S.arena?'Back in':'Dropping back in from the sky in'} ${Math.max(1,Math.ceil(s.back))}…`);else if(p.dead&&!s.dead){S.killer=null;showMsg(s.state==='glide'?'Back in the sky · steer with WASD':null)}p.dead=s.dead;if(s.dead)p.hp=0;if(s.place)p.place=s.place;
 if(s.crouch!==NET.serverCrouch){NET.serverCrouch=s.crouch;p.crouch=s.crouch;NET.sent.crouch=s.crouch}
 if(was==='ship'&&p.state==='fall'){[p.vx,p.vy,p.vz]=s.v;showMsg('Hold W to dive · SPACE opens the glider')}else if(was!=='ground'&&p.state==='ground')showMsg(null)}
function netEvent(e){const p=S.p;
 if(e.e==='shot'){const u=NET.units.get(e.id);if(!u)return;const g=GUN[e.w];if(!g)return;
  if(u===p&&TRIG.shots.length){const s=TRIG.shots.shift();if(s.r)s.r.rid=e.rid;return}   // already shown when the trigger was pulled
  u.anim.kick=1;if(!g.rocket)casing(u);
  for(const b of e.b){S.tracers.push({a:e.o,b,t:e.p?.05:.07,w:e.p?.02:g.cls==='Sniper Rifle'?.06:.035});burst(b[0],b[1],b[2],'spark',3)}
  S.flash={p:e.o,t:.05};burst(e.o[0],e.o[1],e.o[2],'flash',1);AU.shot(g.snd,e.o,u===p);
  if(u===p){p.pitch=Math.min(1.45,p.pitch+g.kick*(p.ads?.6:1));p.yaw+=rnd(-1,1)*g.kick*.25;S.bloom=Math.min(1,(S.bloom||0)+.3)}}
 else if(e.e==='spawn')netSpawn(e);
 else if(e.e==='swing'){const u=NET.units.get(e.id);if(u===p&&TRIG.swings.length)TRIG.swings.shift();else if(u)u.anim.swing=1}
 else if(e.e==='boom'){if(e.rid&&shellBoom(e))return;const[x,y,z]=e.p;burst(x,y,z,'fire',26);burst(x,y,z,'smoke2',18);burst(x,y,z,'debris',22);AU.boom(e.p);S.boom={p:[x,y+1,z],t:.25};S.shake=Math.max(S.shake,clamp(1.2-Math.hypot(p.x-x,p.y-y,p.z-z)/40,0,1))}
 else if(e.e==='hit'){S.hitT=S.t;S.hitKill=e.kill;S.dmgN.push({p:[e.p[0],e.p[1]+.3,e.p[2]],v:e.v,c:e.head?'#ffd23f':e.sh?'#5ab4ff':'#fff',t:0,dx:rnd(-30,30)});burst(e.p[0],e.p[1],e.p[2],'hit',6);AU.hit(e.head)}
 else if(e.e==='hurt'){S.hurtT=S.t;S.hurtFrom=e.from}
 else if(e.e==='elim'){const u=NET.units.get(e.id);if(u){burst(u.x,u.y+1,u.z,'elim',40);if(e.by===NET.id){const rev=e.id===NET.killerId;showBig(rev?`REVENGE · ${esc(u.name)}`:`ELIMINATED ${esc(u.name)}`);AU.elim();if(rev){NET.killerId=0;AU.tone(null,{f0:392,f1:784,dur:.35,vol:.25,type:'square',delay:.15})}}if(u===p)NET.killerId=e.by}}
 else if(e.e==='toast')toast(e.t)}
// ---------- per frame
function netStep(dt){if(!NET.live)return;const s=S,p=s.p;s.t+=dt;emoteTick([p]);if(Math.abs(s.t-NET.time)>.25)s.t=NET.time;
 for(const u of s.units){u.anim.kick=Math.max(0,u.anim.kick-dt*9);u.anim.swing=Math.max(0,u.anim.swing-dt*2.2);
  if(u===p&&PRED.on&&PRED.on===predictable(p)){if(!u.dead&&u.state==='ground')u.anim.ph+=Math.hypot(u.vx,u.vz)*dt*1.5;continue}
  if(!u.to)continue;u.age+=dt;const k=Math.min(1.25,u.age*15);const ox=u.x,oz=u.z;u.x=lerp(u.from.x,u.to.x,k);u.y=lerp(u.from.y,u.to.y,k);u.z=lerp(u.from.z,u.to.z,k);
  if(u!==p||p.dead)u.yaw=angle(u.from.yaw,u.to.yaw,Math.min(1,k));
  const vx=(u.x-ox)/Math.max(dt,1e-3),vz=(u.z-oz)/Math.max(dt,1e-3);u.vx+=(vx-u.vx)*Math.min(1,dt*10);u.vz+=(vz-u.vz)*Math.min(1,dt*10);if(u.state==='ground')u.anim.ph+=Math.hypot(u.vx,u.vz)*dt*1.5}
 for(const v of s.vehicles){if(!v.to||PRED.on==='veh'&&PRED.veh===v&&p.veh===v)continue;
  const T=v.to,F=v.from||T;v.age=(v.age||0)+dt;const k=v.age>.4?1:Math.min(1.25,v.age*15);v.x=lerp(F.x,T.x,k);v.y=lerp(F.y,T.y,k);v.z=lerp(F.z,T.z,k);v.yaw=angle(F.yaw,T.yaw,k);v.rx=lerp(F.rx,T.rx,Math.min(1,k));v.rz=lerp(F.rz,T.rz,Math.min(1,k));
  if(v.slip){const o=v.slip,d=Math.exp(-dt*2);for(const n in o)o[n]*=d;v.x+=o.x;v.y+=o.y;v.z+=o.z;v.yaw+=o.yaw;v.moved=Math.max(v.moved||0,dt*2);if(Math.hypot(o.x,o.y,o.z)<.01&&Math.abs(o.yaw)<.002)v.slip=null}
  const vf=v.vx*Math.sin(v.yaw)+v.vz*Math.cos(v.yaw);v.sf=vf;v.spin+=vf*dt/Math.max(v.T.wr,.2);v.steerA+=(v.st*.5-v.steerA)*Math.min(1,dt*10);v.propA+=dt*(8+Math.abs(vf)*3);
  if(v.moved>0){v.moved-=dt;vehBox(v);v.M=M4.trs(v.x,v.y,v.z,v.yaw,v.rx,v.rz,1,1,1);vehSteerM(v)}if(v.seats.some(Boolean))syncRiders(v)}
 for(const r of s.rockets){if(r.mine)continue;const st=dt;r.p=[r.p[0]+r.v[0]*st,r.p[1]+r.v[1]*st,r.p[2]+r.v[2]*st];if(Math.random()<dt*40)burst(r.p[0],r.p[1],r.p[2],'trail',1)}
 for(const g of NET.ghosts)if(s.t>g.until)g.b.ghost=false;NET.ghosts=NET.ghosts.filter(g=>s.t<=g.until);
 if(s.ship){s.ship.x+=s.ship.dx*s.ship.sp*dt;s.ship.z+=s.ship.dz*s.ship.sp*dt}
 // looking around is immediate; everything else waits for the server
 if(!p.dead){const g=curGun(p),sens=(p.ads?.55:1)*(g&&GUN[g.n].scope&&p.ads?GUN[g.n].scope*1.6:1)*Q.sens,arrow=(keys.arrowright?1:0)-(keys.arrowleft?1:0),up=(keys.arrowup?1:0)-(keys.arrowdown?1:0);
  p.yaw-=(SET.invertX?-1:1)*look.dx*.0022*sens+arrow*dt*2.2;p.pitch=clamp(p.pitch-(SET.invertY?-1:1)*look.dy*.0022*sens+up*dt*1.4,p.veh?-1.1:-1.45,p.veh?.8:1.45);if(Math.abs(look.dx)+Math.abs(look.dy)>2)s.lookT=s.t;
  p.ads=mouse.r&&!s.build&&!!curGun(p)&&!p.veh;const nl=nearestLoot(p,2.4),c=nearestCrate(p,2.3),nv=nearestVeh(p),dr=nl||c||nv?null:nearestDoor(p);s.near=p.veh?null:nl||c||nv||dr;s.nearK=!s.near?null:nl?'loot':c?'crate':nv?'veh':'door'}
 look.dx=look.dy=0;s.bloom=Math.max(0,(s.bloom||0)-dt*2.5);s.shake=Math.max(0,s.shake-dt*2.2);if(s.boom){s.boom.t-=dt;if(s.boom.t<=0)s.boom=null}
 if(p.state==='fall'||p.state==='glide')AU.setWind(p.state==='fall'?(p.dive?1:.7):.35);else AU.setWind(0);
 for(const b of s.pieces)if(s.t-b.born<1)b.hp=Math.min(b.max,b.hp+b.max*.65*dt);
 for(const t of s.tracers)t.t-=dt;s.tracers=s.tracers.filter(t=>t.t>0);if(s.flash){s.flash.t-=dt;if(s.flash.t<=0)s.flash=null}
 for(const q of s.parts){q.life-=dt;q.v[1]-=q.g*dt;q.p[0]+=q.v[0]*dt;q.p[1]+=q.v[1]*dt;q.p[2]+=q.v[2]*dt}s.parts=s.parts.filter(q=>q.life>0);for(const d of s.dmgN)d.t+=dt;s.dmgN=s.dmgN.filter(d=>d.t<1);
 if(keys.shift&&!PRED.shiftWas)PRED.sprint=!PRED.sprint;PRED.shiftWas=!!keys.shift;
 netInput();predict(dt);actStep(dt);trigger(dt)}
function netInput(){const p=S.p;if(p.dead)return;const active=!paused;
 if(p.cur!==NET.sent.cur){NET.sent.cur=p.cur;netSend({t:'slot',n:p.cur,q:++NET.sel})}
 if(S.build!==(NET.sent.build||0)){NET.sent.build=S.build;netSend({t:'build',n:S.build})}
 if(p.crouch!==NET.sent.crouch){NET.sent.crouch=p.crouch;netSend({t:'crouch',on:p.crouch})}
 const bits=active?['w','a','s','d'].reduce((b,k,i)=>b|(keys[k]?1<<i:0),0)|(sprinting()?16:0):0,l=active&&!!mouse.l,r=active&&!!mouse.r,sig=bits+','+l+r,now=performance.now();
 if(sig!==NET.sent.sig||now-NET.lastSend>33){NET.sent.sig=sig;NET.lastSend=now;const n=++PRED.seq;PRED.sent.set(n,now);PRED.sent.delete(n-200);netSend({t:'in',n,k:bits,yaw:+p.yaw.toFixed(4),pitch:+p.pitch.toFixed(4),l,r,v:viewTime()})}}
// the moment of the match we are looking at: other players are drawn slightly in the past, and the server aims our shots at that moment
function viewTime(){const u=S.units.find(u=>u!==S.p&&u.to&&!u.dead);return +(NET.time-(1-Math.min(1,u?u.age*15:1))/15).toFixed(3)}
// presses are sent the moment they happen, so a tap shorter than one drawn frame is not lost
function netPress(e,down){if(!NET.live||!S||S.p.dead||down&&(e.repeat||paused))return;const k=canonKey(e.key.toLowerCase(),SET.keys);if(k==='r'&&S.build)return;   // R turns the build piece while building
 if(k===' '){if(down)PRED.jump=true;else PRED.release=true}if(k==='r'&&down&&S.p.state==='ground')localReload();if(k==='e'){down?netUse():netUseEnd()}else if(k==='h'){if(down)netHeal()}else if([' ','r'].includes(k))netSend({t:'key',k,down});else netInput()}
addEventListener('keydown',e=>netPress(e,true));addEventListener('keyup',e=>netPress(e,false));
const netClick=e=>{if(NET.live&&S&&!S.p.dead){if(e.type==='mousedown'&&e.button===0)TRIG.click=true;netInput()}};cv.addEventListener('mousedown',netClick);addEventListener('mouseup',netClick);
function netEnd(){NET.live=false;if(S){S.over=true}unlockPointer();paused=false;$('pause').hidden=true;document.body.classList.remove('playing');$('menu').hidden=false;$('hud').hidden=true;showPass()}
function netOver(m){if(!NET.live)return;const me=m.table.find(r=>r.id===NET.id),own=S.mode.own,won=m.winners||[],win=!!me&&(m.winners?won.includes(NET.id):m.winner===S.p.name),level=own==='gungame',
  title=own==='build'?'BUILD MODE CLOSED':own&&m.winners&&!won.length?'MATCH ENDED':own==='duel'?(win?'YOUR SIDE WINS':'THE OTHER SIDE WINS'):own==='infect'?(NET.units.get(won[0])?.zombie?'THE INFECTED WIN':'THE SURVIVORS WIN'):win?(own?'#1 · YOU WIN':'#1 · LAST ONE STANDING'):m.winner?esc(m.winner)+' WINS':'MATCH OVER';
 if(win){showBig(title);AU.win();emote(S.p,'cheer')}
 setTimeout(()=>{netEnd();$('res').innerHTML=`<div class="rt">${title}</div><table class="board"><tr><th>Player</th><th>Place</th><th>${level?'Weapon':'Eliminations'}</th><th>Damage</th></tr>${m.table.sort((a,b)=>a.place-b.place).map(r=>`<tr><td>${esc(r.name)}</td><td>${own&&m.winners&&!won.length?'–':'#'+r.place}</td><td>${level?Math.min(r.lvl+1,LADDER.length):r.kills}</td><td>${r.dmg}</td></tr>`).join('')}</table>`},win?2500:800)}
// ---------- hook into the game
// damage is the server's business; predicted movement must never hurt you
const _netHurt=hurt;hurt=function(...a){if(S&&S.net)return;_netHurt(...a)};
const _netVehHit=vehHit;vehHit=function(...a){if(S&&S.net)return;_netVehHit(...a)};
// something a predicted car just drove through: let us pass now, the server removes it (or it comes back)
const ghostly=b=>{if(b.ghost)return;b.ghost=true;NET.ghosts.push({b,until:S.t+1.2})};
const _netPiece=pieceHit;pieceHit=function(b,d,by){if(S&&S.net){if(d>=300)ghostly(b);return}_netPiece(b,d,by)};
const _netTree=treeHit;treeHit=function(t,u){if(S&&S.net){if(!u&&t.hp<=60)ghostly(t.solid);return}_netTree(t,u)};
// a predicted shot is only a picture: remember it until the server answers
const _netShoot=shoot;shoot=function(u,aim){if(!(S&&S.net)){_netShoot(u,aim);return}const n=S.rockets.length;_netShoot(u,aim);const r=S.rockets.splice(n)[0];TRIG.shots.push({t:performance.now(),r,w:u.slots[u.cur].n});if(r)shellFired(r)};
const _localStep=step;step=function(dt){if(S&&S.net){netStep(dt);return}_localStep(dt)};
const _netHud=hud;hud=function(VP){_netHud(VP);if(!S.net)return;$('alive').textContent=NET.alive??'';
 // every real player's name, at any distance and through walls; bots get none. In the drop ship everyone stands together, so names stack.
 let row=0;const teams=!!S.round||isOwn('infect'),h=S.units.filter(u=>u!==S.p&&!u.dead&&!u.gone&&(!u.bot||S.round&&ally(u,S.p))).map(u=>{const far=u.unsent&&NET.tags&&NET.tags.get(u.id);if(u.unsent&&!far)return'';
  const[x,y,z]=far||[u.x,u.y,u.z],s=project([x,y+2.2,z],VP);if(!s)return'';const d=Math.hypot(x-S.p.x,z-S.p.z),up=u.state==='ship'&&!far?18*row++:0;
  return`<span class="ntag" style="left:${s[0]|0}px;top:${(s[1]|0)-up}px${teams?';color:'+(ally(u,S.p)?'#6fe89a':'#ff8f80'):''}">${esc(u.name)}${d>30?` <small>${Math.round(d)} m</small>`:''}</span>`}).join('')+ownMarks(S.p).map(([x,y,z,t,c])=>{const s=project([x,y,z],VP);return s?`<span style="left:${s[0]|0}px;top:${s[1]|0}px;color:${c}">${t}</span>`:''}).join('');if($('marks').innerHTML!==h)$('marks').innerHTML=h};
const _netLeave=leaveMatch;leaveMatch=function(){if(S&&S.net&&NET.live){netSend({t:'leave'});netEnd();return}_netLeave()};
{const box=document.createElement('div');box.id='online';$('modes').after(box);
 const say=t=>{if(!NET.ws)box.innerHTML='<h3>ONLINE</h3><p>'+t+'</p>'},
  local=/^(localhost|127\.|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname)||location.protocol==='file:',
  ping=(base,ms)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);return fetch(base+'ping',{signal:c.signal,cache:'no-store'}).then(r=>r.ok?r.text():'').catch(()=>'').finally(()=>clearTimeout(t))};
 say(local?'Start the game server to play online: <code>node Play/net/server.mjs</code>':'This page has no game server, so online matches are off here: every mode plays against practice bots, right in your browser.');
 // first the server this page came from (your own computer, your network, or a cloud server that serves the game itself) ...
 (location.hostname.endsWith('.github.io')?Promise.resolve(''):ping('',8000)).then(t=>{if(t==='unique-combat'){renderNet();return}
  // ... then the one game/online.json names; an https page can only reach an https server
  return fetch('game/online.json',{cache:'no-store'}).then(r=>r.ok?r.json():{}).catch(()=>({})).then(cfg=>{let s=String(cfg&&cfg.server||'').trim();if(!s)return;if(!s.endsWith('/'))s+='/';
   if(!/^https:\/\//.test(s)&&!(location.protocol==='http:'&&/^http:\/\//.test(s)))return;
   say('Waking up the online server… this can take up to a minute when nobody has played for a while.');
   const knock=n=>ping(s,70000).then(t=>{if(t==='unique-combat'){NET.base=s;renderNet()}else if(n>0)knock(n-1);else say('The online server did not answer, so online matches are off for now; practice modes still work. Reload the page in a minute to try again.')});
   knock(1)})})}
