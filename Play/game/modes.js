'use strict';
/* Modes, teams, revives, practice range, objective mode, spectating and local progression.
   Loaded last: it wraps the match functions instead of rewriting them.
   Everything is offline: progress lives in this browser and is not tamper-proof. An online game must keep it on a server. */
const ally=(a,b)=>!!(a&&b&&a!==b&&a.team&&a.team===b.team);
const mates=u=>S.units.filter(o=>ally(u,o));
const teamsAlive=()=>new Set(S.units.filter(u=>!u.dead).map(u=>u.team||u)).size;
function placeOnGround(u,x,z,yaw){u.x=x;u.z=z;u.y=heightAt(x,z,200);u.state='ground';u.air=false;u.vx=u.vy=u.vz=0;u.gb=null;if(yaw!=null)u.yaw=yaw}
// Beacon Control spot: open ground that looks alike from both spawn sides, with a walkable route from each
const openGround=(x,z)=>ground(x,z)>2&&heightAt(x,z,200)<ground(x,z)+.3;
function walks(x0,z0,x,z){const u={x:x0,z:z0,y:heightAt(x0,z0,200),vx:0,vy:0,vz:0,air:false,gb:null};
 for(let i=0;i<150;i++){const dx=x-u.x,dz=z-u.z,d=Math.hypot(dx,dz);if(d<7)return true;const ox=u.x,oz=u.z;groundMove(u,dx/d,dz/d,6,.1);if(u.swim)return false;if(!u.air&&Math.hypot(u.x-ox,u.z-oz)<.2){u.vy=7.4;u.air=true}}return false}
function flatSpot(){const found=[];for(const p of POI)for(let k=0;k<60;k++){const x=p.x+rnd(-90,90),z=p.z+rnd(-90,90),g=ground(x,z);if(g<3||!openGround(x,z))continue;
 let score=sNear(x-14,z-14,x+14,z+14).length*3+Math.hypot(x,z)*.01;for(const side of[-1,1])for(const d of[20,40,55]){const h=ground(x+side*d,z);score+=Math.abs(h-g)*2+(h<2?40:0)}
 const count=side=>sNear(x+side*20-12,z-14,x+side*20+12,z+14).length;score+=Math.abs(count(-1)-count(1))*2;found.push({x,z,score})}
 found.sort((a,b)=>a.score-b.score);const good=found.find(c=>[-1,1].every(side=>[-15,0,15].every(off=>walks(c.x+side*55,c.z+off,c.x,c.z))))||found[0];return good?[good.x,good.z]:[0,0]}
// ---------- match setup
function setupMode(){const M=MODES[SET.mode];S.mode=M;S.modeId=SET.mode;S.stats={heads:0,built:0,crates:0,revives:0,w:{}};S.spect=null;S.score=[0,0];capList.length=0;
 if(!M.storm){S.ring.next=1e9;S.ship=null}
 if(M.own)return setupOwn(M);
 if(SET.mode==='range')return setupRange();
 if(M.score)return setupBeacon(M);
 if(M.team>1){S.units.forEach((u,i)=>u.team=1+Math.floor(i/M.team));
  for(const u of S.units){if(!u.bot)continue;const lead=S.units.find(o=>o.team===u.team);if(lead===S.p){u.jumpAt=1e9;u.follow=true}else if(lead!==u){u.jumpAt=lead.jumpAt+rnd(0,.6);u.land=[lead.land[0]+rnd(-5,5),lead.land[1]+rnd(-5,5)]}}}}
function setupBeacon(M){const[x,z]=flatSpot();S.beacon={x,z,r:9,acc:0,flip:Math.random()<.5?1:-1,wave:[M.respawn,M.respawn]};S.units.forEach((u,i)=>u.team=i<M.team?1:2);fairTeams();S.units.forEach(spawnBeacon);showMsg('Hold the ring · first team to '+M.score)}
// each enemy bot is a copy of one on your side (same skill, reactions and weapons), so neither team is stronger on paper
function fairTeams(){const one=S.units.filter(u=>u.team===1),two=S.units.filter(u=>u.team===2);
 one.forEach((a,i)=>{const b=two[i];if(!b)return;if(!a.bot){b.skill=.7;return}b.skill=a.skill;b.react=a.react;b.mats=a.mats;b.med=a.med;b.slots=a.slots.map(w=>w&&{...w})})}
