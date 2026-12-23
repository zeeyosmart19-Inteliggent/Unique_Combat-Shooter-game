'use strict';
/* Match rules: drop ship, six-weapon loadouts, loot, storm, combat, rockets, building, practice bots. Offline prototype: no network. */
const XP={perMinute:12,perElim:60,place:[[1,500],[5,250],[10,150],[25,75]],firstWin:300},PASS={xpPerTier:2000,tiers:100};
const CREDITS={perElim:100,perMin:20,place:[[1,600],[5,300],[10,150],[25,60]]};   // in-game credits only, never real money
const NAMES=['Rookie_Fern','VexWing','MossyKnight','Quill','Tundra_Jay','Pixelmancer','SaltyOtter','Juno_77','Brickhart','LanternLad','Kestrel','Mango_Tide','NovaPike','Cobalt_Fox','Wren','DuneRunner','Hazel_Byte','IronMoth','Sprocket','Lumen','Marrow_Bay','TallGrass','Oaken','Rivet_Rae','Zephyrine','Copperhead_K','Bramble','Starling_9','Gale','Pebble_Pal','Ash_Willow','Tidecaller','Nimbus_Ned','Sable','Flint_Mae','Cricket','Ember_Lou','Driftwood','Halcyon'];
// enough different names for a full island
{const A=['Amber','Frosty','Lucky','Silent','Rusty','Velvet','Turbo','Misty','Dizzy','Golden','Sneaky','Cosmic'],B=['Otter','Falcon','Badger','Comet','Turnip','Yeti','Gecko','Biscuit','Puffin'];for(const a of A)for(const b of B)NAMES.push(a+b)}
const STORM=[{wait:75,shrink:45,to:.6,dmg:1},{wait:50,shrink:40,to:.55,dmg:2},{wait:40,shrink:35,to:.5,dmg:4},{wait:30,shrink:30,to:.45,dmg:6},{wait:25,shrink:25,to:.4,dmg:8},{wait:20,shrink:22,to:.3,dmg:10},{wait:15,shrink:20,to:0,dmg:12}];
const CLOSE=['pump','tac','smg','double','mpistol'],LONG=['dmr','sniper','ar','burst','br','lever'],HEAVY=['rocket','glaunch','minigun'];
let S=null;
function botLoadout(skill){const ids=[pick(CLOSE),pick(LONG)];const pool=GUNS.filter(g=>!HEAVY.includes(g)||Math.random()<.22);while(ids.length<6){const g=pick(pool);if(!ids.includes(g))ids.push(g)}
 return ids.sort(()=>Math.random()-.5).map(n=>({n,r:Math.min(3,Math.floor(Math.random()*1.6+skill*1.6)),ammo:GUN[n].mag}))}
function playerLoadout(){const L=typeof LK!=='undefined'?LK:null,ids=L&&L.slots&&L.slots.length===6?L.slots:['ar','pump','smg','burst','dmr','pistol'];return ids.map(n=>GUN[n]?{n,r:L&&L.owned[n]!=null?L.owned[n]:0,ammo:GUN[n].mag}:{n:'pistol',r:0,ammo:GUN.pistol.mag})}
function mkUnit(bot,name){const skill=rnd(.42,1);return{bot,name,look:makeLook(bot?(typeof botOutfit==='function'?botOutfit():pick(OUTFITS).id):(typeof LK!=='undefined'?LK.outfit:'coast'),!bot),x:0,y:150,z:0,vx:0,vy:0,vz:0,yaw:0,pitch:0,hp:100,sh:50,dead:false,state:'ship',
 slots:[{n:'pickaxe'},...(bot?botLoadout(skill):playerLoadout())],cur:1,mats:bot?Math.floor(rnd(60,160)):BUILD.start,med:bot&&Math.random()<.5?1:0,cell:0,
 kills:0,dmg:0,cd:0,rl:0,chan:null,crouch:false,ads:false,anim:{ph:rnd(0,6),swing:0,kick:0},air:false,lastHit:-9,lastBy:null,gb:null,burstQ:0,burstT:0,
 ai:rnd(0,.5),mode:'loot',skill,react:rnd(.16,.42),strafe:Math.random()<.5?1:-1,seen:0,tgt:null,dest:null,stuck:0,buildCd:0,jumpT:rnd(1,4),land:null,jumpAt:0,heard:null,healCd:0,lastSeen:null}}
// ---------- items
function rollGun(q){const pool=q>=2?['ar','burst','sniper','tac','lmg','rocket','dmr','revolver','br','lever','double','minigun','glaunch']:GUNS.filter(g=>!HEAVY.includes(g));const n=pick(pool);let r=0;const roll=Math.random()+q*.15,lim=[.42,.72,.9,.98];for(let i=0;i<4;i++)if(roll>lim[i])r=i+1;return{k:'gun',n,r}}
// food heals at once when picked up below full health, more the bigger it is (hp); r: a fruit's radius, s: a potion's size against the large one (m tall: .32 x s).
// Potions are the "stylized fantasy potion" model (game/food.js draws it); fruit lies under trees (coconuts under palms). sip: seconds of the drink / eat pose.
const FOOD={apple:{name:'Apple',hp:8,r:.04},orange:{name:'Orange',hp:12,r:.05},coconut:{name:'Coconut',hp:20,r:.08},
 // no fruit heals more than FRUITMAX
 strawberry:{name:'Strawberry',hp:5,r:.026},banana:{name:'Banana',hp:10,r:.09},pear:{name:'Pear',hp:10,r:.045},grapes:{name:'Grapes',hp:14,r:.07},mango:{name:'Mango',hp:18,r:.06},pineapple:{name:'Pineapple',hp:30,r:.075},watermelon:{name:'Watermelon',hp:40,r:.13},
 potS:{name:'Small Potion',hp:22,potion:1,s:.6},potM:{name:'Potion',hp:35,potion:1,s:.8},potL:{name:'Large Potion',hp:50,potion:1,s:1}};
const FRUITMAX=40;
// what grows where: under palms, under other trees, and out in the open; a name twice is twice as common
const FRUITS={palm:['coconut','coconut','banana','banana','pineapple','mango'],tree:['apple','apple','orange','orange','pear','pear','grapes'],open:['strawberry','strawberry','strawberry','watermelon','grapes','pineapple']};
const FOODS={fruit:420,open:.3,sip:.9,potion:.1,sizes:[.5,.35,.15]}; // fruit on the island, and the share of it in the open; drink time; share of floor loot that is a potion; small/medium/large shares
function rollPotion(){const x=Math.random(),z=FOODS.sizes;return{k:'food',n:x<z[0]?'potS':x<z[0]+z[1]?'potM':'potL'}}
function rollFloor(q){const x=Math.random();if(x<.42)return rollGun(q);if(x<.6)return{k:'med'};if(x<.6+FOODS.potion)return rollPotion();if(x<.86)return{k:'cell'};return{k:'wood',amt:60}}
function itemName(it){return it.k==='gun'?`${RAR[it.r].n} ${GUN[it.n].name}`:it.k==='food'&&FOOD[it.n]?`${FOOD[it.n].name} (+${FOOD[it.n].hp} health)`:it.k==='med'?'Medkit':it.k==='cell'?'Shield Cell':`Wood ×${it.amt}`}
function spawnLoot(x,y,z,it,pop){S.loot.push({x,y:y+(pop?.6:0),z,it,vx:pop?rnd(-2.5,2.5):0,vy:pop?rnd(3,5):0,vz:pop?rnd(-2.5,2.5):0,settled:!pop,born:S.t})}
function dropGun(w,u){if(w&&w.n!=='pickaxe'&&GUN[w.n])spawnLoot(u.x,u.y,u.z,{k:'gun',n:w.n,r:w.r,ammo:w.ammo},true)}
// a picked-up weapon replaces the same weapon if you carry it, otherwise the weapon in your hands (or slot 1 while holding the pickaxe)
function give(u,it){if(it.k==='food'){const f=FOOD[it.n];if(!f||u.hp>=100)return false;u.hp=Math.min(100,u.hp+f.hp);if(!u.chan)u.chan={k:'food',food:it.n,t:0,dur:FOODS.sip};return true}if(it.k==='med'){if(u.med>=3)return false;u.med++;return true}if(it.k==='cell'){if(u.cell>=4)return false;u.cell++;return true}if(it.k==='wood'){if(u.mats>=999)return false;u.mats=Math.min(999,u.mats+it.amt);return true}
 const g={n:it.n,r:it.r,ammo:it.ammo!=null?it.ammo:GUN[it.n].mag};let i=u.slots.findIndex((s,j)=>j>0&&s&&s.n===it.n);if(i<0)i=u.slots.findIndex((s,j)=>j>0&&!s);if(i<0)i=u.cur>0?u.cur:1;
 dropGun(u.slots[i],u);u.slots[i]=g;u.cur=i;u.rl=0;u.burstQ=0;return true}
