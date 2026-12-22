'use strict';
/* Vehicles: Trailhawk 4x4 jeep, Coastline saloon car, Dirt Hopper quad bike and Skiff speedboat. Original designs.
   Arcade physics (heading + velocity with lateral grip), 4-point ground sampling for pitch/roll and jumps,
   enter/exit with E, run-over and crash damage, destruction, and a simple bot driver. */
const VT={
 jeep:{name:'Trailhawk',L:4.3,W:2.1,h:1.15,wb:2.5,tr:1.8,wr:.46,max:25,acc:13,turn:1.5,grip:7,hp:650,seat:[.34,1.0,-.12],pseats:[[-.34,1.0,-.12],[-.3,.98,-1.3],[.3,.98,-1.3]],cz:[-1.3,0,1.3],cr:1.0,cd:8.5,hands:.17,lean:.1,
  steer:{c:[.34,1.12,.3],tilt:.8,k:'wheel'},cols:[[.78,.12,.1],[.15,.36,.62],[.2,.46,.26],[.88,.68,.12],[.86,.86,.82],[.3,.3,.33]]},
 // closed four door saloon: quicker on roads, lower and softer off them. Tinted glass, so riders are hidden inside.
 sedan:{name:'Coastline',L:4.6,W:1.95,h:1.42,wb:2.72,tr:1.58,wr:.33,max:31,acc:12,turn:1.4,grip:7.8,hp:600,seat:[.4,.72,-.15],pseats:[[-.4,.72,-.15],[-.4,.72,-1.0],[.4,.72,-1.0]],cz:[-1.5,0,1.5],cr:.95,cd:8.5,hands:.17,lean:.08,
  steer:{c:[.4,1.0,.42],tilt:.9,k:'wheel'},cols:[[.62,.06,.08],[.08,.16,.34],[.9,.9,.88],[.12,.12,.13],[.55,.56,.58],[.16,.32,.24],[.78,.55,.2]]},
 quad:{name:'Dirt Hopper',L:2.1,W:1.35,h:.7,wb:1.3,tr:1.0,wr:.34,max:29,acc:17,turn:2.1,grip:6.5,hp:320,seat:[0,.87,-.3],pseats:[[0,.9,-.78]],cz:[-.55,.55],cr:.62,cd:6.5,hands:.33,lean:.38,
  steer:{c:[0,1.1,.3],tilt:.25,k:'bars'},cols:[[.92,.36,.05],[.1,.6,.26],[.15,.3,.78],[.86,.1,.15]]},
 boat:{name:'Skiff',boat:1,L:5,W:1.8,h:.9,wb:3,tr:1.4,wr:0,max:22,acc:9,turn:1.15,grip:1.4,hp:420,seat:[.3,1.1,-.45],pseats:[[-.3,1.02,-.65],[-.3,1.02,-1.25]],cz:[-1.6,0,1.6],cr:.9,cd:9,hands:.16,lean:.12,
  steer:{c:[.3,1.42,.04],tilt:.7,k:'wheel'},cols:[[.95,.95,.92],[.1,.36,.62],[.8,.15,.1]]}};
const VEHSPOTS=[];
// ---------- models
const V_W=[.95,.95,.95],V_DK=[.07,.07,.08],V_CH=[.72,.73,.76],V_RUB=[.05,.05,.055],V_GL=[.1,.16,.2],V_LEA=[.2,.14,.1],V_HL=[1,.96,.85],V_TL=[.9,.05,.04],V_WD=[.5,.33,.18];
const vrb=(m,x0,y0,z0,x1,y1,z1,r,c,mt)=>rb3(m,ID4,Math.min(x0,x1),Math.min(y0,y1),Math.min(z0,z1),Math.max(x0,x1),Math.max(y0,y1),Math.max(z0,z1),r,c,mt);
const vtube=(m,a,b,r,c,mt=17)=>m.add(pCyl(8),segM(a,b,r),c,mt);
const vcylZ=(m,x,y,z0,z1,r,c,mt,k=14)=>m.add(pCyl(k),M4.trs(x,y,z0,0,Math.PI/2,0,r*2,z1-z0,r*2),c,mt);
const vcylX=(m,x0,x1,y,z,r,c,mt,k=10)=>m.add(pCyl(k),M4.trs(x0,y,z,0,0,-Math.PI/2,r*2,x1-x0,r*2),c,mt);
function vWheelMesh(r,w,lugs){return meshOf(m=>{const T=M4.trs(0,0,0,0,0,-Math.PI/2,1,1,1);
 m.add(pLoft([[-w/2,r*.7,r*.7],[-w/2+.02,r*.93,r*.93],[-w/2+.07,r,r],[w/2-.07,r,r],[w/2-.02,r*.93,r*.93],[w/2,r*.7,r*.7]],18),T,[.06,.06,.065],28);
 for(let i=0;i<lugs;i++){const a=i/lugs*Math.PI*2;m.add(pRBox(w*.82,.05,r*.3,.012),M4.trs(0,Math.cos(a)*(r+.008),Math.sin(a)*(r+.008),0,a,0,1,1,1),[.045,.045,.05],28)}
 m.add(pLoft([[0,r*.62,r*.62],[.012,r*.6,r*.6],[.022,r*.25,r*.25]],14),M4.trs(w/2-.03,0,0,0,0,-Math.PI/2,1,1,1),[.72,.73,.75],17);
 for(let i=0;i<5;i++){const a=i/5*Math.PI*2;m.add(pCyl(6),M4.trs(w/2-.005,Math.cos(a)*r*.42,Math.sin(a)*r*.42,0,0,-Math.PI/2,.05,.035,.05),[.3,.3,.32],17)}},2048)}
function vSteerWheel(r){return meshOf(m=>{const n=12;for(let i=0;i<n;i++){const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2;vtube(m,[Math.cos(a)*r,Math.sin(a)*r,0],[Math.cos(b)*r,Math.sin(b)*r,0],.018,V_DK,28)}
 for(const a of[0,2.1,4.2])vtube(m,[0,0,0],[Math.cos(a)*r,Math.sin(a)*r,0],.012,V_DK,17);m.add(pCyl(10),M4.trs(0,0,-.02,0,Math.PI/2,0,.1,.05,.1),[.15,.15,.16],17)},512)}
