'use strict';
/* How people move and stand. render.js calls drawUnit() for every person in every pass; the pose is worked out once per person per frame here.
   The feet lead. A foot is either planted, fixed to one spot in the world so it never slides, or swinging to its next footfall; the hips, spine,
   shoulders and head then answer the feet, the way a body does. Springs carry what has weight: leaning into a start or a turn, landing, recoil, being hit.
   All of this is only for show: positions, aim and hits come from the game rules (game/game.js), never from a pose.
   Angles are radians, lengths metres. In a person's own frame +x is their left, +y up, +z forward. The bones are listed in skins/rig.js. */
const MOVE={ // by ground speed (m/s), blended by moveAt()
 v:     [0,   1.5,  3.5,  6,    8.2],
 rate:  [.8,  1.02, 1.62, 1.88, 2.12], // strides (two steps) a second
 down:  [.66, .62,  .46,  .31,  .255], // share of a stride each foot is on the ground: walking overlaps, running leaves both feet in the air
 ahead: [.46, .42,  .4,   .36,  .33],  // share of the foot's travel under the body that is in front of the hips
 lift:  [.035,.05,  .15,  .27,  .35],  // height of the passing foot
 wide:  [1.1, .85,  .65,  .52,  .45],  // footfalls beside the middle line, x the hips' half width
 lean:  [0,   .03,  .08,  .17,  .27],   // forward lean
 bounce:[0,   .015, .018, .02,  .022], // the hips rise and fall by this much either way (real people: 2-4 cm)
 low:   [0,   .028, .044, .048, .05], // how much lower the hips ride than standing
 push:  [.4,  .8,   .95,  1.05, 1.15], // heel lift at push-off
 land:  [-.05,-.28, -.14, -.03, .05]}; // foot pitch at touchdown: walkers land on the heel, sprinters near the ball of the foot
const POISE={hipYaw:.17,hipRoll:.06,sway:.022,counter:.95,gunCounter:.6, // hips turn with the stride (rad per metre between the feet), drop on the free side, shift over the planted foot; shoulders turn against them
 turn:.72,twist:[1.1,.62],gunYaw:-.42,                       // moving sideways: how far the hips turn that way, and the most they may turn right / left of the aim; a rifle stance turns the chest a little to the right
 acc:.0125,accMax:[.2,.24],lean:[95,13],                      // lean per m/s2 of acceleration, its limits (sideways, forward), spring
 landing:[150,17,.075],crouch:.33,breath:[1.6,3.6],           // landing: spring and how hard; crouch depth; breaths (rad/s) at rest and out of breath
 step:{far:.17,turn:.62,settle:.07,settleTurn:.22,wait:.3,time:.27,lift:.06}, // stepping on the spot: how far or how turned a foot may get before it steps
 look:{still:2.2,yaw:.6,pitch:.16,ease:5}};                   // idle glances
const FALLA={exit:1.1,tumble:.35,arch:1.3,dive:.4,bank:.035,bankMax:.55,flutter:.045,ease:3}; // skydiving: tumble out of the bay, belly-down arch, head-down dive, bank into turns, wind flutter
const ANIM2={kick:20,stiff:420,damp:24,adsLean:.07,cheek:.16,lag:.03}; // recoil spring, aiming and gun lag
const TURN=Math.PI*2,angWrap=a=>{a=(a+Math.PI)%TURN;return a<0?a+Math.PI:a-Math.PI};
function moveAt(v){const V=MOVE.v;let i=1;while(i<V.length-1&&v>V[i])i++;const k=clamp((v-V[i-1])/(V[i]-V[i-1]),0,1),G={};for(const n in MOVE)G[n]=MOVE[n][i-1]+(MOVE[n][i]-MOVE[n][i-1])*k;
 G.travel=v*G.down/G.rate;G.F=G.travel*G.ahead;return G}
// a damped spring: A[k] is pulled to a target, A[k+'v'] is its speed
function springTo(A,k,target,stiff,damp,dt){let x=A[k]||0,v=A[k+'v']||0;const n=Math.max(1,Math.ceil(dt/.008)),h=dt/n;for(let i=0;i<n;i++){v+=(stiff*(target-x)-damp*v)*h;x+=v*h}A[k]=x;A[k+'v']=v}
// where an ankle goes when the foot rolls by th about its ball (heel up, th > 0) or its heel (toes up): [forward, up] from standing flat
// how the ground under a foot leans: [rising toward the toes, rising toward the person's left], radians. Only for people near the camera, and only on
// an even slope (hill, ramp, roof): over a step or an edge the foot stays level.
const FSLOPE={half:.1,max:.7,even:.025,near:40,rate:16};
function footSlope(u,A,f,fy){const T=FSLOPE;let p=0,r=0;if(Math.abs(u.x-CAM.eye[0])<T.near&&Math.abs(u.z-CAM.eye[2])<T.near){const x=u.x+f.rx,z=u.z+f.rz,s=Math.sin(fy)*T.half,c=Math.cos(fy)*T.half,m=footAt(x,z,u.y),lean=(dx,dz)=>{const a=footAt(x+dx,z+dz,u.y),b=footAt(x-dx,z-dz,u.y),g=Math.atan2(a-b,2*T.half);return Math.abs((a+b)/2-m)<T.even&&Math.abs(g)<T.max?g:0};p=lean(s,c);r=lean(c,-s)}
 const k=1-Math.exp(-A.dt*T.rate);f.sp=(f.sp||0)+(p-(f.sp||0))*k;f.sr=(f.sr||0)+(r-(f.sr||0))*k;return[f.sp,f.sr]}
function footRoll(F,an,th){if(Math.abs(th)<.001)return[0,0];const a=th>0?F.ball:F.heel,b=-(an-.012),c=Math.cos(th),s=Math.sin(th);return[a-(a*c+b*s),b-(-a*s+b*c)]}
// ---------- one-off motions, as keyframes [time 0..1, values...] eased with smoothstep between keys
function kfv(p,K){if(p<=K[0][0])return K[0].slice(1);for(let i=1;i<K.length;i++)if(p<=K[i][0]){const a=K[i-1],b=K[i],x=(p-a[0])/(b[0]-a[0]),e=x*x*(3-2*x);return a.slice(1).map((v,j)=>v+(b[j+1]-v)*e)}return K[K.length-1].slice(1)}
// pickaxe: quick wind-up over the shoulder, a hard strike down and through, a short hold, then recovery.
// values: lift, push forward, pitch (negative raises the head of the tool), sideways, yaw, torso twist, body lean, knees (m down), left hand on the shaft
const ANIM_PICK=[[0,0,0,0,0,0,0,0,0,0],[.2,.34,-.06,-2.3,.05,.2,.36,-.14,-.01,1],[.38,.02,.17,1.05,.05,-.12,-.34,.36,.09,1],[.52,-.02,.13,.98,.05,-.1,-.28,.3,.08,1],[.72,-.02,.04,.5,.02,0,-.1,.12,.03,.35],[1,0,0,0,0,0,0,0,0,0]];
// reload, the gun: lower, cant to the side and tilt the magazine toward the off hand, hold, then come back. values: lift, push, pitch, roll, sideways
const ANIM_RELOAD=[[0,0,0,0,0,0],[.12,-.07,-.05,.34,.55,.03],[.84,-.06,-.04,.3,.5,.03],[1,0,0,0,0,0]];
let SHELL_MESH=null;const shellMesh=()=>SHELL_MESH||(SHELL_MESH=meshOf(m=>{m.add(pCyl(10),M4.trs(0,0,-.03,0,Math.PI/2,0,.0185,.06,.0185),[.62,.1,.08],32);m.add(pCyl(10),M4.trs(0,0,-.034,0,Math.PI/2,0,.0205,.016,.0205),[.8,.62,.3],33)},256)); // a 12-gauge shell: red hull, brass head
let MAG_MESH=null;const magMesh=()=>MAG_MESH||(MAG_MESH=meshOf(m=>{m.add(pRBox(.028,.15,.064,.008),M4.trs(0,-.07,0,0,0,0,1,1,1),[.13,.13,.14],33);m.add(pRBox(.032,.012,.07,.004),M4.trs(0,-.148,0,0,0,0,1,1,1),[.08,.08,.085],32)},256));

// ---------- state: what a person was doing a moment ago (kept in u.anim), moved on once per frame
let FLATFLOOR=false; // pictures for the menu are taken on a flat floor, not on the island
const footAt=(x,z,py)=>{if(FLATFLOOR)return py;const g=typeof heightAt==='function'?heightAt(x,z,py-.3):py;return clamp(g,py-.6,py+.5)};
// where a foot rests when standing: [side, ahead, yaw] in the person's frame. With a gun the left foot is forward and the right one turned out.
function stanceOf(s,cr,gun,rg){return gun?(s>0?[rg.hx+.03+cr*.05,.12+.1*cr,.08]:[-rg.hx-.055-cr*.06,-.13-.12*cr,-.42]):[s*(rg.hx+.024+cr*.06),s*(.03+.2*cr),s*.17]}
function moveReset(u,A,rg,t,yaw,gun){const c=Math.cos(yaw),s=Math.sin(yaw);Object.assign(A,{tt:t,wx:u.mvx||u.vx||0,wz:u.mvz||u.vz||0,cr:u.crouch?1:0,ad:0,run:0,yr:0,ly:yaw,hy:0,ax:0,az:0,mode:'stand',back:false,still:0,airK:0,wasAir:0,py:u.y,oy:0,pd:0,mv:[0,1],
  cy:A.cy??Math.random(),ex:A.ex||0,bp:A.bp??Math.random()*6,gy:0,gp:0,gt:[0,0],gw:0,hpL:undefined,vy:0,sl:0,dn:0,sm:0});A.sp=Math.hypot(A.wx,A.wz);
 for(const k of['lp','lr','hs','hf','hs2','rs'])A[k]=A[k+'v']=0;
 A.F=[1,-1].map(sd=>{const q=stanceOf(sd,A.cr,gun,rg),x=u.x+q[0]*c+q[1]*s,z=u.z-q[0]*s+q[1]*c;return{s:sd,x,z,y:footAt(x,z,u.y),yaw:yaw+q[2],sw:0,p:0,v0:0,n:0,sx:0,sy:0,sz:0,syaw:0,sth:0,gy:u.y,th:0,wait:0,rx:q[0],rz:q[1],ay:0}})}
