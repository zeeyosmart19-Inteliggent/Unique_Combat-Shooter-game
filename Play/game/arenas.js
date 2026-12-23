'use strict';
/* The modes that keep their own score: Free for All, Build Mode, Duels, Gun Game, Moon Snipers, Rocket Rumble and Infection.
   What each one is made of is in MODES (game/config.js): own names the rules below, arena is the radius of a small fenced-off piece of the
   island (metres; the island's is 560), kit the weapons everybody gets. Loaded after respawn.js and emotes.js by the browser
   game and by the online server (net/sim.mjs), so both play by the same rules; what only one of them does is in game/modes.js or net/host.js. */
const ARENA={tries:110,edge:.7,safe:1.6,duelPause:3.5,duelRound:120,zombieSpeed:1.28,zombieHit:80,zombieHp:150,zombieArmor:.25}; // zombieArmor: share of gun damage they take
const LADDER=['pistol','mpistol','smg','tac','ar','pump','burst','lmg','br','revolver','lever','dmr','sniper','glaunch','pickaxe']; // Gun Game, in order
function placeOnGround(u,x,z,yaw){u.x=x;u.z=z;u.y=heightAt(x,z,200);u.state='ground';u.air=false;u.vx=u.vy=u.vz=0;u.gb=null;if(yaw!=null)u.yaw=yaw}
const openGround=(x,z)=>ground(x,z)>2&&heightAt(x,z,200)<ground(x,z)+.3;
const inPlay=()=>S.units.filter(u=>!u.gone); // gone: a real player who left an online match
const isOwn=k=>!!(S&&S.mode&&S.mode.own===k);
// a dry, not too steep spot with a few buildings or trees to hide behind
function arenaSpot(r){let best=null,bs=1e9;for(let k=0;k<ARENA.tries;k++){const c=POI[k%POI.length],x=c.x+rnd(-110,110),z=c.z+rnd(-110,110);if(Math.hypot(x,z)+r>R_ISLAND-15)continue;let wet=0,lo=1e9,hi=-1e9,open=0;
  for(let i=0;i<40;i++){const a=i*2.4,d=r*Math.sqrt((i+.5)/40),X=x+Math.cos(a)*d,Z=z+Math.sin(a)*d,g=ground(X,Z);if(g<1.5)wet++;else if(openGround(X,Z))open++;lo=Math.min(lo,g);hi=Math.max(hi,g)}
  const s=wet*8+(hi-lo)*1.2+Math.abs(open-28)*1.5+rnd(0,6);if(s<bs){bs=s;best=[x,z]}}return best||[0,0]}
function kitOf(u){const M=S.mode,full=n=>({n,r:M.kitRarity||0,ammo:GUN[n].mag}),pk={n:'pickaxe'};if(u.zombie)return[pk];
 if(M.own==='gungame'){const n=LADDER[Math.min(u.lvl||0,LADDER.length-1)];return GUN[n]?[pk,full(n)]:[pk]}
 if(M.kit)return[pk,...M.kit.map(full)];return[pk,...(u.bot?botLoadout(u.skill):playerLoadout())]}
const foes=u=>S.units.filter(o=>o!==u&&!o.dead&&!ally(o,u));
function arenaSpawn(u,side){const A=S.arena,F=foes(u);let best=null,bd=-1;
 for(let k=0;k<50;k++){const a=side!=null?side+rnd(-.35,.35):rnd(0,6.28),d=A.r*(side!=null?rnd(.65,.85):Math.sqrt(Math.random())*.88),x=A.x+Math.cos(a)*d,z=A.z+Math.sin(a)*d;if(ground(x,z)<1||!openGround(x,z))continue;
  const m=F.reduce((m,o)=>Math.min(m,Math.hypot(o.x-x,o.z-z)),60);if(m>bd){bd=m;best=[x,z]}if(m>=60)break}
 const[x,z]=best||[A.x,A.z];placeOnGround(u,x,z,Math.atan2(A.x-x,A.z-z));const slots=kitOf(u);
 Object.assign(u,{dead:false,hp:u.zombie?ARENA.zombieHp:100,sh:u.zombie||S.mode.shield===0?0:50,down:null,chan:null,veh:null,seat:0,reT:0,place:0,lastBy:null,emo:null,rl:0,burstQ:0,cd:.3,ads:false,crouch:false,pitch:0,mats:BUILD.start,med:0,cell:S.mode.shield===0||u.zombie?0:1,slots,cur:slots.length>1?1:0,safe:S.t+ARENA.safe});
 if(u.bot)Object.assign(u,{tgt:null,vis:false,mode:'go',dest:null,lastSeen:null,heard:null,ai:rnd(.1,.5),seen:0,stuck:0,detour:null,land:[x,z]});
 if(u===S.p){S.killer=S.spect=null;showMsg(null)}}
