'use strict';
/* Sculpted vehicle bodies: smooth panels, wheel arches, bonnet bulge and boat hull, made with the same "digital clay" as the people
   (skins/human.js). Looks only: sizes, seats and physics stay in vehicles.js. The body takes the paint colour, trim is plastic and metal. */
const V_PL=[.055,.056,.06];
// a rounded band over a wheel: centre (y,z), radius, half thickness, inner and outer x
function archD(ax,y,z,cy,cz,r,th,x0,x1,low){const q=Math.hypot(y-cy,z-cz),a=Math.abs(q-r)-th,b=Math.max(x0-ax,ax-x1),d=Math.hypot(Math.max(a+.02,0),Math.max(b+.02,0))+Math.min(Math.max(a,b)+.02,0)-.02;return smaxK(d,low-y,.03)}
const wellD=(ax,y,z,cy,cz,r,x0)=>Math.max(Math.hypot(y-cy,z-cz)-r,x0-ax);
function jeepBody(x,y,z){const ax=Math.abs(x);
 const t=clamp((z-.7)/1.4,0,1);let hood=rbox(ax*(1+.13*t),y-(.86-.03*t),z-1.38,.7,.27,.68,.13);hood=sminK(hood,rbox(x,y-1.12+.035*t,z-1.4,.26,.045,.48,.04),.07);
 hood=sminK(hood,rbox(x,y-.98,z-.8,.77,.2,.16,.09),.1);
 let tub=rbox(x,y-.84,z+.62,.8,.36,1.42,.12);const lean=ax-.02*(y-.8);tub=sminK(tub,rbox(lean,y-.62,z+.1,.82,.13,.9,.08),.08);
 tub=smaxK(tub,-rbox(x,y-1.2,z+.6,.7,.66,1.32,.1),.03);tub=smaxK(tub,-rbox(ax-.85,y-1.16,z-.1,.32,.3,.44,.14),.05);   // cabin and low doors
 tub=smaxK(tub,-rbox(ax-.835,y-.72,z-.1,.022,.13,.36,.03),.012);
 let d=sminK(hood,tub,.05);d=sminK(d,rbox(x,y-.86,z-2.0,.7,.25,.07,.06),.05);
 for(const cz of[1.25,-1.25]){d=sminK(d,archD(ax,y,z,.46,cz,.62,.045,.5,.97,.52),.09);d=smaxK(d,-wellD(ax,y,z,.46,cz,.565,.56),.02)}
 return smaxK(d,.42-y,.03)}
function jeepTrim(x,y,z){const ax=Math.abs(x);let d=1;for(const cz of[1.25,-1.25])d=Math.min(d,archD(ax,y,z,.46,cz,.61,.042,.93,1.09,.44));
 let b=rbox(ax,y-.6,z-2.16,.95,.1,.09,.06);b=sminK(b,rbox(ax-.82,y-.62,z-2.06,.16,.12,.16,.08),.08);d=Math.min(d,b);d=Math.min(d,rbox(ax-.34,y-.82,z-2.27,.028,.2,.028,.025));d=Math.min(d,rbox(x,y-1.0,z-2.27,.36,.028,.028,.025));
 b=rbox(ax,y-.58,z+2.12,.95,.09,.09,.06);d=Math.min(d,b);return Math.min(d,cone2(ax,y,z,[.95,.44,-.62],[.95,.44,.62],.045,.045))}
function quadBody(x,y,z){const ax=Math.abs(x);let d=sminK(ell(x,y-.88,z-.22,.2,.17,.36),rbox(x,y-.8+.12*(z-.7),z-.86,.25,.13,.3,.1),.14);
 d=sminK(d,rbox(x,y-.98,z-.72,.16,.07,.16,.05),.1);d=sminK(d,rbox(ax-.13,y-.74,z+.1,.1,.1,.6,.07),.1);d=sminK(d,rbox(x,y-.76,z+.78,.36,.045,.32,.04),.08);
 for(const cz of[.65,-.65]){d=sminK(d,smaxK(archD(ax,y,z,.34,cz,.47,.03,.24,.7,.5),Math.abs(z-cz)-.44,.04),.09);d=smaxK(d,-wellD(ax,y,z,.34,cz,.425,.3),.02)}
 return d}
