'use strict';
/* Sliding, jump pads, supply drops, ejected shell casings and elimination callouts.
   The rules run both in the browser and on the game server; drawing and HUD parts only run in the browser. */
const SLIDE={min:6.8,time:.8,speed:11.5},DROP={first:60,every:75,max:5,height:90,fall:8},JUMP={radius:1.6,up:55,forward:14};
// ---------- jump pads: the same spots on every computer, one beside each named place
let PADS=null;
function pads(){if(PADS)return PADS;PADS=[];const treeSolids=new Set(trees.map(t=>t.solid));
 const clear=(x,z)=>ground(x,z)>3&&[[2,0],[-2,0],[0,2],[0,-2]].every(([a,b])=>Math.abs(ground(x+a,z+b)-ground(x,z))<.45)&&!sNear(x-3,z-3,x+3,z+3).some(b=>!b.veh&&!b.piece&&!treeSolids.has(b)&&x>b.x0-3&&x<b.x1+3&&z>b.z0-3&&z<b.z1+3);
 for(const p of POI){let found=null;for(let r=16;r<=80&&!found;r+=4)for(let a=.4;a<6.6&&!found;a+=.4){const x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r;if(clear(x,z))found={x,z,y:ground(x,z)}}if(found)PADS.push(found)}
 return PADS}
function launch(u){u.state='glide';u.air=true;u.vy=JUMP.up;u.vx=Math.sin(u.yaw)*JUMP.forward;u.vz=Math.cos(u.yaw)*JUMP.forward;u.y+=.5;u.crouch=false;u.slideT=0;if(u.bot)u.land=[u.x+Math.sin(u.yaw)*60,u.z+Math.cos(u.yaw)*60];
 burst(u.x,u.y,u.z,'elim',24);AU.tone([u.x,u.y,u.z],{f0:180,f1:900,dur:.45,vol:.5,type:'sawtooth'})}
// ---------- sliding: crouch while sprinting
const _slideMove=groundMove;groundMove=function(u,mx,mz,sp,dt){
 if(u.crouch&&!u.wasCrouch&&!u.air&&!u.down&&!u.swim){const v=Math.hypot(u.vx,u.vz);if(v>SLIDE.min){u.slideT=SLIDE.time;u.slideX=u.vx/v;u.slideZ=u.vz/v;AU.noise([u.x,u.y,u.z],{f:700,dur:.45,vol:.35})}}
 u.wasCrouch=u.crouch;
 if(u.slideT>0){if(!u.crouch||u.air)u.slideT=0;else{u.slideT-=dt;mx=u.slideX;mz=u.slideZ;sp=3.2+(SLIDE.speed-3.2)*Math.max(0,u.slideT)/SLIDE.time;if(Math.random()<dt*25)burst(u.x,u.y+.1,u.z,'dust',1)}}
 _slideMove(u,mx,mz,sp,dt)};
// ---------- supply drops
function dropSpot(){const R=S.ring;for(let k=0;k<40;k++){const a=rnd(0,6.28),d=Math.sqrt(Math.random())*Math.min(R.r,420)*.7,x=R.x+Math.cos(a)*d,z=R.z+Math.sin(a)*d;if(ground(x,z)>3&&heightAt(x,z,300)<ground(x,z)+.1)return[x,z]}return null}
function callDrop(){S.drops=S.drops||[];const at=dropSpot();if(!at)return null;const d={x:at[0],z:at[1],y:ground(at[0],at[1])+DROP.height,landed:false,open:false};S.drops.push(d);showBig('SUPPLY DROP INCOMING');AU.tone(null,{f0:520,f1:780,dur:.5,vol:.35,type:'square'});return d}
function stepDrops(dt){S.drops=S.drops||[];if(S.dropT==null)S.dropT=DROP.first;
 if(S.mode&&S.mode.storm&&S.t>=S.dropT&&S.drops.length<DROP.max){S.dropT=S.t+DROP.every;callDrop()}
 for(const d of S.drops){if(d.landed){d.open=S.crates[d.crate].open;continue}d.y-=DROP.fall*dt;const g=ground(d.x,d.z);if(d.y<=g){d.y=g;d.landed=true;d.crate=S.crates.length;S.crates.push({x:d.x,y:g,z:d.z,yaw:0,open:false,drop:true});burst(d.x,g,d.z,'dust',30);AU.noise([d.x,g,d.z],{f:220,dur:.6,vol:.9})}}}
const _dropCrate=openCrate;openCrate=function(c,u){_dropCrate(c,u);if(c.drop){const g=rollGun(2);g.r=4;spawnLoot(c.x,c.y+.9,c.z,g,true);spawnLoot(c.x,c.y+.9,c.z,{k:'cell'},true)}};
const _extraStep=step;step=function(dt){if(typeof paused!=='undefined'&&paused)return;_extraStep(dt);if(!S||S.over||S.net)return;stepDrops(dt);
 for(const u of S.units){if(u.dead||u.veh||u.down||u.state!=='ground'||u.air)continue;for(const p of pads())if(Math.abs(u.x-p.x)<JUMP.radius&&Math.abs(u.z-p.z)<JUMP.radius&&Math.abs(u.y-p.y)<.7){launch(u);break}}};
// ---------- brass flying out of the gun
function casing(u){if(!u||S.parts.length>1400)return;const r=[-Math.cos(u.yaw),0,Math.sin(u.yaw)],m=muzzle(u);
 S.parts.push({p:[m[0]-Math.sin(u.yaw)*.3,m[1],m[2]-Math.cos(u.yaw)*.3],v:[r[0]*rnd(1.5,2.8),rnd(1.5,3),r[2]*rnd(1.5,2.8)],life:.9,max:.9,size:.045,col:[1,.78,.3,1],add:0,g:12,drag:.3})}
const _brass=shoot;shoot=function(u,aim){const g=GUN[u.slots[u.cur].n];_brass(u,aim);if(!g.rocket)casing(u)};
