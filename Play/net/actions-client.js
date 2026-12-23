'use strict';
/* Instant actions online: pick up, open, heal, build, get in and out, rockets and grenades.
   Each action happens on this screen at once and is sent to the server with a number. The server checks it and answers
   yes or no. Until the answer comes, the action is put back on top of every snapshot; a "no" undoes it. Loaded after client.js. */
const ACT={n:0,wait:[],chan:null,ended:0,endedAt:0,crates:[],timeout:3000};
const SHELLS={mine:[],done:[],silent:false};   // rockets and grenades we fired: still flying, and already gone off here
function actReset(){Object.assign(ACT,{wait:[],chan:null,ended:0,crates:[]});Object.assign(SHELLS,{mine:[],done:[]});PRED.local=false}
// extra: what the server needs to know; redo(p): put it back on top of an older snapshot; undo(): the server said no; done(event,snapshot): it said yes
function act(a,extra,h={}){const n=++ACT.n;ACT.wait.push({n,a,at:performance.now(),...h});netSend({t:'do',n,a,...extra});return n}
const actWaiting=(...kinds)=>ACT.wait.some(w=>kinds.includes(w.a));
function actAnswer(e,m){const i=ACT.wait.findIndex(w=>w.n===e.n);if(i<0)return;const w=ACT.wait.splice(i,1)[0];if(e.ok){if(w.done)w.done(e,m)}else if(w.undo)w.undo()}
// ---------- the E and H keys
function netUse(){const p=S.p;if(p.dead||paused||p.state!=='ground')return;
 if(p.veh){const v=p.veh;netInput();exitVeh(p);leaveVeh(v);PRED.local=true;act('exit',{});return}
 const l=nearestLoot(p,2.4),c=l?null:nearestCrate(p,2.3),v=l||c?null:nearestVeh(p);
 if(l)netTake(l);
 else if(c&&!p.chan){const n=act('open',{i:S.crates.indexOf(c)},{undo:()=>chanStop(n)});p.chan=ACT.chan={k:'crate',t:0,dur:.9,c,n}}
 else if(!c&&!v&&nearestDoor(p))netDoor(nearestDoor(p));
 else if(v&&enterVeh(p,v)){PRED.local=false;S.build=0;act('enter',{i:S.vehicles.indexOf(v)},{undo:()=>{if(p.veh!==v)return;v.seats[p.seat]=null;if(v.driver===p)v.driver=null;p.veh=null;p.seat=0;PRED.local=false;leaveVeh(v);toast('Could not get in')}})}}
// swing the door now; the server agrees or it swings back
function netDoor(d){const o=!d.open;setDoor(d,o);act('door',{i:d.i,o},{i:d.i,undo:()=>setDoor(d,!o)})}
function netUseEnd(){const c=S.p.chan;if(c&&c.k==='crate'){S.p.chan=null;act('stop',{})}}
function netHeal(){const p=S.p;if(p.dead||paused||p.state!=='ground'||p.chan)return;startHeal(p);if(p.chan){const n=act('heal',{k:p.chan.k},{undo:()=>chanStop(n)});p.chan.n=n;ACT.chan=p.chan}}
const chanStop=n=>{if(S.p.chan&&S.p.chan.n===n)S.p.chan=null};
function netTake(l){const p=S.p,it=l.it,gun=it.k==='gun';if(!give(p,it)){if(it.k==='food')toast('Already at full health');return}
 S.loot.splice(S.loot.indexOf(l),1);toast('Picked up '+itemName(it));AU.tone(null,{f0:700,f1:1100,dur:.08,vol:.25,type:'triangle'});
 const slot=p.cur,g=gun&&{...p.slots[slot]};if(gun){NET.sel++;NET.sent.cur=slot;TRIG.rl=0}
 act('take',{i:l.nid,q:NET.sel},{redo:p=>{if(gun){p.slots[slot]={...g};p.rl=0}else give(p,it)},
  undo:()=>{if(NET.loot.get(l.nid)===l&&!S.loot.includes(l))S.loot.push(l);toast('Someone else got it first')}})}
// ---------- building
function dropPiece(b){b.dropped=true;sDel(b);const i=S.pieces.indexOf(b);if(i>=0)S.pieces.splice(i,1);if(b.nid)NET.pieces.delete(b.nid)}
// take down a piece of your own: it goes when the server agrees (the next snapshot removes it and returns the wood)
function netRemove(b){if(!b.nid)return;act('remove',{i:b.nid},{undo:()=>toast('That piece could not be taken down')})}
// a new shape for a piece of your own: shown at once, put back if the server says no
function netEdit(b,s){if(!b.nid)return;const was=pieceState(b);if(!setPiece(b,s))return;b.edT=performance.now();act('edit',{i:b.nid,s},{undo:()=>{b.edT=0;setPiece(b,was);toast('That piece could not be edited')}})}
function netBuild(kind,at){const p=S.p;if(p.dead||p.veh||p.state!=='ground'||!place(p,kind||S.build,at))return false;const b=S.pieces[S.pieces.length-1];p.chan=null;
 act('build',{k:b.kind,c:b.cell},{redo:p=>{p.mats=Math.max(0,p.mats-BUILD.cost)},undo:()=>dropPiece(b),
  done:(e,m)=>{b.nid=e.nid;b.mine=true;if(m.pieces.some(r=>r[0]===e.nid))NET.pieces.set(e.nid,b);else dropPiece(b)}});return true}   // no row: it was built and destroyed between two snapshots