function boatHull(x,y,z){const ax=Math.abs(x),b=clamp((z-.2)/2.4,0,1),w=.92*(1-b**2.3)-.05*clamp((-z-1)/1.4,0,1),keel=-.14+.62*clamp((z-.9)/1.7,0,1)**2,top=.97+.15*clamp(z/2.5,0,1)**2,t=clamp((y-keel)/(top-keel),0,1);
 const g=1-.88*Math.exp(-t*5.2)-.03*(1-t);let d=(ax-w*g)*.72;d=smaxK(d,keel-y,.03);d=smaxK(d,y-top,.05);d=smaxK(d,-2.42-z,.05);d=sminK(d,smaxK(Math.abs(ax-w*.99)-.035,Math.max(Math.abs(y-top+.09)-.035,-2.42-z,z-2.35),.03),.03);
 d=smaxK(d,-rbox(x,y-1.24,z+.42,.68,.6,1.16,.12),.04);return smaxK(d,-smaxK(rbox(x,y-1.2,z-1.3,.5-.32*clamp((z-1)/.9,0,1),.42,.42,.12),.0,.01),.04)}
// tyre with a rounded shoulder and tread blocks, and a dished alloy rim set into it. The outer face looks along +x
function rimWheel(r,w,lugs,spokes){return meshOf(m=>{const T=M4.trs(0,0,0,0,0,-Math.PI/2,1,1,1),TY=[.05,.05,.054],h=w/2,rr=r*.6;
  m.add(pLathe([[-h+.03,rr],[-h,r*.72],[-h+.015,r*.9],[-h+.06,r*.985],[0,r],[h-.06,r*.985],[h-.015,r*.9],[h,r*.72],[h-.03,rr],[h-.09,rr*.96]],32),T,TY,28);
  for(let i=0;i<lugs*2;i++){const a=i/(lugs*2)*Math.PI*2;for(const s of[-1,1]){const b=a+(s>0?Math.PI/(lugs*2):0);m.add(pRBox(w*.36,.03,r*.075,.008),M4.trs(s*w*.2,Math.cos(b)*(r-.009),Math.sin(b)*(r-.009),s*.3,b,0,1,1,1),TY,28)}}
  const n=28,ring=(r0,x0,r1,x1,c,mt)=>{for(let i=0;i<n;i++){const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2,P=(q,x,t)=>[x,Math.cos(t)*q,Math.sin(t)*q],nn=V3.norm([r0-r1||0,0,0]),v=[P(r0,x0,a),P(r1,x1,a),P(r1,x1,b),P(r0,x0,b)],k=V3.norm(V3.cross(V3.sub(v[1],v[0]),V3.sub(v[2],v[0]))),f=k[0]>=0?1:-1,N=[k[0]*f,k[1]*f,k[2]*f],o=f>0?[0,1,2,0,2,3]:[0,2,1,0,3,2];for(const j of o)m.v(v[j],N,c,mt,0)}};
  ring(rr*1.05,h-.012,rr*.93,h-.02,[.78,.79,.81],17);ring(rr*.93,h-.02,rr*.86,h-.075,[.5,.51,.53],17);
  for(let i=0;i<spokes;i++){const a=i/spokes*Math.PI*2;m.add(pRBox(.035,rr*.72,r*.15,.012),M4.mul(M4.trs(0,0,0,0,a,0,1,1,1),M4.trs(h-.045,rr*.54,0,0,0,.05,1,1,1)),[.74,.75,.78],17);m.add(pCyl(6),M4.trs(h-.02,Math.cos(a+.3)*rr*.2,Math.sin(a+.3)*rr*.2,0,0,-Math.PI/2,.022,.02,.022),[.25,.25,.27],17)}
  m.add(pCyl(16),M4.trs(h-.055,0,0,0,0,-Math.PI/2,rr*.56,.05,rr*.56),[.7,.71,.74],17);m.add(pCyl(12),M4.trs(h-.02,0,0,0,0,-Math.PI/2,rr*.24,.03,rr*.24),V_DK,32)},4096)}