function moveStep(u,A,rg,t){const sat=!!u.veh,st=u.state,onG=st==='ground'&&!u.air&&!sat;A.fd=u.emo&&!sat?angWrap(u.emo.yaw-u.yaw):(A.fd||0)*Math.exp(-clamp(t-(A.tt??t),0,.1)*8);if(Math.abs(A.fd)<.002)A.fd=0; // an emote: the body stays put while the camera goes round; afterwards it turns back
 const yaw=sat?u.veh.yaw:u.yaw+A.fd,w=u.slots&&u.slots[u.cur],g=w&&GUN[w.n],gun=!!g&&!u.down&&!u.emo;
 if(A.tt===undefined||t<A.tt||t-A.tt>1.2||!A.F||(A.px-u.x)**2+(A.pz-u.z)**2>25)moveReset(u,A,rg,t,yaw,gun);
 A.px=u.x;A.pz=u.z;const dt=A.dt=Math.max(0,Math.min(.1,t-A.tt));if(!(dt>0))return;A.tt=t;const E=(k,v,r)=>A[k]+=(v-A[k])*(1-Math.exp(-dt*r)),c=Math.cos(yaw),s=Math.sin(yaw),vx=u.mvx||u.vx||0,vz=u.mvz||u.vz||0,ox=A.wx,oz=A.wz;
 // speed, acceleration and turning, smoothed
 E('wx',sat?0:vx,16);E('wz',sat?0:vz,16);const sp=A.sp=Math.hypot(A.wx,A.wz),ax=clamp((A.wx-ox)/dt,-34,34),az=clamp((A.wz-oz)/dt,-34,34),k9=1-Math.exp(-dt*9);A.ax+=(ax*c-az*s-A.ax)*k9;A.az+=(ax*s+az*c-A.az)*k9;
 const dy=angWrap(yaw-A.ly);A.ly=yaw;E('yr',onG?clamp(dy/dt,-8,8):0,10);if(sp>.35){const lx=(A.wx*c-A.wz*s)/sp,lz=(A.wx*s+A.wz*c)/sp,k=1-Math.exp(-dt*12);A.mv[0]+=(lx-A.mv[0])*k;A.mv[1]+=(lz-A.mv[1])*k}
 const firing=(A.kick||0)>.02||u.cd>0&&gun;E('cr',u.crouch&&onG&&!u.down?1:0,12);E('run',onG&&sp>6.4&&!u.ads&&!firing&&!u.crouch&&!(u.rl>0)?1:0,8);E('ad',u.ads?1:0,16);
 E('sl',onG&&!u.down&&(u.slideT>0||u.crouch&&sp>5.6)?1:0,u.slideT>0?14:9);E('dn',u.down?1:0,7);E('sm',u.swim&&onG?1:0,6);
 A.ex=clamp(A.ex+(sp>7?dt/7:-dt/9),0,1);A.bp+=dt*lerp(POISE.breath[0],POISE.breath[1],A.ex);
 // steps and kerbs: the body glides up them instead of jumping
 const up=u.y-A.py,bare=onG&&typeof ground==='function'&&Math.abs(u.y-ground(u.x,u.z))<.02,hill=bare&&A.bare;A.bare=bare; /* a hillside is no step */if(onG&&!hill&&!A.wasAir&&Math.abs(up)>.1&&Math.abs(up)<.8&&Math.abs(up)>sp*dt*1.4)A.oy-=up;A.oy*=Math.exp(-dt*11);
 const vy=clamp(up/dt,-30,20);A.py=u.y;E('vy',vy,14);const flying=!onG&&!sat;if(flying)A.vyl=A.vy;
 // landing drives the hips down into bent knees, harder after a longer fall
 if(onG&&A.wasAir){const k=clamp(-(A.vyl||0)/11,.18,1.25);A.hsv-=k*POISE.landing[2]*60;A.land=1;A.landK=k;if(sp>.6){A.mode='go';const G=moveAt(sp);A.cy=Math.floor(A.cy)+.03;A.F[1].sw=3;const f=A.F[0],h=A.hy+yaw;f.x=u.x+A.wx/sp*G.F+Math.cos(h)*rg.hx*G.wide;f.z=u.z+A.wz/sp*G.F-Math.sin(h)*rg.hx*G.wide;f.y=footAt(f.x,f.z,u.y);f.yaw=h;f.sw=0}
  else{A.mode='stand';for(const f of A.F){const q=stanceOf(f.s,A.cr,gun,rg);f.x=u.x+q[0]*c+q[1]*s;f.z=u.z-q[0]*s+q[1]*c;f.y=footAt(f.x,f.z,u.y);f.yaw=yaw+q[2];f.sw=0;f.wait=0}}}
 if(flying&&!A.wasAir){A.jump=vy>2?1:0;A.lead=A.F[0].rz>=A.F[1].rz?0:1}A.wasAir=flying?1:0;A.jump=Math.max(0,(A.jump||0)-dt*3.2);A.land=Math.max(0,(A.land||0)-dt*2.6);E('airK',flying?1:0,flying?13:24);
 springTo(A,'hs',0,POISE.landing[0],POISE.landing[1],dt);
 springTo(A,'lp',onG?clamp(A.az*POISE.acc,-POISE.accMax[1]*.8,POISE.accMax[1]):0,POISE.lean[0],POISE.lean[1],dt);springTo(A,'lr',onG?clamp(-A.ax*POISE.acc,-POISE.accMax[0],POISE.accMax[0]):0,POISE.lean[0],POISE.lean[1],dt);
 // weapon change, reload length, recoil (a damped spring: back into the shoulder, a little forward past rest, settle)
 if(A.wc!==u.cur){if(A.wc!==undefined)A.swc=1;A.wc=u.cur}A.swc=Math.max(0,(A.swc||0)-dt*3.6);if((u.rl||0)>(A.rlL||0)+.05)A.rlM=u.rl;A.rlL=u.rl||0;
 if((A.kick||0)>(A.kp||0)+.3){A.kr=Math.random()*2-1;A.rsv+=ANIM2.kick*(g?g.pel||/Sniper|Revolver|DMR/.test(g.cls)?1.7:g.hand?1.15:g.auto?.8:1.1:1)}A.kp=A.kick||0;springTo(A,'rs',0,ANIM2.stiff,ANIM2.damp,dt);
 // being hit: the body is thrown away from where it came from, the head follows
 const hp=(u.hp||0)+(u.sh||0);if(A.hpL!==undefined&&hp<A.hpL-1){const by=u.lastBy,a=by&&by!==u?angWrap(Math.atan2(u.x-by.x,u.z-by.z)-yaw):Math.random()*TURN,k=clamp((A.hpL-hp)/28,.35,1.5);A.hfv+=Math.cos(a)*5.2*k;A.hs2v+=Math.sin(a)*4.6*k;A.hk=Math.random()*2-1;A.hit=k}A.hpL=hp;A.hit=Math.max(0,(A.hit||0)-dt*4);
 springTo(A,'hf',0,190,15,dt);springTo(A,'hs2',0,190,15,dt);
 // glances around while nothing is going on; for the player only once the mouse has been still for a while
 A.still=onG&&sp<.3&&Math.abs(A.yr)<.25&&!u.ads&&!firing&&!u.chan&&!(u.rl>0)&&!A.hit?A.still+dt:0;if(A.still>POISE.look.still){if((A.gw-=dt)<=0){A.gw=1.1+Math.random()*3.4;A.gt=Math.random()<.35?[0,0]:[(Math.random()*2-1)*POISE.look.yaw,(Math.random()*2-1)*POISE.look.pitch]}}else{A.gt=[0,0];A.gw=.3}E('gy',A.gt[0],POISE.look.ease);E('gp',A.gt[1],POISE.look.ease);
 if(onG&&A.dn<.5&&A.sm<.5)feetStep(u,A,rg,t,dt,yaw,gun);else if(flying)for(const f of A.F)f.sw=3}
/* Feet on the ground. Walking and running follow the cycle A.cy (one stride per whole number; the right foot is half a stride behind the left).
   sw: 0 planted, 1 swinging in the cycle, 2 one step on the spot, 3 coming out of the air. */