// ---------- match setup
function start(){if(!WORLD_READY)return;AU.init();if(S){for(const u of S.units)freeLook(u.look);for(const b of S.pieces)sDel(b);for(const v of S.vehicles)sDel(v.solid)}
 S={vehicles:[],lookT:-9,rockets:[],shake:0,boom:null,t:0,over:false,units:[],loot:[],crates:[],pieces:[],parts:[],tracers:[],dmgN:[],feed:[],build:0,flash:null,hitT:-9,hitKill:false,hurtT:-9,msg:null,specT:0,endT:0,
  ring:{x:0,z:0,r:STORM_ON?R_ISLAND+70:1e5,i:0,shrink:false,next:STORM_ON?STORM[0].wait:1e9,tx:0,tz:0,tr:0,from:null,ts:0},firstWin:!localStorage.getItem('uc_win3d_'+new Date().toDateString())};
 pickNextCircle();
 // fruit under trees, a metre or two from the trunk
 if(typeof trees!=='undefined')for(let i=0;i<FOODS.fruit&&trees.length;i++){if(Math.random()<FOODS.open){const a=rnd(0,6.28),d=Math.sqrt(Math.random())*500,x=Math.cos(a)*d,z=Math.sin(a)*d;if(ground(x,z)>2&&heightAt(x,z,200)<ground(x,z)+.1)spawnLoot(x,ground(x,z),z,{k:'food',n:pick(FRUITS.open)},false);continue}
  const tr=trees[Math.floor(Math.random()*trees.length)],a=rnd(0,6.28),d=rnd(1,2.2),x=tr.x+Math.cos(a)*d,z=tr.z+Math.sin(a)*d;if(ground(x,z)>2)spawnLoot(x,heightAt(x,z,200),z,{k:'food',n:pick(tr.type==='palm'?FRUITS.palm:FRUITS.tree)},false)}
 for(const l of LOOTSPOTS)if(Math.random()<.82)spawnLoot(l.p[0],l.p[1]+.02,l.p[2],rollFloor(l.q),false);
 for(let i=0;i<70;i++){const a=rnd(0,6.28),d=Math.sqrt(Math.random())*480,x=Math.cos(a)*d,z=Math.sin(a)*d;if(ground(x,z)>2)spawnLoot(x,heightAt(x,z,200),z,rollFloor(0),false)}
 for(const c of CRATESPOTS)S.crates.push({x:c.p[0],y:c.p[1],z:c.p[2],yaw:c.yaw,open:false});
 for(const sp of VEHSPOTS)if(Math.random()<.92)S.vehicles.push(mkVeh(sp));
 const a=rnd(0,6.28),off=rnd(-140,140),dx=Math.cos(a),dz=Math.sin(a);S.ship={x:-dz*off-dx*820,z:dx*off-dz*820,y:165,dx,dz,sp:30,d:0,off};
 const p=mkUnit(false,'You');S.p=p;S.units.push(p);p.yaw=Math.atan2(dx,dz);p.pitch=-.25;
 const names=NAMES.slice().sort(()=>Math.random()-.5);
 const nBots=SET.mode==='solo'?SET.bots:MODES[SET.mode].bots;for(let i=0;i<nBots;i++){const b=mkUnit(true,names[i%names.length]);S.units.push(b);
  const cands=LOOTSPOTS.filter(l=>{const px=l.p[0]-S.ship.x,pz=l.p[2]-S.ship.z,along=px*dx+pz*dz,perp=Math.abs(-px*dz+pz*dx);return perp<500&&along>330&&along<1320});
  const taken=S.units.filter(u=>u.land),opts=cands.map(l=>({p:l.p,bonus:25}));for(let k=0;k<70;k++){const al=rnd(320,1330),pp=rnd(-500,500),x=S.ship.x+dx*al-dz*pp,z=S.ship.z+dz*al+dx*pp;if(Math.hypot(x,z)<520&&ground(x,z)>3)opts.push({p:[x,0,z],bonus:0})}
  let L=[rnd(-200,200),0,rnd(-200,200)],bs=-1;for(const o of opts){const md=taken.reduce((m,u)=>Math.min(m,Math.hypot(u.land[0]-o.p[0],u.land[1]-o.p[2])),400)+o.bonus+rnd(0,10);if(md>bs){bs=md;L=o.p}}b.land=[L[0]+rnd(-6,6),L[2]+rnd(-6,6)];const along=(b.land[0]-S.ship.x)*dx+(b.land[1]-S.ship.z)*dz;b.jumpAt=Math.max(1,(along-rnd(60,140))/S.ship.sp)}
 for(const u of S.units){u.x=S.ship.x;u.z=S.ship.z;u.y=S.ship.y}
 setupMode();
 document.body.classList.add('playing');$('menu').hidden=true;$('hud').hidden=false;S.cam=null;if(S.ship)showMsg('Press SPACE to jump from the drop ship · 1–6 weapons, F pickaxe');lockPointer()}
function pickNextCircle(){const R=S.ring;if(!STORM_ON){R.tx=R.tz=0;R.tr=R_ISLAND*.85;return} /* no storm: bots roam the island, not the sea around it */const st=STORM[Math.min(R.i,STORM.length-1)];R.tr=R.r*st.to;for(let k=0;k<40;k++){const a=rnd(0,6.28),d=Math.sqrt(Math.random())*(R.r-R.tr)*(R.i===0?.6:1),x=R.x+Math.cos(a)*d,z=R.z+Math.sin(a)*d;R.tx=x;R.tz=z;if(ground(x,z)>3||R.tr<1)break}}
// ---------- physics
// leaving the drop ship: out of the bay under its belly (see DROPSHIP.bay in skins/dropship.js) with the ship's own speed; air drag takes the speed off
const SHIPDROP={bayY:3.2,bayFwd:2,spread:1.6,drag:.55,dragAfter:2.5,g:15,exit:1.1}; // g: pull before air drag balances it (above real gravity, as the game's falling speeds are lower than real ones, so speed builds in about 3 s)
function jumpShip(u){if(u.state!=='ship')return;const sh=S.ship,sd=rnd(-SHIPDROP.spread,SHIPDROP.spread);u.state='fall';u.x=sh.x+sh.dx*SHIPDROP.bayFwd-sh.dz*sd;u.z=sh.z+sh.dz*SHIPDROP.bayFwd+sh.dx*sd;u.y=sh.y+SHIPDROP.bayY;u.vx=sh.dx*sh.sp;u.vz=sh.dz*sh.sp;u.vy=0;u.exitT=S.t;if(u===S.p){AU.noise(null,{f:600,dur:.6,vol:.4});showMsg('Hold W to dive · SPACE opens the glider')}}
function airMove(u,dt,mx,mz,dive,wantGlide){const ag=u.y-heightAt(u.x,u.z,u.y),k=Math.min(1,dt*2);
 if(u.state==='fall'){u.dive=dive;const tv=dive?-50:-30;if(u.vy>tv)u.vy=Math.max(tv,u.vy-SHIPDROP.g*(1-(u.vy/tv)**2)*dt);else u.vy+=(tv-u.vy)*Math.min(1,dt*1.5);const hs=dive?24:15,kf=S.t-(u.exitT??-9)<SHIPDROP.dragAfter?Math.min(1,dt*SHIPDROP.drag):k;u.vx+=(mx*hs-u.vx)*kf;u.vz+=(mz*hs-u.vz)*kf;if(ag<50||(wantGlide&&ag<160)){u.state='glide';if(u===S.p){AU.noise(null,{f:900,type:'bandpass',dur:.5,vol:.5});showMsg(null)}}}
 else{u.vy+=(-7.5-u.vy)*Math.min(1,dt*3);u.vx+=(mx*15-u.vx)*k;u.vz+=(mz*15-u.vz)*k;if(u.vx*u.vx+u.vz*u.vz<9){u.vx+=Math.sin(u.yaw)*dt*8;u.vz+=Math.cos(u.yaw)*dt*8}}
 u.x+=u.vx*dt;u.y+=u.vy*dt;u.z+=u.vz*dt;const r=Math.hypot(u.x,u.z);if(r>680){u.x*=680/r;u.z*=680/r}
 const g=heightAt(u.x,u.z,u.y);if(u.y<=g){u.y=g;u.state='ground';u.vy=0;u.air=false;u.vx*=.3;u.vz*=.3;burst(u.x,u.y,u.z,'dust',18);if(u===S.p){AU.noise([u.x,u.y,u.z],{f:400,dur:.3,vol:.7});showMsg(null)}}}
function groundMove(u,mx,mz,sp,dt){const acc=u.air?2.5:13;u.vx+=(mx*sp-u.vx)*Math.min(1,dt*acc);u.vz+=(mz*sp-u.vz)*Math.min(1,dt*acc);
 const ox=u.x,oz=u.z;u.x+=u.vx*dt;u.z+=u.vz*dt;u.hit=false;pushOut(u,.42);const r=Math.hypot(u.x,u.z);if(r>690){u.x*=690/r;u.z*=690/r}
 let g=heightAt(u.x,u.z,u.y);u.swim=g<-1.35;if(u.swim)g=-1.35;
 if(!u.air&&u.vy<=0&&u.y-g<.65&&u.y-g>-.8){u.y=g}else{u.vy-=24*(S.grav||1)*dt;u.y+=u.vy*dt;u.air=true;if(u.y<=g){if(u.vy<-19&&!u.swim)hurt(u,Math.round((-u.vy-19)*5),null,false,'fall');u.y=g;u.vy=0;u.air=false}}
 if(u.y<g-.8)u.y=g;
 if(dt>0){u.mvx=(u.x-ox)/dt;u.mvz=(u.z-oz)/dt}
 if(!u.air&&Math.abs(u.y-ground(u.x,u.z))<.15)u.gb=u.y}
// ---------- raycasts
function rayUnit(o,d,u,max){const fx=o[0]-u.x,fz=o[2]-u.z,a=d[0]*d[0]+d[2]*d[2],hh=u.crouch&&!u.air?1.35:1.85;
 if(a<1e-9){if(fx*fx+fz*fz>.18)return Infinity;const t=d[1]>0?(u.y-o[1])/d[1]:(u.y+hh-o[1])/d[1];return t>=0&&t<max?t:Infinity}
 const b=2*(fx*d[0]+fz*d[2]),c=fx*fx+fz*fz-.18,disc=b*b-4*a*c;if(disc<0)return Infinity;const sq=Math.sqrt(disc);for(const t of[(-b-sq)/(2*a),(-b+sq)/(2*a)]){if(t<0||t>max)continue;const y=o[1]+d[1]*t;if(y>=u.y&&y<=u.y+hh)return t}return Infinity}
function cast(o,d,max,ignore,noUnits){const tt=castTerrain(o,d,max);let best=Math.min(max,tt),what=tt<=max?'terrain':null;const s=castSolids(o,d,best);if(s.b&&s.t<best){best=s.t;what=s.b.part||s.b}
 if(!noUnits)for(const u of S.units){if(u===ignore||u.dead||u.state==='ship')continue;const t=rayUnit(o,d,u,best);if(t<best){best=t;what=u}}return{t:best,what}}