function shapeVehicles(V){const make=(f,b,h,paint,aoR=.12)=>meshOf(m=>clayInto(m,clay(f,b,h,.006,aoR),paint),4096);
 V.jeep.wheel=rimWheel(.46,.32,18,6);
 // driveable saloon: the body takes the paint colour, so lamps, glass and trim live in the untinted detail mesh
 if(V.sedan){V.sedan.body=meshOf(m=>clayInto(m,salClay(),(r,p,n)=>salPaint(r,p,n,V_W,true)),4096);V.sedan.far=make(salBody,[-.98,.16,-2.36,.98,1.48,2.36],.07,()=>[V_W,36]);
  V.sedan.det=meshOf(m=>salTrim(m,ID4),4096);V.sedan.wheel=meshOf(m=>parkWheel(m,M4.trs(0,0,0,0,0,-Math.PI/2,1,1,1),SAL.wr,.23),4096)}V.quad.wheel=rimWheel(.34,.26,14,5);
 // lighter copies for shadows and anything far away
 V.jeep.far=make(jeepBody,[-1.05,.36,-2.15,1.05,1.28,2.2],.075,()=>[V_W,36]);V.quad.far=make(quadBody,[-.78,.42,-1.2,.78,1.12,1.25],.05,()=>[V_W,36]);V.boat.far=make(boatHull,[-1.02,-.22,-2.5,1.02,1.2,2.62],.08,()=>[V_W,36]);
 V.jeep.body=make(jeepBody,[-1.05,.36,-2.15,1.05,1.28,2.2],.03,(r,p)=>p[1]<.5&&Math.abs(p[0])<.7?[V_PL,32]:[V_W,36]);
 V.jeep.more=[meshOf(m=>{clayInto(m,clay(jeepTrim,[-1.16,.34,-2.3,1.16,1.14,2.38],.026,.006,.08),()=>[V_PL,32]);
  for(const s of[-1,1]){vrb(m,s*.83-.015,.86,-.28,s*.83+.02,.89,-.14,.01,V_DK,17);vrb(m,s*.72-.02,1.09,1.05,s*.72+.03,1.12,1.18,.01,V_DK,17);for(const z of[.42,-.3])vrb(m,s*.84-.012,.6,z-.035,s*.84+.014,.66,z+.035,.008,V_DK,17);
   vrb(m,s*.99-.09,.3,-1.98,s*.99+.09,.62,-1.95,.01,V_RUB,28);vcylZ(m,s*.22,1.02,2.28,2.36,.075,V_HL,13);vcylZ(m,s*.22,1.02,2.24,2.32,.09,V_DK,17);vrb(m,s*.92-.06,.98,1.72,s*.92+.06,1.03,1.8,.015,[1,.5,.08],13)}
  vrb(m,-.3,1.165,1.0,-.12,1.185,1.35,.008,V_DK,32);vrb(m,.12,1.165,1.0,.3,1.185,1.35,.008,V_DK,32);
  vtube(m,[-.62,1.17,1.02],[.1,1.17,.86],.009,V_DK,28);vtube(m,[-.1,1.17,.9],[.6,1.17,1.02],.009,V_DK,28)},6000)];
 V.quad.body=make(quadBody,[-.78,.42,-1.2,.78,1.12,1.25],.02,(r,p)=>p[1]<.64&&Math.abs(p[0])<.3?[V_PL,32]:[V_W,36],.09);
 V.boat.body=make(boatHull,[-1.02,-.22,-2.5,1.02,1.2,2.62],.03,(r,p,n)=>[V_W,36]);
 // see-through windscreens, drawn after everything solid
 V.jeep.glass=meshOf(m=>m.add(pRBox(1.3,.012,.655,.004),M4.trs(0,1.4,.63,0,1.026,0,1,1,1),V_GL,8),64);
 // the windscreen's frame
 V.jeep.more.push(meshOf(m=>{const F=M4.trs(0,1.4,.63,0,1.026,0,1,1,1),c=[[-.67,-.335],[.67,-.335],[.67,.335],[-.67,.335]].map(([x,z])=>M4.pt(F,[x,0,z]));for(let i=0;i<4;i++)vtube(m,c[i],c[(i+1)%4],i===0?.03:.022,V_DK,17);vtube(m,c[0],V3.add(c[0],[0,-.12,.06]),.03,V_DK,17);vtube(m,c[1],V3.add(c[1],[0,-.12,.06]),.03,V_DK,17)},800));
 V.boat.glass=meshOf(m=>m.add(pRBox(1.24,.012,.7,.004),M4.trs(0,1.45,.7,0,.95,0,1,1,1),V_GL,8),64)}
