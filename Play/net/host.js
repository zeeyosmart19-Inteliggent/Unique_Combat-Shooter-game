'use strict';
/* Server side of an online match. Runs after the game scripts, inside the same scope (see sim.mjs).
   Clients send what they are pressing and where they look. Movement, hits, damage, loot and storm are all decided here. */
let EV=[],ACTOR=null;                       // events for this snapshot; the human being simulated right now
let NEXTMODE='ffa';                         // the mode of the next match, a key of MODES
function ally(a,b){return !!(a&&b&&a!==b&&a.team&&a.team===b.team)}
function setupMode(){const M=S.mode=MODES[NEXTMODE];S.modeId=NEXTMODE;S.score=[0,0];if(!M.storm){S.ring.next=1e9;S.ship=null}}       // the mode's own set-up runs at the end of begin(), when everybody is there
function makeLook(){return{}}
function freeLook(){}
function toast(t){if(ACTOR)EV.push({to:ACTOR.id,e:'toast',t:String(t)})}
function showMsg(){}function showBig(){}function lockPointer(){}function unlockPointer(){}
const _realEnd=end;end=function(){};        // the server decides when the match is over
genWorld();
const TREE_HP=trees.map(t=>t.hp);
function resetTrees(){trees.forEach((t,i)=>{if(!t.dead){t.hp=TREE_HP[i];return}t.dead=false;t.hp=TREE_HP[i];t.solid.dead=false;sAdd(t.solid);t.item.alive=true;t.item.c.dirty=true})}
const humans=new Map();                     // id -> unit
const r2=v=>Math.round(v*100)/100,r3=v=>Math.round(v*1000)/1000;
// ---------- record what happens so clients can show and hear it
const _hurt=hurt;hurt=function(u,d,by,head,wn,at){if(u.dead||d<=0)return;const sh=u.sh,hp=u.hp;_hurt(u,d,by,head,wn,at);const dealt=Math.round(sh-u.sh+hp-Math.max(0,u.hp));
 if(by&&!by.bot&&by!==u&&dealt>0){const p=at||[u.x,u.y+1.4,u.z];EV.push({to:by.id,e:'hit',p:p.map(r2),v:dealt,head:!!head,kill:u.dead,sh:sh>0&&u.hp===hp})}
 if(!u.bot&&dealt>0)EV.push({to:u.id,e:'hurt',from:by?[r2(by.x),r2(by.z)]:null})};
const _kill=kill;kill=function(u,by,wn){const was=u.dead;_kill(u,by,wn);if(!was)EV.push({e:'elim',id:u.id,by:by&&by!==u?by.id:0})};
const _shoot=shoot;shoot=function(u,aim){u.safe=0;const from=S.tracers.length,flying=S.rockets.length;_shoot(u,aim);const w=u.slots[u.cur],g=GUN[w.n],r=S.rockets[flying];if(r)r.rid=S.nextId++;
 EV.push({e:'shot',id:u.id,w:w.n,o:muzzle(u).map(r2),b:S.tracers.slice(from).map(t=>t.b.map(r2)),p:g.pel?1:0,rid:r?r.rid:0})};
const _place=place;place=function(u,kind,at){return humans.has(u.id)&&!at?false:_place(u,kind,at)};   // people build only through 'do' messages
const _swing=swing;swing=function(u){const ready=u.cd<=0;_swing(u);if(ready)EV.push({e:'swing',id:u.id})};
const _explode=explode;explode=function(p,r){EV.push({e:'boom',p:p.map(r2),rad:r.rad,rid:r.rid||0});_explode(p,r)};
// ---------- the small modes (game/arenas.js) on the server
levelNote=()=>{};                            // each client says it from the numbers it gets
// someone starts again on the ground: their computer has to look the right way and forget where it thought it was
const spawned=u=>{if(!humans.has(u.id))return;Object.assign(u.input,{yaw:u.yaw,pitch:0,view:null,clicked:false});u.ctl=freshCtl();EV.push({to:u.id,e:'spawn',x:r2(u.x),y:r2(u.y),z:r2(u.z),yaw:r3(u.yaw)})};
const _arenaSpawn=arenaSpawn;arenaSpawn=function(u,side){_arenaSpawn(u,side);spawned(u)};
const _homeSpawn=homeSpawn;homeSpawn=function(u,i){_homeSpawn(u,i);spawned(u)};
// everybody's result. winners: ids of the people and bots who won
finish=function(won){if(S.result)return;S.over=true;const W=inPlay().filter(won),team=S.mode.own==='duel'||S.mode.own==='infect',last=inPlay().length+1;
 S.result={mode:S.modeId,winner:W.length?W[0].name:null,winners:W.map(u=>u.id),table:[...humans.values()].map(u=>({id:u.id,name:u.name,place:W.includes(u)?1:u.gone?last:team?2:S.mode.own?Math.max(W.length?2:1,rankOf(u)):u.place||1,kills:u.kills,dmg:Math.round(u.dmg),lvl:u.lvl||0}))}};