const eyeOf=u=>[u.x,u.y+(u.crouch&&!u.air?1.15:1.6),u.z];
function canSee(a,b){const o=eyeOf(a),t=[b.x,b.y+1.2,b.z],d=V3.sub(t,o),l=V3.len(d);if(l<1)return true;const r=cast(o,V3.mul(d,1/l),l,a,true);return r.t>=l-.4}
// ---------- combat
// the player's own footstep: skins/motion.js calls it as a foot comes down; the timer in playerUpdate only fills in when nothing is being drawn
function ownStep(p,sp){AU.step(null,p.swim?'water':(heightAt(p.x,p.z,p.y)>ground(p.x,p.z)+.05?'hard':'soft'),p.crouch?.14:sp>7?.38:sp>4?.3:.2)}
function muzzle(u){const r=[-Math.cos(u.yaw),0,Math.sin(u.yaw)],f=[Math.sin(u.yaw),0,Math.cos(u.yaw)],e=eyeOf(u);return[e[0]+r[0]*.12+f[0]*.55,e[1]-.15,e[2]+r[2]*.12+f[2]*.55]}
function startReload(u){const w=u.slots[u.cur];if(!w||!GUN[w.n]||u.rl>0||w.ammo>=GUN[w.n].mag)return;u.burstQ=0;u.rl=GUN[w.n].rl*(1-.05*(w.r||0));if(u===S.p)AU.reload(w.n,u.rl)}
// a trigger pull: one shot, or the start of a burst
function fire(u,aim){const w=u.slots[u.cur];if(!w||!GUN[w.n]||u.cd>0||u.rl>0||u.burstQ>0)return false;const g=GUN[w.n];if(w.ammo<=0){startReload(u);return false}
 u.chan=null;u.cd=g.rate+(g.burst?(g.burst-1)*g.bgap:0);if(g.spin){if(S.t-(u.lastShot||-9)>.45)u.spin=0;u.cd=g.rate*(1+(1-(u.spin||0))*4);u.spin=Math.min(1,(u.spin||0)+.14);u.lastShot=S.t}shoot(u,aim);if(g.burst){u.burstQ=g.burst-1;u.burstT=g.bgap;u.burstAim=aim}return true}
function tickBurst(u,dt){if(u.burstQ<=0)return;u.burstT-=dt;if(u.burstT>0)return;const w=u.slots[u.cur],g=w&&GUN[w.n];if(!g||!g.burst||w.ammo<=0||u.rl>0){u.burstQ=0;return}
 const aim=u===S.p&&S.aim?S.aim:u.burstAim;shoot(u,aim);u.burstQ--;u.burstT=g.bgap}
const BLOOM={first:.55,max:.6,add:.16,cool:2.4}; // spread: x.55 on a first shot, up to x1.6 when hot
function shoot(u,aim){const w=u.slots[u.cur],g=GUN[w.n];w.ammo--;u.anim.kick=1;const org=muzzle(u),mv=Math.hypot(u.vx,u.vz);let spread=(u.ads&&!u.air?g.ads:g.hip)*(u.crouch?.7:1)+(u.air?.04:0)+mv*.002;if(u.bot)spread+=(1-u.skill)*.012;
 // first shot is the most accurate; a long burst opens the spread up (heat cools at BLOOM.cool per second)
 if(!g.rocket&&!g.pel){u.heat=Math.max(0,(u.heat||0)-(S.t-(u.shotT??-9))*BLOOM.cool);u.shotT=S.t;spread*=BLOOM.first+(1-BLOOM.first+BLOOM.max)*Math.min(1,u.heat);u.heat+=g.auto||g.burst?BLOOM.add:BLOOM.add*2}
 if(u===S.p){u.pitch=Math.min(1.45,u.pitch+g.kick*(u.ads?.6:1));u.yaw+=rnd(-1,1)*g.kick*.25;S.bloom=Math.min(1,(S.bloom||0)+.3);if(g.rocket)S.shake=Math.max(S.shake,g.grenade?.12:.25)}
 const mult=1+.07*(w.r||0);
 if(g.grenade){let d=V3.norm(V3.sub(aim,org));d=V3.norm([d[0]+rnd(-1,1)*spread,d[1]+rnd(-1,1)*spread,d[2]+rnd(-1,1)*spread]);const dist=Math.min(V3.len(V3.sub(aim,org)),g.range),v=V3.mul(d,g.speed);v[1]+=4.9*dist/g.speed;S.rockets.push({p:org.slice(),v,owner:u,t:0,dmg:g.dmg*mult,rad:g.rad,grenade:true,fuse:g.fuse,bn:0,rot:0});burst(org[0],org[1],org[2],'smoke2',3)}
 else if(g.rocket){let d=V3.norm(V3.sub(aim,org));d=V3.norm([d[0]+rnd(-1,1)*spread,d[1]+rnd(-1,1)*spread,d[2]+rnd(-1,1)*spread]);S.rockets.push({p:org.slice(),v:V3.mul(d,g.speed),owner:u,t:0,dmg:g.dmg*mult,rad:g.rad});burst(org[0],org[1],org[2],'smoke2',6)}
 else for(let i=0;i<(g.pel||1);i++){let d=V3.norm(V3.sub(aim,org));d=V3.norm([d[0]+rnd(-1,1)*spread,d[1]+rnd(-1,1)*spread,d[2]+rnd(-1,1)*spread]);const r=cast(org,d,g.range,u),end=V3.add(org,V3.mul(d,Math.min(r.t,g.range)));
  S.tracers.push({a:org,b:end,t:g.pel?.05:.07,w:g.pel?.02:g.cls==='Sniper Rifle'?.06:.035});if(r.what&&r.t<g.range){impact(end,r.what,d);
   if(r.what.hp!==undefined&&r.what.slots){let dmg=g.dmg*mult;if(g.pel){const dist=r.t;dmg*=dist>10?Math.max(.3,1-(dist-10)/35):1}const head=end[1]-r.what.y>(r.what.crouch&&!r.what.air?1.05:1.52);hurt(r.what,Math.round(dmg*(head?g.hs:1)),u,head,w.n,end)}
   else if(r.what.piece)pieceHit(r.what,g.dmg*mult*(g.pel?.6:1),u);else if(r.what.veh)vehHit(r.what.veh,g.dmg*mult*(g.pel?.5:.6)*(g.pel?1:1),u)}}
 S.flash={p:org,t:.05};burst(org[0],org[1],org[2],'flash',1);AU.shot(g.snd,org,u===S.p);
 for(const o of S.units)if(o.bot&&!o.dead&&o!==u&&!(u.bot&&S.t<BOTFAR.calm&&!S.arena)&&(o.earSeed=(o.earSeed||Math.random()))>(u.bot?.55:.1)&&Math.abs(o.x-u.x)<(u.bot?90:160)&&Math.abs(o.z-u.z)<(u.bot?90:160))o.heard={x:u.x,z:u.z,t:S.t,by:u};
 if(u.bot&&S.p&&!S.p.dead&&Math.hypot(u.x-S.p.x,u.z-S.p.z)<120)u.ping=S.t}
function stepGrenade(r,dt){r.t+=dt;r.rot+=dt*9;if(r.t>=r.fuse||r.p[1]<-4){explode(r.p,r);r.dead=true;return}if(r.rest)return;r.v[1]-=9.8*dt;const sp=V3.len(r.v),d=V3.mul(r.v,1/Math.max(sp,1e-4)),L=sp*dt,h=cast(r.p,d,L,r.owner);if(Math.random()<.3)burst(r.p[0],r.p[1],r.p[2],'trail',1);
 if(h.what&&h.t<L){const pt=V3.add(r.p,V3.mul(d,Math.max(0,h.t-.02)));if(h.what.slots||(h.what.veh&&sp>6)){explode(pt,r);r.dead=true;return}
  let n=[0,1,0];if(h.what==='terrain')n=gnorm(pt[0],pt[2]);else if(h.what.x0!==undefined&&h.what.t===0){const b=h.what,ds=[pt[0]-b.x0,b.x1-pt[0],pt[1]-b.y0,b.y1-pt[1],pt[2]-b.z0,b.z1-pt[2]];let k=0;for(let i=1;i<6;i++)if(Math.abs(ds[i])<Math.abs(ds[k]))k=i;n=[[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]][k]}
  const vn=V3.dot(r.v,n);r.v=V3.sub(r.v,V3.mul(n,vn*1.45));r.v=V3.mul(r.v,.62);r.p=V3.add(pt,V3.mul(n,.12));r.bn++;AU.tone(r.p,{f0:420,f1:240,dur:.05,vol:.25,type:'triangle'});if(V3.len(r.v)<2.2&&n[1]>.5){r.v=[0,0,0];r.rest=true}}
 else r.p=V3.add(r.p,V3.mul(d,L))}
function stepRockets(dt){for(const r of S.rockets){if(r.dead)continue;if(r.grenade){stepGrenade(r,dt);continue}r.t+=dt;r.v[1]-=2*dt;const sp=V3.len(r.v),d=V3.mul(r.v,1/sp),L=sp*dt,h=cast(r.p,d,L,r.owner);
  if(Math.random()<.9)burst(r.p[0],r.p[1],r.p[2],'trail',1);
  if(h.what&&h.t<L){explode(V3.add(r.p,V3.mul(d,Math.max(0,h.t-.1))),r);r.dead=true}else{r.p=V3.add(r.p,V3.mul(d,L));if(r.t>7||r.p[1]<-3){explode(r.p,r);r.dead=true}}}
 S.rockets=S.rockets.filter(r=>!r.dead)}