function drawVehGlass(P,e){const pg=MB.veh.sedan&&MB.veh.sedan.glass;if(pg&&typeof PARKED_CARS!=='undefined')for(const c of PARKED_CARS)if(Math.hypot(c.x-e[0],c.z-e[2])<70)drawMesh(P,pg,c.M);for(const v of S.vehicles){const g=MB.veh[v.type].glass;if(!g||v.dead||Math.hypot(v.x-e[0],v.z-e[2])>90)continue;drawMesh(P,g,v.M)}}

// ---------- parked town car: a four door saloon with a sloped bonnet and boot, glass house, panel seams, lamps, grille and mirrors.
// Car frame: +z forward, x across, y up, wheels on the ground at y=0. Built once and copied into the town chunks in each car's colour.
const SAL={L:2.27,W:.9,wz:1.36,wr:.33};
const salRoof=z=>z>.95?.0:z>.34?.96+(.95-z)/(.95-.34)*.46:z>-.62?1.42+.015*Math.cos((z+.14)*3.3):z>-1.3?1.42-((-.62-z)/.68)*.44:.0;
function salBody(x,y,z){const ax=Math.abs(x),az=Math.abs(z),end=smooth(1.55,2.27,az);
 // waist-high body: bonnet falls toward the nose, the boot is short and high
 const top=z>0?.93-.12*smooth(.9,2.27,z)*smooth(.9,2.27,z)+.015*smooth(1.1,.95,z):.96-.06*smooth(-1.4,-2.27,z);let hw=.9-.05*((y-.62)/.35)**2-.11*end*end;
 let d=smaxK(ax-hw,y-top,.07);d=smaxK(d,.2-y+.05*end,.07);d=smaxK(d,az-2.27+.18*smooth(.6,.25,y)*0,.12);d=smaxK(d,(az-2.27)+.25*((y-.62)/.4)**2*(z>0?1:.6),.1);
 // glass house, narrower at the roof
 const rt=salRoof(z);if(rt>0){const cw=.84-.13*clamp((y-.95)/.47,0,1);const c=smaxK(smaxK(ax-cw,y-rt,.06),.85-y,.02);d=sminK(d,c,.05)}
 // wheel arches cut out, with a soft lip
 for(const cz of[SAL.wz,-SAL.wz]){const q=Math.hypot(y-SAL.wr,z-cz);d=smaxK(d,-(q-.415),.035)}
 REG=0;return d}
function salPaint(r,p,n,col,bare){const[x,y,z]=p,ax=Math.abs(x),rt=salRoof(z),GL=[[.045,.055,.065],8],DK=[[.03,.03,.033],32],CH=[[.75,.76,.78],17];
 if(y<.24)return DK;
 for(const cz of[SAL.wz,-SAL.wz])if(Math.hypot(y-SAL.wr,z-cz)<.425&&ax<.82)return DK; // inside of the wheel arches
 if(bare)return y<.42&&(z>1.9||z<-1.9)?DK:[col,36];
 if(z>2.08&&y>.46&&y<.64&&ax<.46){const sl=Math.sin(y*160)>.2;return sl?CH:DK}
 if(z>1.96&&y>.66&&y<.8&&ax>.44&&ax<.82&&n[2]>.2)return[[1.1,1.08,1],13];
 if(z<-2.0&&y>.74&&y<.88&&ax>.42&&ax<.86&&n[2]<-.2)return[[.55,.02,.02],13];
 if(z<-2.1&&y>.5&&y<.66&&ax<.26&&n[2]<-.5)return[[.85,.82,.6],19];
 if(y<.42&&(z>1.9||z<-1.9))return DK;
 if(ax>.86&&y>.8&&y<.84&&(Math.abs(z-.3)<.08||Math.abs(z+.75)<.08))return CH;
 return[col,36]}