// ---------- human control: swap each player's own input into the game's single-player slots, then run the normal update
const CTL=['build','bloom','lookT','stepT','aim','aimHit','camEye','near','nearK','sprintOn','shiftWas','shake','hurtT'];
const freshCtl=()=>({build:0,bloom:0,lookT:-9,stepT:0,aim:null,aimHit:null,camEye:null,near:null,nearK:null,sprintOn:false,shiftWas:false,shake:0,hurtT:-9});
// the aim line starts at the same over-the-shoulder camera the client draws, computed here so a client cannot move it
function serverEye(p){const fwd=camFwd(p),scoped=p.ads&&curGun(p)&&GUN[curGun(p).n].scope&&!p.air,pv=[p.x,p.y+(p.crouch&&!p.air?1.2:1.62),p.z],r=[-Math.cos(p.yaw),0,Math.sin(p.yaw)];
 if(p.veh){const v=p.veh,c=[v.x,v.y+1.5,v.z],d=V3.sub(V3.add(c,V3.add(V3.mul(fwd,-v.T.cd),[0,.7,0])),c),l=V3.len(d),dn=V3.mul(d,1/l),sc=castSolids(c,dn,l),tt=Math.min(sc.b&&sc.b.veh===v?l:sc.t,castTerrain(c,dn,l),l),eye=V3.add(c,V3.mul(dn,Math.max(.4,tt-.25)));eye[1]=Math.max(eye[1],ground(eye[0],eye[2])+.3);return eye}
 if(scoped)return V3.add(pv,V3.mul(fwd,.35));
 const dist=p.ads?1.5:3.2,so=p.ads?.55:.72,want=V3.add(V3.add(pv,V3.mul(r,so)),V3.add(V3.mul(fwd,-dist),[0,.22,0])),d=V3.sub(want,pv),l=V3.len(d),dn=V3.mul(d,1/l);
 const tt=Math.min(castSolids(pv,dn,l).t,castTerrain(pv,dn,l),l),eye=V3.add(pv,V3.mul(dn,Math.max(.15,tt-.2)));eye[1]=Math.max(eye[1],ground(eye[0],eye[2])+.25);return eye}
// ---------- lag compensation: a player shoots at what was on their screen, which is slightly in the past.
// Everyone's last positions are kept, and while a player's trigger is handled the others stand where that player saw them.
const REWIND={max:.4,keep:16};
function remember(){for(const u of S.units){const h=u.past||(u.past=[]);if(u.dead||u.veh){h.length=0;continue}h.push([S.t,u.x,u.y,u.z]);if(h.length>REWIND.keep)h.shift()}}
function rewound(me,fn){const view=me.input&&me.input.view;if(typeof view!=='number'||view>=S.t)return fn();const t=Math.max(view,S.t-REWIND.max),moved=[];
 for(const u of S.units){const h=u.past;if(u===me||u.dead||u.veh||!h||h.length<2||t>=h[h.length-1][0])continue;let i=h.findIndex(r=>r[0]>=t);if(i<0)continue;const b=h[i],a=h[Math.max(0,i-1)],k=b[0]>a[0]?Math.max(0,Math.min(1,(t-a[0])/(b[0]-a[0]))):1;
  const now=[u.x,u.y,u.z],then=[1,2,3].map(j=>a[j]+(b[j]-a[j])*k);if(Math.hypot(now[0]-then[0],now[1]-then[1],now[2]-then[2])>12)continue;   // a teleport or respawn, not movement
  moved.push([u,now,then]);u.x=then[0];u.y=then[1];u.z=then[2]}
 try{return fn()}finally{for(const[u,now,then]of moved)if(u.x===then[0]&&u.z===then[2]){u.x=now[0];u.y=now[1];u.z=now[2]}}}