const SLIDEFEET=rg=>[[rg.hx+.02,.66*rg.legK],[-rg.hx-.13,.1]]; // sliding: the left leg stretched ahead, the right one folded under
function feetStep(u,A,rg,t,dt,yaw,gun){const sp=A.sp,c=Math.cos(yaw),s=Math.sin(yaw),st=POISE.step,sliding=A.sl>.5;
 if(sliding){SLIDEFEET(rg).forEach(([x,z],i)=>{const f=A.F[i];f.rx=x*c+z*s;f.rz=-x*s+z*c;f.x=u.x+f.rx;f.z=u.z+f.rz;f.y=footAt(f.x,f.z,u.y);f.yaw=yaw;f.sw=f.th=f.wait=0;f.ax=f.x;f.az=f.z;f.ay=f.y+rg.an});A.mode='stand';A.hy*=Math.exp(-dt*10);return}
 if(A.mode!=='go'&&sp>.45){A.mode='go';const d=[A.wx/sp,A.wz/sp],b=A.F.map(f=>(f.sw?-9:0)+(f.x-u.x)*d[0]+(f.z-u.z)*d[1]),i=b[0]<=b[1]?0:1;A.cy=Math.floor(A.cy)+1+moveAt(sp).down-(i?.5:0)} // the foot that is further back leaves first
 else if(A.mode==='go'&&sp<.36){for(const f of A.F)if(f.sw){f.sw=2;f.p=0;f.sx=u.x+f.rx;f.sz=u.z+f.rz;f.syaw=f.yaw;f.sth=f.th;f.sy=Math.max(0,f.ay-u.y-rg.an)}A.mode='stand'}
 if(A.mode==='go'){const G=A.G=moveAt(sp),d=[A.wx/sp,A.wz/sp],th=Math.atan2(A.mv[0],A.mv[1]);A.back=Math.abs(th)>(A.back?1.45:1.95);
  // hips turn towards the way they go, or away from it when backing up; the upper body stays on target
  const q=A.back?angWrap(th+Math.PI):th;A.hy+=(clamp(q*POISE.turn,-POISE.twist[0],gun?POISE.twist[1]:POISE.twist[0])-A.hy)*(1-Math.exp(-dt*10));const hw=yaw+A.hy,hx=Math.cos(hw),hz=-Math.sin(hw),fy=hw+(q-A.hy)*.45;A.cy+=G.rate*dt;
  A.F.forEach((f,i)=>{const ph=A.cy+(i?.5:0),n=Math.floor(ph),p=ph-n,ex=d[0]*G.F+hx*f.s*rg.hx*G.wide,ez=d[1]*G.F+hz*f.s*rg.hx*G.wide;
   if(f.sw!==1){const rx=f.x-u.x,rz=f.z-u.z,far=-(rx*d[0]+rz*d[1])>G.travel*(1-G.ahead)+.14||Math.hypot(rx,rz)>rg.leg*.98;
    if(p>=G.down||far||f.sw>1){const air=f.sw>1;f.sw=1;f.v0=Math.min(p,.94);f.n=n;f.sx=air?f.rx:f.ax-u.x;f.sz=air?f.rz:f.az-u.z;f.sy=Math.max(.02,(air?f.ay:f.ay)-(air?u.y:f.y));f.sth=f.th;f.syaw=f.yaw;f.y0=air?u.y:f.y;f.gr=(air?u.y:f.y)-u.y}
    else{f.p=p/G.down;f.rx=rx;f.rz=rz}}
   else if(n!==f.n){f.sw=0;f.x=u.x+ex;f.z=u.z+ez;f.y=footAt(f.x,f.z,u.y);f.yaw=fy+f.s*.09;f.p=p/G.down;f.rx=ex;f.rz=ez;footfall(u,f,sp)}
   if(f.sw===1){const v=clamp((p-f.v0)/(1-f.v0),0,1),v2=v*v,v3=v2*v,m=-Math.min(1.35,(1-G.down)/G.down)*(A.back?.3:1),h=(v3-2*v2+v)*m+(3*v2-2*v3)+(v3-v2)*m; // leaves and lands moving back with the ground
    f.p=v;f.rx=f.sx+(ex-f.sx)*h;f.rz=f.sz+(ez-f.sz)*h;f.gr=(f.gr||0)+(footAt(u.x+f.rx,u.z+f.rz,u.y)-u.y-(f.gr||0))*(1-Math.exp(-dt*lerp(16,40,v)));f.yaw=f.syaw+angWrap(fy+f.s*.09-f.syaw)*smooth(.1,.8,v)}})}
 else{const slow=Math.abs(A.yr)<.35&&sp<.12,busy=A.F.some(f=>f.sw);let hy=0;
  A.F.map(f=>{const q=stanceOf(f.s,A.cr,gun,rg),x=u.x+q[0]*c+q[1]*s,z=u.z-q[0]*s+q[1]*c,ty=yaw+q[2];return{f,x,z,ty,e:Math.hypot(x-f.x,z-f.z),a:Math.abs(angWrap(ty-f.yaw))}}).sort((a,b)=>b.e+b.a*.3-a.e-a.a*.3).forEach(({f,x,z,ty,e,a},k)=>{
   if(f.sw){f.p+=dt/clamp(st.time-Math.abs(A.yr)*.022,.15,st.time);if(f.sw===3){f.sw=2;f.p=0;f.sx=u.x+f.rx;f.sz=u.z+f.rz;f.syaw=f.yaw;f.sth=0;f.sy=0}
    if(f.p>=1){f.sw=0;f.x=x;f.z=z;f.y=footAt(x,z,u.y);f.yaw=ty;f.wait=0;f.th=0}else{const h=smooth(0,1,f.p);f.x=f.sx+(x-f.sx)*h;f.z=f.sz+(z-f.sz)*h;f.yaw=f.syaw+angWrap(ty-f.syaw)*h;f.y=footAt(f.x,f.z,u.y)}}
   else{f.wait=slow&&(e>st.settle||a>st.settleTurn)?f.wait+dt:0;if(a>1.35){f.yaw=ty-angWrap(ty-f.yaw)*1.35/a}
    if((e>st.far||a>st.turn||f.wait>st.wait)&&(!busy||k===0&&e>.4)&&!A.F.some(o=>o!==f&&o.sw&&o.p<.7)){f.sw=2;f.p=0;f.sx=f.x;f.sz=f.z;f.syaw=f.yaw;f.sth=0;f.sy=0}}
   f.rx=f.x-u.x;f.rz=f.z-u.z;hy+=angWrap(f.yaw-yaw-stanceOf(f.s,A.cr,gun,rg)[2])*.5});
  const tgt=clamp(hy*.62,-.9,.9);A.hy+=(tgt-A.hy)*(1-Math.exp(-dt*12))}}
// a foot comes down: the sound of that very step, and a little dust under runners close to the camera
function footfall(u,f,sp){if(typeof S==='undefined'||!S||S.over||!S.units||u.swim||u.down)return;
 if(u===S.p){S.stepT=.6;ownStep(u,sp)}else if(sp>2&&!u.crouch&&S.units.includes(u)){const d=Math.hypot(u.x-S.p.x,u.z-S.p.z);if(d<28){u.foot=.6;footSound(u,sp,d)}}
 if(sp<5||S.parts.length>900)return;const e=CAM.eye;if(!e||Math.abs(u.x-e[0])>26||Math.abs(u.z-e[2])>26||f.y>ground(f.x,f.z)+.06||f.y<.1)return;
 for(let i=0;i<2;i++)S.parts.push({p:[f.x+rnd(-.05,.05),f.y+.04,f.z+rnd(-.05,.05)],v:[-A_(u.mvx)*.05+rnd(-.35,.35),rnd(.25,.7),-A_(u.mvz)*.05+rnd(-.35,.35)],life:.45,max:.45,size:rnd(.09,.17),col:[.62,.56,.42,.16],add:0,g:-.2,drag:3,grow:1})}
const A_=v=>v||0;

// ---------- joints and bones
// smallest rotation that turns unit vector a into b, as a 4x4
function turn(a,b){const v=V3.cross(a,b),c=V3.dot(a,b),k=1/(1+Math.max(c,-.995));return M4.basis([0,0,0],[v[0]*v[0]*k+c,v[1]*v[0]*k+v[2],v[2]*v[0]*k-v[1]],[v[0]*v[1]*k-v[2],v[1]*v[1]*k+c,v[2]*v[1]*k+v[0]],[v[0]*v[2]*k+v[1],v[1]*v[2]*k-v[0],v[2]*v[2]*k+c])}
const inRot=(M,v)=>V3.norm([M[0]*v[0]+M[1]*v[1]+M[2]*v[2],M[4]*v[0]+M[5]*v[1]+M[6]*v[2],M[8]*v[0]+M[9]*v[1]+M[10]*v[2]]);
const shift=(x,y,z)=>M4.trs(x,y,z,0,0,0,1,1,1),at0=(M,p)=>{const Q=M.slice();Q[12]=p[0];Q[13]=p[1];Q[14]=p[2];return Q};
const ARM0=[1,-1].map(s=>[s*BD.dir[0],BD.dir[1],0]);
// put a bone: R turns it, p is where its joint is now, r where that joint is in the rest pose
function setBone(BM,slot,R,p,r){const o=slot*16;for(let c=0;c<3;c++){BM[o+c*4]=R[c*4];BM[o+c*4+1]=R[c*4+1];BM[o+c*4+2]=R[c*4+2];BM[o+c*4+3]=0;BM[o+12+c]=p[c]-(R[c]*r[0]+R[4+c]*r[1]+R[8+c]*r[2])}BM[o+15]=1}
const bonePt=(BM,slot,p)=>{const o=slot*16;return[BM[o]*p[0]+BM[o+4]*p[1]+BM[o+8]*p[2]+BM[o+12],BM[o+1]*p[0]+BM[o+5]*p[1]+BM[o+9]*p[2]+BM[o+13],BM[o+2]*p[0]+BM[o+6]*p[1]+BM[o+10]*p[2]+BM[o+14]]};
// a rotation as a quaternion, and the one half way between two
function quatOf(m){const a=m[0],b=m[5],c=m[10],tr=a+b+c;if(tr>0){const s=Math.sqrt(tr+1)*2;return[(m[6]-m[9])/s,(m[8]-m[2])/s,(m[1]-m[4])/s,s/4]}
 if(a>b&&a>c){const s=Math.sqrt(1+a-b-c)*2;return[s/4,(m[4]+m[1])/s,(m[8]+m[2])/s,(m[6]-m[9])/s]}if(b>c){const s=Math.sqrt(1+b-a-c)*2;return[(m[4]+m[1])/s,s/4,(m[9]+m[6])/s,(m[8]-m[2])/s]}
 const s=Math.sqrt(1+c-a-b)*2;return[(m[8]+m[2])/s,(m[9]+m[6])/s,s/4,(m[1]-m[4])/s]}