let SALC=null;
function salClay(){return SALC||(SALC=clay(salBody,[-.98,.16,-2.36,.98,1.48,2.36],.028,.008,.1))}
// copy a saloon into a chunk mesh: M places it in the world
function salInto(m,M,col){clayInto(m,salClay(),(r,p,n)=>salPaint(r,p,n,col),M);
 for(const s of[-1,1]){m.add(pIco(2),M4.mul(M,M4.trs(s*.95,1.0,.78,0,0,0,.07,.055,.1)),col,27);m.add(pRBox(.04,.05,.08,.01),M4.mul(M,M4.trs(s*.9,.99,.8,0,0,0,1,1,1)),[.03,.03,.033],32)}
 m.add(pRBox(.5,.12,.02,.01),M4.mul(M,M4.trs(0,.58,-2.27,0,0,0,1,1,1)),[.9,.9,.86],19);salGlass(m,M);
 for(const s of[-1,1]){m.add(pRBox(.012,.05,2.3,.01),M4.mul(M,M4.trs(s*.9,.5,-.05,0,0,0,1,1,1)),[.035,.035,.04],32);for(const z of[-.06,-1.08])m.add(pRBox(.006,.5,.008,.003),M4.mul(M,M4.trs(s*(.893+.0),.68,z,0,0,0,1,1,1)),[.02,.02,.022],32)}
 for(const sx of[-1,1])for(const sz of[SAL.wz,-SAL.wz])parkWheel(m,M4.mul(M,M4.trs(sx*.79,SAL.wr,sz,0,0,-Math.PI/2*sx,1,1,1)),SAL.wr,.23)}
// tyre with rounded shoulders and a five spoke alloy, outer face toward +y of its frame
function parkWheel(m,T,r,w){const h=w/2,TY=[.045,.045,.05],RM=[.66,.67,.7],SP=[.74,.75,.78];
 // tyre: open tube, shoulders rounded, the side wall folds in to the rim lip
 m.add(pLathe([[-h+.02,r*.64],[-h,r*.8],[-h+.018,r*.94],[-h+.05,r*.995],[0,r],[h-.05,r*.995],[h-.018,r*.94],[h,r*.8],[h-.015,r*.665]],30),T,TY,28);
 // dished alloy: polished lip, then a dark barrel behind the spokes
 m.add(pLathe([[h-.015,r*.665],[h-.01,r*.65],[h-.02,r*.6],[h-.09,r*.58]],30),T,RM,17);
 m.add(pCyl(20),M4.mul(T,M4.trs(0,h-.1,0,0,0,0,r*.6,.012,r*.6)),[.12,.12,.13],17);
 for(let i=0;i<5;i++){const a=i/5*Math.PI*2;m.add(pRBox(.05,.035,r*.5,.012),M4.mul(T,M4.mul(M4.trs(0,h-.04,0,a,0,0,1,1,1),M4.trs(0,0,r*.34,.12,0,0,1,1,1))),SP,17)}
 m.add(pCyl(14),M4.mul(T,M4.trs(0,h-.045,0,0,0,0,r*.17,.035,r*.17)),SP,17);m.add(pCyl(10),M4.mul(T,M4.trs(0,h-.02,0,0,0,0,r*.07,.012,r*.07)),[.08,.08,.09],32);
 // brake disc and calliper seen through the spokes
 m.add(pCyl(18),M4.mul(T,M4.trs(0,h-.16,0,0,0,0,r*.5,.02,r*.5)),[.38,.37,.36],17);m.add(pRBox(.09,.05,.12,.02),M4.mul(T,M4.trs(0,h-.13,r*.38,0,0,0,1,1,1)),[.6,.12,.08],27)}