function buildJeep(){const body=meshOf(m=>{const P=(...a)=>vrb(m,...a,V_W,27);
  for(const s of[-1,1]){P(s*.7-.06,.42,-1.95,s*.7+.06,.95,.9,.05);P(s*.76-.025,.62,-.62,s*.76+.025,1.05,.62,.03);P(s*.68-.06,.9,-1.95,s*.68+.06,1.2,-.5,.04)
   for(const z of[1.25,-1.25]){P(s*.9-.19,.95,z-.6,s*.9+.19,1.07,z+.6,.07);P(s*1.07-.02,.7,z-.6,s*1.07+.02,1.07,z+.6,.015)}}
  P(-.72,.78,.85,.72,1.1,2.05,.12);P(-.7,.55,1.9,.7,.8,2.1,.08);P(-.74,.88,.62,.74,1.18,.95,.08);P(-.74,.62,-2.0,.74,1.0,-1.55,.07);P(-.74,.98,-2.05,.74,1.2,-1.97,.04);P(-.2,1.1,1.0,.2,1.17,1.7,.03)},4096);
 const det=meshOf(m=>{vrb(m,-.64,.44,-1.9,.64,.52,.9,0,V_RUB,28);vrb(m,-.7,.55,.72,.7,1.12,.98,.05,V_DK,28);vrb(m,-.66,1.1,.66,.66,1.16,.9,.03,V_DK,22);
  for(const s of[-1,1]){vrb(m,s*.34-.25,.5,-.5,s*.34+.25,.88,.12,.07,V_LEA,22);vrb(m,s*.34-.24,.88,-.62,s*.34+.24,1.5,-.48,.07,V_LEA,22);vrb(m,s*.34-.16,1.5,-.6,s*.34+.16,1.7,-.5,.05,V_LEA,22)}
  vrb(m,-.62,.5,-1.7,.62,.86,-.95,.05,V_LEA,22);
  vrb(m,.45,.52,-1.9,.68,.92,-1.55,.03,[.55,.1,.08],9);vrb(m,.52,.92,-1.78,.62,.98,-1.68,.01,V_DK,17);vrb(m,-.6,.52,-1.9,-.2,.78,-1.6,.03,[.15,.15,.17],17);
  for(const s of[-1,1])vtube(m,[s*.72,1.05,.82],[s*.68,1.72,.44],.028,V_DK);vtube(m,[-.68,1.72,.44],[.68,1.72,.44],.028,V_DK);vrb(m,-.74,1.06,.78,.74,1.12,.88,.02,V_DK,17);
  for(const s of[-1,1]){vtube(m,[s*.66,.95,-.75],[s*.66,1.9,-.7],.03,V_DK);vtube(m,[s*.66,1.9,-.7],[s*.7,1.0,-1.65],.026,V_DK);vtube(m,[s*.66,1.9,-.7],[s*.68,1.72,.44],.026,V_DK);vtube(m,[s*.7,1.0,-1.65],[s*.7,.95,-.75],.022,V_DK)}
  vtube(m,[-.66,1.9,-.7],[.66,1.9,-.7],.03,V_DK);vtube(m,[-.67,1.4,-.72],[.67,1.4,-.72],.022,V_DK);vrb(m,-.5,1.93,-.72,.5,2.0,-.62,.02,V_DK,17);
  for(let i=0;i<4;i++)vrb(m,-.45+i*.3-.07,1.935,-.625,-.45+i*.3+.07,1.995,-.59,.01,V_HL,13);
  vrb(m,-.98,.48,1.98,.98,.7,2.22,.06,V_DK,17);vrb(m,-.98,.48,-2.2,.98,.68,-2.0,.05,V_DK,17);vrb(m,-.25,.52,2.2,.25,.64,2.33,.03,V_CH,17);
  vrb(m,-.5,.72,2.02,.5,1.08,2.1,.04,V_DK,28);for(let i=0;i<7;i++)vrb(m,-.45+i*.15-.025,.74,2.1,-.45+i*.15+.025,1.06,2.125,.01,V_CH,17);
  for(const s of[-1,1]){vcylZ(m,s*.52,.93,2.0,2.07,.13,V_HL,13);vcylZ(m,s*.52,.93,1.98,2.02,.155,V_CH,17);vrb(m,s*.6-.1,.82,-2.07,s*.6+.1,.98,-2.0,.02,V_TL,13);
   vtube(m,[s*.76,1.12,.7],[s*1.0,1.3,.62],.012,V_DK);vrb(m,s*1.0-.04,1.22,.55,s*1.0+.04,1.4,.66,.02,V_DK,17);vrb(m,s*.9-.1,.4,-.7,s*.9+.1,.45,.7,.02,V_DK,17)}
  vcylZ(m,-.5,.42,-2.22,-1.6,.045,V_CH,17,10);vrb(m,-.5,.28,-.8,.5,.34,1.4,.02,V_DK,17);
  for(const z of[1.25,-1.25])vcylX(m,-.9,.9,.46,z,.05,V_DK,17);vtube(m,[.34,.95,.7],[.34,1.1,.35],.025,V_DK);vtube(m,[-.75,1.1,-.3],[-.8,2.1,-.35],.006,V_DK);
  m.add(pLoft([[-.13,.4,.4],[-.11,.46,.46],[-.06,.5,.5],[.06,.5,.5],[.11,.46,.46],[.13,.4,.4]],16),M4.trs(0,1.08,-2.17,Math.PI/2,0,-Math.PI/2,1,1,1),[.06,.06,.065],28);
  m.add(pCyl(12),M4.trs(0,1.08,-2.3,0,Math.PI/2,0,.4,.05,.4),V_CH,17);vrb(m,-.2,.52,-.12,.2,.58,.3,.01,V_DK,17)},12000);
 return{body,det,wheel:vWheelMesh(.46,.32,14),steer:vSteerWheel(.17)}}