function spawnBeacon(u){const B=S.beacon,side=(u.team===1?-1:1)*B.flip;for(let k=0;k<20;k++){const x=B.x+side*rnd(45,65),z=B.z+rnd(-18,18);placeOnGround(u,x,z,-side*Math.PI/2);if(openGround(x,z))break}
 u.dead=false;u.hp=100;u.sh=behind(u.team)>=20?100:50;u.safe=S.t+2.5;u.down=null;u.chan=null;u.rl=0;u.tgt=null;u.lastBy=null;u.mode='go';u.veh=null;for(const s of u.slots)if(s&&GUN[s.n])s.ammo=GUN[s.n].mag}
function setupRange(){const p=S.p;let best=null,bn=-1;const dist=[10,18,27,38,50,65,85,110];
 for(let k=0;k<40&&bn<8;k++){const c=POI[k%POI.length],x=c.x+rnd(-90,90),z=c.z+rnd(-90,90);if(ground(x,z)<3)continue;const a=rnd(0,6.28);placeOnGround(p,x,z,a);let n=0;
  dist.forEach((d,i)=>{const side=(i%2?1:-1)*(1+i*.5),u=S.units[i+1];placeOnGround(u,x+Math.sin(a)*d+Math.cos(a)*side,z+Math.cos(a)*d-Math.sin(a)*side,a+Math.PI);if(u.y>1&&canSee(p,u))n++});
  if(n>bn){bn=n;best={x,z,a,pos:S.units.slice(1,9).map(u=>[u.x,u.z])}}}
 placeOnGround(p,best.x,best.z,best.a);p.pitch=0;p.mats=999;S.range={spots:best.pos,dmg:[]};S.loot.length=0;
 S.units.slice(1).forEach((u,i)=>{u.dummy=true;resetDummy(u,i)});
 // movement course behind the firing line: hurdles, a ramp and a raised floor to vault, climb and drop from
 const a=best.a;[[-10,1],[-16,1],[-22,3],[-26,2]].forEach(([d,kind])=>{const u={x:best.x+Math.sin(a)*d,z:best.z+Math.cos(a)*d,yaw:a+Math.PI,pitch:0,mats:10,units:null,gb:null,state:'ground'};u.y=heightAt(u.x,u.z,200);place(u,kind)});
 showMsg('Practice range · Y resets the targets · course behind you')}
function resetDummy(u,i){const s=S.range.spots[i];placeOnGround(u,s[0],s[1],S.p.yaw+Math.PI);u.dead=false;u.hp=100;u.sh=50;u.down=null}
// comeback rules: teams respawn in waves, so attackers arrive together; the trailing team's waves come sooner and with a full shield
const behind=t=>S.score[2-t]-S.score[t-1];
const waveTime=t=>clamp(S.mode.respawn-behind(t)/6,3,12);
// ---------- downed and revive
function goDown(u,by,wn){const M=S.mode;if(!M||!M.down||u.down||!mates(u).some(m=>!m.dead&&!m.down))return false;
 if(u.veh)exitVeh(u,true);u.down={by,wn,rev:0};u.hp=100;u.sh=0;u.cur=0;u.rl=0;u.burstQ=0;u.chan=null;u.ads=false;u.crouch=true;S.feed.unshift({s:`${u.name} is down`,t:S.t,me:u===S.p||ally(u,S.p)});if(u===S.p)showMsg('You are down · a teammate can revive you');return true}
function revive(u,by){u.down=null;u.hp=DOWNED.reviveHp;u.crouch=false;if(by===S.p){S.stats.revives++;toast('Revived '+u.name)}if(u===S.p){showMsg(null);toast('You were revived')}}
const downedMate=(u,r)=>mates(u).find(m=>m.down&&!m.dead&&Math.hypot(m.x-u.x,m.z-u.z)<r);
// ---------- wrappers
const _hurt=hurt;hurt=function(u,d,by,head,wn,at){if(u.dead||d<=0)return;if(by&&ally(by,u))return;if((S.beacon||S.arena)&&by&&S.t<(u.safe||0))return;if(S.modeId==='range'&&u===S.p)return;
 const before=u.hp+u.sh,mine=by===S.p&&u!==S.p;_hurt(u,d,by,head,wn,at);
 if(mine){const w=S.stats.w[wn]||(S.stats.w[wn]={shots:0,hits:0,dmg:0,elims:0});w.hits++;w.dmg+=Math.max(0,before-(u.dead||u.down?0:u.hp+u.sh));if(head)S.stats.heads++;if(S.range)S.range.dmg.push([S.t,d])}};