function halfRot(A,B){const p=quatOf(A),q=quatOf(B),k=p[0]*q[0]+p[1]*q[1]+p[2]*q[2]+p[3]*q[3]<0?-1:1;let x=p[0]+q[0]*k,y=p[1]+q[1]*k,z=p[2]+q[2]*k,w=p[3]+q[3]*k;const l=Math.hypot(x,y,z,w)||1;x/=l;y/=l;z/=l;w/=l;
 return[1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),0,2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),0,2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y),0,0,0,0,1]}
// upper arm and forearm from joint positions: the parent's turn is carried down the limb so sleeves never twist
function armBones(BM,i,C,J0,J1,J2,r0,r1){const d1=inRot(C,V3.sub(J1,J0)),d2=inRot(C,V3.sub(J2,J1)),q1=turn(ARM0[i],d1),U=M4.mul(C,q1),L=M4.mul(C,M4.mul(turn(d1,d2),q1));setBone(BM,BONE.arm+i,U,J0,r0);setBone(BM,BONE.fore+i,L,J1,r1);setBone(BM,BONE.shoulder+i,halfRot(C,U),J0,r0);setBone(BM,BONE.elbow+i,halfRot(U,L),J1,r1)}
// thigh and shin share the knee's hinge, so kneecaps face the way the knee bends
function legBones(BM,i,F,hip,knee,ank,pole,rg){const s=i?-1:1,D=V3.sub(ank,hip),X=V3.norm(V3.cross(pole,D)),Y=V3.norm(V3.sub(hip,knee)),y=V3.norm(V3.sub(knee,ank)),T=M4.basis([0,0,0],X,Y,V3.cross(X,Y)),N=M4.basis([0,0,0],X,y,V3.cross(X,y)),h0=[s*rg.hx,rg.hy,0],k0=[s*rg.kn0[0],rg.kn0[1],0];
 setBone(BM,BONE.thigh+i,T,hip,h0);setBone(BM,BONE.shin+i,N,knee,k0);setBone(BM,BONE.hip+i,halfRot(F,T),hip,h0);setBone(BM,BONE.knee+i,halfRot(T,N),knee,k0)}
function handAt(W,fing,palm,grip,along=.072,back=.026){const Y=V3.mul(V3.norm(fing),-1);let Z=V3.sub(palm,V3.mul(Y,V3.dot(palm,Y)));Z=V3.norm(Z);const X=V3.cross(Y,Z);return M4.mul(W,M4.basis(V3.add(V3.add(grip,V3.mul(Y,along)),V3.mul(Z,-back)),X,Y,Z))}
// legs that do not stand on anything: [hip bend, knee bend, out to the side] for one leg
function legFree(u,A,s,t,o){const{st,fx,dv,fl,sat}=o;if(sat)return[1.42,1.5,.12];
 if(st==='fall'){const kick=(1-fx)*Math.sin(t*9+s*1.7)*.5,w=Math.sin(t*11.3+s*2.1)*fl*2;return[lerp(-.3,-.06,dv)+kick*.6+w,lerp(1.35,.12,dv)+kick+w*.6,lerp(.42,.07,dv)]}
 if(st==='glide'){const w=Math.sin(t*1.9+s)*.07;return s>0?[.26+w,.42+w,.05]:[.02-w,.34,.05]}
 // a jump: the leading knee drives up and the other leg trails; both reach down for the ground before landing
 const r=smooth(-5,4.5,A.vy||0),lead=(s>0?0:1)===(A.lead||0),top=clamp(1-Math.abs(A.vy||0)/5,0,1),run=smooth(1,6,A.sp);return lead?[lerp(.34,.95+.25*run,r)+top*.12,lerp(.42,1.45,r)+top*.2,.05]:[lerp(.1,-.3-.3*run,r)+top*.28,lerp(.36,.4+.55*run,r)+top*.5,.06]}