function buildQuad(){const body=meshOf(m=>{const P=(...a)=>vrb(m,...a,V_W,27);P(-.5,.62,.45,.5,.74,1.15,.07);P(-.45,.62,-1.0,.45,.8,-.15,.08);P(-.26,.72,0,.26,1.02,.62,.12);P(-.3,.64,.9,.3,.95,1.12,.1);
  for(const s of[-1,1]){P(s*.5-.18,.7,.65-.42,s*.5+.18,.84,.65+.42,.07);P(s*.5-.18,.7,-.65-.42,s*.5+.18,.84,-.65+.42,.07);P(s*.3-.05,.82,-.7,s*.3+.05,.96,-.2,.03)}},2048);
 const det=meshOf(m=>{vrb(m,-.24,.38,-.3,.24,.75,.3,.05,[.22,.22,.24],17);for(let i=0;i<5;i++)vrb(m,-.26,.42+i*.06,-.28,.26,.45+i*.06,.28,.005,[.3,.3,.33],17);
  vrb(m,-.22,.74,-.7,.22,.88,.1,.06,V_LEA,22);for(const s of[-1,1]){vrb(m,s*.5-.14,.34,-.5,s*.5+.14,.4,.3,.02,V_DK,28);vtube(m,[s*.2,.35,.65],[s*.2,.98,.5],.022,V_DK);vtube(m,[s*.5,.33,.65],[s*.2,.62,.65],.018,V_DK);vtube(m,[s*.5,.33,-.65],[s*.22,.62,-.55],.018,V_DK);
   vcylZ(m,s*.16,.92,1.1,1.16,.09,V_HL,13);vcylZ(m,s*.16,.92,1.08,1.1,.105,V_CH,17);vrb(m,s*.3-.06,.74,-1.02,s*.3+.06,.8,-.98,.02,V_TL,13);
   vtube(m,[s*.4,.5,-.4],[s*.5,.66,-1.08],.016,V_DK)}
  vtube(m,[.3,.45,-.2],[.4,.62,-1.05],.04,V_CH);vrb(m,.34,.6,-1.15,.46,.7,-.95,.03,[.4,.4,.42],17);
  for(const z of[.65,-.65])vcylX(m,-.5,.5,.34,z,.045,V_DK,17);
  vrb(m,-.4,.8,-1.0,.4,.84,-.5,.01,V_DK,17);for(let i=0;i<4;i++)vtube(m,[-.4+i*.27,.83,-1.0],[-.4+i*.27,.83,-.5],.014,V_DK);vrb(m,-.4,.78,.9,.4,.8,1.1,.01,V_DK,17);
  vtube(m,[0,.5,.55],[0,1.02,.42],.03,V_DK);vrb(m,-.06,1.0,.38,.06,1.08,.46,.02,V_DK,17);vrb(m,-.2,.5,.2,.2,.62,.8,.04,V_DK,28)},4096);
 const steer=meshOf(m=>{vtube(m,[-.38,0,0],[.38,0,0],.018,V_DK);for(const s of[-1,1]){vrb(m,s*.3-.01,-.03,-.03,s*.38+.01,.03,.03,.012,V_RUB,28);vrb(m,s*.2-.01,.02,.02,s*.2+.01,.05,.12,.005,V_CH,17)}vrb(m,-.07,-.04,-.05,.07,.04,.05,.015,V_DK,17)},512);
 return{body,det,wheel:vWheelMesh(.34,.26,14),steer}}
function buildBoat(){const body=meshOf(m=>{const P=(...a)=>vrb(m,...a,V_W,27);
  m.add(pLoft([[-2.5,.02,.02,0,0],[-2.35,.45,.18,0,0],[-1.6,.78,.32,0,0],[0,.88,.36,0,0],[1.4,.78,.34,0,-.02],[2.2,.42,.26,0,-.12],[2.55,.04,.08,0,-.2]],26),M4.trs(0,.26,0,0,Math.PI/2,0,1,1,1),V_W,27);
  for(const s of[-1,1])P(s*.66-.07,.45,-1.5,s*.66+.07,.98,.9,.05);P(-.7,.45,-1.65,.7,.98,-1.5,.04);P(-.66,.55,.5,.66,1.1,.95,.08)},6000);
 const det=meshOf(m=>{vrb(m,-.6,.58,-1.5,.6,.66,.9,.01,V_WD,18);vrb(m,-.42,.72,.95,.42,.8,1.5,.01,V_WD,18);
  vrb(m,.26,.64,-.5,.34,.98,-.42,.02,V_CH,17);vrb(m,.1,.98,-.7,.5,1.08,-.2,.06,V_LEA,22);vrb(m,.1,1.06,-.76,.5,1.45,-.64,.06,V_LEA,22);
  vrb(m,-.5,.64,-1.5,-.1,.9,-1.0,.05,V_LEA,22);vrb(m,-.5,.9,-1.5,-.1,1.2,-1.42,.05,V_LEA,22);vrb(m,-.5,.64,-.9,-.1,.9,-.4,.05,V_LEA,22);
  vrb(m,-.6,.72,.3,.6,1.08,.55,.04,V_DK,28);vrb(m,-.5,1.1,.5,.5,1.14,.9,.02,V_DK,17);
  for(const s of[-1,1])vtube(m,[s*.66,1.1,.9],[s*.62,1.8,.48],.025,V_CH);vtube(m,[-.62,1.8,.48],[.62,1.8,.48],.025,V_CH);
  for(const s of[-1,1])for(const z of[-1.4,-.5,.4,.8]){vtube(m,[s*.69,.98,z],[s*.69,1.2,z],.016,V_CH)}
  for(const s of[-1,1]){vtube(m,[s*.69,1.2,-1.4],[s*.69,1.2,.8],.014,V_CH)}
  vrb(m,-.2,.62,-2.7,.2,1.25,-2.25,.08,[.9,.9,.92],17);vrb(m,-.09,-.45,-2.66,.09,.62,-2.52,.02,V_DK,17);vrb(m,-.1,-.5,-2.78,.1,-.32,-2.45,.04,V_DK,17);vrb(m,-.3,.5,-2.52,.3,.75,-2.44,.03,V_DK,17);vrb(m,-.12,1.1,-2.62,.12,1.2,-2.4,.02,V_DK,28);
  vcylZ(m,0,.9,1.62,1.68,.04,V_CH,17,8);vrb(m,-.1,.7,1.9,.1,.76,2.0,.01,V_CH,17);
  vrb(m,-.4,.66,-1.2,-.2,.8,-1.0,.03,[.8,.7,.5],9);for(const s of[-1,1])vrb(m,s*.4-.05,.82,.06,s*.4+.05,.9,.14,.01,V_CH,17);
  for(let i=0;i<4;i++)vrb(m,-.62,.62+i*.06,.52,.62,.64+i*.06,.54,.005,V_CH,17);vtube(m,[.3,1.0,.02],[.3,1.38,.04],.03,V_DK)},9000);
 const prop=meshOf(m=>{for(let i=0;i<3;i++){const a=i/3*Math.PI*2;m.add(pRBox(.06,.2,.012,.005),M4.trs(-Math.sin(a)*.1,Math.cos(a)*.1,0,0,.35,a,1,1,1),V_CH,17)}m.add(pCyl(8),M4.trs(0,0,-.04,0,Math.PI/2,0,.07,.1,.07),V_DK,17)},512);
 return{body,det,wheel:null,steer:vSteerWheel(.16),prop}}
