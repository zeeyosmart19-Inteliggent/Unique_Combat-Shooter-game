'use strict';
/* Gun feel, in the browser only (the online server never loads this file, so nothing here decides a hit or damage):
   - recoil climbs over a few frames in a pattern each gun keeps, and settles back after the trigger is released,
     minus whatever the player already pulled down by hand;
   - a small camera punch on every shot (the camera only: aim comes from the player's yaw and pitch, not the camera);
   - aim sways a little while aiming down sights, more on the move and with long guns;
   - tracers fly at bullet speed instead of appearing as a whole line;
   - shots passing close to the player make a supersonic crack, or a whiz for slower pistol and SMG rounds;
   - muzzle smoke builds up in long bursts.
   Every number lives in FEEL. First-shot accuracy and bloom are part of the shared game rules (game.js shoot), so the server uses them too. */
const FEEL={
 recoil:{rise:.045,       // seconds for a kick to reach the view
  settle:.14,             // pause after the last shot before the view settles back
  back:7,                 // how fast it settles (share per second) ...
  keep:.25,               // ... and the share of the climb that stays
  ads:.6,crouch:.8,       // recoil while aiming down sights / crouched
  side:{pistol:.25,revolver:.35,smg:.55,ar:.3,burst:.25,dmr:.2,sniper:.15,pump:.4,lmg:.45,def:.3}}, // sideways share of the kick
 punch:{pitch:1.6,roll:.9,back:.05,decay:16},   // camera punch per unit of kick
 sway:{ads:.0011,move:.0035,long:2.2,hz:.23},   // radians; long guns sway this many times more
 tracer:{speed:{Pistol:360,Revolver:420,SMG:380,Shotgun:400,'Sniper Rifle':850,def:780},len:7,min:.05},
 nearMiss:{r:2.6,from:7},                       // metres from the head; shots fired closer than "from" don't count
 smoke:{after:6,every:3}};
const RC={vp:0,vy:0,acc:0,accY:0,last:null,lastShot:-9,shots:0,dir:1,punch:0,roll:0,swayP:0,swayY:0,ph:0};

// ---- recoil: take back the instant kick shoot() applies to the player and feed it to the spring instead
const _feelShoot=shoot;shoot=function(u,aim){
 if(!S||u!==S.p){_feelShoot(u,aim);return}
 const p0=u.pitch,y0=u.yaw,w=u.slots[u.cur],g=w&&GUN[w.n];_feelShoot(u,aim);if(!g)return;
 const kick=u.pitch-p0;u.pitch=p0;u.yaw=y0;                       // undo the instant jump
 if(S.t-RC.lastShot>.35){RC.shots=0;RC.dir=Math.random()<.65?1:-1}  // a fresh burst: most guns pull right
 RC.shots++;RC.lastShot=S.t;const n=RC.shots,F=FEEL.recoil,k=Math.max(0,kick)*(u.crouch&&!u.air?F.crouch:1);
 const side=(F.side[w.n]??F.side.def)*k;if(n%5===0&&Math.random()<.5)RC.dir=-RC.dir;  // the pull changes side now and then
 RC.vp+=k*(n<3?.75+.12*n:1);RC.vy+=-RC.dir*side*(.6+.4*Math.random());
 RC.punch+=Math.min(.06,(g.kick||.01)*FEEL.punch.pitch*(u.ads?.5:1)+(g.rocket?.05:0));RC.roll+=(Math.random()-.5)*(g.kick||.01)*FEEL.punch.roll;
 if(n>=FEEL.smoke.after&&n%FEEL.smoke.every===0&&!g.rocket){const m=muzzle(u);burst(m[0],m[1],m[2],'smoke2',1)}};

// ---- tracers: each line becomes a short streak that flies from the muzzle to the hit
function feelTracers(dt){const P=S.p,head=P&&!P.dead?[P.x,P.y+1.6,P.z]:null,T=FEEL.tracer;
 for(const tr of S.tracers){
  if(!tr.fly){const d=V3.sub(tr.b,tr.a),L=V3.len(d);if(L<1){tr.fly={done:1};continue}
   const sp=T.speed[tr.cls]||(tr.w>=.06?T.speed['Sniper Rifle']:tr.w<=.02?T.speed.Shotgun:T.speed.def);
   tr.fly={o:tr.a,e:tr.b,d:V3.mul(d,1/L),L,sp,age:0};tr.t=Math.max(T.min,L/sp+.03);
   if(head){const v=V3.sub(head,tr.fly.o),s=V3.dot(v,tr.fly.d);if(V3.len(v)>FEEL.nearMiss.from&&s>0&&s<L+1){const miss=V3.len(V3.sub(v,V3.mul(tr.fly.d,s)));
     if(miss<FEEL.nearMiss.r&&miss>.25)setTimeout(()=>AU.nearMiss&&AU.nearMiss(1-miss/FEEL.nearMiss.r,sp>600),Math.min(900,s/sp*1000))}}}
  const f=tr.fly;if(f.done)continue;f.age+=dt;const h=Math.min(f.L,f.sp*f.age),tl=Math.max(0,h-T.len*(f.sp/780));
  tr.a=V3.add(f.o,V3.mul(f.d,tl));tr.b=V3.add(f.o,V3.mul(f.d,h))}}