// Build Mode: everybody starts close to the same open spot
function homeSpawn(u,i=0){const[x,z]=S.home;let at=[x,z];for(let k=0;k<20&&i;k++){const a=i*2.4+k,d=2.5+i*.8+k*.4,X=x+Math.cos(a)*d,Z=z+Math.sin(a)*d;if(openGround(X,Z)){at=[X,Z];break}}
 placeOnGround(u,at[0],at[1],i?Math.atan2(x-at[0],z-at[1]):rnd(0,6.28));u.pitch=0;u.mats=999}
// Duels: whoever chose a side gets it while there is room; the others fill the first side, then the second
function duelSides(){const size=Math.ceil(S.units.length/2),n=[0,0],put=(u,t)=>{u.team=t;n[t-1]++};for(const u of S.units){u.team=0;if((u.side===1||u.side===2)&&n[u.side-1]<size)put(u,u.side)}for(const u of S.units)if(!u.team)put(u,n[0]<size?1:2)}
// Infection: a quarter of the group begins infected, at most M.start; practice bots go first
function firstInfected(M){const mix=L=>L.map(u=>[Math.random(),u]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]),n=clamp(Math.round(S.units.length/4),1,M.start),L=[...mix(S.units.filter(u=>u.bot)),...mix(S.units.filter(u=>!u.bot))].slice(0,n);for(const u of S.units){u.zombie=L.includes(u);u.team=u.zombie?2:1}}
// called by setupMode() (game/modes.js), or by the server once everybody is there
function setupOwn(M){S.units.forEach(u=>{u.team=0;u.lvl=0;u.zombie=false});S.grav=M.gravity||1;
 if(M.own==='build'){let best=null,bs=1e9;for(let k=0;k<200;k++){const c=POI[k%POI.length],x=c.x+rnd(-120,120),z=c.z+rnd(-120,120),g=ground(x,z);if(g<3||!openGround(x,z))continue;let s=sNear(x-14,z-14,x+14,z+14).length*2;for(let i=0;i<8;i++)s+=Math.abs(ground(x+Math.cos(i*.785)*14,z+Math.sin(i*.785)*14)-g);if(s<bs){bs=s;best=[x,z]}}
  S.home=best||[0,0];S.units.forEach(homeSpawn);note5('Build anything you like · G edits a piece · nobody will disturb you');return}
 if(!M.arena){if(M.own==='ffa')S.units.forEach(u=>u.team=0);return}
 for(const v of S.vehicles)sDel(v.solid);S.vehicles=[];S.crates=[];const[x,z]=arenaSpot(M.arena),r=M.arena;S.arena={x,z,r};Object.assign(S.ring,{tx:x,tz:z,tr:r});
 S.loot=S.loot.filter(l=>l.it.k==='food'&&Math.hypot(l.x-x,l.z-z)<r&&!M.kit);
 if(M.own==='duel'){duelSides();S.round={n:0,over:0,at:0};newRound();return}
 if(M.own==='infect')firstInfected(M);
 for(const u of S.units)u.dead=true;for(const u of S.units)arenaSpawn(u);note5(M.hint||M.desc)}
let noteH=0;function note5(t){showMsg(t);clearTimeout(noteH);const s=S;noteH=setTimeout(()=>{if(S===s&&!S.over&&$('msg').textContent===t)showMsg(null)},6000)}
function newRound(){const R=S.round,side=rnd(0,6.28);for(const b of S.pieces.slice())sDel(b);S.pieces=[];S.rockets=[];R.n++;R.over=0;R.at=S.t;for(const u of S.units)u.dead=true;for(const u of inPlay())arenaSpawn(u,side+(u.team===1?0:Math.PI));showBig('ROUND '+R.n)}
// place in the table: more points first
const pointsOf=u=>isOwn('gungame')?(u.lvl||0):u.kills;
const rankOf=u=>1+inPlay().filter(o=>o!==u&&pointsOf(o)>pointsOf(u)).length;
const leaderOf=()=>inPlay().reduce((a,b)=>pointsOf(b)>pointsOf(a)?b:a);
// the match is over; won(u) says who won. The server has its own version, which tells everybody (net/host.js)
let finish=function(won){const win=!!won(S.p);S.p.place=win?1:Math.max(2,S.p.team?2:rankOf(S.p));decide(win)};
// nobody leaves an arena
function arenaHold(u){const A=S.arena,dx=u.x-A.x,dz=u.z-A.z,d=Math.hypot(dx,dz),m=A.r-ARENA.edge;if(d>m){u.x=A.x+dx/d*m;u.z=A.z+dz/d*m;if(!u.air)u.y=heightAt(u.x,u.z,u.y)}}
function ownRules(){const M=S.mode,left=M.limit?M.limit-S.t:1,here=inPlay();if(!here.length)return;
 if(S.arena)for(const u of here)if(!u.dead)arenaHold(u);
 if(M.own==='ffa'||M.own==='gungame'){const L=leaderOf(),goal=M.own==='gungame'?LADDER.length:M.goal;if(here.length<2)finish(u=>u===L);else if(pointsOf(L)>=goal||left<=0)finish(u=>rankOf(u)===1&&pointsOf(u)>0)}
 else if(M.own==='duel'){const R=S.round,side=t=>here.some(u=>u.team===t);if(!side(1)||!side(2)){finish(u=>side(u.team));return}const alive=[1,2].map(t=>S.units.some(u=>u.team===t&&!u.dead));
  if(!R.over){if(alive[0]&&alive[1]&&S.t-R.at<ARENA.duelRound)return;R.over=S.t;const w=alive[0]===alive[1]?-1:alive[0]?0:1;if(w>=0)S.score[w]++;showBig(w<0?'DRAW':w===0?'ROUND WON':'ROUND LOST');if(w>=0&&S.score[w]>=M.goal)finish(u=>u.team===w+1)}
  else if(S.t-R.over>ARENA.duelPause)newRound()}
 else if(M.own==='infect'){const n=here.filter(u=>!u.zombie).length;if(!n)finish(u=>u.zombie&&u.kills>0);else if(left<=0||n===here.length)finish(u=>!u.zombie)}}