function buildVehicles(){MB.veh={jeep:buildJeep(),quad:buildQuad(),boat:buildBoat(),sedan:{body:null,det:null,wheel:null,steer:vSteerWheel(.18)}};if(typeof shapeVehicles==='function')shapeVehicles(MB.veh)}
// ---------- spawn spots (called at the end of genWorld)
function genVehSpots(){VEHSPOTS.length=0;
 const clear=(x,z,r)=>{const g=ground(x,z);if(g<.8||gnorm(x,z)[1]<.92||Math.hypot(x,z)>520||nearRiver(x,z,3))return false;for(const b of sNear(x-r,z-r,x+r,z+r))if(b.y1>g+.4&&b.y0<g+2&&x>b.x0-r&&x<b.x1+r&&z>b.z0-r&&z<b.z1+r)return false;return true};
 for(const t of TOWNS){let n=0;for(let k=0;k<60&&n<2;k++){const ax=srnd()<.5,al=srn(-t.r*.78,t.r*.78);if(Math.abs(al)<14)continue;const x=ax?t.x+al:t.x+srn(-1,1),z=ax?t.z+srn(-1,1):t.z+al;if(!clear(x,z,3.4))continue;VEHSPOTS.push({type:n===0?'sedan':'jeep',x,z,yaw:ax?(srnd()<.5?Math.PI/2:-Math.PI/2):(srnd()<.5?0:Math.PI)});n++}}
 let rn=0;for(const r of ROADS){const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],yaw=Math.atan2(dx,dz);for(let k=0;k<12;k++){const t=srn(.3,.7),x=r.a[0]+dx*t,z=r.a[1]+dz*t;if(inTown(x,z,1.1)||!clear(x,z,3.4))continue;VEHSPOTS.push({type:'jeep',x,z,yaw});rn++;break}}
 let qn=0;for(const h of HOUSES){if(h.kind!=='cabin'&&h.kind!=='barn')continue;for(let k=0;k<10;k++){const a=srn(0,6.28),d=srn(11,17),x=h.x+Math.cos(a)*d,z=h.z+Math.sin(a)*d;if(clear(x,z,2.2)){VEHSPOTS.push({type:'quad',x,z,yaw:srn(0,6.28)});qn++;break}}}
 for(let k=0;k<200&&qn<14;k++){const x=srn(-430,430),z=srn(-430,430);if(clear(x,z,2.2)&&!inTown(x,z,1.2)){VEHSPOTS.push({type:'quad',x,z,yaw:srn(0,6.28)});qn++}}
 for(const f of[.12,.36,.58,.8]){const i=Math.floor(RIV.length*f),a=RIV[i],b=RIV[Math.min(RIV.length-1,i+1)];if(a&&ground(a.x,a.z)<-1.5)VEHSPOTS.push({type:'boat',x:a.x,z:a.z,yaw:Math.atan2(b.x-a.x,b.z-a.z)})}
 VEHSPOTS.push({type:'boat',x:LAKE.x+8,z:LAKE.z,yaw:1.2});
 for(const t of[TOWNS[1],TOWNS[3],TOWNS[4]])for(const ang of[0,1.57,3.14,4.71]){let found=null;for(let r=20;r<300;r+=3){const x=t.x+Math.cos(ang)*r,z=t.z+Math.sin(ang)*r;if(ground(x,z)<-2.2&&Math.hypot(x,z)<650){found=[x,z];break}}if(found){VEHSPOTS.push({type:'boat',x:found[0],z:found[1],yaw:ang+1.57});break}}}
// ---------- vehicle objects
function vehBox(v){const T=v.T,s=Math.abs(Math.sin(v.yaw)),c=Math.abs(Math.cos(v.yaw)),hx=s*T.L*.4+c*T.W/2,hz=c*T.L*.4+s*T.W/2,b=v.solid;b.x0=v.x-hx;b.x1=v.x+hx;b.z0=v.z-hz;b.z1=v.z+hz;b.y0=v.y;b.y1=v.y+T.h;sMove(b)}
function mkVeh(sp){const T=VT[sp.type],y=T.boat?0:ground(sp.x,sp.z);
 const v={type:sp.type,T,x:sp.x,y,z:sp.z,yaw:sp.yaw,rx:0,rz:0,vx:0,vz:0,vy:0,sf:0,lvy:0,pty:y,hp:T.hp,max:T.hp,driver:null,seats:Array(1+T.pseats.length).fill(null),dead:false,air:false,th:0,st:0,steerA:0,spin:0,propA:0,col:pick(T.cols),flash:-9,boost:false,hb:false,settled:false,lastBy:null,smokeT:0,fireT:0,M:ID4,stM:ID4,bob:rnd(0,6),still:0};
 v.solid={x0:0,x1:0,z0:0,z1:0,y0:y,y1:y+T.h,t:0,veh:v};v.cells=[];sAdd(v.solid);v.solid._r=null;vehBox(v);v.M=M4.trs(v.x,v.y,v.z,v.yaw,0,0,1,1,1);vehSteerM(v);return v}