function explode(p,r){const R=r.rad;burst(p[0],p[1],p[2],'fire',26);burst(p[0],p[1],p[2],'smoke2',18);burst(p[0],p[1],p[2],'debris',22);AU.boom(p);S.boom={p:[p[0],p[1]+1,p[2]],t:.25};
 if(S.p){const d=Math.hypot(S.p.x-p[0],S.p.y-p[1],S.p.z-p[2]);S.shake=Math.max(S.shake,clamp(1.2-d/40,0,1))}
 for(const u of S.units){if(u.dead||u.state==='ship')continue;const c=[u.x,u.y+1,u.z],d=V3.len(V3.sub(c,p));if(d>R)continue;const dir=V3.norm(V3.sub(c,p)),blk=cast(p,dir,d,null,true);
  if(blk.t<d-.5&&!(blk.what&&blk.what.piece))continue;let dmg=r.dmg*(1-.75*d/R);if(u===r.owner)dmg*=.5;hurt(u,Math.round(dmg),r.owner,false,'rocket');u.vy+=4*(1-d/R);u.air=true}
 for(const b of S.pieces.slice())if(Math.hypot((b.x0+b.x1)/2-p[0],(b.y0+b.y1)/2-p[1],(b.z0+b.z1)/2-p[2])<R+1.5)pieceHit(b,500,r.owner);
 for(const t of trees)if(!t.dead&&Math.hypot(t.x-p[0],t.z-p[2])<R*.7){treeHit(t,null);treeHit(t,null)}
 for(const v of S.vehicles)if(!v.dead){const d=Math.hypot(v.x-p[0],v.y+.6-p[1],v.z-p[2]);if(d<R+2)vehHit(v,r.dmg*1.5*(1-.7*d/(R+2)),r.owner)}}
function impact(p,what,d){if(what==='terrain'){burst(p[0],p[1],p[2],'dust',4)}else if(what.slots){burst(p[0],p[1],p[2],'hit',6)}else if(what.piece||what.tree){burst(p[0],p[1],p[2],'chips',5)}else burst(p[0],p[1],p[2],'spark',5)}
function hurt(u,d,by,head,wn,at){if(u.dead||d<=0)return;if(by&&by.bot&&!u.bot)d=Math.max(1,Math.round(d*botLevel().damage));else if(by&&by.bot&&by!==u&&!S.arena&&!S.beacon)d=Math.max(1,Math.round(d*BOTFAR.dmg));let shd=0;if(u.sh>0){shd=Math.min(u.sh,d);u.sh-=shd;d-=shd}u.hp-=d;u.lastHit=S.t;u.lastBy=by;if(u.chan&&u.chan.k!=='crate')u.chan=null;else if(u.chan)u.chan=null;
 if(by&&by!==u)by.dmg+=shd+d;
 if(by===S.p&&u!==S.p){S.hitT=S.t;S.hitKill=u.hp<=0;const p=at||[u.x,u.y+1.4,u.z];S.dmgN.push({p:[p[0],p[1]+.3,p[2]],v:Math.round(shd+d),c:head?'#ffd23f':shd>0&&d===0?'#5ab4ff':'#fff',t:0,dx:rnd(-30,30)});AU.hit(head)}
 if(u===S.p){S.hurtT=S.t;if(by)S.hurtFrom=[by.x,by.z]}
 if(u.hp<=0)kill(u,by,wn)}
function kill(u,by,wn){if(u.veh)exitVeh(u,true);u.dead=true;u.deathT=S.t;u.hp=0;u.chan=null;u.place=S.units.filter(x=>!x.dead).length+1;if(by&&by!==u)by.kills++;
 const was=u===S.p?'were':'was',how=wn==='storm'?`${was} caught by the storm`:wn==='fall'?'fell too far':`${was} eliminated by ${by?by.name:'?'}${wn?' · '+gunName(wn):''}`;S.feed.unshift({s:`${u.name} ${how}`,t:S.t,me:u===S.p||by===S.p});
 for(let i=1;i<u.slots.length;i++)dropGun(u.slots[i],u);for(let i=0;i<u.med;i++)spawnLoot(u.x,u.y,u.z,{k:'med'},true);for(let i=0;i<u.cell;i++)spawnLoot(u.x,u.y,u.z,{k:'cell'},true);if(u.mats>0)spawnLoot(u.x,u.y,u.z,{k:'wood',amt:Math.min(u.mats,200)},true);
 burst(u.x,u.y+1,u.z,'elim',40);AU.noise([u.x,u.y,u.z],{f:1800,type:'bandpass',dur:.6,vol:.5});
 if(by===S.p&&u!==S.p){const rev=u===S.nemesis||u===S.killer;showBig(rev?`REVENGE · ${u.name}`:`ELIMINATED ${u.name}`);AU.elim();if(rev){S.nemesis=null;AU.tone(null,{f0:392,f1:784,dur:.35,vol:.25,type:'square',delay:.15})}}
 if(u===S.p){S.killer=by&&by!==u?by:null;S.specT=S.t;S.p.ads=false;setTimeout(()=>end(false),3500)}}
function pieceHit(b,d,by){b=b.part||b;if(b.dead)return;b.hp-=d;b.flash=S.t;if(b.hp<=0){sDel(b);S.pieces.splice(S.pieces.indexOf(b),1);const c=[(b.x0+b.x1)/2,(b.y0+b.y1)/2,(b.z0+b.z1)/2];burst(c[0],c[1],c[2],'chips',24);AU.noise(c,{f:500,dur:.35,vol:.7})}}
function treeHit(t,u){t.hp-=30;burst(t.x,t.y+1.2,t.z,'chips',8);burst(t.x,t.y+4,t.z,'leaves',6);t.shake=S.t;if(u)u.mats=Math.min(999,u.mats+12);
 if(t.hp<=0){sDel(t.solid);t.item.alive=false;t.item.c.dirty=true;t.dead=true;burst(t.x,t.y+3,t.z,'leaves',40);AU.noise([t.x,t.y,t.z],{f:300,dur:.8,vol:.8})}}
function swing(u){if(u.cd>0)return;u.cd=.5;u.anim.swing=1;const e=eyeOf(u),d=[Math.sin(u.yaw)*Math.cos(u.pitch),Math.sin(u.pitch),Math.cos(u.yaw)*Math.cos(u.pitch)],r=cast(e,d,2.8,u);
 if(r.what&&r.t<2.8){const p=V3.add(e,V3.mul(d,r.t));if(r.what.slots)hurt(r.what,20,u,false,'pickaxe',p);else if(r.what.piece)pieceHit(r.what,50,u);else if(r.what.veh)vehHit(r.what.veh,12,u);else if(r.what.tree)treeHit(r.what.tree,u);else burst(p[0],p[1],p[2],r.what==='terrain'?'dust':'spark',5);
  AU.swing([u.x,u.y+1,u.z]);AU.impact(p,r.what.tree||r.what.piece?'wood':r.what.veh?'metal':r.what.slots?'wood':'stone')}else AU.swing([u.x,u.y+1,u.z])}
// ---------- building on a 4 m grid, 3 m levels
// pieces: 1 wall, 2 floor, 3 ramp, 4 roof, 5 cover (a low wall). u.buildRot turns the piece in quarter turns (R in build mode).
function buildTarget(u,kind){const fx=Math.sin(u.yaw),fz=Math.cos(u.yaw),gb=u.gb==null?u.y:u.gb,rel=u.y-gb;let lvl=gb+Math.floor((rel+(kind===3?1.6:.6))/3)*3;if(u.pitch>.55&&kind!==3&&kind!==4)lvl+=3;if(kind===4)lvl+=3;
 const ax=((Math.abs(fx)>Math.abs(fz)?(fx>0?1:3):(fz>0?0:2))+(u.buildRot||0))%4,cell=v=>Math.floor(v/4)*4+2,d=kind===1||kind===5?0:kind===4&&u.pitch>.3?0:3;return pieceBox(kind,[cell(u.x+fx*d),cell(u.z+fz*d),ax,lvl])}
// the box of a piece in one grid cell: [centre x, centre z, side it faces, floor height]
function pieceBox(kind,at){const[cx,cz,ax,lvl]=at,cell=at;
 if(kind===1||kind===5){const e=[[0,2],[2,0],[0,-2],[-2,0]][ax],h=kind===5?1.3:3;const x=cx+e[0],z=cz+e[1];return ax%2?{cell,x0:x-.12,x1:x+.12,z0:cz-2,z1:cz+2,y0:lvl,y1:lvl+h,t:0}:{cell,x0:cx-2,x1:cx+2,z0:z-.12,z1:z+.12,y0:lvl,y1:lvl+h,t:0}}
 if(kind===4)return{cell,x0:cx-2,x1:cx+2,z0:cz-2,z1:cz+2,y0:lvl,y1:lvl+1.5,t:2,ax:ax%2,k:.75,dir:ax};   // gable roof: the ridge runs across the way you face
 if(kind===2)return{cell,x0:cx-2,x1:cx+2,z0:cz-2,z1:cz+2,y0:lvl-.2,y1:lvl,t:0};return{cell,x0:cx-2,x1:cx+2,z0:cz-2,z1:cz+2,y0:lvl,y1:lvl+3,t:1,dir:ax}}
// is there already such a piece in that place?
const pieceAt=(kind,b)=>S.pieces.some(p=>p.kind===kind&&Math.abs(p.x0-b.x0)<.1&&Math.abs(p.z0-b.z0)<.1&&Math.abs(p.y0-b.y0)<.1);
function place(u,kind,at){if(!(kind>=1&&kind<=5))return false;if(u.mats<BUILD.cost){if(u===S.p)toast('Not enough wood · hit trees with the pickaxe');return false}if(BUILD.maxOwn&&S.pieces.filter(q=>q.owner===u&&!q.dead).length>=BUILD.maxOwn){if(u===S.p)toast('You have built the most pieces allowed · take some down with T');return false}const b=at?pieceBox(kind,at):buildTarget(u,kind);
 if(pieceAt(kind,b))return false;
 // people standing in the way are simply pushed to one side of a new wall (pushOut)
 u.mats-=BUILD.cost;Object.assign(b,{piece:true,kind,max:kind===1?200:kind===5?160:150,born:S.t,owner:u});b.hp=b.max*.35;sAdd(b);S.pieces.push(b);
 AU.impact([(b.x0+b.x1)/2,b.y0+1,(b.z0+b.z1)/2],'wood');return true}
