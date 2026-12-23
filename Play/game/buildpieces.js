'use strict';
/* Build pieces made the way a carpenter would make them, in the browser only (the server keeps the same boxes for collision):
   - wall and cover: horizontal boards with gaps, butt joints staggered over the studs, nailed to a stud frame
     with top and bottom plates, blocking and a diagonal brace on the back, steel corner brackets on the face;
   - floor: deck boards on joists and rim boards, nailed along the joists;
   - ramp: boards across three stringers, with anti-slip battens;
   - roof: rafters, sheathing, staggered rows of cedar shakes, a ridge cap and boarded gable ends.
   Sizes and boxes match game/actors.js (wall 4 x 3 m, 0.24 m thick; floor 4 x 4 m; ramp rises 3 m over 4 m; roof ridge 1.5 m).
   Board colours vary a little per board, from a fixed seed, so every copy of a piece looks the same. */
const BUILDP={board:[.8,.6,.4],frame:[.6,.45,.31],shake:[.56,.42,.32],metal:[.24,.24,.26],gap:.014,seed:7,wood:18}; // wood: material 18, sawn grain (gl.js)
// m, but every box drawn through it leaves out the hole [x0,x1,y0,y1,z0,z1]
function cutBox(m,H){if(!H)return m;return{add:(...a)=>m.add(...a),box(x0,y0,z0,x1,y1,z1,...c){const[a,b,e,f,g,h]=H,put=(p,q,r,s,t,u)=>{if(s-p>.002&&t-q>.002&&u-r>.002)m.box(p,q,r,s,t,u,...c)};
 if(x1<=a||x0>=b||y1<=e||y0>=f||z1<=g||z0>=h)return put(x0,y0,z0,x1,y1,z1);put(x0,y0,z0,a,y1,z1);put(b,y0,z0,x1,y1,z1);const l=Math.max(x0,a),r=Math.min(x1,b);put(l,y0,z0,r,e,z1);put(l,f,z0,r,y1,z1);const d=Math.max(y0,e),t=Math.min(y1,f);put(l,d,z0,r,t,g);put(l,d,h,r,t,z1)}}}