const _kill=kill;kill=function(u,by,wn){if(u.dead||goDown(u,by,wn))return;if(u.down){by=by&&by!==u?by:u.down.by;wn=u.down.wn||wn;u.down=null}
 const loot=S.loot.length;_kill(u,by,wn);if(!S.mode.storm)S.loot.length=loot;u.respawn=S.modeId==='range'?3:0;
 if(by===S.p&&u!==S.p){const w=S.stats.w[wn];if(w)w.elims++}if(u===S.p){S.spect=mates(u).find(m=>!m.dead)||null;if(S.mode.score)showMsg('Back with your team’s next wave in '+Math.ceil(S.beacon.wave[u.team-1])+' seconds')}};
const _shoot=shoot;shoot=function(u,aim){if(u===S.p){const n=u.slots[u.cur].n;(S.stats.w[n]||(S.stats.w[n]={shots:0,hits:0,dmg:0,elims:0})).shots++}_shoot(u,aim)};
const _fire=fire;fire=function(u,aim){if(u.down)return false;u.safe=0;return _fire(u,aim)};
const _swing=swing;swing=function(u){if(!u.down)_swing(u)};
const _enterVeh=enterVeh;enterVeh=function(u,v,seat){return u.down?false:_enterVeh(u,v,seat)};
// bots do not build in objective mode: they would wall each other off inside the ring
const _place=place;place=function(u,kind,at){if(u.down||u.bot&&S.mode&&S.mode.score)return false;const ok=_place(u,kind,at);if(ok&&u===S.p)S.stats.built++;return ok};
const _openCrate=openCrate;openCrate=function(c,u){_openCrate(c,u);if(u===S.p)S.stats.crates++};
const _tickChan=tickChan;tickChan=function(u,dt){const c=u.chan;if(c&&c.k==='revive'){c.t+=dt;if(!c.m.down||c.m.dead||Math.hypot(c.m.x-u.x,c.m.z-u.z)>DOWNED.reach+.6){u.chan=null}else if(c.t>=c.dur){u.chan=null;revive(c.m,u)}return}_tickChan(u,dt)};
const _playerUpdate=playerUpdate;playerUpdate=function(dt){const p=S.p;if(p.down){p.crouch=true;p.cur=0;S.build=0;p.cd=1;keys[' ']=false;keys.q=false;keys.shift=false;S.sprintOn=false;const e=keys.e,h=keys.h;keys.e=keys.h=false;_playerUpdate(dt);keys.e=e;keys.h=h;return}
 const m=keys.e&&p.state==='ground'?downedMate(p,DOWNED.reach):null;if(m){if(!p.chan||p.chan.k!=='revive')p.chan={k:'revive',t:0,dur:DOWNED.revive,m};keys.e=false;_playerUpdate(dt);keys.e=true;return}
 if(p.chan&&p.chan.k==='revive')p.chan=null;_playerUpdate(dt)};
const _groundMove=groundMove;groundMove=function(u,mx,mz,sp,dt){_groundMove(u,mx,mz,u.down?Math.min(sp,DOWNED.speed):sp,dt)};
const _botUpdate=botUpdate;botUpdate=function(b,dt){if(b.dummy)return;if(b.follow&&b.state==='ship'){if(S.p.state!=='ship')jumpShip(b);return}
 if(b.follow&&b.state!=='ground'&&S.p.state!=='ship')b.land=[S.p.x+3,S.p.z+3];
 if(b.down){const m=mates(b).find(o=>!o.dead&&!o.down);let mx=0,mz=0;if(m){const d=Math.hypot(m.x-b.x,m.z-b.z);if(d>1.5){mx=(m.x-b.x)/d;mz=(m.z-b.z)/d;b.yaw=Math.atan2(mx,mz)}}b.crouch=true;groundMove(b,mx,mz,DOWNED.speed,dt);return}
 if(b.state==='ground'&&!b.veh&&S.mode.down&&!(b.tgt&&b.vis)){const m=downedMate(b,40);if(m){const d=Math.hypot(m.x-b.x,m.z-b.z);b.yaw=Math.atan2(m.x-b.x,m.z-b.z);
    if(d>DOWNED.reach*.8){groundMove(b,(m.x-b.x)/d,(m.z-b.z)/d,6,dt);if(b.stuckR===undefined||d<b.stuckR-.02)b.stuckR=d;else if(!b.air){b.vy=7.4;b.air=true}}else{b.crouch=true;groundMove(b,0,0,0,dt);m.down.rev+=dt;if(m.down.rev>=DOWNED.revive)revive(m,b)}return}}
 _botUpdate(b,dt)};