// the piece of your own you are looking at, close enough to take down (T)
function aimedPiece(u){const r=cast(S.camEye||eyeOf(u),camFwd(u),BUILD.reach+(S.camBack||0),u);return r.what&&r.what.piece&&!r.what.dead?r.what:null}
function demolish(u,b){if(!b||b.dead||b.owner!==u)return false;pieceHit(b,b.hp+1,u);u.mats=Math.min(999,u.mats+BUILD.refund);return true}
// ---------- interaction
function nearestLoot(u,r){let best=null,bd=r;for(const l of S.loot){if(!l.settled&&S.t-l.born<.4)continue;const d=Math.hypot(l.x-u.x,l.z-u.z)+Math.abs(l.y-u.y)*.5;if(d<bd){bd=d;best=l}}return best}
function nearestCrate(u,r){let best=null,bd=r;for(const c of S.crates){if(c.open)continue;const d=Math.hypot(c.x-u.x,c.z-u.z)+Math.abs(c.y-u.y);if(d<bd){bd=d;best=c}}return best}
function openCrate(c,u){c.open=true;spawnLoot(c.x,c.y+.6,c.z,rollGun(2),true);spawnLoot(c.x,c.y+.6,c.z,Math.random()<.5?{k:'med'}:{k:'cell'},true);spawnLoot(c.x,c.y+.6,c.z,{k:'wood',amt:30},true);
 burst(c.x,c.y+.6,c.z,'elim',20);AU.tone([c.x,c.y,c.z],{f0:520,f1:1040,dur:.25,vol:.4,type:'triangle'})}
function take(u,l){if(!give(u,l.it)){if(u===S.p&&l.it.k==='food'&&typeof toast==='function')toast('Already at full health');return false}S.loot.splice(S.loot.indexOf(l),1);if(u===S.p){toast('Picked up '+itemName(l.it));AU.tone(null,{f0:700,f1:1100,dur:.08,vol:.25,type:'triangle'})}return true}
function startHeal(u){if(u.chan)return;if(u.hp<100&&u.med>0)u.chan={k:'med',t:0,dur:3.5};else if(u.sh<100&&u.cell>0)u.chan={k:'cell',t:0,dur:2.4};else if(u===S.p)toast(u.med+u.cell?'Already full':'No healing items')}
function tickChan(u,dt){const c=u.chan;if(!c)return;c.t+=dt;if(c.k==='crate'&&(c.c.open||Math.hypot(c.c.x-u.x,c.c.z-u.z)>2.8)){u.chan=null;return}
 if(c.t>=c.dur){u.chan=null;if(c.k==='med'){u.med--;u.hp=Math.min(100,u.hp+50)}else if(c.k==='cell'){u.cell--;u.sh=Math.min(100,u.sh+50)}else if(c.k==='crate')openCrate(c.c,u)}} // food healed when it was picked up; its pose just ends
// ---------- per-frame update
function step(dt){const s=S,p=s.p,R=s.ring;s.t+=dt;
 // drop ship
 const sh=s.ship;if(sh){sh.x+=sh.dx*sh.sp*dt;sh.z+=sh.dz*sh.sp*dt;sh.d+=sh.sp*dt;if(sh.d>1700){for(const u of s.units)if(u.state==='ship')jumpShip(u);s.ship=null}
  else for(const u of s.units)if(u.state==='ship'){u.x=sh.x;u.z=sh.z;u.y=sh.y;if(u.bot&&s.t>=u.jumpAt)jumpShip(u)}
  if(sh.d>1500&&p.state==='ship')showMsg('The drop ship is leaving the island! SPACE to jump')}
 // storm
 if(STORM_ON&&!R.shrink&&s.t>=R.next&&R.i<STORM.length){R.shrink=true;R.ts=s.t;R.from={x:R.x,z:R.z,r:R.r};showBig('THE STORM IS CLOSING IN');AU.tone(null,{f0:220,f1:110,dur:1.2,vol:.4,type:'sawtooth'})}
 if(R.shrink){const st=STORM[R.i],e=Math.min(1,(s.t-R.ts)/st.shrink);R.x=lerp(R.from.x,R.tx,e);R.z=lerp(R.from.z,R.tz,e);R.r=lerp(R.from.r,R.tr,e);if(e>=1){R.shrink=false;R.i++;if(R.i<STORM.length){R.next=s.t+STORM[R.i].wait;pickNextCircle()}}}
 const sdmg=STORM[Math.min(R.i,STORM.length-1)].dmg;
 for(const u of s.units){if(u.dead||u.state==='ship')continue;u.cd-=dt;u.anim.swing=Math.max(0,u.anim.swing-dt*2.2);u.anim.kick=Math.max(0,u.anim.kick-dt*9);
  if(u.rl>0){u.rl-=dt;if(u.rl<=0){const w=u.slots[u.cur];if(w&&GUN[w.n])w.ammo=GUN[w.n].mag}}
  if(STORM_ON&&Math.hypot(u.x-R.x,u.z-R.z)>R.r){u.stormAcc=(u.stormAcc||0)+sdmg*dt;if(u.stormAcc>=1){const d=Math.floor(u.stormAcc);u.stormAcc-=d;hurt(u,d,null,false,'storm')}}
  tickChan(u,dt);tickBurst(u,dt);const sp=Math.hypot(u.mvx||u.vx,u.mvz||u.vz);if(u.state==='ground')u.anim.ph+=sp*dt*1.5}
 if(!p.dead)playerUpdate(dt);
 // bots far from every person think and move in fewer, longer steps: nobody can tell, and a full island stays quick
 const H=s.units.filter(u=>!u.bot&&!u.dead);s.left=s.units.reduce((n,u)=>n+(u.dead?0:1),0);
 for(const b of s.units)if(b.bot&&!b.dead){if(b.veh||b.tgt&&!b.tgt.bot||b.dummy||H.some(h=>Math.abs(h.x-b.x)<BOTFAR.near&&Math.abs(h.z-b.z)<BOTFAR.near)){b.lag=0;botUpdate(b,dt);continue}b.lag=(b.lag||Math.random()*BOTFAR.step*.5)+dt;if(b.lag>=BOTFAR.step){const d=Math.min(b.lag,.1);b.lag=1e-4;botUpdate(b,d)}}
 stepVehicles(dt);stepRockets(dt);s.shake=Math.max(0,s.shake-dt*2.2);if(s.boom){s.boom.t-=dt;if(s.boom.t<=0)s.boom=null}
 // loot physics
 for(const l of s.loot){if(l.settled)continue;l.vy-=20*dt;l.x+=l.vx*dt;l.z+=l.vz*dt;l.y+=l.vy*dt;l.vx*=1-dt*1.5;l.vz*=1-dt*1.5;const g=heightAt(l.x,l.z,l.y+.3);if(l.y<=g){l.y=g;if(l.vy<-2)l.vy*=-.3;else{l.vy=0;l.settled=true}}}
 // effects
 for(const b of s.pieces)if(s.t-b.born<1)b.hp=Math.min(b.max,b.hp+b.max*.65*dt);
 for(const t of s.tracers)t.t-=dt;s.tracers=s.tracers.filter(t=>t.t>0);if(s.flash){s.flash.t-=dt;if(s.flash.t<=0)s.flash=null}
 for(const q of s.parts){q.life-=dt;q.v[1]-=q.g*dt;q.p[0]+=q.v[0]*dt;q.p[1]+=q.v[1]*dt;q.p[2]+=q.v[2]*dt;const dr=1-dt*q.drag;q.v[0]*=dr;q.v[2]*=dr;if(q.g&&q.p[1]<ground(q.p[0],q.p[2])){q.p[1]=ground(q.p[0],q.p[2]);q.v[1]*=-.3;q.v[0]*=.5;q.v[2]*=.5}}
 s.parts=s.parts.filter(q=>q.life>0);for(const d of s.dmgN)d.t+=dt;s.dmgN=s.dmgN.filter(d=>d.t<1);
 if(Math.random()<dt*6)for(const c of SMOKE)if(Math.abs(c[0]-p.x)<160&&Math.abs(c[2]-p.z)<160)burst(c[0],c[1],c[2],'smoke',1);
 if(!s.over&&!p.dead&&s.units.every(u=>u===p||u.dead))end(true)}