// crisp glass panes laid just outside the sculpted glass house, each on a black rubber seal a little larger than the glass
const SAL_CW=y=>.84-.13*clamp((y-.95)/.47,0,1);
function salGlass(m,M){const GLC=[.05,.065,.08],SEAL=[.02,.02,.022],F=(q,c,mat)=>{const n=V3.cross(V3.sub(q[1],q[0]),V3.sub(q[2],q[0])),k=[0,1,2].map(i=>q.reduce((a,v)=>a+v[i],0)/q.length);if(V3.dot(n,V3.sub(k,[0,.75,0]))<0)q=q.slice().reverse();const w=q.map(v=>M4.pt(M,v));m.tri(w[0],w[1],w[2],c,mat);if(w.length>3)m.tri(w[0],w[2],w[3],c,mat)};
 // grow a polygon about its centre (the seal), in the plane it lies in
 const grow=(q,k)=>{const c=[0,1,2].map(i=>q.reduce((a,v)=>a+v[i],0)/q.length);return q.map(v=>v.map((x,i)=>c[i]+(x-c[i])*k))};
 for(const s of[-1,1]){const sx=(y,o)=>s*(SAL_CW(y)+o);
  const side=(pts,o)=>pts.map(([z,y])=>[sx(y,o),y,z]);
  for(const pts of[[[.8,1.0],[.4,1.34],[-.015,1.34],[-.015,1.0]],[[-.105,1.0],[-.105,1.34],[-.6,1.34],[-1.08,1.0]]]){
   F(grow(side(pts,.004),1.035),SEAL,32);F(side(pts,.008),GLC,8)}}
 const ws=z=>.96+(.95-z)/.61*.46,rw=z=>1.42-((-.62-z)/.68)*.44;
 // windscreen and rear window lie on the sloped planes of the roof line, pushed out along their normals
 const plane=(pts,nz,ny,o)=>{const l=Math.hypot(nz,ny);return pts.map(([x,y,z])=>[x,y+ny/l*o,z+nz/l*o])};
 const wsc=[[-.72,ws(.88),.88],[.72,ws(.88),.88],[.63,ws(.41),.41],[-.63,ws(.41),.41]],rr=[[-.62,rw(-.67),-.67],[.62,rw(-.67),-.67],[.68,rw(-1.22),-1.22],[-.68,rw(-1.22),-1.22]];
 F(plane(grow(wsc,1.04),.46,.61,.004),SEAL,32);F(plane(wsc,.46,.61,.009),GLC,8);
 F(plane(grow(rr,1.04),-.44,.68,.004),SEAL,32);F(plane(rr,-.44,.68,.009),GLC,8)}

// lamps, grille, plate, mirrors, handles, strips and glass for the driveable saloon, as parts laid on the sculpted body
function salTrim(m,M){const A=(pr,T,c,mt)=>m.add(pr,M4.mul(M,T),c,mt),DK=[.03,.03,.033],CH=[.75,.76,.78];
 for(const s of[-1,1]){A(pRBox(.34,.1,.05,.03),M4.trs(s*.6,.73,2.235,0,0,0,1,1,1),[1.1,1.08,1],13);A(pRBox(.36,.12,.04,.03),M4.trs(s*.6,.73,2.22,0,0,0,1,1,1),CH,17);
  A(pRBox(.36,.1,.05,.03),M4.trs(s*.62,.81,-2.215,0,0,0,1,1,1),[.6,.02,.02],13);A(pRBox(.1,.05,.04,.015),M4.trs(s*.84,.64,2.2,0,0,0,1,1,1),[1,.55,.1],13);
  A(pIco(2),M4.trs(s*.95,1.0,.78,0,0,0,.07,.055,.1),[.05,.05,.055],32);
  for(const z of[.3,-.75])A(pRBox(.02,.03,.14,.01),M4.trs(s*.905,.82,z,0,0,0,1,1,1),CH,17);
  A(pRBox(.012,.05,2.3,.01),M4.trs(s*.9,.5,-.05,0,0,0,1,1,1),DK,32);for(const z of[-.06,-1.08])A(pRBox(.006,.5,.008,.003),M4.trs(s*.893,.68,z,0,0,0,1,1,1),DK,32)}
 A(pRBox(.8,.16,.04,.02),M4.trs(0,.56,2.24,0,0,0,1,1,1),DK,32);for(let i=0;i<4;i++)A(pRBox(.76,.012,.045,.005),M4.trs(0,.5+i*.04,2.25,0,0,0,1,1,1),CH,17);
 A(pRBox(.5,.12,.02,.01),M4.trs(0,.58,-2.25,0,0,0,1,1,1),[.9,.9,.86],19);salGlass(m,M)}