const _tickBurst=tickBurst;tickBurst=function(u,dt){if(u.burstQ>0&&humans.has(u.id))rewound(u,()=>_tickBurst(u,dt));else _tickBurst(u,dt)};
const dummy={dead:false,bot:false,state:'ground',x:0,y:0,z:0,id:0,place:0,slots:[],cur:0,kills:0,dmg:0,sh:0,hp:1};
const _playerUpdate=playerUpdate;
playerUpdate=function(dt){for(const u of humans.values()){if(u.dead)continue;const keep={};for(const k of CTL){keep[k]=S[k];S[k]=u.ctl[k]}
  const inp=u.input;keys=inp.keys;mouse=inp.mouse;look={dx:0,dy:0};S.p=u;ACTOR=u;u.yaw=inp.yaw;u.pitch=inp.pitch;const click=mouse.l;if(inp.clicked)mouse.l=true;
  S.camEye=serverEye(u);if(mouse.l&&!S.build)rewound(u,()=>_playerUpdate(dt));else _playerUpdate(dt);
  if(u.veh&&u.seat===0){const v=u.veh;v.th=(keys.w?1:0)-(keys.s?1:0);v.st=(keys.d?1:0)-(keys.a?1:0);v.hb=!!keys[' '];v.boost=!!keys.shift}
  mouse.l=click;inp.clicked=false;for(const k of inp.release)keys[k]=false;inp.release.clear();
  for(const k of CTL){u.ctl[k]=S[k];S[k]=keep[k]}S.p=dummy;ACTOR=null}};