// objectives and following the player take over when nobody is in sight
const _botThink=botThink;botThink=function(b){_botThink(b);if(b.veh||(b.tgt&&b.vis)||b.mode==='zone'||b.mode==='flee')return;const B=S.beacon;
 if(B){if(!b.tgt||S.t-b.lastHit>2){b.mode='go';b.dest=[B.x+rnd(-6,6),B.z+rnd(-6,6)]}}
 else if(b.follow&&!S.p.dead&&Math.hypot(S.p.x-b.x,S.p.z-b.z)>14){b.mode='go';b.dest=[S.p.x+rnd(-4,4),S.p.z+rnd(-4,4)]}};
function decide(win){S.deciding=true;end(win);S.deciding=false}
const _end=end;end=function(win){if(!S||S.over)return;const M=S.mode;if((M.score||M.own||S.modeId==='range')&&!S.deciding)return;
 if(M.team>1&&!M.score&&!M.own){const mine=S.units.some(u=>(u===S.p||ally(u,S.p))&&!u.dead);if(!win&&mine)return;S.p.place=teamsAlive()+(mine?0:1)}
 else if(!win&&!M.score&&!M.own&&!S.p.dead)return;
 recordMatch(win);_end(win)};
const _step=step;step=function(dt){if(paused)return;_step(dt);modeStep(dt)};
function modeStep(dt){if(!S||S.over)return;const p=S.p,M=S.mode;
 for(const u of S.units){if(u.down&&!u.dead){u.crouch=true;u.cur=0;u.hp-=100/DOWNED.bleed*dt;if(u.hp<=0||!mates(u).some(m=>!m.dead&&!m.down))kill(u,null,u.down.wn)}
  if(u.dead&&u.respawn>0){u.respawn-=dt;if(u.respawn<=0)resetDummy(u,S.units.indexOf(u)-1)}}
 if(M.team>1&&!M.score&&!M.own){const mine=S.units.some(u=>(u===p||ally(u,p))&&!u.dead);if(!mine)decide(false);else if(teamsAlive()===1)decide(true)}
 if(S.beacon){const B=S.beacon,n=[0,0];for(const t of[1,2]){if((B.wave[t-1]-=dt)>0)continue;B.wave[t-1]=waveTime(t);for(const u of S.units)if(u.team===t&&u.dead&&S.t-u.deathT>2){spawnBeacon(u);if(u===p){S.spect=S.killer=null;showMsg(null)}}}
  for(const u of S.units)if(!u.dead&&Math.hypot(u.x-B.x,u.z-B.z)<B.r)n[u.team-1]++;B.acc+=dt;B.hold=n[0]>n[1]?1:n[1]>n[0]?2:0;while(B.acc>=1){B.acc--;if(B.hold)S.score[B.hold-1]++}
  if(Math.random()<dt*14){const a=rnd(0,6.28);burst(B.x+Math.cos(a)*B.r,heightAt(B.x+Math.cos(a)*B.r,B.z+Math.sin(a)*B.r,200)+.3,B.z+Math.sin(a)*B.r,'elim',1)}
  const[a,b]=S.score,over=S.t>=M.limit;if(a>=M.score||b>=M.score||over&&(a!==b||S.t>=M.limit+M.overtime)){const win=a>b;p.place=win?1:2;decide(win)}}
 if(S.range){p.mats=999;if(keys.y){keys.y=false;S.units.slice(1).forEach(resetDummy);toast('Targets reset')}S.range.dmg=S.range.dmg.filter(([t])=>S.t-t<5)}
 // other players' footsteps: louder close by, muffled behind walls
 for(const u of S.units){if(u===p||u.dead||u.veh||u.state!=='ground'||u.air||u.crouch)continue;const d=Math.hypot(u.x-p.x,u.z-p.z);if(d>28)continue;const sp=Math.hypot(u.vx,u.vz);if(sp<2)continue;u.foot=(u.foot||0)-dt*sp/6;if(u.foot<=0){u.foot=.38;footSound(u,sp,d)}}}