const _stepOwn=step;step=function(dt){if(paused)return;_stepOwn(dt);if(S&&!S.over&&S.mode&&S.mode.own)ownRules()};
const _killOwn=kill;kill=function(u,by,wn){const was=u.dead,loot=S.loot.length;_killOwn(u,by,wn);if(was||!u.dead||!S.mode||!S.mode.own)return;if(!S.mode.storm)S.loot.length=loot; // nothing to pick up in the small modes
 if(u.reT&&S.mode.wait)u.reT=S.t+S.mode.wait;
 if(isOwn('gungame')&&by&&by!==u&&!S.over){by.lvl=(by.lvl||0)+1;by.burstQ=0;by.rl=0;if(by.lvl<LADDER.length){by.slots=kitOf(by);by.cur=by.slots.length-1;if(by===S.p)levelNote(by)}}
 if(isOwn('infect')&&!u.zombie&&!u.gone){u.zombie=true;u.team=2;S.feed.unshift({s:`${u.name} is infected`,t:S.t,me:u===S.p});if(u===S.p)showBig('YOU ARE INFECTED · CATCH THE OTHERS')}};
let levelNote=u=>{const n=LADDER[u.lvl];toast(`Weapon ${u.lvl+1} of ${LADDER.length}: ${GUN[n]?GUN[n].name:'Pickaxe'}`)};
const _hurtOwn=hurt;hurt=function(u,d,by,head,wn,at){const M=S.mode;if(M&&M.own){if(M.own==='build'||by&&(ally(by,u)||S.arena&&S.t<(u.safe||0)))return;if(M.own==='rockets'||M.noSelf){if(by===u)return}
  if(M.oneShot&&by&&wn==='sniper')d=999;if(by&&by.zombie&&wn==='pickaxe')d=ARENA.zombieHit;else if(u.zombie&&by)d=Math.max(1,Math.round(d*ARENA.zombieArmor))}_hurtOwn(u,d,by,head,wn,at)};
const _moveOwn=groundMove;groundMove=function(u,mx,mz,sp,dt){_moveOwn(u,mx,mz,u.zombie?sp*ARENA.zombieSpeed:sp,dt)};
// a unit in an arena comes back on the ground inside it, not from the sky
const _respawnOwn=respawnSky;respawnSky=function(u){if(S.arena)arenaSpawn(u);else _respawnOwn(u)};
const clockOf=s=>{s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
// the line at the side of the screen, and labels in the world (both used by game/modes.js)
function ownHud(){const M=S.mode,p=S.p,row=(t,s)=>`<div class="score">${t} <small>${s}</small></div>`;
 if(M.own==='build')return row('BUILD MODE',`${S.pieces.length} pieces · no limit · Esc to leave`);
 if(M.own==='duel')return row(`YOU ${S.score[0]} · ${S.score[1]} THEM`,`round ${S.round.n} · first to ${M.goal} rounds`)+mates(p).map(m=>`<div class="mate${m.dead?' out':''}">${m.name}<i><b style="width:${m.dead?0:Math.max(0,m.hp)}%"></b></i>${m.dead?'OUT':''}</div>`).join('');
 if(M.own==='infect')return row(p.zombie?'INFECTED':'SURVIVOR',`${inPlay().filter(u=>!u.zombie).length} survivors left · ${clockOf(M.limit-S.t)}`);
 const L=leaderOf(),g=M.own==='gungame';return row(`#${rankOf(p)} · ${g?'WEAPON '+(Math.min(p.lvl,LADDER.length-1)+1)+' OF '+LADDER.length:p.kills+' ELIMINATIONS'}`,`leader ${L===p?'you':L.name} ${g?pointsOf(L)+1:pointsOf(L)}${g?'':' · first to '+M.goal} · ${clockOf(M.limit-S.t)}`)}
const ownMarks=p=>isOwn('infect')?S.units.filter(u=>u.zombie&&!p.zombie&&!u.dead&&Math.hypot(u.x-p.x,u.z-p.z)<45).map(u=>[u.x,u.y+2.2,u.z,'☣','#9dff5a']):[];