function vehSteerM(v){const T=v.T,s=T.steer,a=v.steerA;const Mw=M4.mul(v.M,M4.trs(s.c[0],s.c[1],s.c[2],0,s.tilt,0,1,1,1));v.stM=s.k==='wheel'?M4.mul(Mw,M4.trs(0,0,0,0,0,-a*1.7,1,1,1)):M4.mul(Mw,M4.trs(0,0,0,-a*.6,0,0,1,1,1))}
function vGround(v,x,z,py){let g=ground(x,z);for(const b of sNear(x,z,x,z)){if(b.veh||x<b.x0||x>b.x1||z<b.z0||z>b.z1)continue;const t=topOf(b,x,z);if(t<=py+.5&&t>g)g=t}return g}
function seatFree(v,min=0){for(let i=min;i<v.seats.length;i++)if(!v.seats[i])return i;return -1}
function syncRiders(v){const T=v.T;for(let i=0;i<v.seats.length;i++){const u=v.seats[i];if(!u)continue;const P=M4.pt(v.M,i?T.pseats[i-1]:T.seat);u.x=P[0];u.z=P[2];u.y=P[1]-.62;u.vx=v.vx;u.vz=v.vz;u.mvx=v.vx;u.mvz=v.vz;u.air=false;u.vy=0;if(u.bot&&i===0)u.yaw=v.yaw}}
function nearestVeh(u,r=0){let best=null,bd=1e9;for(const v of S.vehicles){if(v.dead||seatFree(v)<0)continue;const d=Math.hypot(v.x-u.x,v.z-u.z);if(d<v.T.L/2+1.5+r&&Math.abs(v.y-u.y)<2.6&&d<bd){bd=d;best=v}}return best}
function enterVeh(u,v,seat){if(seat==null)seat=seatFree(v,0);if(v.dead||seat<0||v.seats[seat]||u.veh)return false;u.veh=v;u.seat=seat;v.seats[seat]=u;if(seat===0)v.driver=u;u.chan=null;u.crouch=false;u.ads=false;u.state='ground';u.air=false;u.vy=0;v.still=0;if(seat===0&&u.bot){v.holdStart=S.t;v.hold=S.t+3}syncRiders(v);
 if(u===S.p){u.yaw=v.yaw;u.pitch=-.16;S.lookT=-9;toast(seat?`Riding in the ${v.T.name} · click to shoot · E exit`:`${v.T.name} · W/S drive · A/D steer · SHIFT boost · SPACE brake · E exit`);AU.tone(null,{f0:200,f1:120,dur:.12,vol:.3,type:'square'})}return true}
function exitVeh(u,eject){const v=u.veh;if(!v)return;u.veh=null;v.seats[u.seat]=null;if(u.seat===0){v.driver=null;v.th=v.st=0;v.boost=v.hb=false}u.seat=0;u.squad=0;const cs=Math.cos(v.yaw),sn=Math.sin(v.yaw),T=v.T;let px=v.x,pz=v.z,py=v.y+T.h+.2,found=false;
 const blocked=(x,z)=>{const g=ground(x,z);if(!T.boat&&g<-1.4)return true;for(const b of sNear(x-.4,z-.4,x+.4,z+.4)){if(b.veh||b.t===1||b.ghost)continue;if(x>b.x0-.4&&x<b.x1+.4&&z>b.z0-.4&&z<b.z1+.4&&b.y1>v.y+.5&&b.y0<v.y+1.8)return true}return false};
 for(const[ox,oz]of[[T.W/2+.9,0],[-(T.W/2+.9),0],[0,-(T.L/2+1)],[0,T.L/2+1],[T.W/2+1.8,0],[-(T.W/2+1.8),0]]){const x=v.x+cs*ox+sn*oz,z=v.z-sn*ox+cs*oz;if(!blocked(x,z)){px=x;pz=z;py=Math.max(heightAt(x,z,v.y+1.2),T.boat?-1.35:-9);found=true;break}}
 u.x=px;u.z=pz;u.y=py;u.vx=v.vx*.6;u.vz=v.vz*.6;u.vy=eject?6:1;u.air=true;u.state='ground';u.yaw=u===S.p?u.yaw:v.yaw;u.gb=null;if(u===S.p){AU.engine(false,0)}}
function vehHit(v,d,by,self){if(v.dead||d<=0)return;v.hp-=d;v.flash=S.t;if(by&&!self)v.lastBy=by;
 if(v.driver===S.p&&d>6)S.shake=Math.max(S.shake,Math.min(.45,d/70));if(by===S.p&&!self)S.hitT=S.t;
 burst(v.x,v.y+.9,v.z,'spark',3);if(v.hp<=0)vehBlow(v)}
function vehBlow(v){v.dead=true;v.hp=0;const dr=v.seats.find(Boolean);for(const r of v.seats.slice())if(r)exitVeh(r,true);v.th=v.st=0;v.boost=false;
 S.feed.unshift({s:`${v.T.name} was destroyed${v.lastBy?' by '+v.lastBy.name:''}`,t:S.t,me:v.lastBy===S.p});
 explode([v.x,v.y+.8,v.z],{rad:8,dmg:150,owner:v.lastBy||dr||null});v.vy=0;v.fireT=0;v.solid.y1=v.y+v.T.h*.6;
 if(v.T.boat){v.sinkT=0}}
function vehBlocked(v,b){return b===v.solid}
function vPush(v,drv){const T=v.T,cs=Math.cos(v.yaw),sn=Math.sin(v.yaw),r=T.cr;
 for(const oz of T.cz){const cx=v.x+sn*oz,cz=v.z+cs*oz;for(const b of sNear(cx-r,cz-r,cx+r,cz+r).slice()){if(b===v.solid||b.t===1||b.ghost||b.dead)continue;const top=b.t===2?topOf(b,cx,cz):b.y1;if(top<=v.y+.5||b.y0>=v.y+T.h)continue;
   const nx=clamp(cx,b.x0,b.x1),nz=clamp(cz,b.z0,b.z1);let dx=cx-nx,dz=cz-nz,d=Math.hypot(dx,dz);if(d>=r)continue;
   if(d>1e-4){dx/=d;dz/=d}else{const ex=Math.min(cx-b.x0,b.x1-cx),ez=Math.min(cz-b.z0,b.z1-cz);if(ex<ez){dx=cx-b.x0<b.x1-cx?-1:1;dz=0;d=-ex}else{dz=cz-b.z0<b.z1-cz?-1:1;dx=0;d=-ez}}
   v.x+=dx*(r-d);v.z+=dz*(r-d);const vn=v.vx*dx+v.vz*dz;
   if(vn<0){const imp=-vn;v.vx-=dx*vn*1.3;v.vz-=dz*vn*1.3;
    if(imp>4){const wasPiece=b.piece,tree=b.tree;burst(cx-dx*r,v.y+.6,cz-dz*r,'spark',4);if(v===S.p.veh)AU.noise([v.x,v.y,v.z],{f:500,dur:.15,vol:.5});
     if(wasPiece&&imp>8)pieceHit(b,380,drv);else if(tree&&imp>11){treeHit(tree,null);treeHit(tree,null);v.vx*=.6;v.vz*=.6}
     if(b.veh&&imp>4){const o=b.veh;o.vx+=-dx*imp*.6;o.vz+=-dz*imp*.6;vehHit(o,imp*3.5,drv)}
     vehHit(v,(imp-4)*(b.veh?1.8:3.4),null,true);if(v.dead)return}}}}}