function buildPieceMeshes(){
 let sd=BUILDP.seed;const rnd1=()=>(sd=(sd*16807)%2147483647)/2147483647,jit=(c,k=.1)=>{const v=1+(rnd1()-.5)*2*k,h=(rnd1()-.5)*.05;return[c[0]*v*(1+h),c[1]*v,c[2]*v*(1-h)]};
 const W=BUILDP.wood,MT=33,nail=(m,x,y,z,ax)=>ax==='z'?m.box(x-.007,y-.007,z,x+.007,y+.007,z+.005,BUILDP.metal,MT,0):m.box(x-.007,y,z-.007,x+.007,y+.005,z+.007,BUILDP.metal,MT,0);
 // wall-like: h tall, boards on the face (+z), frame behind
 const wallish=(h,nb,hole)=>meshOf(m0=>{const m=cutBox(m0,hole&&[hole[0],hole[1],hole[2],hole[3],-9,9]);const studs=[-1.95,-.975,0,.975,1.95],sw=.045,F=BUILDP.frame;
  m.box(-2,0,-.1,2,.09,0,jit(F,.05),W,.1);m.box(-2,h-.09,-.1,2,h,0,jit(F,.05),W,.1);                       // plates
  for(const x of studs)m.box(Math.max(-2,x-sw),.09,-.1,Math.min(2,x+sw),h-.09,0,jit(F,.06),W,.1);           // studs
  if(h>2)for(let i=0;i<4;i++){const a=studs[i]+sw,b=studs[i+1]-sw,y=h*.5+(i%2?.08:-.08);m.box(a,y-.045,-.095,b,y+.045,-.005,jit(F,.06),W,.1)} // blocking
  const len=Math.hypot(3.9,h-.2),ang=Math.atan2(h-.2,3.9);if(!hole)m.add(pCube(),M4.trs(0,h/2,-.11,0,0,ang,len,.11,.02),jit(F,.05),W);      // brace across the back
  const bh=(h-BUILDP.gap*(nb-1))/nb;
  for(let i=0;i<nb;i++){const y0=i*(bh+BUILDP.gap),y1=y0+bh,z=.026+(rnd1()-.5)*.006,c=jit(BUILDP.board,.12),cut=i%3===0?null:i%3===1?-.975:.975;
   if(cut===null)m.box(-2,y0,0,2,y1,z,c,W,.06);else{m.box(-2,y0,0,cut-.003,y1,z,c,W,.06);m.box(cut+.003,y0,0,2,y1,z+(rnd1()-.5)*.004,jit(BUILDP.board,.12),W,.06)}
   for(const x of studs){const xx=Math.max(-1.97,Math.min(1.97,x));nail(m,xx-(cut===x?.025:0),y0+bh*.3,z,'z');nail(m,xx+(cut===x?.025:0),y0+bh*.72,z,'z')}}
  for(const sx of[-1,1])for(const sy of[0,1]){const x0=sx<0?-2:1.84,y0=sy?h-.16:0;m.box(x0,y0,.028,x0+.16,y0+.16,.034,BUILDP.metal,MT,0);for(const k of[.04,.12])nail(m,x0+k,y0+(sy?.12:.04),.034,'z')}
  m.box(-2.02,h,-.11,2.02,h+.03,.05,jit(F,.04),W,.1)});                                                    // top cap
 MB.far={};for(const k of['wall','floor','ramp','roof','cover'])MB.far[k]=MB[k]; /* the plain shapes from actors.js serve at a distance */
 MB.wall=wallish(3,12);MB.cover=wallish(1.3,5);
 for(const[k,n,nb]of[[1,'wall',12],[5,'cover',5]])EDITS[k].forEach((E,i)=>{if(!i)return;const H=E.h||PIECEH[k];MB[n+i]=wallish(H,Math.round(nb*H/PIECEH[k]),E.hole);MB.far[n+i]=meshOf(m=>cutBox(m,E.hole&&[E.hole[0],E.hole[1],E.hole[2],E.hole[3],-9,9]).box(-2,0,-.11,2,H,.03,BUILDP.board,W,.06))});
 // floor: joists along z, rim boards, deck boards along x
 const floorish=hole=>meshOf(m0=>{const m=cutBox(m0,hole);const F=BUILDP.frame,js=[-1.92,-.96,0,.96,1.92];
  for(const x of js)m.box(x-.035,-.2,-1.96,x+.035,-.035,1.96,jit(F,.06),W,.1);
  for(const s of[-1,1])m.box(-2,-.2,s*1.96-.035,2,-.035,s*1.96+.035,jit(F,.05),W,.1);
  const n=16,bw=(4-BUILDP.gap*(n-1))/n;
  for(let i=0;i<n;i++){const z0=-2+i*(bw+BUILDP.gap),y=-.002+(rnd1()-.5)*.005;m.box(-2,-.035,z0,2,y,z0+bw,jit(BUILDP.board,.12),W,.06);for(const x of[-1.92,0,1.92]){nail(m,x,y,z0+bw*.3,'y');nail(m,x,y,z0+bw*.7,'y')}}});
 MB.floor=floorish();[[-.85,.85,-9,9,-.85,.85],[-9,9,-9,9,-9,0]].forEach((h,i)=>{MB['floor'+(i+1)]=floorish(h);MB.far['floor'+(i+1)]=meshOf(m=>cutBox(m,h).box(-2,-.2,-2,2,0,2,BUILDP.board,W,.06))});
 // ramp: rises 3 m over 4 m towards +z; v runs up the slope (0..5 m), w is height above the walking surface
 MB.ramp=meshOf(m=>{const a=Math.atan2(3,4),sa=Math.sin(a),ca=Math.cos(a),F=BUILDP.frame,P=(v,w)=>[0,v*sa+w*ca,-2+v*ca-w*sa];
  const piece=(x,v,w,sx,sy,sz,c)=>{const p=P(v,w);m.add(pCube(),M4.trs(x,p[1],p[2],0,-a,0,sx,sy,sz),c,W)};
  for(const x of[-1.9,0,1.9])piece(x,2.5,-.15,.08,.22,5,jit(F,.06));
  const n=20,bw=(5-BUILDP.gap*(n-1))/n;for(let i=0;i<n;i++){const v=i*(bw+BUILDP.gap)+bw/2;piece((rnd1()-.5)*.02,v,-.02+(rnd1()-.5)*.004,3.94,.04,bw,jit(BUILDP.board,.12));for(const x of[-1.9,0,1.9])for(const d of[-.07,.07]){const p=P(v+d,0);m.add(pCube(),M4.trs(x,p[1],p[2],0,-a,0,.014,.01,.014),BUILDP.metal,MT)}}
  for(let i=1;i<10;i++)piece(0,i*.5,.018,3.7,.036,.05,jit(F,.06))});
 // roof: two slopes from the 1.5 m ridge (along x) down to z = +-2
 MB.roof=meshOf(m=>{const a=Math.atan2(1.5,2),sa=Math.sin(a),ca=Math.cos(a),L=Math.hypot(2,1.5),F=BUILDP.frame;
  for(const s of[-1,1]){const P=(v,w)=>[1.5-v*sa+w*ca,s*(v*ca+w*sa)],part=(x,v,w,sx,sy,sz,c,mt=W)=>{const p=P(v,w);m.add(pCube(),M4.trs(x,p[0],p[1],0,s*a,0,sx,sy,sz),c,mt)};
   for(const x of[-1.95,-.975,0,.975,1.95])part(x,L/2,-.1,.06,.14,L+.12,jit(F,.06));                     // rafters
   part(0,L/2+.05,-.02,4.24,.025,L+.12,jit(F,.08));                                                    // sheathing
   const rows=12,rl=(L+.12)/rows;for(let r=0;r<rows;r++){const v=L+.1-(r+1)*rl+rl*.5,off=r%2?.25:0,c0=jit(BUILDP.shake,.06);  // shakes, eaves first
    for(let x=-2.12-off;x<2.12;x+=.5){const x0=Math.max(-2.12,x+.006),x1=Math.min(2.12,x+.5-.006);if(x1-x0<.06)continue;part((x0+x1)/2,v-rl*.15,.008+.006*(rnd1()),x1-x0,.018,rl*1.3,jit(c0,.1))}}
   part(0,.07,.03,4.3,.025,.16,jit(F,.05))}                                                            // ridge cap board
  m.box(-2.15,1.42,-.07,2.15,1.58,.07,jit(F,.05),W,.1);                                                // ridge beam
  for(const x of[-1,1]){const n=16,bw=4/n;for(let i=0;i<n;i++){const z0=-2+i*bw,zc=z0+bw/2,top=Math.max(.05,1.5*(1-Math.abs(zc)/2)-.04);m.box(x*1.96-.025,0,z0+.004,x*1.96+.025,top,z0+bw-.004,jit(BUILDP.board,.12),W,.06)}}})}
const _initActorsBP=initActors;initActors=function(){_initActorsBP.apply(this,arguments);try{buildPieceMeshes()}catch(e){console.warn('build pieces kept the simple shapes:',e)}};