// ---------- input from a client (already parsed JSON; every field is checked)
const num=(v,lo,hi,def)=>Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):def;
const HELD=['w','a','s','d','shift'],PRESS=[' ','r'];
// the client numbers its weapon choices; the last number we have seen goes back so it knows when our answer is up to date
const selected=(u,q)=>{if(Number.isSafeInteger(q))u.input.sel=q};
// ---------- actions the client has already shown: every one is checked here and answered with yes or no
// Reach is a little longer than on the client, because the two positions differ slightly while moving.
const REACH={loot:3.4,crate:3.1,veh:3,height:3.6,level:1.2,door:1};
const at=(list,i)=>Number.isInteger(i)&&i>=0?list[i]:undefined;
const DO={
 take(u,m){selected(u,m.q);if(u.veh)return false;const l=S.loot.find(l=>l.nid===m.i);return !!l&&Math.hypot(l.x-u.x,l.z-u.z)+Math.abs(l.y-u.y)*.5<=REACH.loot&&take(u,l)},
 open(u,m){const c=at(S.crates,m.i);if(!c||c.open||u.veh||u.chan||Math.hypot(c.x-u.x,c.z-u.z)+Math.abs(c.y-u.y)>REACH.crate)return false;u.chan={k:'crate',t:0,dur:.9,c,held:true,n:m.n};return true},
 stop(u){if(u.chan&&u.chan.k==='crate')u.chan=null;return true},
 heal(u,m){if(u.chan)return false;startHeal(u);if(u.chan)u.chan.n=m.n;return !!u.chan},
 build(u,m){const c=m.c;if(u.veh||![1,2,3,4,5].includes(m.k)||!Array.isArray(c)||c.length!==4||!c.every(Number.isFinite))return false;
  u.bTok=Math.min(BUILD.burst,(u.bTok??BUILD.burst)+(S.t-(u.bTokT??S.t))*BUILD.rate);u.bTokT=S.t;if(u.bTok<1)return false;u.bTok--;const[x,z,side,y]=c,cell=v=>Number.isInteger(v)&&((v-2)%4+4)%4===0;
  if(!cell(x)||!cell(z)||![0,1,2,3].includes(side)||Math.max(Math.abs(x-u.x),Math.abs(z-u.z))>(m.k===1||m.k===5?3:6))return false;
  // floors are 3 m apart, counted from the ground the player last stood on
  const lv=(y-(u.gb==null?u.y:u.gb))/3;if(Math.abs(lv-Math.round(lv))*3>REACH.level||y<u.y-4.5||y>u.y+6)return false;
  u.chan=null;if(!place(u,m.k,c.slice()))return false;const b=S.pieces[S.pieces.length-1];return{nid:b.nid=S.nextId++}},
 // take down your own piece: only the builder may, from close by; half the wood comes back
 remove(u,m){const b=S.pieces.find(b=>b.nid===m.i);if(!b||Math.hypot((b.x0+b.x1)/2-u.x,(b.z0+b.z1)/2-u.z)>BUILD.reach+2)return false;return demolish(u,b)},
 // the next shape for your own piece (door, window, turned ramp ...), from close by
 edit(u,m){const b=S.pieces.find(b=>b.nid===m.i);if(!b||b.owner!==u||u.veh||Math.hypot((b.x0+b.x1)/2-u.x,(b.z0+b.z1)/2-u.z)>BUILD.reach+4)return false;return setPiece(b,m.s)},
 enter(u,m){const v=at(S.vehicles,m.i);if(!v||v.dead||u.veh||Math.abs(v.y-u.y)>REACH.height||Math.hypot(v.x-u.x,v.z-u.z)>v.T.L/2+REACH.veh+Math.min(4,Math.hypot(v.vx,v.vz)*.3))return false;u.ctl.build=0;return enterVeh(u,v)},
 emote(u,m){const e=at(EMOTES,m.e);if(!e||S.t-(u.emoLast??-9)<EMOTE.every)return false;u.emoLast=S.t;return emote(u,e.id)},
 exit(u){if(!u.veh)return false;exitVeh(u);return true},
 // open or shut a door within reach on the same floor
 door(u,m){const d=at(DOORS,m.i);if(!d||u.veh||typeof m.o!=='boolean'||Math.hypot(d.cx-u.x,d.cz-u.z)>DOOR.reach+REACH.door||Math.abs(d.y0-u.y)>2)return false;setDoor(d,m.o);return true}};
function act(u,m){if(!Number.isSafeInteger(m.n))return;const r=u.state==='ground'&&typeof m.a==='string'&&Object.hasOwn(DO,m.a)&&DO[m.a](u,m);EV.push({to:u.id,e:'did',n:m.n,ok:!!r,...(typeof r==='object'?r:{})})}
function input(id,m){const u=humans.get(id);if(!u||u.dead||!m||typeof m!=='object')return;const inp=u.input;
 if(m.t==='in'){inp.yaw=num(m.yaw,-1e4,1e4,inp.yaw);inp.pitch=num(m.pitch,-1.45,1.45,inp.pitch);const bits=m.k|0;HELD.forEach((k,i)=>inp.keys[k]=!!(bits&1<<i));
  const l=!!m.l;if(l&&!inp.mouse.l){inp.clicked=true;inp.mouse._f=0}inp.view=Number.isFinite(m.v)?m.v:null;inp.mouse.l=l;inp.mouse.r=!!m.r;
  // the client numbers its inputs; we report back which one we are on and for how long, so it can check its prediction
  if(Number.isSafeInteger(m.n)&&m.n!==inp.seq){inp.seq=m.n;inp.seqAt=S.t}}
 else if(m.t==='key'&&PRESS.includes(m.k)){if(m.down){inp.keys[m.k]=true;inp.release.delete(m.k)}else inp.release.add(m.k)}
 else if(m.t==='slot'){const i=m.n;selected(u,m.q);if(!Number.isInteger(i)||i<0||i>6||u.state!=='ground'||!u.slots[i]||u.cur===i)return;u.cur=i;u.rl=0;u.burstQ=0;u.cd=Math.max(u.cd,BUILD.swap);u.ctl.build=0}
 else if(m.t==='build'){const n=m.n;if(Number.isInteger(n)&&n>=0&&n<BUILD.names.length&&u.state==='ground'&&!u.veh){u.ctl.build=n;u.chan=null}}
 else if(m.t==='do')act(u,m);
 else if(m.t==='crouch'){if(u.state==='ground'&&!u.veh)u.crouch=!!m.on}}