function playerUpdate(dt){const s=S,p=s.p;
 const arrow=(keys.arrowright?1:0)-(keys.arrowleft?1:0),arrowU=(keys.arrowup?1:0)-(keys.arrowdown?1:0),sens=(p.ads?.55:1)*(curGun(p)&&GUN[curGun(p).n].scope&&p.ads?GUN[curGun(p).n].scope*1.6:1)*Q.sens;
 p.yaw-=(SET.invertX?-1:1)*look.dx*.0022*sens+arrow*dt*2.2;p.pitch=clamp(p.pitch-(SET.invertY?-1:1)*look.dy*.0022*sens+arrowU*dt*1.4,-1.45,1.45);if(Math.abs(look.dx)+Math.abs(look.dy)>2)s.lookT=s.t;look.dx=look.dy=0;s.bloom=Math.max(0,(s.bloom||0)-dt*2.5);
 const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw),rx=-Math.cos(p.yaw),rz=Math.sin(p.yaw),mf=(keys.w?1:0)-(keys.s?1:0),mr=(keys.d?1:0)-(keys.a?1:0),l=Math.hypot(mf,mr)||1,mx=(fx*mf+rx*mr)/l,mz=(fz*mf+rz*mr)/l;
 if(p.state==='ship'){if(keys[' ']){keys[' ']=false;jumpShip(p)}return}
 if(p.state==='fall'||p.state==='glide'){const want=keys[' '];if(want)keys[' ']=false;airMove(p,dt,mx*(mf||mr?1:0),mz*(mf||mr?1:0),keys.w&&p.state==='fall',want);AU.setWind(p.state==='fall'?(p.dive?1:.7):.35);return}
 AU.setWind(0);
 if(p.veh){const v=p.veh;if(s.t-s.lookT>1.4&&Math.hypot(v.vx,v.vz)>3){let dy=v.yaw-p.yaw;while(dy>Math.PI)dy-=Math.PI*2;while(dy<-Math.PI)dy+=Math.PI*2;p.yaw+=dy*Math.min(1,dt*1.8)}
  p.pitch=clamp(p.pitch,-1.1,.8);p.ads=false;if(keys.e){keys.e=false;exitVeh(p);return}s.near=null;s.nearK=null;
  const cd=camFwd(p),eye=S.camEye||eyeOf(p),org=V3.add(eye,V3.mul(cd,v.T.cd+2.5)),hit=cast(org,cd,450,p);s.aim=V3.add(org,V3.mul(cd,Math.min(hit.t,450)));s.aimHit=hit;
  const w=p.slots[p.cur];if(mouse.l&&w&&w.n!=='pickaxe'&&GUN[w.n]){const g=GUN[w.n];if(g.auto||!mouse._f){if(fire(p,s.aim))mouse._f=1;else if(!g.auto)mouse._f=1}}else if(!mouse.l)mouse._f=0;
  if(keys.h){keys.h=false;startHeal(p)}if(keys.r){keys.r=false;startReload(p)}return}
 p.ads=mouse.r&&!s.build&&!!curGun(p);if(SET.toggleSprint){if(keys.shift&&!s.shiftWas)s.sprintOn=!s.sprintOn;s.shiftWas=keys.shift}const sp=walkSpeed(p,mf,SET.toggleSprint?s.sprintOn:keys.shift);
 groundMove(p,(mf||mr)?mx:0,(mf||mr)?mz:0,sp,dt);
 if(keys[' ']&&!p.air){keys[' ']=false;p.vy=p.swim?4:7.4;p.air=true;p.crouch=false;AU.noise([p.x,p.y,p.z],{f:600,dur:.08,vol:.2})}
 if(!p.air&&(mf||mr)){s.stepT=(s.stepT||0)-dt*sp/6;if(s.stepT<=0){s.stepT=.36;ownStep(p,sp)}}
 // aim point from the camera centre
 const cd=camFwd(p),eye=S.camEye||eyeOf(p),hit=cast(eye,cd,450,p);s.aim=V3.add(eye,V3.mul(cd,Math.min(hit.t,450)));s.aimHit=hit;
 const w=p.slots[p.cur];
 // hold the button to keep building: a new piece every BUILD.repeat seconds wherever you aim (a spot already built is skipped)
 if(s.build){s.buildCd=(s.buildCd||0)-dt;if(mouse.l&&s.buildCd<=0){s.buildCd=BUILD.repeat;if(typeof buildPick==='function')buildPick(p,s.build);else place(p,s.build)}}
 else if(mouse.l){if(!w||w.n==='pickaxe')swing(p);else{const g=GUN[w.n];if(g.auto||!mouse._f){if(fire(p,s.aim))mouse._f=1;else if(!g.auto)mouse._f=1}}}else mouse._f=0;
 // interact
 const nl=nearestLoot(p,2.4),c=nearestCrate(p,2.3),nv=nearestVeh(p),dr=nl||c||nv?null:nearestDoor(p);s.near=nl||c||nv||dr;s.nearK=nl?'loot':c?'crate':nv?'veh':dr?'door':null;
 if(keys.e){if(nl){keys.e=false;take(p,nl)}else if(c&&!p.chan)p.chan={k:'crate',t:0,dur:.9,c};else if(nv){keys.e=false;enterVeh(p,nv)}else if(dr){keys.e=false;setDoor(dr,!dr.open)}}else if(p.chan&&p.chan.k==='crate'&&!p.chan.held)p.chan=null;
 if(keys.h){keys.h=false;startHeal(p)}if(keys.r){keys.r=false;startReload(p)}
 // the ocean is safe to swim but shallow storm-free; the island edge pushes you back
}
// used by the offline game, the server and the client's movement prediction, so all three agree
function walkSpeed(p,mf,sprint){let sp=sprint&&mf>0&&!p.ads?8.2:6;if(p.crouch)sp=3.2;if(p.ads)sp=Math.min(sp,3.6);if(p.chan&&p.chan.k!=='food')sp=Math.min(sp,2);if(p.swim)sp=3.4;if(curGun(p)&&GUN[curGun(p).n].spin)sp*=.72;return sp}
const curGun=u=>{const w=u.slots[u.cur];return w&&GUN[w.n]?w:null};
function camFwd(p){return[Math.sin(p.yaw)*Math.cos(p.pitch),Math.sin(p.pitch),Math.cos(p.yaw)*Math.cos(p.pitch)]}
const botLevel=()=>BOT_LEVELS[typeof SET!=='undefined'&&SET.botLevel]||BOT_LEVELS[DEFAULTS.botLevel];
// ---------- practice bots: aim with human-like error and reaction time, hunt the last place they saw you, build cover, heal behind walls
const BOTFAR={near:170,step:.066, // bots further than this from every person (m) take steps this long (s)
 calm:100,fight:28,dmg:.6,late:50,giveUp:9};       // on the big island bots start fights with each other within 28 m, until 100 s into the match only within 6 m, and hurt each other less, so it lasts; with fewer than late people left they go looking for each other, so it ends; giveUp: seconds before a bot stops trying to reach something
const BOTREAL={turn:7,steer:7,burst:[3,6],pause:[.25,.5],rateK:.55,jumpHit:.25}; // how fast bots turn and change direction; automatic fire in bursts, each pause at least long enough to keep the old average fire rate (so the difficulty setting still applies); jumping only to dodge when hit
const IDEAL={pump:6,tac:7,smg:13,pistol:18,revolver:22,ar:30,burst:32,lmg:26,dmr:60,sniper:85,rocket:30,mpistol:14,lever:45,double:6,br:38,minigun:30,glaunch:28,pickaxe:1.5};
function botUpdate(b,dt){const s=S,R=s.ring;if(b.state==='ship')return;
 if(b.state==='fall'||b.state==='glide'){const dx=b.land[0]-b.x,dz=b.land[1]-b.z,d=Math.hypot(dx,dz)||1;b.yaw=Math.atan2(dx,dz);const ag=b.y-ground(b.x,b.z),k=d>8?1:d/8;airMove(b,dt,dx/d*k,dz/d*k,d>ag*.6&&b.state==='fall',ag<90&&d<40);return}
 if(b.veh){if(b.seat)botRideTick(b,dt);else botDriveTick(b,dt);return}
 b.ai-=dt;b.buildCd-=dt;b.healCd-=dt;b.jumpT-=dt;
 if(b.ai<=0){b.ai=rnd(.16,.36);botThink(b)}
 let mx=0,mz=0,sp=6;const go=(x,z,spd)=>{const dx=x-b.x,dz=z-b.z,d=Math.hypot(dx,dz);if(d>.6){mx=dx/d;mz=dz/d;sp=spd}return d};
 const T=b.tgt&&!b.tgt.dead?b.tgt:null;b.ads=false;b.crouch=false;
 if(b.mode==='zone')go(R.tx,R.tz,8);
 else if(b.mode==='flee'&&T){const a=Math.atan2(b.x-T.x,b.z-T.z)+b.strafe*.6;mx=Math.sin(a);mz=Math.cos(a);sp=8}
 else if(b.mode==='heal'){if(!b.chan)startHeal(b)}
 else if(b.mode==='loot'&&b.dest){if(!S.loot.includes(b.dest)){b.dest=null;b.ai=0}else if(go(b.dest.x,b.dest.z,6.2)<1.3){botTake(b,b.dest);b.dest=null;b.ai=0}}
 else if(b.mode==='crate'&&b.crate){if(b.crate.open){b.crate=null;b.ai=0}else if(go(b.crate.x,b.crate.z,6.2)<1.6&&!b.chan)b.chan={k:'crate',t:0,dur:.9,c:b.crate}}
 else if(b.mode==='hunt'&&b.lastSeen){if(go(b.lastSeen.x,b.lastSeen.z,6.5)<3)b.lastSeen=null}
 else if(b.mode==='veh'&&b.vtgt){const v=b.vtgt;if(v.dead||b.vehCd>S.t||(b.vpass?(!v.driver||seatFree(v,1)<0||Math.hypot(v.vx,v.vz)>7):!!v.driver)){b.vtgt=null;b.mode='loot';b.ai=0}else{if(b.vpass)v.hold=Math.max(v.hold||0,Math.min(S.t+1.5,(v.holdStart||S.t)+12));if(go(v.x,v.z,b.vpass?8:7.5)<2.8){enterVeh(b,v,b.vpass?seatFree(v,1):0);b.vtgt=null}}}
 else if(b.mode==='go'&&b.dest)go(b.dest[0],b.dest[1],6);
 if(b.mode==='fight'&&T){const dx=T.x-b.x,dz=T.z-b.z,d=Math.hypot(dx,dz)||1;b.seen+=dt;const w=curGun(b),n=w?w.n:'pickaxe',g=GUN[n];
  const want=Math.atan2(dx,dz);let dy=want-b.yaw;while(dy>Math.PI)dy-=Math.PI*2;while(dy<-Math.PI)dy+=Math.PI*2;b.yaw+=dy*Math.min(1,dt*(5+b.skill*7));
  const ideal=IDEAL[n]||25,fwd=d>ideal*1.3?1:d<ideal*.6?-1:0;b.stT=(b.stT||0)-dt;if(b.stT<=0){b.stT=rnd(.3,1.25)*(1.3-b.skill*.4);const dir=Math.sign(b.strafe)||1;b.strafe=Math.random()<.2?0:Math.random()<.72?-dir:dir}
  const sx=Math.cos(want)*b.strafe,sz=-Math.sin(want)*b.strafe;mx=dx/d*fwd+sx*.85;mz=dz/d*fwd+sz*.85;
  // in Beacon Control the ring matters more than range: close on it while shooting
  const B=s.beacon;if(B){const bx=B.x-b.x,bz=B.z-b.z,bd=Math.hypot(bx,bz);if(bd>B.r*.6){mx=bx/bd+sx*.45;mz=bz/bd+sz*.45}}
  const ml=Math.hypot(mx,mz)||1;mx/=ml;mz/=ml;sp=n==='pickaxe'?7.5:5.8;if(g&&b.vis&&d>14&&!g.pel&&b.seen>b.react&&Math.sin(s.t*2.1+(b.id||0))>-.2)sp*=.45;
  // after building cover, bob down behind it and up again to shoot
  if(s.t-(b.coverT||-9)<5&&Math.sin(s.t*2.4+(b.id||0)*1.7)>.35)b.crouch=true;
  const vis=b.vis,L=T.bot?BOT_LEVELS.hard:botLevel();b.pitch=Math.atan2(T.y+1.2-(b.y+1.5),d);
  if(g&&vis&&b.seen>b.react*L.react){b.ads=d>22&&!g.pel;if(b.ads){sp=3.6;if(d>45&&b.skill>.6){b.crouch=true;sp=2.5}}
   const vb=T.bot?1.9:1,lead=g.rocket?d/g.speed:d/650,err=(.042*(1.18-b.skill)*vb+Math.hypot(T.vx||0,T.vz||0)*.0035)*d*(b.ads?.55:1)*L.aim*(1+1.3*Math.exp(-Math.max(0,b.seen-b.react*L.react)*1.2))+(T.bot&&g.pel?.6:0),head=g.rocket?.1:Math.random()<b.skill*.3?1.65:1.15;
   const ap=[T.x+(T.vx||0)*lead+rnd(-err,err),T.y+head+rnd(-err,err)*.6,T.z+(T.vz||0)*lead+rnd(-err,err)];
   const rate=(g.scope?1.3+b.skill:g.rocket?.8:3.5+b.skill*6)*(T.bot?.5:L.fire);const onT=Math.abs(dy)<.22&&d<g.range*.9;if(g.auto&&!g.scope&&!g.rocket&&!g.pel){b.bp=(b.bp||0)-dt;if(onT&&b.bp<=0){if(fire(b,ap)){if(b.bq==null){b.bn=Math.max(2,Math.round(rnd(...BOTREAL.burst)*(d>35?.6:1)));b.bq=b.bn}b.bq--;if(b.bq<=0){b.bq=null;b.bp=Math.max(rnd(...BOTREAL.pause),(b.bn/rate-b.bn*g.rate)*BOTREAL.rateK)*rnd(.85,1.15)}}}}else if(onT&&Math.random()<dt*rate)fire(b,ap);if(w.ammo<=0)startReload(b)}
  else if(!g&&d<2.2&&Math.abs(dy)<.5)swing(b);
  if(b.jumpT<=0&&!b.air&&s.t-b.lastHit<.4){b.jumpT=rnd(2.5,6);if(Math.random()<BOTREAL.jumpHit*b.skill){b.vy=7.4;b.air=true}}
  // take cover when shot, or ramp up toward an enemy above
  if(s.t-b.lastHit<.6&&b.mats>=10&&b.buildCd<=0&&Math.random()<(.5+b.skill*.35)*(b.lastBy&&!b.lastBy.bot?botLevel().build:1)&&b.lastBy){const by=b.lastBy,py=b.pitch;b.yaw=Math.atan2(by.x-b.x,by.z-b.z);b.pitch=0;if(place(b,1))b.coverT=s.t;if(Math.random()<.4)place(b,3);b.pitch=py;b.buildCd=rnd(2.2,4.5)}
  else if(vis&&T.y-b.y>3.5&&d<20&&b.mats>=20&&b.buildCd<=0&&Math.random()<b.skill*.6){const py=b.pitch;b.pitch=0;place(b,3);b.pitch=py;b.buildCd=rnd(1.5,3)}}
 else{b.pitch*=Math.exp(-dt*4);if(mx||mz){let dy2=Math.atan2(mx,mz)-b.yaw;while(dy2>Math.PI)dy2-=Math.PI*2;while(dy2<-Math.PI)dy2+=Math.PI*2;b.yaw+=dy2*Math.min(1,dt*BOTREAL.turn)}}
 if(b.chan)sp=Math.min(sp,1.5);
 {const k=Math.min(1,dt*BOTREAL.steer);b.mvx=(b.mvx??mx)+(mx-(b.mvx??mx))*k;b.mvz=(b.mvz??mz)+(mz-(b.mvz??mz))*k;const ml=Math.hypot(b.mvx,b.mvz);if(mx||mz){if(ml>.05){mx=b.mvx/Math.max(ml,1);mz=b.mvz/Math.max(ml,1);sp*=Math.min(1,.35+ml*.65)}}}
 const ox=b.x,oz=b.z;groundMove(b,mx,mz,sp,dt);
 if((mx||mz)&&Math.hypot(b.x-ox,b.z-oz)<sp*dt*.25){b.stuck+=dt;if(b.stuck>.35&&!b.air){b.vy=7.4;b.air=true}if(b.stuck>.9){const a=Math.atan2(mx,mz)+(Math.random()<.5?1.7:-1.7);b.detour={a,t:.8};b.stuck=0}}else b.stuck=Math.max(0,b.stuck-dt);
 if(b.detour){b.detour.t-=dt;groundMove(b,Math.sin(b.detour.a),Math.cos(b.detour.a),5,dt*.6);if(b.detour.t<=0)b.detour=null}
 const w=curGun(b);if(b.mode!=='fight'&&w&&w.ammo<GUN[w.n].mag*.5)startReload(b)}