// called as a foot comes down (skins/motion.js), or by the timer above for people who are not being drawn
function footSound(u,sp,d){const p=S.p,hid=!canSee(p,u),hard=heightAt(u.x,u.z,u.y)>ground(u.x,u.z)+.05;AU.step([u.x,u.y,u.z],hard?'hard':'soft',(sp>7?.7:.45)*(hid?.6:1));if(d<18&&!ally(u,p))caption('Footsteps',[u.x,u.y,u.z])}
const _shot=AU.shot.bind(AU);AU.shot=(k,pos,mine)=>{_shot(k,pos,mine);if(!mine&&S&&Math.hypot(pos[0]-S.p.x,pos[2]-S.p.z)<120)caption('Gunfire',pos)};
const _boom=AU.boom.bind(AU);AU.boom=pos=>{_boom(pos);if(S&&Math.hypot(pos[0]-S.p.x,pos[2]-S.p.z)<160)caption('Explosion',pos)};
// ---------- HUD additions
const _hud=hud;hud=function(VP){_hud(VP);const p=S.p,M=S.mode;drawCaptions();if(!M.storm)$('stormT').textContent='--';
 if(p.chan&&p.chan.k==='revive')$('chanT').textContent='Reviving '+p.chan.m.name+'…';
 let h='';if(S.beacon){const left=Math.max(0,Math.ceil(M.limit-S.t));h=`<div class="score">YOU ${S.score[0]} · ${S.score[1]} THEM <small>to ${M.score} · ${left?Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'OVERTIME'} · ${['contested or empty','your team holds','enemy holds'][S.beacon.hold||0]} · ${Math.round(Math.hypot(S.beacon.x-p.x,S.beacon.z-p.z))} m</small></div>`}
 else if(M.own)h=ownHud();else if(S.range)h=`<div class="score">PRACTICE <small>${Math.round(S.range.dmg.reduce((t,d)=>t+d[1],0)/5)} damage per second (last 5 s) · Y resets</small></div>`;
 else if(M.team>1)h=mates(p).map(m=>`<div class="mate${m.dead?' out':m.down?' down':''}">${m.name}<i><b style="width:${m.dead?0:Math.max(0,m.hp)}%"></b></i>${m.dead?'OUT':m.down?'DOWN':''}</div>`).join('')+(p.dead&&S.spect?`<div class="mate">Watching ${S.spect.name} · click to switch</div>`:'');
 if($('team').innerHTML!==h)$('team').innerHTML=h;
 const marks=[...mates(p).filter(m=>!m.dead).map(m=>[m.x,m.y+2.2,m.z,m.down?'✚ '+m.name:m.name,'#5be08a']),...(S.beacon?[[S.beacon.x,heightAt(S.beacon.x,S.beacon.z,200)+3,S.beacon.z,'◎ BEACON','#ffd23f']]:[]),...ownMarks(p)];
 const mh=marks.map(([x,y,z,t,c])=>{const s=project([x,y,z],VP);return s?`<span style="left:${s[0]|0}px;top:${s[1]|0}px;color:${c}">${t}</span>`:''}).join('');if($('marks').innerHTML!==mh)$('marks').innerHTML=mh};
const _drawMap=drawMap;drawMap=function(cvs,p,span){const hidden=[];for(const u of S.units)if(u.ping&&ally(u,p)){hidden.push([u,u.ping]);u.ping=0}_drawMap(cvs,p,span);for(const[u,t]of hidden)u.ping=t;
 const c=cvs.getContext('2d'),W=cvs.width,k=span?W/span:W/(HALF*2),ox=span?p.x-span/2:-HALF,oz=span?p.z-span/2:-HALF,dot=(x,z,col,r)=>{c.fillStyle=col;c.beginPath();c.arc((x-ox)*k,(z-oz)*k,r,0,7);c.fill()};
 for(const m of mates(p))if(!m.dead)dot(m.x,m.z,'#5be08a',4);if(S.beacon){c.strokeStyle='#ffd23f';c.lineWidth=2;c.beginPath();c.arc((S.beacon.x-ox)*k,(S.beacon.z-oz)*k,Math.max(5,S.beacon.r*k),0,7);c.stroke()}
 if(S.arena){const A=S.arena;c.fillStyle='rgba(8,16,28,.72)';c.beginPath();c.rect(0,0,W,W);c.arc((A.x-ox)*k,(A.z-oz)*k,A.r*k,0,7,true);c.fill();c.strokeStyle='#ffd23f';c.lineWidth=2;c.beginPath();c.arc((A.x-ox)*k,(A.z-oz)*k,A.r*k,0,7);c.stroke()}};