// ---------- match
const person=(u,pl)=>{Object.assign(u,{id:pl.id,name:pl.name,outfit:pl.outfit,side:pl.team||0,mask:typeof maskOK==='function'&&maskOK(pl.mask)?pl.mask:null});
 u.input={yaw:u.yaw,pitch:u.pitch,keys:{},mouse:{l:false,r:false},clicked:false,release:new Set()};u.ctl=freshCtl();humans.set(pl.id,u);return u};
function begin(players,bots,mode){NEXTMODE=mode&&Object.hasOwn(MODES,mode)&&MODES[mode].net?mode:'ffa';resetTrees();humans.clear();EV=[];SET.bots=bots;S=S||null;start();
 const first=S.p;S.p=dummy;S.units=S.units.filter(u=>u!==first);
 const all=players.map((pl,i)=>{const u=i?mkUnit(false,pl.name):first;Object.assign(u,{yaw:first.yaw,pitch:-.25});if(S.ship)Object.assign(u,{x:S.ship.x,y:S.ship.y,z:S.ship.z,state:'ship'});return person(u,pl)});
 S.units.forEach((u,i)=>{u.id=1000+i;u.outfit=typeof botOutfit==='function'?botOutfit():BOT_OUTFITS[Math.floor(Math.random()*BOT_OUTFITS.length)];u.mask=typeof botMask==='function'?botMask():null});S.units.unshift(...all);
 S.nextId=1;S.sent={loot:new Map(),pieces:new Map(),trees:new Set(),crates:new Set(),veh:[],feed:0,own:new Map(),line:''};S.result=null;if(S.mode.own)setupOwn(S.mode)}
// someone joins, or comes back to, a match that is already running (modes with late: true)
function enter(pl){if(!S||S.result||!S.mode.late)return false;let u=humans.get(pl.id);if(u&&!u.gone)return false;
 if(u)Object.assign(u,{gone:false,dead:true});else{u=mkUnit(false,pl.name);person(u,pl);Object.assign(u,{team:0,lvl:0,zombie:false});S.units.unshift(u)}
 if(S.arena)arenaSpawn(u);else if(S.mode.own==='build'){Object.assign(u,{dead:false,hp:100,reT:0});homeSpawn(u,1+S.units.indexOf(u))}else respawnSky(u);
 S.feed.unshift({s:`${u.name} joined`,t:S.t});return true}
const BOT_OUTFITS=OUTFITS.map(o=>o.id);
function tick(dt){if(!S||S.result)return;step(dt);remember();S.parts.length=0;S.dmgN.length=0;if(S.result)return;
 if(S.mode.own){if(!inPlay().some(u=>!u.bot))finish(()=>false);return}
 const alive=S.units.filter(u=>!u.dead||u.reT),people=alive.filter(u=>!u.bot);
 if(alive.length<=1||!people.length)finish(u=>alive.length===1&&u===alive[0])}