function stepVehicles(dt){const e=S.p;for(const v of S.vehicles){if(v.dead){vehWreck(v,dt);continue}const d=v.driver;
  if(d){if(d===S.p){v.th=(keys.w?1:0)-(keys.s?1:0);v.st=(keys.d?1:0)-(keys.a?1:0);v.hb=!!keys[' '];v.boost=!!keys.shift}}else{v.th=0;v.st=0;v.hb=false;v.boost=false}
  if(!d&&v.settled&&!v.air&&Math.abs(v.vx)+Math.abs(v.vz)<.06&&!v.T.boat){continue}
  vehPhys(v,dt)}}
// handling: the steering wheel turns at a limited rate, turning follows the front wheels' angle (bicycle model) up to the tyres' grip,
// and coasting slows by rolling resistance and air drag
const VREAL={steerRate:3.2,center:4.5,lock:.42,lockFall:16,latG:1.4,driftK:1.8,roll0:1.2,air:.0042}; // body roll and pitch on springs are drawn by vehfx.js
function vehPhys(v,dt){const T=v.T,boat=!!T.boat,cs=Math.cos(v.yaw),sn=Math.sin(v.yaw),drv=v.driver;
 let vf=v.vx*sn+v.vz*cs,vl=-v.vx*cs+v.vz*sn;const g0=ground(v.x,v.z),mx=T.max*(v.boost?1.3:1),wet=boat?g0<-.55:g0<-.6;
 if(!v.air){let th=v.th;if(boat&&!wet)th=0;const vf0=vf,vl0=vl;
  {const tgt=v.st||0,r=(Math.abs(tgt)<Math.abs(v.sw||0)||tgt*(v.sw||0)<0?VREAL.center:VREAL.steerRate)*dt;v.sw=(v.sw||0)+clamp(tgt-(v.sw||0),-r,r)}
  if(th!==0){if(th*vf>=-.5){vf+=th*T.acc*(v.boost?1.7:1)*dt*(1-Math.min(1,Math.abs(vf)/mx))}else vf+=th*T.acc*2.4*dt}else if(boat)vf*=Math.exp(-dt*.5);else{const dec=(VREAL.roll0+VREAL.air*vf*vf)*dt;vf=Math.abs(vf)<=dec?0:vf-Math.sign(vf)*dec}
  if(v.hb)vf*=Math.exp(-dt*(boat?1:2.2));
  if(!boat&&wet)vf*=Math.exp(-dt*(g0<-1.4?4.5:1.8));if(boat&&!wet)vf*=Math.exp(-dt*5);
  vl*=Math.exp(-dt*(v.hb?T.grip*.16:T.grip*(boat&&!wet?4:1)));
  let yr=0;if(boat){const sF=Math.min(1,Math.abs(vf)/3),tr=T.turn/(1+Math.abs(vf)*.03)*(v.hb?1.6:1);if(wet)yr=v.st*tr*sF*(vf<0?-1:1)}
  else{const ang=T.turn*VREAL.lock*v.sw/(1+Math.abs(vf)/VREAL.lockFall),lim=T.grip*VREAL.latG*(v.hb?VREAL.driftK:1)/Math.max(Math.abs(vf),.5);yr=clamp(vf*Math.tan(ang)/T.wb,-lim,lim)}
  v.yaw-=yr*dt;v.yr=-yr;
  v.vx+=sn*(vf-vf0)+(-cs)*(vl-vl0);v.vz+=cs*(vf-vf0)+sn*(vl-vl0)}
 else{v.vx*=1-dt*.05;v.vz*=1-dt*.05}
 // move in sub-steps so fast vehicles do not tunnel
 const sp=Math.hypot(v.vx,v.vz),n=Math.max(1,Math.ceil(sp*dt/.7)),h=dt/n;for(let i=0;i<n;i++){v.x+=v.vx*h;v.z+=v.vz*h;vPush(v,drv);if(v.dead)return}
 const rr=Math.hypot(v.x,v.z);if(rr>695){v.x*=695/rr;v.z*=695/rr;v.vx*=.5;v.vz*=.5}
 // wheel heights
 const c2=Math.cos(v.yaw),s2=Math.sin(v.yaw),hw=T.tr/2,hl=T.wb/2,P=[[hw,hl],[-hw,hl],[hw,-hl],[-hw,-hl]],H=[];
 for(const[sx,sz]of P){const wx=v.x+c2*sx+s2*sz,wz=v.z-s2*sx+c2*sz;let g;if(boat){const w=ground(wx,wz);g=w<-.3?Math.sin(S.t*2.1+wx*.35+wz*.3+v.bob)*.05+Math.sin(S.t*1.3+wz*.2)*.04:Math.max(0,vGround(v,wx,wz,v.y))}else{g=Math.max(vGround(v,wx,wz,v.y),-1.0)}H.push(g)}
 const ty=(H[0]+H[1]+H[2]+H[3])/4+(boat?Math.sin(S.t*1.7+v.bob)*.03:0),hf=(H[0]+H[1])/2,hr=(H[2]+H[3])/2,hL=(H[0]+H[2])/2,hR=(H[1]+H[3])/2;
 if(v.air){v.vy-=24*dt;v.y+=v.vy*dt;if(v.y<=ty){const imp=-v.vy;if(imp>11)vehHit(v,(imp-11)*10,null,true);if(v.dead)return;if(imp>7){burst(v.x,v.y,v.z,boat?'water':'dust',12);if(drv===S.p)S.shake=Math.max(S.shake,Math.min(.4,imp/40));AU.noise([v.x,v.y,v.z],{f:400,dur:.2,vol:.6})}v.y=ty;v.vy=0;v.air=false;v.vx*=.96;v.vz*=.96}
  v.rx+=(clamp(-v.vy*.025,-.35,.35)-v.rx)*Math.min(1,dt*2)}
 else{const dy=ty-v.y,rate=(ty-v.pty)/Math.max(dt,1e-3);if(dy<-.3&&sp>7&&!boat){v.air=true;v.vy=clamp(v.lvy,-4,13)}else{v.y+=dy*Math.min(1,dt*(boat?8:20));v.lvy+=(rate-v.lvy)*.5;
   const pt=Math.atan2(hr-hf,T.wb),rl=Math.atan2(hL-hR,T.tr)+(boat?v.st*Math.min(1,Math.abs(vf)/10)*.16:0);v.rx+=(pt-v.rx)*Math.min(1,dt*12);v.rz+=(rl-v.rz)*Math.min(1,dt*(boat?4:12))}}
 v.pty=ty;v.sf=vf;
 if(v.air){v.rz+=(0-v.rz)*Math.min(1,dt*1.5)}
 // water: land vehicles drown slowly, boats beach
 if(!boat&&g0<-1.4&&!v.air){vehHit(v,12*dt,null,true);if(Math.random()<dt*10)burst(v.x,0,v.z,'water',2);if(v.dead)return;if(drv&&drv.bot&&g0<-1.7)exitVeh(drv)}
 // visuals
 v.spin+=vf*dt/Math.max(T.wr,.2);v.steerA=(v.sw??v.st)*.5;v.propA+=dt*(8+Math.abs(vf)*3);
 v.M=M4.trs(v.x,v.y,v.z,v.yaw,v.rx,v.rz,1,1,1);vehSteerM(v);vehBox(v);
 syncRiders(v);
 // dust / spray, smoke when hurt, run-over
 const asp=Math.abs(vf);if(!v.air&&asp>6&&Math.random()<dt*asp*.6){if(boat){if(wet)burst(v.x-sn*2.4,.1,v.z-cs*2.4,'water',2)}else if(wet)burst(v.x,0,v.z,'water',2);else burst(v.x-sn*1.5,v.y+.1,v.z-cs*1.5,'dust',1)}
 if(v.hp<v.max*.4){v.smokeT-=dt;if(v.smokeT<=0){v.smokeT=v.hp<v.max*.2?.07:.18;burst(v.x+sn*1.2,v.y+1.1,v.z+cs*1.2,'smoke2',1);if(v.hp<v.max*.2)burst(v.x+sn*1.2,v.y+1,v.z+cs*1.2,'fire',1)}}
 if(asp>6)for(const u of S.units){if(u.dead||u.state!=='ground'||u.veh||u===drv)continue;const dx=u.x-v.x,dz=u.z-v.z;if(Math.abs(dx)>T.L||Math.abs(dz)>T.L)continue;const lx=dx*c2-dz*s2,lz=dx*s2+dz*c2;
  if(Math.abs(lx)<T.W/2+.35&&Math.abs(lz)<T.L/2+.35&&u.y<v.y+1&&u.y>v.y-2.2&&S.t-(u.vehHit||-9)>.7){u.vehHit=S.t;const dm=Math.min(95,(asp-3)*4.4);hurt(u,Math.round(dm),drv||v.lastBy,false,'vehicle');u.vx+=v.vx*.9;u.vz+=v.vz*.9;u.vy=5;u.air=true;v.vx*=.93;v.vz*=.93;vehHit(v,dm*.1,null,true);burst(u.x,u.y+1,u.z,'hit',8);if(drv===S.p)S.shake=Math.max(S.shake,.2)}}
 v.settled=true}