function botPref(d,tgtBuilt){if(tgtBuilt&&d>10&&d<90)return['rocket','glaunch','lmg','ar','br','burst','tac','pump','smg','dmr'];return d<9?['double','pump','tac','mpistol','smg','revolver','pistol','lmg','ar','burst']:d<22?['tac','smg','minigun','mpistol','pump','lmg','br','burst','ar','revolver','pistol']:d<55?['ar','br','burst','lmg','minigun','lever','dmr','smg','glaunch','revolver','pistol','rocket']:['sniper','dmr','lever','br','burst','ar','lmg','revolver','pistol']}
// something a bot has been trying to reach for too long (behind a wall, on another floor) is left alone from then on
function botGiveUp(b){const g=b.mode==='loot'?b.dest:b.mode==='crate'?b.crate:b.mode==='veh'?b.vtgt:null;if(g!==b.goal){b.goal=g;b.goalT=S.t;return}if(!g||S.t-b.goalT<BOTFAR.giveUp)return;
 b.goal=null;if(b.mode==='veh'){b.vtgt=null;b.vehCd=S.t+40}else{(b.skip=b.skip||new WeakSet()).add(g);b.dest=null;b.crate=null}b.mode='go';if(!b.air){b.detour={a:rnd(0,6.28),t:1.2}}}
// a bot that has hardly moved for a while although it wants to go somewhere: it opens the door, takes down its own walls, breaks other people's, and tries another way
function botFree(b){if(S.t-(b.frT??-9)<3)return;const x=b.frX,z=b.frZ,first=b.frT==null||S.t-b.frT>12;b.frT=S.t;b.frX=b.x;b.frZ=b.z;if(first||b.chan||b.air||b.mode==='heal'||b.mode==='fight'&&b.vis||Math.hypot(b.x-x,b.z-z)>1.6)return;
 const d=typeof nearestDoor==='function'?nearestDoor(b):null;if(d&&!d.open)setDoor(d,true);
 for(const q of S.pieces.slice())if(q.x0<b.x+1.3&&q.x1>b.x-1.3&&q.z0<b.z+1.3&&q.z1>b.z-1.3&&q.y1>b.y+.7&&q.y0<b.y+1.7)pieceHit(q,q.owner===b?1e4:120,b);
 b.detour={a:rnd(0,6.28),t:rnd(1,2.5)};b.dest=null;b.crate=null;b.lastSeen=null;b.mode='go'}