function leave(id){const u=humans.get(id);if(u)u.gone=true;if(u&&!u.dead){u.slots=u.slots.slice(0,7);kill(u,null,null)}if(u)u.reT=0;   // someone who left does not drop back in
}
function idle(id){const u=humans.get(id);if(u){u.input.keys={};u.input.mouse={l:false,r:false}}}
// ---------- what clients are told
const lootRow=l=>[l.nid,r2(l.x),r2(l.y),r2(l.z),l.it.k,l.it.n||0,l.it.r||0,l.it.amt||0,l.settled?1:0,l.it.ammo??-1];
const pieceRow=b=>[b.nid,b.kind,b.x0,b.x1,b.y0,b.y1,b.z0,b.z1,b.t,b.dir||0,b.max,r2(b.born),Math.round(b.hp),pieceState(b)];
const vehRow=(v,i)=>[i,r2(v.x),r2(v.y),r2(v.z),r3(v.yaw),r3(v.rx),r3(v.rz),Math.round(v.hp),v.dead?1:0,v.driver?v.driver.id:0,r2(v.st),r2(v.vx),r2(v.vz),v.boost?1:0];
// changes since the previous snapshot, the same for everyone
function changes(){const s=S,c={loot:[],lootGone:[],pieces:[],piecesGone:[],trees:[],crates:[],veh:[],feed:[],doors:[]},now=new Set();
 for(const d of DOORS)if(d.sent!==d.open){d.sent=d.open;c.doors.push([d.i,d.open?1:0])}
 for(const l of s.loot){l.nid=l.nid||s.nextId++;now.add(l.nid);const row=lootRow(l),key=row.join();if(s.sent.loot.get(l.nid)!==key){s.sent.loot.set(l.nid,key);c.loot.push(row)}}
 for(const k of s.sent.loot.keys())if(!now.has(k)){s.sent.loot.delete(k);c.lootGone.push(k)}
 const have=new Set();for(const b of s.pieces){b.nid=b.nid||s.nextId++;have.add(b.nid);const key=Math.round(b.hp/10)*8+pieceState(b);if(s.sent.pieces.get(b.nid)!==key){s.sent.pieces.set(b.nid,key);c.pieces.push(pieceRow(b))}}
 for(const k of s.sent.pieces.keys())if(!have.has(k)){s.sent.pieces.delete(k);c.piecesGone.push(k)}
 trees.forEach((t,i)=>{if(t.dead&&!s.sent.trees.has(i)){s.sent.trees.add(i);c.trees.push(i)}});
 s.crates.forEach((k,i)=>{if(k.open&&!s.sent.crates.has(i)){s.sent.crates.add(i);c.crates.push(i)}});
 s.vehicles.forEach((v,i)=>{const row=vehRow(v,i),key=row.join();if(s.sent.veh[i]!==key){s.sent.veh[i]=key;c.veh.push(row)}});
 c.feed=s.feed.filter(f=>f.t>s.sent.feed).map(f=>f.s).reverse();if(s.feed.length)s.sent.feed=s.feed[0].t;s.feed.length=Math.min(s.feed.length,8);
 return c}
// the numbers of a mode, when they change: s the two teams' rounds, r [round, over?], u rows [id, eliminations, weapon step, team, infected?, left?]
const ownRow=u=>[u.id,u.kills,u.lvl||0,u.team||0,u.zombie?1:0,u.gone?1:0];
function ownState(all){if(!S.mode.own)return undefined;const o={},line=JSON.stringify([S.score,S.round?[S.round.n,S.round.over?1:0]:null]);
 if(all||S.sent.line!==line)[o.s,o.r]=JSON.parse(line);if(all)return{...o,u:S.units.map(ownRow)};S.sent.line=line;
 const rows=S.units.map(ownRow).filter(r=>{const k=r.join();if(S.sent.own.get(r[0])===k)return false;S.sent.own.set(r[0],k);return true});if(rows.length)o.u=rows;return o.s||o.u?o:undefined}
const unitInfo=u=>({id:u.id,name:u.name,outfit:u.outfit,mask:u.mask||null,bot:u.bot});
function selfState(u){const c=u.chan;return{hp:Math.ceil(u.hp),sh:Math.round(u.sh),slots:u.slots.map(w=>w&&{n:w.n,r:w.r,ammo:w.ammo}),cur:u.cur,mats:u.mats,med:u.med,cell:u.cell,rl:r2(Math.max(0,u.rl)),chan:c&&{k:c.k,t:r2(c.t),dur:c.dur,n:c.n||0,food:c.food},sel:u.input.sel||0,
 kills:u.kills,dmg:Math.round(u.dmg),state:u.state,dead:u.dead,place:u.place||0,veh:u.veh?S.vehicles.indexOf(u.veh):-1,seat:u.seat||0,crouch:u.crouch,air:!!u.air,build:u.ctl.build,v:[r2(u.vx),r2(u.vy),r2(u.vz)],ack:u.input.seq?[u.input.seq,r3(S.t-u.input.seqAt)]:null,back:u.dead&&u.reT?r2(Math.max(0,u.reT-S.t)):undefined}}