cv.addEventListener('mousedown',()=>{if(S&&!S.over&&S.p.dead&&S.spect){const m=mates(S.p).filter(u=>!u.dead);if(m.length)S.spect=m[(m.indexOf(S.spect)+1)%m.length]}});
// ---------- local progression: career totals, daily quests, achievements
const CAR_KEY='uc_career_v1';
function loadCareer(){const blank={totals:{matches:0,wins:0,top10:0,kills:0,dmg:0,secs:0,crates:0,built:0,heads:0,revives:0},weapons:{},day:'',quests:{},done:[],unlocked:[],history:[]};
 try{const v=JSON.parse(localStorage.getItem(CAR_KEY));if(v&&v.totals)return Object.assign(blank,v,{totals:Object.assign(blank.totals,v.totals)})}catch(_){}return blank}
function recordMatch(win){const p=S.p,r=applyMatch(loadCareer(),{mode:S.modeId,win,place:win?1:p.place||99,kills:p.kills,dmg:p.dmg,secs:S.t,crates:S.stats.crates,built:S.stats.built,heads:S.stats.heads,revives:S.stats.revives,weapons:S.stats.w},new Date().toDateString());
 localStorage.setItem(CAR_KEY,JSON.stringify(r.career));if(r.xp){localStorage.setItem('uc_xp3d',xpLoad()+r.xp);setTimeout(()=>toastMenu(r.got.join(' · ')+` · +${r.xp} XP`),3400)}}
function renderCareer(){const c=loadCareer(),day=new Date().toDateString(),t=c.totals,bar=(v,g)=>`<i><b style="width:${Math.min(100,v/g*100)}%"></b></i>`;
 $('t-career').innerHTML=`<div class="sgrid"><div><h3>DAILY QUESTS</h3>${dailyQuests(day).map(q=>{const v=c.day===day?c.quests[q.id]||0:0;return`<div class="st"><span class="wide">${q.text}</span>${bar(v,q.goal)}<em>${v>=q.goal?'done':v+' / '+q.goal}</em></div>`}).join('')}
 <h3>ACHIEVEMENTS</h3>${ACHIEVEMENTS.map(a=>`<div class="st"><span class="wide">${a.name}<small> ${a.text}</small></span>${bar(t[a.stat],a.goal)}<em>${c.unlocked.includes(a.id)?'✓':t[a.stat]+' / '+a.goal}</em></div>`).join('')}</div>
 <div><h3>CAREER</h3><div class="kgrid">${[['Matches',t.matches],['Wins',t.wins],['Top 10',t.top10],['Eliminations',t.kills],['Damage',t.dmg],['Minutes',Math.round(t.secs/60)],['Headshots',t.heads],['Revives',t.revives]].map(([k,v])=>`<span>${k}</span><b>${v}</b>`).join('')}</div>
 <h3>WEAPONS <small>used to tune balance</small></h3><table><tr><th>Weapon</th><th>Matches</th><th>Hit rate</th><th>Damage</th><th>Elims</th></tr>${Object.entries(c.weapons).filter(([n])=>GUN[n]).sort((a,b)=>b[1].dmg-a[1].dmg).map(([n,w])=>`<tr><td>${GUN[n].name}</td><td>${w.matches}</td><td>${w.shots?Math.min(100,Math.round(w.hits/w.shots*100)):0}%</td><td>${Math.round(w.dmg)}</td><td>${w.elims}</td></tr>`).join('')||'<tr><td colspan="5">Play a match first.</td></tr>'}</table>
 <p class="note">Saved only in this browser.</p></div></div>`}
function renderModes(){$('modes').innerHTML=Object.entries(MODES).map(([k,m])=>`<button class="alt${SET.mode===k?' on':''}" data-mode="${k}">${m.icon} ${m.name}</button>`).join('')+`<p>${MODES[SET.mode].desc}</p>`;
 $('modes').querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{SET.mode=b.dataset.mode;saveSettings();renderModes()})}
{const bad=validateConfig();if(bad.length){$('err').textContent='Config: '+bad.join(', ');$('err').hidden=false}}
applySettings();initPause();renderModes();uiRender();
