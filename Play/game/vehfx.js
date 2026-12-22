'use strict';
/* How vehicles look when they move. Looks and sound only: the physics in vehicles.js (also run by the online server) are untouched,
   and everything here works from each vehicle's velocity, so it also shows for vehicles other people drive online.
   - Body on its springs: it squats when you accelerate, dips when you brake and rolls out in turns; the wheels stay on the ground.
   - Boats lift the bow with speed.
   - Sliding (sideways, handbrake or hard braking) lays dark tyre marks that last a while, with tyre smoke and a screech.
   - Brake lights glow when braking, white lamps when reversing, and headlamps on driven cars at dusk and night. */
const VFX={spring:70,damp:10,pitch:.0055,roll:.0065,max:.09,bow:.005,slide:2.4,brake:-7,marks:900,markLife:40,markW:.2,
 lights:{sedan:[[.64,.81,-2.24]],jeep:[[.7,.8,-2.13]]},
 rev:{sedan:[[.42,.81,-2.25]],jeep:[[.48,.8,-2.14]]}, // white reversing lamps beside the brake lights
 head:{sedan:[[.62,.74,2.27]],jeep:[[.62,.92,2.08]]},headOn:['dusk','night']}; // headlamps glow when it is dark
const MARKS=[];let markMesh=null,markDirty=false,markBuilt=0;
function vfxAngle(a){while(a>Math.PI)a-=Math.PI*2;while(a<-Math.PI)a+=Math.PI*2;return a}
function vfxMark(p0,p1){if(MARKS.length>=VFX.marks)MARKS.shift();MARKS.push([p0,p1,S.t]);markDirty=true}
function vfxBuildMarks(){const now=S.t;while(MARKS.length&&now-MARKS[0][2]>VFX.markLife)MARKS.shift();const m=new Mesh(Math.max(64,MARKS.length*6)),up=[0,1,0],c=[.045,.045,.05];
 for(const[a,b]of MARKS){const dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz)||1,sx=-dz/l*VFX.markW/2,sz=dx/l*VFX.markW/2,q=[[a[0]+sx,a[1],a[2]+sz],[a[0]-sx,a[1],a[2]-sz],[b[0]-sx,b[1],b[2]-sz],[b[0]+sx,b[1],b[2]+sz]];
  for(const i of[0,1,2,0,2,3])m.v(q[i],up,c,32,0)}
 if(markMesh)gl.deleteBuffer(markMesh.b);markMesh=m.upload();markDirty=false;markBuilt=now}
// once per frame: springs, marks, smoke and the player's screech
let vfxLast=0;
function vfxTick(){if(!S||!S.vehicles)return;const dt=clamp(S.t-vfxLast,0,.1);vfxLast=S.t;if(dt<=0)return;let skid=0;
 for(const v of S.vehicles){if(v.dead||!v.M)continue;const T=v.T,cs=Math.cos(v.yaw),sn=Math.sin(v.yaw);
  if(v._vx===undefined){v._vx=v.vx;v._vz=v.vz;v._ax=0;v._az=0;v._p=v._pv=v._r=v._rv=0}
  const k=1-Math.exp(-dt*8),awx=(v.vx-v._vx)/dt,awz=(v.vz-v._vz)/dt;v._vx=v.vx;v._vz=v.vz;
  // acceleration along the car's own axes: +x as Ry maps it, (cos, -sin); +z forward, (sin, cos)
  v._ax+=(clamp(awx*cs-awz*sn,-30,30)-v._ax)*k;v._az+=(clamp(awx*sn+awz*cs,-30,30)-v._az)*k;
  const vf=v.vx*sn+v.vz*cs,vl=-v.vx*cs+v.vz*sn,sp=Math.hypot(v.vx,v.vz),air=!!v.air;
  const tp=air?0:clamp(-v._az*VFX.pitch,-VFX.max,VFX.max)-(T.boat?Math.min(.1,Math.max(0,vf)*VFX.bow):0),tr=air?0:clamp(v._ax*VFX.roll,-VFX.max,VFX.max);
  v._pv+=((tp-v._p)*VFX.spring-v._pv*VFX.damp)*dt;v._p+=v._pv*dt;v._rv+=((tr-v._r)*VFX.spring-v._rv*VFX.damp)*dt;v._r+=v._rv*dt;
  const braking=sp>3&&(v._az<VFX.brake&&vf>0||(v.th||0)*vf<-.5||v.hb);v._brake=braking;v._rev=sp>.6&&vf<-.6&&!v.dead;
  // tyre marks and smoke from the back wheels while sliding on land
  const sliding=!T.boat&&!air&&sp>5&&(Math.abs(vl)>VFX.slide||v.hb&&sp>7||v._az<VFX.brake*1.6&&vf>6)&&ground(v.x,v.z)>-.6;
  if(sliding){const pts=[1,-1].map(sx=>{const q=M4.pt(v.M,[sx*T.tr/2,0,-T.wb/2]);q[1]=ground(q[0],q[2])+.035;return q});
   if(v._sk&&Math.hypot(pts[0][0]-v._sk[0][0],pts[0][2]-v._sk[0][2])>.35){vfxMark(v._sk[0],pts[0]);vfxMark(v._sk[1],pts[1]);v._sk=pts}else if(!v._sk)v._sk=pts;
   if(Math.random()<dt*14)burst(pts[Math.random()<.5?0:1][0],pts[0][1]+.2,pts[0][2],'smoke2',1);
   if(S.p&&S.p.veh===v)skid=Math.min(1,(Math.abs(vl)-1)/6+(v.hb?.35:0))}else v._sk=null}
 if(typeof AU.skid==='function')AU.skid(skid);if(markDirty&&S.t-markBuilt>.12)vfxBuildMarks()}