// ---------- a vehicle we stop predicting glides back to where the server has it instead of jumping
function leaveVeh(v){const T=v.to;v.th=v.st=0;if(!T)return;const s=v.srv||{vx:0,vz:0},F=v.from={...T,x:T.x-s.vx/15,z:T.z-s.vz/15},k=Math.min(1.25,(v.age||0)*15);
 v.slip={x:v.x-lerp(F.x,T.x,k),y:v.y-lerp(F.y,T.y,k),z:v.z-lerp(F.z,T.z,k),yaw:angle(0,v.yaw-T.yaw,1)}}
// ---------- rockets and grenades fly here from the moment of the shot and are steered onto the server's path
function shellFired(r){r.mine=true;r.fix=[0,0,0];SHELLS.mine.push(r)}
function shellRow([x,y,z,vx,vy,vz,gren,rid,owner,t]){const other={p:[x,y,z],v:[vx,vy,vz],grenade:!!gren,rot:S.t*9};if(owner!==NET.id)return other;
 const r=SHELLS.mine.find(r=>r.rid===rid);if(!r){const d=SHELLS.done.find(r=>r.rid===rid);return d&&t<d.t+.1?null:other}   // it went off here but flew on at the server: show it again
 // bring the server's rocket forward to the age ours has now, then close the gap gently
 const q={...r,p:[x,y,z],v:[vx,vy,vz],t,rest:!(vx||vy||vz),dead:false},tone=AU.tone;SHELLS.silent=true;AU.tone=()=>{};
 try{while(!q.dead&&r.t-q.t>1e-3){const h=Math.min(1/30,r.t-q.t);shellStep([q],h)}}finally{SHELLS.silent=false;AU.tone=tone}
 if(q.dead)return null;r.v=q.v;r.rest=q.rest;r.fix=V3.sub(q.p,r.p);if(V3.len(r.fix)>8){r.p=q.p;r.fix=[0,0,0]}return null}
function shellStep(list,dt){const all=S.rockets;S.rockets=list;try{stepRockets(dt);return S.rockets}finally{S.rockets=all}}
// the server's explosion: true if we already showed it in the same place
function shellBoom(e){const m=SHELLS.mine.findIndex(r=>r.rid===e.rid);if(m>=0){SHELLS.mine.splice(m,1);return false}
 const d=SHELLS.done.find(r=>r.rid===e.rid);return !!d&&V3.len(V3.sub(d.end,e.p))<4}
const _netExplode=explode;explode=function(p,r){if(S&&S.net){if(SHELLS.silent)return;if(r.mine){r.end=p.slice();SHELLS.done.push(r);if(SHELLS.done.length>20)SHELLS.done.shift()}}_netExplode(p,r)};
const _netBurst=burst;burst=function(...a){if(!SHELLS.silent)_netBurst(...a)};
// the server drops the replaced weapon; it appears with the next snapshot
const _netDropGun=dropGun;dropGun=function(w,u){if(!(S&&S.net))_netDropGun(w,u)};
// ---------- snapshots: called with the player's own state after it has been copied from the server
function actSelf(s){const p=S.p,now=performance.now(),mine=ACT.chan&&ACT.wait.some(w=>w.n===ACT.chan.n);
 if(s.dead){actReset();return}
 for(const w of ACT.wait)if(w.redo)w.redo(p);
 if(mine)return;   // our own progress bar, not answered yet
 if(!s.chan)p.chan=null;else if(!(p.chan&&p.chan.n===s.chan.n))p.chan=s.chan.n===ACT.ended&&now-ACT.endedAt<1500?null:s.chan}
// ---------- per frame
function actStep(dt){const p=S.p,now=performance.now();
 for(const w of ACT.wait.slice())if(now-w.at>ACT.timeout)actAnswer({n:w.n,ok:false});
 // progress bar; a finished crate springs open here, its contents follow from the server
 const c=p.chan;if(c){c.t=Math.min(c.dur,c.t+dt);if(c.k==='crate'&&c.c){if(c.c.open||Math.hypot(c.c.x-p.x,c.c.z-p.z)>2.8)p.chan=null;
   else if(c.t>=c.dur){c.c.open=true;ACT.crates.push({c:c.c,until:now+1500});burst(c.c.x,c.c.y+.6,c.c.z,'elim',20);AU.tone([c.c.x,c.c.y,c.c.z],{f0:520,f1:1040,dur:.25,vol:.4,type:'triangle'})}}
  if(c.t>=c.dur)p.chan=null}
 if(ACT.chan&&p.chan!==ACT.chan){ACT.ended=ACT.chan.n;ACT.endedAt=now;ACT.chan=null}
 for(const k of ACT.crates)if(now>k.until)k.c.open=false;ACT.crates=ACT.crates.filter(k=>now<=k.until);
 // one piece for each click
 // hold to keep building, as offline; each piece is still checked by the server
 if(S.build){S.buildCd=(S.buildCd||0)-dt;if(!paused&&(mouse.l||TRIG.click)&&S.buildCd<=0){S.buildCd=BUILD.repeat;buildPick(p,S.build)}TRIG.click=false}
 for(const l of S.loot)if(l.to){const k=Math.min(1,dt*16);l.x+=(l.to[0]-l.x)*k;l.y+=(l.to[1]-l.y)*k;l.z+=(l.to[2]-l.z)*k;if(l.settled&&Math.hypot(l.to[0]-l.x,l.to[1]-l.y,l.to[2]-l.z)<.01)l.to=null}
 const f=Math.min(1,dt*8);for(const r of SHELLS.mine)for(let i=0;i<3;i++){const d=r.fix[i]*f;r.p[i]+=d;r.fix[i]-=d}
 SHELLS.mine=shellStep(SHELLS.mine,dt);S.rockets=S.rockets.filter(r=>!r.mine).concat(SHELLS.mine)}