function vehWreck(v,dt){v.vx*=Math.exp(-dt*2);v.vz*=Math.exp(-dt*2);v.fireT-=dt;if(v.fireT<=0){v.fireT=.1;burst(v.x,v.y+.9,v.z,'smoke2',1);if(Math.random()<.4)burst(v.x+rnd(-.8,.8),v.y+.7,v.z+rnd(-1,1),'fire',1)}
 if(v.T.boat&&v.sinkT!==undefined){v.sinkT+=dt;v.y-=dt*.15}}
// ---------- bot drivers
function botRidePick(b){let best=null,bd=70;for(const v of S.vehicles){if(v.dead||!v.driver||!v.driver.bot||v.driver===b||seatFree(v,1)<0||Math.hypot(v.vx,v.vz)>7)continue;const d=Math.hypot(v.x-b.x,v.z-b.z);if(d<bd){bd=d;best=v}}return best}
function botRideTick(b,dt){const v=b.veh,s=S;b.ai-=dt;if(!v.driver||v.dead){b.vrideT=(b.vrideT||0)+dt;if(b.vrideT>1){exitVeh(b);b.mode='loot';b.ai=0;b.vehCd=s.t+20;b.vrideT=0}return}b.vrideT=0;
 if(b.ai<=0){b.ai=rnd(.25,.45);let near=null,nd=75;for(const o of s.units){if(o===b||o.dead||o.state==='ship'||o.veh===v||(b.squad&&o.squad===b.squad)||ally(b,o))continue;const d=Math.hypot(o.x-b.x,o.z-b.z);if(d<nd&&canSee(b,o)){nd=d;near=o}}b.rtgt=near;b.rd=nd;
  if(near&&nd<22&&Math.hypot(v.vx,v.vz)<10||b.hp+b.sh<40||v.hp<v.max*.3){exitVeh(b);b.mode='loot';b.ai=0;b.vehCd=s.t+30;if(near)b.lastSeen={x:near.x,z:near.z,t:s.t};return}}
 const T=b.rtgt;if(T&&!T.dead&&b.rd>10){const w=curGun(b),g=w&&GUN[w.n];b.yaw=Math.atan2(T.x-b.x,T.z-b.z);b.pitch=Math.atan2(T.y+1.2-(b.y+1.5),b.rd);
  if(g&&!g.rocket&&!g.pel&&w.ammo>0&&Math.random()<dt*(1.2+b.skill*2)){const err=.09*(1.2-b.skill)*b.rd+Math.hypot(v.vx,v.vz)*.4;fire(b,[T.x+rnd(-err,err),T.y+1.2+rnd(-err,err)*.6,T.z+rnd(-err,err)])}else if(g&&w.ammo<=0)startReload(b)}else b.yaw=v.yaw}