// the body sits on its springs: the matrix every part above the wheels is drawn with (riders, glass and steering wheel too)
function vfxBody(v){const T=v.T,h=T.wr||.3;return M4.mul(v.M,M4.mul(M4.trs(0,h,0,0,v._p||0,v._r||0,1,1,1),M4.trs(0,-h,0,0,0,0,1,1,1)))}
const _renderVfx=render;render=function(t,dt){if(!S||!S.vehicles)return _renderVfx(t,dt);vfxTick();const swapped=[];
 for(const v of S.vehicles){if(v.dead||!v.M||!(v._p||v._r))continue;v.Mw=v.M;const st=v.stM;v.M=vfxBody(v);vehSteerM(v);swapped.push([v,st])}
 try{return _renderVfx(t,dt)}finally{for(const[v,st]of swapped){v.M=v.Mw;v.stM=st;v.Mw=null}}};
// marks on the ground and brake lights, drawn with the vehicles (not into the shadow map)
const _drawVehVfx=drawVehicles;drawVehicles=function(P,shadow,ctr,SR,e){_drawVehVfx(P,shadow,ctr,SR,e);if(shadow)return;
 if(markMesh&&markMesh.n)drawMesh(P,markMesh,M4.trs(0,0,0,0,0,0,1,1,1));
 const dark=typeof SET!=='undefined'&&VFX.headOn.includes(SET.light),lamp=(c,w,h)=>meshOf(m=>m.add(pRBox(w,h,.02,.02),M4.trs(0,0,0,0,0,0,1,1,1),c,13),256);
 for(const v of S.vehicles){if(v.dead||!v.M||Math.hypot(v.x-e[0],v.z-e[2])>160)continue;
  if(v._rev&&VFX.rev[v.type])for(const[x,y,z]of VFX.rev[v.type])for(const s of[-1,1])drawMesh(P,MB.vfxRev||(MB.vfxRev=lamp([2.2,2.2,2.1],.12,.07)),M4.mul(v.M,M4.trs(s*x,y,z,0,0,0,1,1,1)));
  if(dark&&v.driver&&VFX.head[v.type])for(const[x,y,z]of VFX.head[v.type])for(const s of[-1,1])drawMesh(P,MB.vfxHead||(MB.vfxHead=meshOf(m=>m.add(pCyl(14),M4.trs(0,0,0,0,Math.PI/2,0,.085,.012,.085),[3,2.9,2.6],13),256)),M4.mul(v.M,M4.trs(s*x,y,z,0,0,0,1,1,1)))}
 for(const v of S.vehicles){const L=VFX.lights[v.type];if(!L||!v._brake||v.dead||Math.hypot(v.x-e[0],v.z-e[2])>120)continue;
  for(const[x,y,z]of L)for(const s of[-1,1])drawMesh(P,MB.vfxLamp||(MB.vfxLamp=meshOf(m=>m.add(pRBox(.2,.09,.02,.02),M4.trs(0,0,0,0,0,0,1,1,1),[2.4,.06,.03],13),256)),M4.mul(v.M,M4.trs(s*x,y,z,0,0,0,1,1,1)))}};
