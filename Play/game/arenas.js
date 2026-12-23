'use strict';
/* The modes that keep their own score: Free for All, Build Mode, Duels, Gun Game, Moon Snipers, Rocket Rumble and Infection.
   What each one is made of is in MODES (game/config.js): own names the rules below, arena is the radius of a small fenced-off piece of the
   island (metres; the island's is 560), kit the weapons everybody gets. Browser only; loaded after respawn.js and emotes.js. */
const ARENA={tries:110,edge:.7,safe:1.6,duelPause:3.5,duelRound:120,zombieSpeed:1.28,zombieHit:80,zombieHp:150,zombieArmor:.25}; // zombieArmor: share of gun damage they take
const LADDER=['pistol','mpistol','smg','tac','ar','pump','burst','lmg','br','revolver','lever','dmr','sniper','glaunch','pickaxe']; // Gun Game, in order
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
// called by setupMode() (game/modes.js)
function setupOwn(M){const p=S.p;S.units.forEach(u=>{u.team=0;u.lvl=0;u.zombie=false});S.grav=M.gravity||1;
 if(M.own==='build'){let best=null,bs=1e9;for(let k=0;k<200;k++){const c=POI[k%POI.length],x=c.x+rnd(-120,120),z=c.z+rnd(-120,120),g=ground(x,z);if(g<3||!openGround(x,z))continue;let s=sNear(x-14,z-14,x+14,z+14).length*2;for(let i=0;i<8;i++)s+=Math.abs(ground(x+Math.cos(i*.785)*14,z+Math.sin(i*.785)*14)-g);if(s<bs){bs=s;best=[x,z]}}
  if(best)placeOnGround(p,best[0],best[1],rnd(0,6.28));p.pitch=0;p.mats=999;note5('Build anything you like · G edits a piece · nobody will disturb you');return}
 if(!M.arena){if(M.own==='ffa')S.units.forEach(u=>u.team=0);return}
 for(const v of S.vehicles)sDel(v.solid);S.vehicles=[];S.crates=[];const[x,z]=arenaSpot(M.arena),r=M.arena;S.arena={x,z,r};Object.assign(S.ring,{tx:x,tz:z,tr:r});
 S.loot=S.loot.filter(l=>l.it.k==='food'&&Math.hypot(l.x-x,l.z-z)<r&&!M.kit);
 if(M.own==='duel'){S.units.forEach((u,i)=>u.team=i<M.team?1:2);S.round={n:0,over:0,at:0};newRound();return}
 if(M.own==='infect'){S.units.forEach((u,i)=>{u.zombie=i>S.units.length-1-M.start;u.team=u.zombie?2:1})}
 for(const u of S.units)u.dead=true;for(const u of S.units)arenaSpawn(u);note5(M.hint||M.desc)}
let noteH=0;function note5(t){showMsg(t);clearTimeout(noteH);const s=S;noteH=setTimeout(()=>{if(S===s&&!S.over&&$('msg').textContent===t)showMsg(null)},6000)}
function newRound(){const R=S.round,side=rnd(0,6.28);for(const b of S.pieces.slice())sDel(b);S.pieces=[];S.rockets=[];R.n++;R.over=0;R.at=S.t;for(const u of S.units)u.dead=true;for(const u of S.units)arenaSpawn(u,side+(u.team===1?0:Math.PI));showBig('ROUND '+R.n)}
// place in the table: more points first
const pointsOf=u=>isOwn('gungame')?(u.lvl||0):u.kills;
const rankOf=u=>1+S.units.filter(o=>o!==u&&pointsOf(o)>pointsOf(u)).length;
const leaderOf=()=>S.units.reduce((a,b)=>pointsOf(b)>pointsOf(a)?b:a);
function finish(win){S.p.place=win?1:Math.max(2,S.p.team?2:rankOf(S.p));decide(win)}
function ownRules(){const M=S.mode,p=S.p,A=S.arena,left=M.limit?M.limit-S.t:1;
 if(A)for(const u of S.units){if(u.dead)continue;const dx=u.x-A.x,dz=u.z-A.z,d=Math.hypot(dx,dz),m=A.r-ARENA.edge;if(d>m){u.x=A.x+dx/d*m;u.z=A.z+dz/d*m;if(!u.air)u.y=heightAt(u.x,u.z,u.y)}}
 if(M.own==='ffa'||M.own==='gungame'){const L=leaderOf(),goal=M.own==='gungame'?LADDER.length:M.goal;if(pointsOf(L)>=goal||left<=0)finish(rankOf(p)===1&&pointsOf(p)>0)}
 else if(M.own==='duel'){const R=S.round,alive=[1,2].map(t=>S.units.some(u=>u.team===t&&!u.dead));
  if(!R.over){if(alive[0]&&alive[1]&&S.t-R.at<ARENA.duelRound)return;R.over=S.t;const w=alive[0]===alive[1]?-1:alive[0]?0:1;if(w>=0)S.score[w]++;showBig(w<0?'DRAW':w===0?'ROUND WON':'ROUND LOST');if(w>=0&&S.score[w]>=M.goal)finish(w===0)}
  else if(S.t-R.over>ARENA.duelPause)newRound()}
 else if(M.own==='infect'){const n=S.units.filter(u=>!u.zombie).length;if(!n)finish(p.zombie&&p.kills>0);else if(left<=0)finish(!p.zombie)}}