function botThink(b){botGiveUp(b);if(b.state==='ground'&&!b.veh)botFree(b);const s=S,R=s.ring;if(!b.veh&&!b.tgt&&s.t>(b.vehCd||0)&&b.hp+b.sh>50&&s.t-b.lastHit>3){const rv=botRidePick(b);if(rv){const d=rv.driver;d.squad=d.squad||(s.sq=(s.sq||0)+1);b.squad=d.squad;b.vtgt=rv;b.vpass=true;b.mode='veh';return}}
 let best=null,bd=1e9;for(const o of s.units){if(o===b||o.dead||o.state==='ship'||(b.squad&&o.squad===b.squad)||ally(b,o))continue;const d=Math.hypot(o.x-b.x,o.z-b.z),lim=o.bot&&o!==b.lastBy?S.arena||S.beacon?50:s.t<BOTFAR.calm?6:s.left<BOTFAR.late?70:BOTFAR.fight:160;if(d<bd&&d<lim){bd=d;best=o}}
 const lr=curGun(b)&&GUN[curGun(b).n].scope;b.vis=false;if(best){const facing=Math.cos(Math.atan2(best.x-b.x,best.z-b.z)-b.yaw)>-.3||bd<14||s.t-b.lastHit<2;if(facing&&(bd<125||lr))b.vis=canSee(b,best)}
 if(b.vis){if(b.tgt!==best)b.seen=0;b.tgt=best;b.lastSeen={x:best.x,z:best.z,t:s.t}}else if(b.tgt&&(b.tgt.dead||bd>170))b.tgt=null;
 if(b.lastBy&&!b.lastBy.dead&&s.t-b.lastHit<1.5&&!b.vis){b.tgt=b.lastBy;b.vis=canSee(b,b.lastBy);if(b.vis){b.seen=Math.max(b.seen,b.react*.6);b.lastSeen={x:b.lastBy.x,z:b.lastBy.z,t:s.t}}}
 const rd=Math.hypot(b.x-R.x,b.z-R.z),outside=rd>R.r-8||(R.next-s.t<20||R.shrink)&&Math.hypot(b.x-R.tx,b.z-R.tz)>R.tr*.85,hp=b.hp+b.sh;
 if(b.tgt){const T=b.tgt,d=Math.hypot(T.x-b.x,T.z-b.z),built=s.pieces.some(p=>Math.abs((p.x0+p.x1)/2-T.x)<4&&Math.abs((p.z0+p.z1)/2-T.z)<4);
  for(const n of botPref(d,built)){const i=b.slots.findIndex((x,j)=>j>0&&x&&x.n===n&&(x.ammo>0||b.rl>0));if(i>0){if(b.cur!==i){b.cur=i;b.rl=0;b.burstQ=0;b.cd=Math.max(b.cd,.25)}break}}}
 else if(!curGun(b))b.cur=Math.max(0,b.slots.findIndex((x,j)=>j>0&&x));
 const wantV=!b.tgt&&s.t>(b.vehCd||0)&&hp>50&&(outside||Math.hypot(b.x-R.tx,b.z-R.tz)>170);let vv=wantV?botVehPick(b):null,vp=false;if(!vv&&!b.tgt&&s.t>(b.vehCd||0)&&hp>50){vv=botRidePick(b);vp=!!vv}
 if(vv){b.mode='veh';b.vtgt=vv;b.vpass=vp}
 else if(outside&&!(b.tgt&&b.vis&&hp>60&&rd<R.r))b.mode='zone';
 else if(b.tgt&&hp<35&&bd<45&&b.vis&&b.med+b.cell>0)b.mode='flee';
 else if(b.tgt&&(b.vis||s.t-b.lastHit<3))b.mode='fight';
 else if(b.chan&&b.chan.k!=='crate'&&b.chan.k!=='food')b.mode='heal';
 else if((b.hp<75&&b.med>0||b.sh<50&&b.cell>0)&&s.t-b.lastHit>2.5){if(b.mode!=='heal'&&b.lastBy&&!b.lastBy.dead&&b.mats>=10){const py=b.pitch;b.yaw=Math.atan2(b.lastBy.x-b.x,b.lastBy.z-b.z);b.pitch=0;if(b.skill>.55){const c=v=>Math.floor(v/4)*4+2,lv=b.gb==null?b.y:b.gb;for(let q=0;q<4;q++)place(b,1,[c(b.x),c(b.z),q,lv])}else place(b,1);b.pitch=py}b.mode='heal'}
 else if(b.lastSeen&&s.t-b.lastSeen.t<9&&hp>55&&!(b.tgt&&b.tgt.dead))b.mode='hunt';
 else{let bl=null,ld=70;for(const l of s.loot){if(b.skip&&b.skip.has(l)||!botWants(b,l.it))continue;const d=Math.hypot(l.x-b.x,l.z-b.z)+Math.abs(l.y-b.y)*2;if(d<ld){ld=d;bl=l}}
  let bc=null,cdist=45;for(const c of s.crates){if(c.open||b.skip&&b.skip.has(c))continue;const d=Math.hypot(c.x-b.x,c.z-b.z)+Math.abs(c.y-b.y)*2;if(d<cdist){cdist=d;bc=c}}
  if(bc&&(cdist<ld||!bl)){b.mode='crate';b.crate=bc}else if(bl){b.mode='loot';b.dest=bl}
  else if(b.heard&&s.t-b.heard.t<8&&hp>65){b.mode='go';b.dest=[b.heard.x,b.heard.z]}
  else{if(b.mode!=='go'||!b.dest||Math.hypot(b.dest[0]-b.x,b.dest[1]-b.z)<6||S.t-(b.destT||0)>(S.arena?7:45)){ // mostly somewhere near, now and then right across the island; never into the sea
    const o=(S.arena||s.left<BOTFAR.late)&&Math.random()<.75?pick(s.units.filter(u=>u!==b&&!u.dead&&!ally(u,b))):null;if(o)b.dest=[o.x,o.z];else for(let k=0;k<8;k++){const near=k<6&&Math.random()<.65,a=rnd(0,6.28),d=near?rnd(40,170):Math.sqrt(Math.random())*R.tr*.8,x=(near?b.x:R.tx)+Math.cos(a)*d,z=(near?b.z:R.tz)+Math.sin(a)*d;b.dest=[x,z];if(ground(x,z)>1.5&&Math.hypot(x-R.tx,z-R.tz)<R.tr)break}b.destT=S.t}b.mode='go'}}}
function botWants(b,it){if(it.k==='food')return !!FOOD[it.n]&&b.hp<=100-FOOD[it.n].hp*.5;if(it.k==='med')return b.med<3;if(it.k==='cell')return b.cell<4;if(it.k==='wood')return b.mats<300;const same=b.slots.find((s,i)=>i>0&&s&&s.n===it.n);if(same)return it.r>same.r;
 return b.slots.some((s,i)=>i>0&&(!s||s.r+1<it.r))}
function botTake(b,l){const it=l.it;if(it.k!=='gun'){if(give(b,it))S.loot.splice(S.loot.indexOf(l),1);return}if(!botWants(b,it))return;
 let i=b.slots.findIndex((s,j)=>j>0&&s&&s.n===it.n);if(i<0)i=b.slots.findIndex((s,j)=>j>0&&!s);if(i<0){let wr=9;b.slots.forEach((s,j)=>{if(j>0&&s&&s.r<wr){wr=s.r;i=j}})}
 dropGun(b.slots[i],b);b.slots[i]={n:it.n,r:it.r,ammo:it.ammo!=null?it.ammo:GUN[it.n].mag};S.loot.splice(S.loot.indexOf(l),1)}
// ---------- particles
function burst(x,y,z,kind,n){const P=S.parts;for(let i=0;i<n;i++){let q;switch(kind){
 case'flash':q={v:[0,0,0],life:.05,size:.9,col:[1,.85,.5,1],add:1,g:0,drag:0};break;
 case'spark':q={v:[rnd(-4,4),rnd(1,5),rnd(-4,4)],life:rnd(.15,.35),size:.06,col:[1,.8,.4,1],add:1,g:12,drag:1};break;
 case'hit':q={v:[rnd(-2,2),rnd(0,3),rnd(-2,2)],life:rnd(.2,.4),size:.12,col:[.4,.9,1,1],add:1,g:4,drag:2};break;
 case'dust':q={v:[rnd(-2,2),rnd(.5,2.5),rnd(-2,2)],life:rnd(.4,.9),size:rnd(.22,.45),col:[.7,.63,.5,.2],add:0,g:-.3,drag:2.5};break;
 case'chips':q={v:[rnd(-3,3),rnd(1,5),rnd(-3,3)],life:rnd(.5,1),size:.09,col:[.6,.44,.26,1],add:0,g:14,drag:.5};break;
 case'leaves':q={v:[rnd(-2,2),rnd(-1,1),rnd(-2,2)],life:rnd(1,2),size:.14,col:[.3,.5,.15,1],add:0,g:1.5,drag:2,p0:[rnd(-2,2),rnd(-1,2),rnd(-2,2)]};break;
 case'smoke':q={v:[rnd(-.2,.2)+.4,rnd(.8,1.4),rnd(-.2,.2)],life:rnd(3,5),size:rnd(.6,1.2),col:[.7,.7,.72,.25],add:0,g:0,drag:.2,grow:.5};break;
 case'elim':q={v:[rnd(-1.5,1.5),rnd(1,4),rnd(-1.5,1.5)],life:rnd(.6,1.4),size:rnd(.08,.18),col:[.4,1,.95,1],add:1,g:-1,drag:1};break;
 case'fire':q={v:[rnd(-5,5),rnd(1,7),rnd(-5,5)],life:rnd(.25,.6),size:rnd(.7,1.6),col:[1,.55,.15,1],add:1,g:-2,drag:3,grow:2};break;
 case'smoke2':q={v:[rnd(-2.5,2.5),rnd(1,4),rnd(-2.5,2.5)],life:rnd(1.5,3),size:rnd(.8,1.6),col:[.25,.24,.23,.55],add:0,g:-.4,drag:1.5,grow:1.2};break;
 case'trail':q={v:[rnd(-.3,.3),rnd(-.1,.5),rnd(-.3,.3)],life:rnd(.5,1),size:rnd(.25,.45),col:[.7,.7,.7,.4],add:0,g:-.2,drag:1,grow:1};break;
 case'debris':q={v:[rnd(-7,7),rnd(3,10),rnd(-7,7)],life:rnd(.8,1.6),size:rnd(.08,.16),col:[.3,.26,.2,1],add:0,g:16,drag:.4};break;
 case'water':q={v:[rnd(-1.5,1.5),rnd(2,4),rnd(-1.5,1.5)],life:rnd(.4,.8),size:.15,col:[.85,.95,1,.7],add:0,g:12,drag:1};break}
 const o=q.p0||[0,0,0];q.p=[x+o[0],y+o[1],z+o[2]];q.max=q.life;P.push(q)}if(P.length>1500)P.splice(0,P.length-1500)}
// ---------- end of match
function xpLoad(){return+localStorage.getItem('uc_xp3d')||0}
function end(win){if(S.over)return;S.over=true;const p=S.p,secs=S.t,place=win?1:p.place;
 let xp=Math.round(Math.min(secs/60,25)*XP.perMinute)+Math.min(p.kills,10)*XP.perElim+Math.max(0,p.kills-10)*XP.perElim*.5+((XP.place.find(([k])=>place<=k)||[0,0])[1])+(win&&S.firstWin?XP.firstWin:0);
 if(secs<180)xp=Math.round(xp*.25);xp=Math.round(xp);if(win)localStorage.setItem('uc_win3d_'+new Date().toDateString(),'1');const before=xpLoad();localStorage.setItem('uc_xp3d',before+xp);
 let cr=Math.round(Math.min(secs/60,25)*CREDITS.perMin)+p.kills*CREDITS.perElim+((CREDITS.place.find(([k])=>place<=k)||[0,0])[1]);if(secs<120)cr=Math.round(cr*.3);if(typeof lockerAddCredits==='function')lockerAddCredits(cr);
 const M=S.mode||{},pts=M.own||M.score,title=win?(pts?'VICTORY':M.team>1?'#1 · LAST TEAM STANDING':'#1 · LAST ONE STANDING'):pts?'DEFEAT'+(M.team>1?'':' · #'+place):'ELIMINATED · #'+place;if(win){showBig(title);AU.win()}
 setTimeout(()=>{unlockPointer();document.body.classList.remove('playing');$('menu').hidden=false;$('hud').hidden=true;showPass();
  $('res').innerHTML=`<div class="rt">${title}</div><div class="rs"><span><b>${p.kills}</b>eliminations</span><span><b>${Math.round(p.dmg)}</b>damage</span><span><b>${Math.floor(secs/60)}:${String(Math.floor(secs%60)).padStart(2,'0')}</b>survived</span><span><b>+${xp}</b>XP</span><span><b>+${cr}</b>credits</span></div><div class="rp">Battle pass tier ${Math.floor(before/PASS.xpPerTier)} → ${Math.min(100,Math.floor((before+xp)/PASS.xpPerTier))}</div>`;
  $('go').textContent='DROP IN AGAIN'},win?3000:500)}