// ---- every frame, before the camera is placed: spring the recoil in, settle it back, sway, punch
const _feelCam=updateCam;updateCam=function(dt,t){
 const p=S&&S.p;
 if(p&&!p.dead&&S.state!=='menu'){
  if(RC.last!==null){const user=p.pitch-RC.last;if(user<0)RC.acc=Math.max(0,RC.acc+user)}   // pulling down by hand uses up the climb
  const F=FEEL.recoil,a=1-Math.exp(-dt/F.rise),tp=RC.vp*a,ty=RC.vy*a;RC.vp-=tp;RC.vy-=ty;
  p.pitch=Math.min(1.45,p.pitch+tp);p.yaw+=ty;RC.acc+=tp;RC.accY+=ty;
  if(S.t-RC.lastShot>F.settle&&RC.acc>1e-4){const m=Math.min(1,dt*F.back),r=RC.acc*(1-F.keep)*m,ry=RC.accY*(1-F.keep)*m;p.pitch-=r;p.yaw-=ry;RC.acc-=r/(1-F.keep);RC.accY-=ry/(1-F.keep);if(RC.acc<1e-4){RC.acc=0;RC.accY=0}}
  // sway while aiming down sights: small, slow figure-of-eight, more on the move and with long guns
  const w=p.slots&&p.slots[p.cur],g=w&&GUN[w.n],W=FEEL.sway;let sp=0,sy=0;
  if(p.ads&&g&&!p.veh&&!SET.reducedMotion){RC.ph+=dt*Math.PI*2*W.hz;const amp=(W.ads+Math.min(1,Math.hypot(p.vx,p.vz)/6)*W.move)*(/Sniper|DMR|Marksman/.test(g.cls+g.name)?W.long:1)*(p.crouch?.6:1);sp=Math.sin(RC.ph*2)*amp*.5;sy=Math.sin(RC.ph)*amp}
  p.pitch+=sp-RC.swayP;p.yaw+=sy-RC.swayY;RC.swayP=sp;RC.swayY=sy;RC.last=p.pitch}
 else{RC.vp=RC.vy=RC.acc=RC.accY=0;RC.last=null;RC.swayP=RC.swayY=0}
 if(S&&S.tracers)feelTracers(dt);
 _feelCam(dt,t);
 // the camera punch: tips the view up and rolls it a touch, then springs back (the view only)
 RC.punch*=Math.exp(-dt*FEEL.punch.decay);RC.roll*=Math.exp(-dt*FEEL.punch.decay);
 if(RC.punch>1e-4&&CAM.fwd&&!SET.reducedMotion){const f=CAM.fwd;CAM.fwd=V3.norm([f[0],f[1]+RC.punch,f[2]]);if(CAM.eye)CAM.eye=V3.sub(CAM.eye,V3.mul(f,RC.punch*FEEL.punch.back*20))}};

// ---- a bullet passing close: the sharp crack of a supersonic round, or the whiz of a slower one
AU.nearMiss=function(level,supersonic){const c=this.c;if(!c||typeof SFX==='undefined')return;const key=supersonic?'_crack':'_whiz';
 if(!SFX[key]){const sr=c.sampleRate,n=Math.floor(sr*(supersonic?.09:.22)),b=c.createBuffer(1,n,sr),d=b.getChannelData(0);let lp=0;
  for(let i=0;i<n;i++){const t=i/sr,x=Math.random()*2-1;
   if(supersonic){const env=Math.exp(-t*90)*(t<.0006?t/.0006:1);d[i]=(x*.8+Math.sin(t*2*Math.PI*3200)*.3)*env}
   else{const e=Math.sin(Math.PI*t/(n/sr))**2,f=2600-t*7000;lp+=(x-lp)*.35;d[i]=(lp*.7+Math.sin(t*2*Math.PI*Math.max(700,f))*.25)*e}}
  SFX[key]=b}
 SFX.play(SFX[key],null,{vol:(supersonic?.5:.35)*(.4+.6*level),rev:.15,rate:.94+Math.random()*.12,mine:true})};
