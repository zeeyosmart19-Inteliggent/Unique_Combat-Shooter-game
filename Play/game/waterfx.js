'use strict';
/* UNIQUE COMBAT · water effects, drawn by the browser only (the server never loads this file).
   Anything that touches the sea, the rivers or the lake leaves rings that spread over the surface (the water shader reads them from
   uRip) and throws clean droplets, spray and foam: bullets, people jumping in, swimming, wading, boats, cars, grenades and explosions.
   Everything is worked out from what the game already shows (units, vehicles, tracers, rockets, explosions), so it looks the same
   in a solo match and online. Tuning lives in WATERFX. */
const WATERFX={rings:24,ringLife:3.2,maxDrops:520,wakeEvery:.22,boatEvery:.09,near:90};
const WFX={rip:new Float32Array(WATERFX.rings*4),n:0,t:0,seen:new WeakSet(),boom:null};
const wNow=()=>WFX.t; // the effects' own clock, moved on by waterTick
// is this spot open water? (y is the height of whatever touches it)
function wetAt(x,z){return typeof ground==='function'&&ground(x,z)<-.12}
// add a ring: s is its strength, about .3 for a bullet, 1 for a person jumping in, 2.5 for an explosion
function ripple(x,z,s){const i=WFX.n++%WATERFX.rings,o=i*4;WFX.rip[o]=x;WFX.rip[o+1]=z;WFX.rip[o+2]=wNow();WFX.rip[o+3]=s}
// droplets fall with gravity and vanish (with a tiny ring) when they meet the surface again
function wpart(q){const P=S.parts;if(P.length>1500)return;q.wet=1;q.max=q.life;P.push(q)}
function drop(x,y,z,vx,vy,vz,size,life){wpart({p:[x,y,z],v:[vx,vy,vz],life,size:size*.72,col:[.95,.98,1,1],add:0,g:9.8,drag:.25,drop:1})}
function mist(x,y,z,n,s,up){for(let i=0;i<n;i++)wpart({p:[x+rnd(-.3,.3)*s,y+rnd(0,.3)*s,z+rnd(-.3,.3)*s],v:[rnd(-1,1)*s,rnd(.4,1.6)*up,rnd(-1,1)*s],life:rnd(.45,.9),size:rnd(.25,.5)*s,col:[1,1,1,.32],add:0,g:.6,drag:2.2,grow:.6})}
function foam(x,z,n,r){if(r>.8)ripple(x,z,Math.min(2.5,r*.5));return;for(let i=0;i<n;i++){const a=rnd(0,6.283),d=Math.sqrt(Math.random())*r;wpart({p:[x+Math.cos(a)*d,.03,z+Math.sin(a)*d],v:[Math.cos(a)*rnd(.2,.9),0,Math.sin(a)*rnd(.2,.9)],life:rnd(1,2.2),size:rnd(.12,.3),col:[1,1,1,.7],add:0,g:0,drag:1.6,flat:1})}}
// the splash kinds, used through burst() like every other effect
const SPLASH={
 // a bullet: thin column and a few beads
 bullet(x,z,s=1){ripple(x,z,.32*s);for(let i=0;i<16*s;i++)drop(x+rnd(-.05,.05),.02,z+rnd(-.05,.05),rnd(-.55,.55),rnd(2.8,6.5)*(i<5?1.25:.7),rnd(-.55,.55),rnd(.04,.075),rnd(.5,1));mist(x,.05,z,3,.6,1.2);foam(x,z,3,.15)},
 // a body or a vehicle landing in the water: a crown of drops, spray and a ring of foam
 body(x,z,s=1){ripple(x,z,1*s);for(let i=0;i<90*s;i++){const a=rnd(0,6.283),r=rnd(.25,.55)*s,v=rnd(1.2,3.6)*Math.sqrt(s);drop(x+Math.cos(a)*r,.05,z+Math.sin(a)*r,Math.cos(a)*v,rnd(2.2,5.8)*Math.sqrt(s),Math.sin(a)*v,rnd(.045,.1),rnd(.6,1.2))}
  for(let i=0;i<12*s;i++)drop(x+rnd(-.15,.15),.05,z+rnd(-.15,.15),rnd(-.4,.4),rnd(4,7.5)*Math.sqrt(s),rnd(-.4,.4),rnd(.04,.08),rnd(.8,1.4));mist(x,.1,z,Math.round(5*s),s,1.4);foam(x,z,Math.round(16*s),.9*s);
  if(typeof AU!=='undefined')AU.noise([x,0,z],{f:900,dur:.45,vol:.55*Math.min(1.5,s)})},
 // an explosion under or on the water: a tall white column
 boom(x,z){ripple(x,z,2.6);for(let i=0;i<110;i++){const a=rnd(0,6.283),r=rnd(0,1.2),v=rnd(.5,4.5);drop(x+Math.cos(a)*r,.1,z+Math.sin(a)*r,Math.cos(a)*v,rnd(6,15),Math.sin(a)*v,rnd(.05,.12),rnd(1.2,2.2))}mist(x,.4,z,26,2.6,3.5);foam(x,z,30,3.5)},
 // moving through the water
 wake(x,z,vx,vz,s){ripple(x,z,.42*s);const sp=Math.hypot(vx,vz)||1;for(let i=0;i<4*s;i++)drop(x+rnd(-.25,.25),.05,z+rnd(-.25,.25),vx/sp*rnd(.3,1.2)+rnd(-.6,.6),rnd(1,2.6),vz/sp*rnd(.3,1.2)+rnd(-.6,.6),rnd(.025,.05),rnd(.4,.8));if(Math.random()<.5)foam(x,z,2*s,.4)},
 // a boat's bow wave: two sheets of spray thrown sideways
 bow(x,z,fx,fz,sp){const n=Math.min(10,2+sp*.4);for(const s of[-1,1])for(let i=0;i<n;i++){const ox=-fz*s,oz=fx*s,v=rnd(1.5,3.5)+sp*.12;drop(x+ox*.8,.1,z+oz*.8,ox*v+fx*sp*.35,rnd(1.4,3.4),oz*v+fz*sp*.35,rnd(.03,.06),rnd(.5,1))}mist(x,.2,z,2,1,1);foam(x,z,3,.9)}};
{const b0=burst;burst=function(x,y,z,kind,n){if(kind==='water'&&wetAt(x,z)){SPLASH.wake(x,z,rnd(-1,1),rnd(-1,1),.8);return}return b0(x,y,z,kind,n)}}
// each frame, before drawing: look for anything touching the water and keep the droplets honest
function waterTick(dt){if(!S||!S.units)return;WFX.t+=dt;const e=CAM.eye,near=(x,z)=>Math.abs(x-e[0])<WATERFX.near&&Math.abs(z-e[2])<WATERFX.near;
 for(const u of S.units){if(u.dead||u.state==='ship'||!near(u.x,u.z))continue;const g=ground(u.x,u.z),deep=g<-.25,inW=deep&&u.y<.25&&u.state!=='fall'&&u.state!=='glide'&&!u.veh;
  if(inW&&!u._wet){const vy=u.vy||0;if(vy<-3||u._wy>1.2)SPLASH.body(u.x,u.z,clamp(-vy/10,.7,1.6));else ripple(u.x,u.z,.6)}
  if(inW){const sp=Math.hypot(u.mvx||u.vx||0,u.mvz||u.vz||0);u._wk=(u._wk||0)-dt;if(sp>.8&&u._wk<=0){u._wk=WATERFX.wakeEvery*(u.swim?1:1.4);SPLASH.wake(u.x,u.z,u.mvx||u.vx||0,u.mvz||u.vz||0,u.swim?1:.6)}else if(u.swim&&u._wk<-.9){u._wk=0;ripple(u.x,u.z,.22)}}
  u._wet=inW;u._wy=u.y}
 for(const v of S.vehicles||[]){if(v.dead||!near(v.x,v.z))continue;const wet=ground(v.x,v.z)<-.3&&v.y<.8,sp=Math.hypot(v.vx||0,v.vz||0);if(wet&&!v._wet&&(v.vy||0)<-3)SPLASH.body(v.x,v.z,2);v._wet=wet;if(!wet||sp<1.5)continue;
  v._wk=(v._wk||0)-dt;if(v._wk<=0){v._wk=WATERFX.boatEvery;const fx=Math.sin(v.yaw),fz=Math.cos(v.yaw),L=(v.T&&v.T.L||4)/2;ripple(v.x-fx*L,v.z-fz*L,.5+sp*.04);if(sp>4)SPLASH.bow(v.x+fx*L*.6,v.z+fz*L*.6,fx,fz,sp);else SPLASH.wake(v.x,v.z,v.vx,v.vz,.7)}}
 // shots: where a tracer crosses the surface before it ends
 for(const t of S.tracers){if(WFX.seen.has(t))continue;WFX.seen.add(t);const a=t.a,b=t.b;if(a[1]>0===b[1]>0)continue;const k=a[1]/(a[1]-b[1]),x=a[0]+(b[0]-a[0])*k,z=a[2]+(b[2]-a[2])*k;if(wetAt(x,z)&&near(x,z)){SPLASH.bullet(x,z,t.w>.05?1.4:1);if(typeof AU!=='undefined')AU.noise([x,0,z],{f:2400,dur:.07,vol:.25})}}
 // grenades and rockets going in, and explosions on or under the surface
 for(const r of S.rockets||[]){const y=r.p[1];if(r._wy!==undefined&&r._wy>.02&&y<=.02&&wetAt(r.p[0],r.p[2]))SPLASH.body(r.p[0],r.p[2],.5);r._wy=y}
 if(S.boom&&S.boom!==WFX.boom){WFX.boom=S.boom;const p=S.boom.p;if(p[1]<3.5&&wetAt(p[0],p[2]))SPLASH.boom(p[0],p[2])}
 for(const q of S.parts){if(!q.wet)continue;if(q.flat){q.p[1]=.03;continue}if(q.v[1]<0&&q.p[1]<.02&&wetAt(q.p[0],q.p[2])){q.life=0;if(q.size>.05&&Math.random()<.08)ripple(q.p[0],q.p[2],.12)}}}
// hand the rings to the water shader
function waterBind(P){setU(P,'uRipT',WFX.t);setU(P,'uRip',WFX.rip)}