const _stepOwn=step;step=function(dt){if(paused)return;_stepOwn(dt);if(S&&!S.over&&S.mode&&S.mode.own)ownRules()};
const _killOwn=kill;kill=function(u,by,wn){const was=u.dead;_killOwn(u,by,wn);if(was||!u.dead||!S.mode||!S.mode.own)return;
 if(u.reT&&S.mode.wait)u.reT=S.t+S.mode.wait;
 if(isOwn('gungame')&&by&&by!==u&&!S.over){by.lvl=(by.lvl||0)+1;by.burstQ=0;by.rl=0;if(by.lvl<LADDER.length){by.slots=kitOf(by);by.cur=by.slots.length-1;if(by===S.p){const n=LADDER[by.lvl];toast(`Weapon ${by.lvl+1} of ${LADDER.length}: ${GUN[n]?GUN[n].name:'Pickaxe'}`)}}}
 if(isOwn('infect')&&!u.zombie){u.zombie=true;u.team=2;S.feed.unshift({s:`${u.name} is infected`,t:S.t,me:u===S.p});if(u===S.p)showBig('YOU ARE INFECTED · CATCH THE OTHERS')}};
const _hurtOwn=hurt;hurt=function(u,d,by,head,wn,at){const M=S.mode;if(M&&M.own){if(M.own==='build'&&u===S.p)return;if(M.own==='rockets'||M.noSelf){if(by===u)return}
  if(M.oneShot&&by&&wn==='sniper')d=999;if(by&&by.zombie&&wn==='pickaxe')d=ARENA.zombieHit;else if(u.zombie&&by)d=Math.max(1,Math.round(d*ARENA.zombieArmor))}_hurtOwn(u,d,by,head,wn,at)};
const _moveOwn=groundMove;groundMove=function(u,mx,mz,sp,dt){_moveOwn(u,mx,mz,u.zombie?sp*ARENA.zombieSpeed:sp,dt)};
// a unit in an arena comes back on the ground inside it, not from the sky
const _respawnOwn=respawnSky;respawnSky=function(u){if(S.arena)arenaSpawn(u);else _respawnOwn(u)};
const clockOf=s=>{s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
// the line at the side of the screen, and labels in the world (both used by game/modes.js)
function ownHud(){const M=S.mode,p=S.p,row=(t,s)=>`<div class="score">${t} <small>${s}</small></div>`;
 if(M.own==='build')return row('BUILD MODE',`${S.pieces.length} pieces · no limit · Esc to leave`);
 if(M.own==='duel')return row(`YOU ${S.score[0]} · ${S.score[1]} THEM`,`round ${S.round.n} · first to ${M.goal} rounds`)+mates(p).map(m=>`<div class="mate${m.dead?' out':''}">${m.name}<i><b style="width:${m.dead?0:Math.max(0,m.hp)}%"></b></i>${m.dead?'OUT':''}</div>`).join('');
 if(M.own==='infect')return row(p.zombie?'INFECTED':'SURVIVOR',`${S.units.filter(u=>!u.zombie).length} survivors left · ${clockOf(M.limit-S.t)}`);
 const L=leaderOf(),g=M.own==='gungame';return row(`#${rankOf(p)} · ${g?'WEAPON '+(Math.min(p.lvl,LADDER.length-1)+1)+' OF '+LADDER.length:p.kills+' ELIMINATIONS'}`,`leader ${L===p?'you':L.name} ${g?pointsOf(L)+1:pointsOf(L)}${g?'':' · first to '+M.goal} · ${clockOf(M.limit-S.t)}`)}
const ownMarks=p=>isOwn('infect')?S.units.filter(u=>u.zombie&&!p.zombie&&!u.dead&&Math.hypot(u.x-p.x,u.z-p.z)<45).map(u=>[u.x,u.y+2.2,u.z,'☣','#9dff5a']):[];