function unitRow(u){const w=u.slots[u.cur]||{n:'pickaxe',r:0};const flags=(u.crouch?1:0)|(u.air?2:0)|(u.dead?4:0)|(u.ads?8:0)|(u.dive?16:0);
 return[u.id,r2(u.x),r2(u.y),r2(u.z),r3(u.yaw),r3(u.pitch),flags,u.state,w.n,w.r||0,u.veh?S.vehicles.indexOf(u.veh):-1,u.seat||0,emoteCode(u)]}
function snapshot(){const s=S,R=s.ring,sh=s.ship,ch=changes(),events=EV;EV=[];
 const base={t:'s',time:r3(s.t),own:ownState(false),ring:[r2(R.x),r2(R.z),r2(R.r),R.i,R.shrink?1:0,r2(R.next),r2(R.ts||0),r2(R.tx),r2(R.tz),r2(R.tr)],ship:sh?[r2(sh.x),sh.y,r2(sh.z),r3(sh.dx),r3(sh.dz)]:null,
  alive:s.units.filter(u=>!u.dead).length,drops:(s.drops||[]).map(d=>[r2(d.x),r2(d.y),r2(d.z),d.landed?1:0,d.open?1:0]),rockets:s.rockets.map(k=>[r2(k.p[0]),r2(k.p[1]),r2(k.p[2]),r2(k.v[0]),r2(k.v[1]),r2(k.v[2]),k.grenade?1:0,k.rid||0,k.owner?k.owner.id:0,r3(k.t)]),...ch};
 const rows=s.units.map(u=>[u,unitRow(u)]);
 return id=>{const me=humans.get(id),view=me&&!me.dead?me:me&&me.lastBy&&!me.lastBy.dead?me.lastBy:s.units.find(u=>!u.dead)||me;
  // players far outside draw range are not drawn, so only real players' places are sent for their name labels
  const near=rows.filter(([u])=>u===me||u.state==='ship'||Math.hypot(u.x-view.x,u.z-view.z)<420).map(r=>r[1]),sent=new Set(near.map(r=>r[0]));
  const tags=[...humans.values()].filter(u=>u!==me&&!u.dead&&!sent.has(u.id)).map(u=>[u.id,r2(u.x),r2(u.y),r2(u.z)]);
  const team=me&&s.round?s.units.filter(u=>ally(u,me)&&!u.gone).map(u=>[u.id,Math.ceil(Math.max(0,u.hp))]):undefined;   // only your own side's health
  return{...base,mates:team,units:near,tags,self:me?selfState(me):null,ev:events.filter(e=>!e.to||e.to===id).map(({to,...e})=>e)}}}
// everything a client needs when the match starts or when it reconnects
function fullState(id){const s=S,me=humans.get(id);if(me)me.input.sel=0;for(const l of s.loot)l.nid=l.nid||s.nextId++;for(const b of s.pieces)b.nid=b.nid||s.nextId++;
 return{t:'start',you:id,mode:s.modeId,arena:s.arena?[r2(s.arena.x),r2(s.arena.z),s.arena.r]:null,own:ownState(true),units:s.units.map(unitInfo),vehicles:s.vehicles.map(v=>({type:v.type,x:r2(v.x),z:r2(v.z),yaw:r3(v.yaw)})),
  loot:s.loot.map(lootRow),pieces:s.pieces.map(pieceRow),trees:trees.flatMap((t,i)=>t.dead?[i]:[]),crates:s.crates.flatMap((c,i)=>c.open?[i]:[]),veh:s.vehicles.map(vehRow),doors:DOORS.flatMap(d=>d.open!==d.def?[[d.i,d.open?1:0]]:[]),time:r3(s.t)}}
const HOST={begin,enter,modes:MODES,stop:()=>S&&finish(()=>false),info:id=>unitInfo(humans.get(id)),tick,input,leave,idle,snapshot,fullState,get result(){return S&&S.result},get state(){return S},humans,canSee,heightAt,ground,doors:DOORS,eliminate:(u,by)=>kill(u,by||null,null),hurt:(...a)=>hurt(...a)};   // eliminate and hurt: for tests and server tools only, never reachable from a client