// ---------- the pose: every bone, the weapon and both hands, for this moment. Kept in A.B until the time changes.
function motionPose(u,A,rg,t,o,MDL){const B=A.B||(A.B={BM:new Float32Array(NBONE*16),foot:[null,null],hand:[null,null],grip:[true,true]}),BM=B.BM;
 if(!u.dead)A.dead=null;if(u.dead){if(!A.rag&&!A.dead&&(!B.C||t-(A.tt??-9)>.3)){u.dead=false;motionPose(u,A,rg,t,o,MDL);u.dead=true} // not seen lately: work out how they stood, then let them fall (skins/ragdoll.js)
  if(A.rag||typeof clipDie!=='function'||!clipDie(u,A,rg,t,B))ragPose(u,A,rg,t,B,MDL);return}
 A.rag=null;moveStep(u,A,rg,t);const EM=typeof emotePose==='function'?emotePose(u,A,rg,t):null,ew=EM?EM.w:0,em=!!EM&&(!!u.emo||ew>.5),mx=(a,b)=>a+(b-a)*ew; // em: hands are free, no weapon
 const st=u.state,sat=!!u.veh,yaw=sat?u.veh.yaw:u.yaw+(A.fd||0)+(EM?angWrap(EM.spin)*ew:0),w=u.slots&&u.slots[u.cur],wn=w?w.n:'pickaxe',g=GUN[wn],chan=st==='ground'&&u.chan&&!sat,onG=st==='ground'&&!u.air&&!sat,K=rg.skel;
 const gun=!!g&&!em&&!sat&&!chan&&!u.down&&(st==='ground'||st==='air'),inAir=!onG&&!sat&&st!=='fall'&&st!=='glide',go=onG?smooth(.2,1.5,A.sp):0,G=A.G&&A.mode==='go'?A.G:moveAt(0),runK=smooth(3.5,7.5,A.sp)*(onG?1:0),cr=A.cr,sl=A.sl,dn=A.dn,sm=A.sm,ad=A.ad,mvx=A.mv[0],mvz=A.mv[1],id=(u.id||0)+(A.ph||0)*.01;
 const PK=!g&&!em&&A.swing>0&&!sat&&!chan?kfv(1-A.swing,ANIM_PICK):null,br=Math.sin(A.bp),bk=1+A.ex*1.6,cy=A.cy,wave=(k,o)=>Math.cos(TURN*(k*cy-o)),aim=sat?0:clamp(u.pitch,-1.1,1.1);
 // falling out of the ship, diving, gliding
 let rx=0,rz=0,fx=1,dv=0,fl=0;if(st==='fall'){fx=u.exitT!=null?clamp((t-u.exitT)/FALLA.exit,0,1):1;const dt=A.dt;A.dv=(A.dv||0)+((u.dive?1:0)-(A.dv||0))*Math.min(1,dt*FALLA.ease);dv=A.dv;
  const c=Math.cos(yaw),s=Math.sin(yaw),lv=(u.vx||0)*c-(u.vz||0)*s;A.fb=(A.fb||0)+(clamp(-lv*FALLA.bank,-FALLA.bankMax,FALLA.bankMax)*fx-(A.fb||0))*Math.min(1,dt*2.5);fl=FALLA.flutter*(1+dv*1.5);const e=1-Math.pow(1-fx,3),ob=fx<1?Math.sin(fx*Math.PI)*.25:0; // out of the bay: upright, rolling forward into the arch with a little overshoot
  rx=lerp(.2,FALLA.arch,e)+ob+dv*FALLA.dive+Math.sin(t*7.3)*fl*.5;rz=A.fb+(1-fx)*Math.sin(t*8.5+id)*FALLA.tumble+Math.sin(t*5.9+id)*fl}
 const y0=u.y+(onG?A.oy:0),R=sat?M4.mul(u.veh.M,(p=>shift(p[0],p[1]-.62,p[2]))(u.seat?u.veh.T.pseats[u.seat-1]:u.veh.T.seat)):st==='fall'?M4.mul(M4.trs(u.x,u.y+1,u.z,yaw,rx,rz,1,1,1),shift(0,-1,0)):M4.trs(u.x,y0,u.z,yaw,0,0,1,1,1);

 // ---- hips: how high, how far over the planted foot, how they turn, tilt and drop with the stride
 const F0=A.F[0],F1=A.F[1],hw=A.hy,hs=Math.sin(hw),hc=Math.cos(hw),cw=Math.cos(yaw),sw=Math.sin(yaw),fwd=f=>{const lx=f.rx*cw-f.rz*sw,lz=f.rx*sw+f.rz*cw;return lx*hs+lz*hc},span=onG?clamp(fwd(F0)-fwd(F1),-1.1,1.1):0,mid=G.down*.5;
 const wt=onG?Math.tanh(Math.sin(t*.42+id*2.1)*2.2)*(1-go)*(1-cr)*(1-sm)*(1-ad)*(gun?.3:1):0, // standing: the weight rests on one leg, then the other
  roll0=(POISE.hipRoll*wave(1,mid))*go*(1-sm)+wt*.055,swx=POISE.sway*wave(1,mid)*go*(1-runK*.45)+wt*.03,low=lerp(.03,G.down*.45,smooth(2,4.5,A.sp));
 const bounce=-(G.bounce||0)*wave(2,low*2)*go,standW=gun&&onG?.016:0;
 let hipY=sat?.62:rg.stand-(cr*POISE.crouch+G.low*go)*rg.legK-standW;
 if(sl>.01)hipY=lerp(hipY,.36*rg.legK,sl);if(dn>.01)hipY=lerp(hipY,rg.th+.07,dn);if(onG){const pdT=clamp(Math.min(F0.y,F1.y)-u.y,-.3,.05)*(1-sl);A.pd+=(pdT-A.pd)*(1-Math.exp(-A.dt*12));hipY+=A.pd+clamp(A.hs,-.34*rg.legK,.05)}if(sm>.01)hipY=lerp(hipY,rg.stand+.02+.15*smooth(.3,1.6,A.sp)+Math.sin(t*1.7+id)*.025,sm); // the water line is 1.35 m above u.y
 // never higher than the planted legs can reach
 if(PK)hipY-=PK[7];let hipT=hipY+bounce,over=0;if(onG&&sl<.5&&dn<.5&&sm<.5)for(const f of A.F){if(f.sw)continue;const free=A.mode==='go'?smooth(.6,1,f.p):0,behind=(f.rx*A.wx+f.rz*A.wz)<0!==A.back,rel=footRoll(K.foot[f.s>0?0:1],rg.an,footPitch(A,f,G,cr)+(A.mode==='go'?(behind?.4:-.25):0)),ly=f.y+rg.an+rel[1]-y0,lx=f.rx*cw-f.rz*sw-f.s*rg.hx*hc-swx,lz=f.rx*sw+f.rz*cw+f.s*rg.hx*hs+rel[0];
  over=Math.max(over,(hipT-(rg.hip-rg.hy)-ly-Math.sqrt(Math.max(.04,rg.reach*rg.reach-lx*lx-lz*lz)))*(1-free))}
 A.hc=(A.hc||0)+(over-(A.hc||0))*(1-Math.exp(-A.dt*(over>(A.hc||0)?34:9)));hipT-=A.hc;if(ew)hipT=mx(hipT,EM.hip[1]+A.pd);
 let lean=0,roll=0;if(onG){lean=G.lean*go*(mvz>0?mvz:mvz*.45)+A.lp*(1-cr*.5)+cr*.3+ANIM2.adsLean*(gun?ad:0)+clamp(-A.hs,0,.3)*1.1;roll=-mvx*go*.055*(1-cr*.5)+A.lr}
 else if(sat)lean=u.veh.T.lean;else if(st==='glide')lean=-.05+Math.sin(t*1.3)*.03;else if(inAir)lean=.05+.1*clamp(A.vy/7,-1,1)+A.lp*.5+.08*smooth(1,7,A.sp);
 lean+=(PK?PK[6]:0)+A.hf*.5;roll-=A.hs2*.4;if(sl>.01)lean=lerp(lean,-.42,sl);if(dn>.01)lean=lerp(lean,Math.acos(clamp((rg.ua+rg.fa+.045-rg.th-.07)/(rg.sy-rg.hip),-.12,.55)),dn);const swim=sm*smooth(.3,1.6,A.sp);if(sm>.01)lean=lerp(lean,lerp(.12,1.12,swim),sm);
 const hipTurn=onG?hw-POISE.hipYaw*span*(1-sm)+(gun?-.1*(1-go):0):0,pz=onG?-lean*.1*go-cr*.05-clamp(-A.hs,0,.3)*.25:0;
 const E0=EM||{hip:[0,0,0],pel:[0,0,0],ch:[0,0,0]},F=M4.mul(R,M4.trs(mx(swx,E0.hip[0]),hipT,mx(pz,E0.hip[2]),mx(hipTurn,E0.pel[0]),mx(lean*(sat||dn>.5||sm>.5?1:.38)+cr*.1,E0.pel[1]),mx(roll0+roll*.5,E0.pel[2]),1,1,1));
 // ---- upper body: its bounce follows the hips a moment later; the shoulders turn against them
 const lagB=-(G.bounce||0)*.85*wave(2,low*2+.1)*go,tw=gun?POISE.gunYaw*(1-.6*A.run)*(1-sl*.3):0,cnt=onG?POISE.hipYaw*span*(gun?POISE.gunCounter:POISE.counter)*(1-sm):0;
 const U=M4.mul(R,M4.trs(mx(swx*.6,E0.hip[0]),hipT-(bounce-lagB)*(1-ew),mx(pz,E0.hip[2]),A.hk?A.hit*.1*A.hk:0,mx(lean-aim*.42*(1-dn),E0.ch[1]),mx(roll-(onG?.022*wave(1,mid)*go:0),E0.ch[2]),1,1,1));
 const C=M4.mul(U,M4.trs(0,0,0,mx(tw+cnt+(PK?PK[5]:0)+A.hs2*.3+(onG?A.gy*.22:0),E0.ch[0]),-.007*br*bk+(gun?-.06*clamp(A.rs||0,-.6,1.8):0)+(onG?.018*wave(2,low*2+.2)*go:0),onG?-.5*roll0:0,1,1,1)),orgF=[F[12],F[13],F[14]],orgU=[C[12],C[13],C[14]],r0=[0,rg.hip,0];
 setBone(BM,BONE.pelvis,F,orgF,r0);setBone(BM,BONE.chest,C,orgU,r0);setBone(BM,BONE.waist,halfRot(F,C),V3.lerp(orgF,orgU,.5),r0);

 // ---- legs
 const free=!onG||A.airK>.01||dn>.01||sm>.01,O={st,fx,dv,fl,sat};
 for(let i=0;i<2;i++){const s=i?-1:1,f=A.F[i],sk=K.foot[i],hip=M4.pt(F,[s*rg.hx,rg.hy-rg.hip,0]),toeOut=Math.atan2(sk.bx-s*rg.hx,Math.max(.03,sk.ball));let ank=null,pole=null,th=0,fy=f.yaw,tb=0,sp=0,sr=0;
  if(onG){ // standing on it, or swinging over it
   const kd=[Math.sin(yaw+hw),Math.cos(yaw+hw)],sd=[Math.cos(yaw+hw),-Math.sin(yaw+hw)],out=s*(.13+cr*.22+(1-go)*.05);pole=[kd[0]+sd[0]*out+Math.sin(fy)*.35*(1-go),0,kd[1]+sd[1]*out+Math.cos(fy)*.35*(1-go)];
   if(f.sw){const v=f.p,G2=A.mode==='go'?G:null,lift=G2?G2.lift*(1-cr*.4)*(A.back?.6:1):POISE.step.lift,land=G2?landPitch(A,G2):0,rl=footRoll(sk,rg.an,land),e=smooth(0,1,v),gy=G2?f.gr+u.y:f.y; /* the ground right under the passing foot, seen from the body: on a slope both move up or down together */
    ank=[u.x+f.rx,gy+(G2?lerp(f.sy,rg.an+rl[1],e):rg.an+f.sy*(1-e))+lift*Math.sin(Math.PI*Math.pow(v,G2?lerp(.92,.78,runK):1)),u.z+f.rz];
    const kn=ik(hip,ank,rg.th,rg.sh,pole)[0],shin=Math.atan2((kn[0]-ank[0])*kd[0]+(kn[2]-ank[2])*kd[1],Math.max(.05,kn[1]-ank[1])); // the foot hangs from the shin while it passes, then gets ready to land
    th=f.sth*(1-smooth(0,.34,v))+(shin*lerp(.35,.92,runK)+.06)*smooth(0,.34,v)*(1-smooth(.6,.97,v))+land*smooth(.6,.97,v);if(!G2)th=f.sth*(1-e)+.25*Math.sin(Math.PI*v);tb=-Math.max(0,f.sth)*(1-smooth(0,.22,v))}
   else{th=footPitch(A,f,G,cr);const at=a=>{const rl=footRoll(sk,rg.an,a);return[u.x+f.rx+Math.sin(fy)*rl[0],f.y+rg.an+rl[1],u.z+f.rz+Math.cos(fy)*rl[0]]},off=q=>V3.len(V3.sub(q,hip))-rg.reach;ank=at(th);
    if(off(ank)>0){let lo=th,hi2=(hip[0]-ank[0])*Math.sin(fy)+(hip[2]-ank[2])*Math.cos(fy)>-.03?Math.max(th,1.2):Math.min(th,-.6);for(let k=0;k<7;k++){const m=(lo+hi2)/2;if(off(at(m))>0)lo=m;else hi2=m}th=hi2;ank=at(th)}tb=-clamp(th,0,.95)}
   [sp,sr]=footSlope(u,A,f,fy-toeOut);ank[1]+=A.oy*.6+rg.an*(1/(Math.cos(sp)*Math.cos(sr))-1);f.ax=ank[0];f.az=ank[2];f.ay=ank[1];f.th=th}
  if(sl>.01&&onG){const q=SLIDEFEET(rg)[i],p=M4.pt(R,[q[0],s>0?.13:.1,q[1]]),P2=M4.vec(R,s>0?[.1,1,.5]:[-1,.55,.6]);ank=V3.lerp(ank,p,sl);pole=V3.lerp(V3.norm(pole),V3.norm(P2),sl);th=lerp(th,s>0?-.5:.75,sl);fy+=angWrap(yaw+(s>0?0:-.7)-fy)*sl;tb*=1-sl}
  if(ew&&onG){const q=EM.ft[i],rl=footRoll(sk,rg.an,q[4]),ey=yaw+q[3],p=M4.pt(R,[q[0],0,q[1]]);p[0]+=Math.sin(ey)*rl[0];p[2]+=Math.cos(ey)*rl[0];p[1]=footAt(p[0],p[2],u.y)+rg.an+rl[1]+q[2];ank=V3.lerp(ank,p,ew);pole=V3.lerp(V3.norm(pole),V3.norm(M4.vec(R,EM.kn[i])),ew);th=mx(th,q[4]);fy+=angWrap(ey-fy)*ew;tb=mx(tb,q[2]<.03?-clamp(q[4],0,.95):0)}
  if(free){let[a,k,side]=legFree(u,A,s,t,O),W=!onG?1:A.airK;const Q=sat||st==='fall'?R:F;let P2=M4.vec(R,[s*.14,0,1]),q=null,tk=null;
   if(dn>.01&&onG){const c2=Math.sin(TURN*(cy*.5+(i?.5:0)))*.13*smooth(.1,.6,A.sp);W=Math.max(W,dn);q=M4.pt(R,[s*(rg.hx+.03),.075,-rg.sh*.94+c2]);P2=M4.vec(R,[s*.1,-1,.55]);tk=1.42}
   else if(sm>.01&&onG){W=Math.max(W,sm);const c2=Math.sin(t*7+i*Math.PI)*.2,c3=Math.sin(t*3.1+i*Math.PI)*.35;a=lerp(.35+c3,-.12+c2,swim);k=lerp(.75-c3*.6,.28+Math.max(0,c2),swim)}
   if(!q){const td=M4.vec(Q,V3.norm([s*side,-Math.cos(a),Math.sin(a)])),sd=M4.vec(Q,V3.norm([s*side*.5,-Math.cos(a-k),Math.sin(a-k)]));const kn=V3.add(hip,V3.mul(td,rg.th));q=V3.add(kn,V3.mul(sd,rg.sh));P2=V3.add(V3.sub(kn,V3.lerp(hip,q,.5)),V3.mul(P2,.05));tk=(sat?.05:st==='fall'?rx:0)+(sat?0:(k-a)*.8+(inAir?.25+.35*smooth(-1,3,A.vy):.2))}
   ank=ank?V3.lerp(ank,q,W):q;pole=pole?V3.lerp(V3.norm(pole),V3.norm(P2),W):P2;th=lerp(th,tk,W);fy=onG?fy:yaw+s*.08;tb*=1-W;sp*=1-W;sr*=1-W;if(!onG){f.rx=ank[0]-u.x;f.rz=ank[2]-u.z;f.ay=ank[1];f.ax=ank[0];f.az=ank[2];f.yaw=fy;f.th=th}}
  const D=V3.sub(ank,hip),l=V3.len(D);if(l>rg.reach){ank=V3.add(hip,V3.mul(D,rg.reach/l))}const J=ik(hip,ank,rg.th,rg.sh,pole),knee=J[0];ank=J[1];legBones(BM,i,F,hip,knee,ank,pole,rg);
  sp*=(1-sl)*(1-ew);sr*=(1-sl)*(1-ew);const Fm=M4.trs(ank[0],ank[1],ank[2],fy-toeOut,th-sp,sr,1,1,1);B.foot[i]=M4.trs(ank[0],ank[1],ank[2],fy,th-sp,sr,1,1,1);setBone(BM,BONE.foot+i,Fm,ank,[s*rg.hx,rg.an,0]);const b0=[sk.bx,.03,sk.ball];setBone(BM,BONE.toe+i,M4.trs(0,0,0,fy-toeOut,th+tb-sp,sr,1,1,1),bonePt(BM,BONE.foot+i,b0),b0)}

 // ---- weapon and hands
 const kick=clamp(A.rs||0,-.6,1.8),run=A.run,arc=Math.sin(Math.PI*clamp(ad,0,1)),lagY=clamp(-(A.yr||0)*ANIM2.lag,-.16,.16);let Wm=null,HR=null,HL=null,gripR=true,gripL=true,foodN=null;const sway=go*(1-ad*.7);
 if(sat){if(g){const dy=angWrap(u.yaw-yaw);Wm=M4.mul(U,M4.trs(-.16,.42,.3-kick*.06,clamp(dy,-1.9,1.9),-clamp(u.pitch,-.9,.9)*.8-kick*.2,0,1,1,1))}
  const sM=u.seat?null:u.veh.stM,h=u.veh.T.hands;if(sM){HR=handAt(sM,[0,.35,1],[.5,-1,.2],[-h,0,0]);HL=handAt(sM,[0,.35,1],[-.5,-1,.2],[h,0,0])}else{HR=handAt(U,[.1,-.35,1],[0,-1,-.2],[-.17,.13,.36],.05,.03);HL=handAt(U,[-.1,-.35,1],[0,-1,-.2],[.17,.13,.36],.05,.03);gripR=gripL=false}}
 else if(st==='fall'){const fa=(1-fx),wv=k=>Math.sin(t*12.7+k)*fl*1.5,hp=sd=>[sd*lerp(.58,.3,dv)+fa*Math.sin(t*8+sd)*.25+wv(sd),lerp(.72,-.28,dv)+fa*Math.sin(t*9.5+sd*2)*.3+wv(sd+1),lerp(-.1,-.2,dv)+fa*.25+wv(sd+2)];
  HR=handAt(U,[-1,.12,0],[0,-.2,1],hp(-1));HL=handAt(U,[1,.12,0],[0,-.2,1],hp(1));gripR=gripL=false}
 else if(st==='glide'){HR=handAt(U,[0,1,.35],[0,-.3,1],[-.26,1.0,.06]);HL=handAt(U,[0,1,.35],[0,-.3,1],[.26,1.0,.06])}
 else if(u.down&&onG){const q=s=>{const c2=Math.sin(TURN*(cy*.5+(s>0?.5:0)))*.16*smooth(.1,.6,A.sp);return M4.pt(R,[s*.21,.03,.5*rg.legK+.07+c2])},hd=s=>{const p=q(s),M=handAt(R,[0,-.15,1],[0,-1,-.1],[0,0,0],0,0);return at0(M,p)};HR=hd(-1);HL=hd(1);gripR=gripL=false}
 else if(sm>.5){const c2=(t*.75+id)%1,p=smooth(0,.55,c2)-smooth(.6,1,c2),hp=sd=>swim>.4?[sd*lerp(.1,.46,p),lerp(.92,.5,p),lerp(.2,.12,p)]:[sd*(.36+.1*Math.sin(t*2.6+sd)),.34,.3+.06*Math.cos(t*2.6)];HR=handAt(U,[-.3,.9,.2],[0,-.3,1],hp(-1));HL=handAt(U,[.3,.9,.2],[0,-.3,1],hp(1));gripR=gripL=false} // breast stroke, or treading water
 else if(chan&&u.chan.k==='food'&&typeof FOOD!=='undefined'&&FOOD[u.chan.food]){foodN=u.chan.food;HR=foodPose(U,u.chan,FOOD[foodN]);gripR=true;HL=handAt(U,[.08,-1,.05],[-1,0,.1],[.25,.02,.07]);gripL=false}
 else if(chan){const q=Math.sin(t*5)*.015;HL=handAt(U,[-.7,.1,.5],[0,1,0],[.05,.27+q,.31]);HR=handAt(U,[.7,-.1,.6],[.2,-1,0],[-.03,.33-q,.33]);gripR=false}
 else if(em){const X=EM.ground?R:C;HR=handAt(X,EM.RF,EM.RP,EM.R,.05,.02);HL=handAt(X,EM.LF,EM.LP,EM.L,.05,.02);gripR=gripL=EM.fist}
 else if(!g){ // pickaxe in the right hand; both arms swing against the legs, bent and high when running
  const M=PK||[0,0,0,0,0,0,0,0,0],on=PK?1:0,q=wave(1,-.02)*go*(1-on*.85),se=(A.swc||0)**2,rk=runK,arm=(sd,k)=>{const f=k*.5+.5;return[sd*lerp(lerp(.27,.2,f),lerp(.27,.13,f),rk),lerp(lerp(-.05,.02,f*f),lerp(.1,.38,f*f),rk)+.012*br*bk*.3,lerp(lerp(-.1,.2,f),lerp(-.24,.33,f),rk)]};
  const a=arm(-1,q),i2=1-go,sh=i2*(1-on)*smooth(2.2,3.4,A.still),low=i2*(1-on)*(1-sh); // carried low, head forward; after a few idle seconds it goes up on the shoulder
  Wm=M4.mul(U,M4.trs(lerp(a[0],-.235,i2)+M[3]+.02*sh,lerp(a[1]+.05,.17,i2)+M[0]-se*.25-.1*low+.13*sh,lerp(a[2]+.02,.24,i2)+M[1]-.03*sh,.12*(1-on)*(1-sh)+M[4],lerp(.15,-.35+.45*q,go*rk)+M[2]+q*.12+se*.9+.42*low-1.02*sh,lerp(0,-.25,go*rk)*(1-on)+.1*low,1,1,1));
  const b=arm(1,-q);HL=handAt(U,[lerp(.02,-.25,rk*go),lerp(-.92,-.35,rk*go),.3+rk*go*(.35-q*.5)],[-1,0,.1],[lerp(.285,b[0],go)+M[5]*.15,lerp(-.03,b[1],go)+M[0]*.25,lerp(.06,b[2],go)-M[5]*.35]);gripL=runK*go>.6;
  if(PK&&PK[8]>.01){const G2=handAt(Wm,[.1,.25,1],[-1,0,.1],[0,-.2,-.006]),k=PK[8],Q=HL.slice();for(let c=0;c<16;c++)Q[c]=c>11?lerp(HL[c],G2[c],k):k>.5?G2[c]:HL[c];HL=Q;gripL=k>.5}}
 else{const s1=wave(1,.22),b2=-wave(2,low*2+.18)*.012*sway,b1=s1*lerp(.014,.024,run)*sway,hand=g.hand,rp=u.rl>0&&A.rlM>0?clamp(1-u.rl/A.rlM,0,1):-1,RK=rp>=0?kfv(rp,ANIM_RELOAD):[0,0,0,0,0],sw2=A.swc||0,se=sw2*sw2*(3-2*sw2),rn=run*(rp>=0?.3:1),idle=(1-go)*(1-ad)*onG,rest=idle*smooth(3,5,A.still);
  Wm=M4.mul(U,M4.trs(lerp(-.1,-.055,ad)+b1+rn*.05+RK[4]-lagY*.25+rest*.02,lerp(.385,.505,ad)+b2+.0045*br*bk*(1-ad*.5)-rn*.075+RK[0]-se*.3-arc*.02-rest*.07,(hand?.4:.255)-kick*(hand?.05:.075)-rn*(hand?.12:.02)+RK[1]-se*.08,rn*(hand?.15:.75)+lagY+s1*.05*rn+rest*.22,
   -aim*.56-lean*(1-.5*rn)-kick*(hand?.3:.15)+rn*(hand?.75:.42)+RK[2]+se*1.1+wave(2,low*2+.24)*.035*rn+rest*.3,rn*(hand?0:-.25)+RK[3]+kick*.07*(A.kr||0)+arc*(hand?.05:.14)+lagY*.5+s1*.07*rn-roll*.8,1,1,1))}
 // a converted character with its own arms: the gun stays at its right shoulder (a pistol or the pickaxe, held at arm's length, comes in with shorter arms),
 // and hands held against the body (gliding, falling, dead, riding along) keep their pose at its arm length
 if(rg!==RIG0&&!(u.down&&onG)&&!(em&&EM.ground)){const sD=q=>M4.pt(C,[q*BD.sx,BD.sy-BD.hip,0]),sR=q=>M4.pt(C,[q*rg.sx,rg.sy-rg.hip,rg.sz]),fit=(M,q,k)=>{if(!M)return M;const a=sD(q),b=sR(q),Q=M.slice();for(let c=0;c<3;c++)Q[12+c]=b[c]+(M[12+c]-a[c])*k;return Q};
  if(Wm)Wm=fit(Wm,-1,!g||g.hand?rg.armK:1);if(!(sat&&!u.seat&&u.veh.stM)){if(!foodN)HR=fit(HR,-1,rg.armK);HL=fit(HL,1,rg.armK)}}
 if(Wm){HR=handAt(Wm,[.12,-.3,1],[1,0,.12],[0,-.05,-.012]);if(g&&!(sat&&(g.hand||!u.seat))){const h=g.hold;HL=g.hand?handAt(Wm,[-.22,-.35,1],[-1,.15,.1],[.012,-.062,.012],.066,.03):handAt(Wm,[-.62,.12,.75],[.1,1,.05],[h[0],h[1]-.005,h[2]],.056,.03)}}
 // an emote starts from wherever the hands were
 if(em&&A.hOff){if(A.hOff===1)A.hOff=[HR,HL].map((M,i)=>{const b=B.hand[1-i],d=[b[12]-M[12],b[13]-M[13],b[14]-M[14]];return V3.len(d)<1.7?d:[0,0,0]});const k=1-smooth(0,.36,t-A.emT);[HR,HL].forEach((M,i)=>{for(let c=0;c<3;c++)M[12+c]+=A.hOff[i][c]*k});if(k<=0)A.hOff=0}
 // reload, the off hand: grip → magazine → pull it out and down → pouch on the belt → seat the new one → charging handle → grip
 let magAt=null,shellAt=null;const reloading=Wm&&g&&!sat&&!chan&&u.rl>0&&A.rlM>0;
 // shotguns load shell by shell: pouch on the belt -> loading port under the receiver -> thumb it in, four times
 if(reloading&&g.pel&&!g.hand){const rp=clamp(1-u.rl/A.rlM,0,1),h=g.hold,Wp=q=>M4.pt(Wm,q),n=4,q=clamp((rp-.1)/.8,0,1)*n,f=q-Math.min(n-1,Math.floor(q)),pouch=M4.pt(U,[.2,-.03,.13]),port=Wp([0,-.045,.12]),E2=x=>x*x*(3-2*x);
  let pos;if(rp<.1)pos=V3.add(Wp(h),V3.mul(V3.sub(port,Wp(h)),E2(rp/.1)));else if(rp>.9)pos=V3.add(port,V3.mul(V3.sub(Wp(h),port),E2((rp-.9)/.1)));
  else pos=f<.4?V3.add(port,V3.mul(V3.sub(pouch,port),E2(f/.4))):f<.85?V3.add(pouch,V3.mul(V3.sub(port,pouch),E2((f-.4)/.45))):V3.add(port,V3.mul(M4.vec(Wm,[0,0,1]),.03*Math.sin(Math.PI*(f-.85)/.15)));
  HL=(HL||handAt(Wm,[-.62,.12,.75],[.1,1,.05],h,.056,.03)).slice();HL[12]=pos[0];HL[13]=pos[1];HL[14]=pos[2];gripL=true;if(rp>.1&&rp<.9&&f>.22&&f<.92)shellAt=pos}
 else if(reloading&&!g.rocket){const rp=clamp(1-u.rl/A.rlM,0,1),mg=g.hand?[0,-.15,-.01]:[0,-.13,.1],h=g.hold,Wp=q=>M4.pt(Wm,q);
  const Q=[[0,Wp(h)],[.14,Wp(mg)],[.27,Wp([mg[0]+.03,mg[1]-.17,mg[2]-.05])],[.43,M4.pt(U,[.21,-.02,.13])],[.6,Wp([mg[0],mg[1]-.07,mg[2]])],[.7,Wp(mg)],[.83,Wp(g.hand?[-.02,.05,-.06]:[.035,.07,-.04])],[1,Wp(h)]];
  let i=1;while(i<Q.length-1&&rp>Q[i][0])i++;const a=Q[i-1],b=Q[i],x=clamp((rp-a[0])/(b[0]-a[0]),0,1),e=x*x*(3-2*x),pos=V3.add(a[1],V3.mul(V3.sub(b[1],a[1]),e));
  HL=HL||handAt(Wm,[-.62,.12,.75],[.1,1,.05],h,.056,.03);HL=HL.slice();HL[12]=pos[0];HL[13]=pos[1];HL[14]=pos[2];gripL=true;if(rp>.15&&rp<.69)magAt=pos}

 // ---- arms: the shoulders give a little towards what the hands reach for, then two-bone arms
 const sideV=M4.vec(R,[1,0,0]),fwdV=M4.vec(R,[0,0,1]),dnV=M4.vec(R,[0,-1,0]);
 for(let i=0;i<2;i++){const s=i?-1:1,Hm=s>0?HL:HR,up=s>0?gripL:gripR;let tH=[Hm[12],Hm[13],Hm[14]];const sr=[s*rg.sx,rg.sy-rg.hip,rg.sz],rel=inRotV(C,V3.sub(tH,M4.pt(C,sr))),al=rg.ua+rg.fa;
  const sh=M4.pt(C,[sr[0]-s*.014*clamp(rel[2]/al,0,1),sr[1]+.05*smooth(-.1,.9,rel[1]/al)+.0035*br*bk+(gun&&s<0?.012*ad:0)+(em?EM.sho*ew:0),sr[2]+.034*clamp(rel[2]/al,-.5,1)]);
  const pole=em?M4.vec(R,s>0?EM.eL:EM.eR):st==='glide'||st==='fall'?V3.add(V3.mul(sideV,s),V3.mul(fwdV,-.4)):u.down&&onG?V3.add(V3.mul(sideV,s*.5),V3.mul(fwdV,-1)):!g&&!sat&&!chan?V3.add(V3.add(V3.mul(dnV,.55),V3.mul(sideV,s*.45)),V3.mul(fwdV,-1)):V3.add(V3.add(dnV,V3.mul(sideV,s*(s>0?.35:.45))),V3.mul(fwdV,-.3));
  // the support hand on a long gun: if the arm cannot reach the fore grip, it holds the gun further back (up to 32 cm), not in the air in front of it
  if(s>0&&Wm&&g&&!g.hand&&gripL&&!(u.rl>0&&A.rlM>0)){const ax=V3.norm(M4.vec(Wm,[0,0,-1])),d=V3.sub(tH,sh),Rr=al*.985,dl=V3.len(d);if(dl>Rr){const b=V3.dot(d,ax),disc=b*b-(dl*dl-Rr*Rr);tH=V3.add(tH,V3.mul(ax,clamp(disc>=0?-b-Math.sqrt(disc):-b,0,.32)))}}
  const[E,H]=ik(sh,tH,rg.ua,rg.fa,pole);armBones(BM,i,C,sh,E,H,[s*rg.sh0[0],rg.sh0[1],rg.sh0[2]],[s*rg.el0[0],rg.el0[1],rg.el0[2]]);B.hand[i]=at0(Hm,H);B.grip[i]=up}

 // ---- head: it looks where they aim and stays level while the body works underneath; tucked to the stock when aiming
 const rlK=u.rl>0&&A.rlM>0&&gun?Math.sin(Math.PI*clamp(1-u.rl/A.rlM,0,1)):0,n0=[K.neck[0],K.neck[1]-.05,K.neck[2]],h0=[K.neck[0],K.neck[1]+.02,K.neck[2]];let H;
 if(st==='fall')H=M4.mul(C,M4.trs(0,0,0,Math.sin(t*1.1+id)*.15,lerp(-.75,-.35,dv),0,1,1,1));
 else{const look=u.down?.25:sat?.02:0,pitch=lerp(-aim*.82,-.15,sm*swim)+look-A.gp*(onG?1:0)+(gun?.07*ad+.3*rlK+.05*clamp(A.rs||0,0,1.5):0)-A.hf*.35+(chan&&u.chan.k!=='food'?.35:0)+(PK?PK[6]*.7:0)+(st==='glide'?.18:0)+.012*wave(2,low*2+.3)*go;
  H=M4.trs(0,0,0,(sat?u.yaw:yaw)+(onG?A.gy:0)+(sat?0:clamp((A.yr||0)*.03,-.12,.12)),pitch,(gun?-ANIM2.cheek*ad:0)+roll*.35-A.hs2*.3,1,1,1);
  if(ew)H=M4.trs(0,0,0,yaw+mx((onG?A.gy:0),EM.hd[0]),mx(pitch,EM.hd[1]),mx(0,EM.hd[2]),1,1,1);
  if(sat){const d=clamp(angWrap(u.yaw-yaw),-1.2,1.2);H=M4.mul(R,M4.trs(0,0,0,d,-clamp(u.pitch,-.7,.7)*.7,0,1,1,1))}}
 const nk=halfRot(C,H);setBone(BM,BONE.neck,nk,bonePt(BM,BONE.chest,n0),n0);setBone(BM,BONE.head,H,bonePt(BM,BONE.neck,h0),h0);

 Object.assign(B,{C,U,Wm,magAt,shellAt,foodN,wn,g,w,R,go,lean,head:MDL?null:M4.mul(at0(H,M4.pt(U,[gun?-.018*ad:0,.698-(gun?.012*ad:0)-.115,.005])),M4.trs(0,.115,.015,0,0,0,.94,.94,.94))});if(typeof clipPose==='function')clipPose(u,A,rg,t,B)}