function botVehPick(b){let best=null,bd=55;for(const v of S.vehicles){if(v.dead||v.driver||v.T.boat||v.hp<v.max*.35)continue;const d=Math.hypot(v.x-b.x,v.z-b.z);if(d<bd){bd=d;best=v}}return best}
function botDriveTick(b,dt){const v=b.veh,s=S,R=s.ring,T=v.T;b.ai-=dt;
 if(s.t<(v.hold||0)){v.th=0;v.st=0;v.hb=true;v.boost=false;b.yaw=v.yaw;return}
 if(b.vri!==R.i||!b.vdest){b.vri=R.i;const a=rnd(0,6.28),d=Math.sqrt(Math.random())*R.tr*.55;b.vdest=[R.tx+Math.cos(a)*d,R.tz+Math.sin(a)*d]}
 if(b.ai<=0){b.ai=rnd(.25,.45);let near=null,nd=60;for(const o of s.units){if(o===b||o.dead||o.state==='ship'||o.veh===v||(b.squad&&o.squad===b.squad)||ally(b,o))continue;const d=Math.hypot(o.x-b.x,o.z-b.z);if(d<nd&&canSee(b,o)){nd=d;near=o}}
  const dd=Math.hypot(b.vdest[0]-v.x,b.vdest[1]-v.z);
  if(near&&nd<26||s.t-b.lastHit<.6&&b.lastBy&&Math.random()<.5||dd<30||v.hp<v.max*.3||b.hp+b.sh<35){const by=b.lastBy;exitVeh(b);b.mode='loot';b.ai=0;b.vehCd=s.t+35;b.vtgt=null;if(near){b.lastSeen={x:near.x,z:near.z,t:s.t}}return}
  if(near&&nd<60&&!near.bot)b.vdest=[near.x,near.z]}
 let want=Math.atan2(b.vdest[0]-v.x,b.vdest[1]-v.z);const ax=v.x+Math.sin(v.yaw)*10,az=v.z+Math.cos(v.yaw)*10;if(ground(ax,az)<-1.1||ground(v.x+Math.sin(v.yaw)*22,v.z+Math.cos(v.yaw)*22)<-1.6)want=Math.atan2(-v.x,-v.z);
 let diff=want-v.yaw;while(diff>Math.PI)diff-=Math.PI*2;while(diff<-Math.PI)diff+=Math.PI*2;v.st=clamp(-diff*2.2,-1,1);v.hb=false;v.boost=false;const sp=Math.hypot(v.vx,v.vz);v.th=Math.abs(diff)<1.3?(sp>T.max*.78?0:1):.45;
 if(sp<1.4&&v.th>0)b.vstuck=(b.vstuck||0)+dt;else b.vstuck=Math.max(0,(b.vstuck||0)-dt);if(b.vstuck>1.2){b.vrev=1.1;b.vstuck=0}if(b.vrev>0){b.vrev-=dt;v.th=-1;v.st=-v.st||(Math.random()<.5?1:-1)}
 b.yaw=v.yaw}
// ---------- drawing
// parked town cars: one shared model for all of them, with the low-detail body past 30 m and nothing past 260 m
function drawParked(P,shadow,ctr,SR,e){const G=MB.veh&&MB.veh.sedan;if(!G||!G.body)return;const T=VT.sedan,f=CAM.fwd;
 for(const c of PARKED_CARS){const dx=c.x-e[0],dz=c.z-e[2],dd=Math.hypot(dx,dz);if(shadow){if(Math.hypot(c.x-ctr[0],c.z-ctr[2])>SR+6)continue}else if(dd>260||dx*f[0]+(c.y-e[1])*f[1]+dz*f[2]<-4)continue;
  drawMesh(P,G.far&&(shadow||dd>30)?G.far:G.body,c.M,c.col);if(shadow||dd>110)continue;if(G.det)drawMesh(P,G.det,c.M);
  if(G.wheel)for(const[sx,sz]of[[1,1],[-1,1],[1,-1],[-1,-1]])drawMesh(P,G.wheel,M4.mul(c.M,M4.trs(sx*T.tr/2,T.wr,sz*T.wb/2,sx<0?Math.PI:0,0,0,1,1,1)))}}
// Vehicles by distance: full wheels and trim up close, a simple tyre further out, body only beyond 220 m; nothing behind the camera.
const VLOD={far:300,wheelHi:35,wheelLo:220,trim:80,steer:60};
function lowWheel(T){return meshOf(m=>{const r=T.wr,w=r*.6,R=M4.trs;m.add(pCyl(14),R(-w/2,0,0,0,0,-Math.PI/2,2*r,w,2*r),[.05,.05,.054],28);m.add(pCyl(10),R(-w*.52,0,0,0,0,-Math.PI/2,1.25*r,w*1.04,1.25*r),[.42,.43,.45],33)},512)}
function drawVehicles(P,shadow,ctr,SR,e){const M4_=M4,f=CAM.fwd;for(const v of S.vehicles){const dx=v.x-e[0],dz=v.z-e[2],dd=Math.hypot(dx,dz);
  if(shadow?Math.hypot(v.x-ctr[0],v.z-ctr[2])>SR+6:dd>VLOD.far||dx*f[0]+(v.y-e[1])*f[1]+dz*f[2]<-5)continue;
  const G=MB.veh[v.type],T=v.T,M=v.M,fl=v.flash&&S.t-v.flash<.1?1.5:1,tint=v.dead?[.1,.095,.09]:[v.col[0]*fl,v.col[1]*fl,v.col[2]*fl],wreck=v.dead?[.3,.28,.26]:undefined;
  drawMesh(P,G.far&&(shadow||dd>32)?G.far:G.body,M,tint);if(!shadow&&dd<VLOD.trim){drawMesh(P,G.det,M,wreck);if(G.more&&dd<VLOD.trim)for(const g of G.more)drawMesh(P,g,M,wreck)}
  if(G.wheel&&dd<VLOD.wheelLo){const W=!shadow&&dd<VLOD.wheelHi?G.wheel:(G.wheelLo||(G.wheelLo=lowWheel(T)));
   for(const[sx,sz]of[[1,1],[-1,1],[1,-1],[-1,-1]]){const ry=(sz>0&&!v.dead?-v.steerA:0)+(sx<0?Math.PI:0);drawMesh(P,W,M4_.mul(v.Mw||M,M4_.trs(sx*T.tr/2,T.wr,sz*T.wb/2,ry,v.spin*(sx<0?-1:1),0,1,1,1)),v.dead?[.5,.5,.5]:undefined)}}
  if(!v.dead&&!shadow&&dd<VLOD.steer)drawMesh(P,G.steer,v.stM);
  if(G.prop&&!v.dead&&!shadow&&dd<VLOD.trim)drawMesh(P,G.prop,M4_.mul(M,M4_.trs(0,-.42,-2.82,0,0,v.propA,1,1,1)))}}