const inRotV=(M,v)=>[M[0]*v[0]+M[1]*v[1]+M[2]*v[2],M[4]*v[0]+M[5]*v[1]+M[6]*v[2],M[8]*v[0]+M[9]*v[1]+M[10]*v[2]];
const landPitch=(A,G)=>A.back?.3:G.land;
// how a planted foot is tilted: heel first when walking, then flat, then up on the ball as the leg pushes off; the rear foot of a crouch rests on its toes
function footPitch(A,f,G,cr){if(A.mode!=='go')return f.s<0?.5*cr*(1-A.sl):0;const p=f.p,h=lerp(.52,.36,smooth(3,8,A.sp));return p<.16?landPitch(A,G)*(1-p/.16):p>h?G.push*(A.back?.45:1)*Math.pow(smooth(0,1,(p-h)/(1-h)*.92),1.15):0}

// ---------- drawing: the body with its bones, hands, weapon, mask and whatever is in the hands
const BPAL=new Float32Array(32);
// the same bones with the head drawn smaller round its own middle, for masks that go over a helmet
const BMIN=new Float32Array(NBONE*16);
function headInside(BM,h,k){BMIN.set(BM);const o=BONE.head*16,c=[0,h.top-MASK_FIT.eyes,h.c[2]],p=bonePt(BM,BONE.head,[c[0],c[1],c[2]-.03]);for(let i=0;i<3;i++){for(let j=0;j<3;j++)BMIN[o+j*4+i]*=k;BMIN[o+12+i]=p[i]-(BM[o+i]*c[0]+BM[o+4+i]*c[1]+BM[o+8+i]*c[2])*k}return BMIN}
drawUnit=function(P,u,t,lod){const o=u.look;if(!o||!o.skin)return;const MDL=!!(o.model&&typeof modelReady==='function'&&modelReady(o)),rg=rigOf(o,MDL),A=u.anim,hi=lod===0; // a converted character (and its own measurements) once its files have loaded
 if(A.poseT!==t||A.poseR!==rg||!A.B){motionPose(u,A,rg,t,o,MDL);A.poseT=t;A.poseR=rg}
 const B=A.B,BM=B.BM,{C,Wm,foodN,wn,g,w}=B,dead=u.dead,sat=!!u.veh&&!dead,col=o.gloves||o.skin;
 if(!MDL)for(let i=0;i<2;i++)drawMesh(P,bootMesh(hi,lod>1),B.foot[i],o.boots);
 if(lod<2)for(let i=0;i<2;i++){drawMesh(P,handMesh(B.grip[i]?'grip':'open',!!o.gloves,i===1,hi),B.hand[i],col);if(i&&foodN)drawFoodHeld(P,foodN,M4.mul(B.hand[i],foodInHand()))}
 // body: one draw, colours and fabrics from the outfit
 if(MDL)drawModelBody(P,o,lod,o.mask&&MASK_FIT.inside[o.mask]?headInside(BM,o.model.head,MASK_FIT.inside[o.mask]):BM);else{const pal=[[o.shirt,o.shirtM],[o.pants,o.pantsM],[o.skin,12],[dim(o.shirt,.86),o.shirtM]];pal.forEach(([c,mt],i)=>{BPAL[i*4]=c[0];BPAL[i*4+1]=c[1];BPAL[i*4+2]=c[2];BPAL[i*4+3]=mt});
  if(P.U.uB)gl.uniformMatrix4fv(P.U.uB.l,false,BM);if(P.U.uPal)gl.uniform4fv(P.U.uPal.l,BPAL);gl.uniform1f(P.U.uSk.l,1);drawMesh(P,bodyMesh(o.build||'m',o.sleeves!==false,hi,lod>1,o.pantsM===24),ID4);gl.uniform1f(P.U.uSk.l,0);
  const mesh=hi?lookHi(o):lookLo(o);if(mesh){drawMesh(P,mesh.torso,C);if(mesh.coat){const s2=Math.abs(Math.sin(A.cy*TURN))*B.go;drawMesh(P,mesh.coat,M4.mul(C,M4.mul(M4.trs(0,.08,0,0,-(sat?1.2:s2*.35)-B.lean*.6,0,1,1,1+s2*.3),shift(0,-.08,0))))}drawMesh(P,mesh.head,B.head)}}
 if(o.mask&&typeof drawMask==='function')drawMask(P,o,MDL?null:B.head,BM);
 if(lod<2&&Wm){if(B.shellAt){const M=Wm.slice(),p=B.shellAt;M[12]=p[0];M[13]=p[1]-.012;M[14]=p[2];drawMesh(P,shellMesh(),M)}if(B.magAt){const M=Wm.slice(),p=B.magAt;M[12]=p[0];M[13]=p[1]-.02;M[14]=p[2];drawMesh(P,magMesh(),M)}}
 if(Wm&&!dead){drawMesh(P,(lod>1?MB.wl:MB.w)[wn],Wm);const ac=(lod>1?MB.accl:MB.acc)[wn];if(ac){const rc=g?RAR[w.r||0].c:[.18,.75,.7];drawMesh(P,ac,Wm,[.16+rc[0]*.22,.16+rc[1]*.22,.17+rc[2]*.22])}} // rarity shows as a faint painted mark on the gun in hand; menu icons keep the full colour
 // the glider hangs from the hands: its bar (1.95 m up in the mesh's place) is put where the two fists are, whatever the length of the arms
 if(u.state==='glide'&&!dead){const M=M4.mul(B.R,shift(0,3.4,0)),bar=M4.pt(B.R,[0,1.95,0]),[a,b]=B.hand.map(h=>M4.pt(h,GLIDEGRIP));for(let c=0;c<3;c++)M[12+c]+=(a[c]+b[c])/2-bar[c];drawMesh(P,MB.glider,M,o.glider)}};
const GLIDEGRIP=[0,-.092,.026]; // the middle of a closed fist, seen from the wrist
