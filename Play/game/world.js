'use strict';
/* Island of Aurelia: terrain, towns, houses, nature, collision. Fixed seed, so the map is the same every match. */
const R_ISLAND=560,HALF=720,HR=2,HN=HALF*2/HR+1,HG=new Float32Array(HN*HN),CR=4,CN=HALF*2/CR+1,CH=64,NCH=Math.ceil(HALF*2/CH);
const TOWNS=[{n:'Sunspire',x:30,z:10,r:80},{n:'Harbor Glen',x:330,z:-170,r:58},{n:'Old Mill',x:-310,z:170,r:55},{n:'Lantern Bay',x:110,z:350,r:55},{n:'Pinewood',x:170,z:-330,r:50},{n:'Copper Ridge',x:-215,z:-150,r:42}];
const PEAK={x:-300,z:-300,h:80,r:105};
// lights that shine at dusk and night: 'id' -> [x,y,z,strength] (strength below .5: a lantern that shines all round)
const LAMPS=new Map();
const DOORS=[],PLOTS=[],ROADS=[],FIELDS=[],HOUSES=[],LOOTSPOTS=[],CRATESPOTS=[],SMOKE=[],POI=[];
let solids=[],trees=[];
const PAL={siding:[[.93,.9,.82],[.66,.78,.86],[.7,.8,.66],[.9,.72,.62],[.96,.95,.93],[.88,.82,.6],[.6,.66,.72]],roof:[[.45,.16,.13],[.24,.3,.4],[.36,.26,.2],[.22,.22,.24],[.3,.38,.28]],trim:[[.97,.97,.95],[.25,.25,.28],[.94,.92,.86]],shutter:[[.2,.33,.45],[.36,.2,.16],[.2,.36,.24],[.15,.15,.17]]};

// ---------- height field
function rawH(x,z){const r=Math.hypot(x,z),ax=r>1?x/r:0,az=r>1?z/r:0;if(r>700)return -13;
 const coast=R_ISLAND*(.9+.17*fbm(ax*1.6+3.1,az*1.6+7.7,3)),e=(coast-r)/95,land=smooth(-.45,1,e);
 let h=3.2+14*Math.max(0,fbm(x*.0042,z*.0042,5)+.2)+2.5*fbm(x*.03,z*.03,2);
 const md=Math.hypot(x-PEAK.x,z-PEAK.z);h+=PEAK.h*Math.exp(-md*md/(2*PEAK.r*PEAK.r))*(.85+.3*fbm(x*.012,z*.012,4));
 return lerp(-13,h,land)}
// ---------- the Silverrun river: a spline from the inland lake to the west coast, with a fast lookup grid
const RIVER_PTS=[[-70,-395],[-95,-300],[-105,-200],[-112,-110],[-120,-30],[-150,55],[-190,110],[-232,215],[-270,310],[-330,395],[-385,470],[-445,560],[-500,640]];
const LAKE={x:-70,z:-405,r:26},RIV=[],RG=new Map(),RGS=32;
{const P=RIVER_PTS;for(let i=0;i<P.length-1;i++){const p0=P[Math.max(0,i-1)],p1=P[i],p2=P[i+1],p3=P[Math.min(P.length-1,i+2)];
  for(let k=0;k<10;k++){const t=k/10,t2=t*t,t3=t2*t,f=(a,b,c,d)=>.5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);let x=f(p0[0],p1[0],p2[0],p3[0]),z=f(p0[1],p1[1],p2[1],p3[1]);
   const n=noise2(x*.02+40,z*.02)*9;x+=n;z+=n*.6;RIV.push({x,z,w:lerp(6,17,(i+t)/(P.length-1))})}}
 for(let i=0;i<RIV.length-1;i++){const a=RIV[i],b=RIV[i+1];const M=60;for(let gx=Math.floor((Math.min(a.x,b.x)-M)/RGS);gx<=Math.floor((Math.max(a.x,b.x)+M)/RGS);gx++)for(let gz=Math.floor((Math.min(a.z,b.z)-M)/RGS);gz<=Math.floor((Math.max(a.z,b.z)+M)/RGS);gz++){const k=gx*4096+gz;let l=RG.get(k);if(!l)RG.set(k,l=[]);l.push(i)}}}
function riverAt(x,z){const l=RG.get(Math.floor(x/RGS)*4096+Math.floor(z/RGS));let best={d:1e9,w:6,dx:0,dz:1};if(!l)return best;
 for(const i of l){const a=RIV[i],b=RIV[i+1],ax=b.x-a.x,az=b.z-a.z,L2=ax*ax+az*az,t=clamp(((x-a.x)*ax+(z-a.z)*az)/L2,0,1),d=Math.hypot(x-a.x-ax*t,z-a.z-az*t);if(d<best.d){const L=Math.sqrt(L2);best={d,w:lerp(a.w,b.w,t),dx:ax/L,dz:az/L}}}return best}
function carveRiver(x,z,h){const r=riverAt(x,z);const ld=Math.hypot(x-LAKE.x,z-LAKE.z);
 if(r.d<r.w+140){const vh=2.4+Math.max(0,r.d-r.w)*.16;h=Math.min(h,lerp(h,vh,smooth(r.w+140,r.w+18,r.d)));h=Math.min(h,lerp(h,-2.6,smooth(r.w+7,r.w*.45,r.d)))}
 if(ld<LAKE.r+120){h=Math.min(h,lerp(h,2.4+Math.max(0,ld-LAKE.r)*.16,smooth(LAKE.r+120,LAKE.r+15,ld)));h=Math.min(h,lerp(h,-3.2,smooth(LAKE.r+6,LAKE.r*.4,ld)))}return h}
const nearRiver=(x,z,m)=>{const r=riverAt(x,z);return r.d<r.w+m||Math.hypot(x-LAKE.x,z-LAKE.z)<LAKE.r+m};
function townH(x,z){let h=carveRiver(x,z,rawH(x,z));for(const t of TOWNS){const d=Math.hypot(x-t.x,z-t.z);if(d<t.r+45)h=lerp(h,t.h,smooth(t.r+45,t.r*.8,d))}return h}
function finalH(x,z){let h=townH(x,z);for(const p of PLOTS){const dx=Math.abs(x-p.x)-p.hw,dz=Math.abs(z-p.z)-p.hd;if(dx>9||dz>9)continue;const d=Math.hypot(Math.max(dx,0),Math.max(dz,0));h=lerp(h,p.h,smooth(9,1,d))}return h}
function ground(x,z){const fx=(x+HALF)/HR,fz=(z+HALF)/HR;if(fx<0||fz<0||fx>=HN-1||fz>=HN-1)return -13;const i=fx|0,j=fz|0,u=fx-i,v=fz-j,k=j*HN+i;return lerp(lerp(HG[k],HG[k+1],u),lerp(HG[k+HN],HG[k+HN+1],u),v)}
function gnorm(x,z){const a=ground(x-1.5,z),b=ground(x+1.5,z),c=ground(x,z-1.5),d=ground(x,z+1.5);return V3.norm([a-b,3,c-d])}
function roadDist(x,z){let best=1e9;for(const r of ROADS){const ax=r.b[0]-r.a[0],az=r.b[1]-r.a[1],t=clamp(((x-r.a[0])*ax+(z-r.a[1])*az)/(ax*ax+az*az),0,1),d=Math.hypot(x-r.a[0]-ax*t,z-r.a[1]-az*t);if(d<best)best=d}return best}
const inTown=(x,z,f=1)=>TOWNS.some(t=>Math.hypot(x-t.x,z-t.z)<t.r*f);
const nearPlot=(x,z,m)=>PLOTS.some(p=>Math.abs(x-p.x)<p.hw+m&&Math.abs(z-p.z)<p.hd+m);
const inField=(x,z)=>FIELDS.find(f=>x>f.x0&&x<f.x1&&z>f.z0&&z<f.z1);

// ---------- solids: axis-aligned boxes (t=0), ramps (t=1, rising toward dir 0:+z 1:+x 2:-z 3:-x), roofs (t=2, ridge along ax 0:x 1:z)
const GS=8,GW=Math.ceil(HALF*2/GS),SG=new Map();let stamp=1;
function sAdd(b){b.cells=[];const i0=Math.max(0,Math.floor((b.x0+HALF)/GS)),i1=Math.min(GW-1,Math.floor((b.x1+HALF)/GS)),j0=Math.max(0,Math.floor((b.z0+HALF)/GS)),j1=Math.min(GW-1,Math.floor((b.z1+HALF)/GS));
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const k=j*GW+i;let a=SG.get(k);if(!a)SG.set(k,a=[]);a.push(b);b.cells.push(k)}solids.push(b);return b}
function sDel(b){if(b.dead)return;if(b.parts)for(const q of b.parts)sDel(q);b.dead=true; /* parts: an edited build piece, game/editpieces.js */ if(!b.cells)return;for(const k of b.cells){const a=SG.get(k),i=a.indexOf(b);if(i>=0)a.splice(i,1)}const i=solids.indexOf(b);if(i>=0)solids.splice(i,1)}
function sMove(b){if(b.dead)return;const i0=Math.max(0,Math.floor((b.x0+HALF)/GS)),i1=Math.min(GW-1,Math.floor((b.x1+HALF)/GS)),j0=Math.max(0,Math.floor((b.z0+HALF)/GS)),j1=Math.min(GW-1,Math.floor((b.z1+HALF)/GS));
 const r=b._r;if(r&&r[0]===i0&&r[1]===i1&&r[2]===j0&&r[3]===j1)return;for(const k of b.cells){const a=SG.get(k),i=a.indexOf(b);if(i>=0)a.splice(i,1)}b.cells=[];b._r=[i0,i1,j0,j1];
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const k=j*GW+i;let a=SG.get(k);if(!a)SG.set(k,a=[]);a.push(b);b.cells.push(k)}}
const _near=[];function sNear(x0,z0,x1,z1){stamp++;_near.length=0;const i0=Math.max(0,Math.floor((x0+HALF)/GS)),i1=Math.min(GW-1,Math.floor((x1+HALF)/GS)),j0=Math.max(0,Math.floor((z0+HALF)/GS)),j1=Math.min(GW-1,Math.floor((z1+HALF)/GS));
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const a=SG.get(j*GW+i);if(a)for(const b of a)if(b._s!==stamp){b._s=stamp;_near.push(b)}}return _near}
function topOf(b,x,z){if(b.t===1){const t=b.dir===0?(z-b.z0)/(b.z1-b.z0):b.dir===1?(x-b.x0)/(b.x1-b.x0):b.dir===2?(b.z1-z)/(b.z1-b.z0):(b.x1-x)/(b.x1-b.x0);return b.y0+clamp(t,0,1)*(b.y1-b.y0)}
 if(b.t===2)return b.y1-(b.ax===0?Math.abs(z-(b.z0+b.z1)/2):Math.abs(x-(b.x0+b.x1)/2))*b.k;return b.y1}
function heightAt(x,z,py){let g=ground(x,z);for(const b of sNear(x,z,x,z)){if(x<b.x0||x>b.x1||z<b.z0||z>b.z1)continue;const t=topOf(b,x,z);if(t<=py+.75&&t>g)g=t}return g}
function pushOut(u,r){const hh=u.crouch?1.3:1.8;for(let it=0;it<2;it++)for(const b of sNear(u.x-r,u.z-r,u.x+r,u.z+r)){if(b.t===1||b.ghost)continue;const top=b.t===2?topOf(b,u.x,u.z):b.y1;
 if(top<=u.y+.75||b.y0>=u.y+hh)continue;const nx=clamp(u.x,b.x0,b.x1),nz=clamp(u.z,b.z0,b.z1),dx=u.x-nx,dz=u.z-nz,d=Math.hypot(dx,dz);
 if(d<r){if(d>1e-4){u.x+=dx/d*(r-d);u.z+=dz/d*(r-d)}else{const ex=Math.min(u.x-b.x0,b.x1-u.x),ez=Math.min(u.z-b.z0,b.z1-u.z);if(ex<ez)u.x+=(u.x-b.x0<b.x1-u.x?-1:1)*(ex+r);else u.z+=(u.z-b.z0<b.z1-u.z?-1:1)*(ez+r)}u.hit=true}}}
function rayAABB(o,d,b,max){let t0=0,t1=max;const lo=[b.x0,b.y0,b.z0],hi=[b.x1,b.t===0?b.y1:b.y1+.1,b.z1];for(let a=0;a<3;a++){if(Math.abs(d[a])<1e-9){if(o[a]<lo[a]||o[a]>hi[a])return null}else{let p=(lo[a]-o[a])/d[a],q=(hi[a]-o[a])/d[a];if(p>q){const s=p;p=q;q=s}if(p>t0)t0=p;if(q<t1)t1=q;if(t0>t1)return null}}return[t0,t1]}
function rayHit(o,d,b,max){const r=rayAABB(o,d,b,max);if(!r)return Infinity;if(b.t===0)return r[0];
 const th=b.t===1?.35:.45,ins=t=>{const x=o[0]+d[0]*t,y=o[1]+d[1]*t,z=o[2]+d[2]*t,top=topOf(b,x,z);return y<=top+.02&&y>=top-th};
 const n=12;let prev=r[0];if(ins(prev))return prev;for(let i=1;i<=n;i++){const t=r[0]+(r[1]-r[0])*i/n;if(ins(t)){let a=prev,c=t;for(let k=0;k<5;k++){const m=(a+c)/2;if(ins(m))c=m;else a=m}return c}prev=t}return Infinity}
function castSolids(o,d,max){let best=max,hit=null;stamp++;const dx=d[0],dz=d[2],x=o[0]+HALF,z=o[2]+HALF;let i=Math.floor(x/GS),j=Math.floor(z/GS);const si=dx>0?1:-1,sj=dz>0?1:-1;
 const tdx=Math.abs(dx)>1e-9?GS/Math.abs(dx):Infinity,tdz=Math.abs(dz)>1e-9?GS/Math.abs(dz):Infinity;let tmx=Math.abs(dx)>1e-9?(dx>0?(i+1)*GS-x:x-i*GS)/Math.abs(dx):Infinity,tmz=Math.abs(dz)>1e-9?(dz>0?(j+1)*GS-z:z-j*GS)/Math.abs(dz):Infinity;
 for(let it=0;it<300;it++){if(i>=0&&j>=0&&i<GW&&j<GW){const a=SG.get(j*GW+i);if(a)for(const b of a){if(b._s===stamp)continue;b._s=stamp;const t=rayHit(o,d,b,best);if(t<best){best=t;hit=b}}}
  const tn=Math.min(tmx,tmz);if(tn>best)break;if(tmx<tmz){i+=si;tmx+=tdx}else{j+=sj;tmz+=tdz}}return{t:best,b:hit}}
function castTerrain(o,d,max){const st=1.5;let prev=0;if(o[1]<ground(o[0],o[2]))return 0;for(let t=st;t<max+st;t+=st){const tt=Math.min(t,max),y=o[1]+d[1]*tt;if(y<ground(o[0]+d[0]*tt,o[2]+d[2]*tt)){let a=prev,c=tt;for(let k=0;k<6;k++){const m=(a+c)/2;if(o[1]+d[1]*m<ground(o[0]+d[0]*m,o[2]+d[2]*m))c=m;else a=m}return c}prev=tt;if(y>140&&d[1]>=0)break}return Infinity}

// ---------- chunks of static geometry (rebuilt when a tree is cut down)
const chunks=new Map();
function chunkAt(x,z){const i=clamp(Math.floor((x+HALF)/CH),0,NCH-1),j=clamp(Math.floor((z+HALF)/CH),0,NCH-1),k=j*NCH+i;let c=chunks.get(k);if(!c){c={i,j,items:[],mesh:null,dirty:true,ymin:-14,ymax:20,cx:-HALF+i*CH+CH/2,cz:-HALF+j*CH+CH/2};chunks.set(k,c)}return c}
function addItem(x,z,fn,ytop=20,int=false){const c=chunkAt(x,z),it={fn,alive:true,c,int};c.items.push(it);c.dirty=true;if(ytop>c.ymax)c.ymax=ytop;return it}
// c.mesh: ground, walls, trunks and props; c.leaf: foliage cards; c.rooms: the furniture of each house on its own, drawn only when someone is near it
function buildChunk(c){const m=new PartMesh(16384);m.leaf=new Mesh(4096);m.glass=new Mesh(256);terrainInto(m,c);const rooms=[];
 for(const it of c.items){if(!it.alive)continue;if(!it.int){it.fn(m);continue}if(!it.room){const im=new PartMesh(4096);im.leaf=m.leaf;it.fn(im);it.room={mesh:im.upload(),b:im.box6()}}rooms.push(it.room)}
 if(c.mesh)gl.deleteBuffer(c.mesh.b);if(c.leaf)gl.deleteBuffer(c.leaf.b);c.mesh=m.upload();c.leaf=m.leaf.n?m.leaf.upload():null;if(c.glass)gl.deleteBuffer(c.glass.b);c.glass=m.glass.n?m.glass.upload():null;c.rooms=rooms;c.dirty=false}
// metres from a point to a box [x0,y0,z0,x1,y1,z1], and to a map tile (flat distance)
const boxDist=(e,b)=>Math.hypot(Math.max(b[0]-e[0],0,e[0]-b[3]),Math.max(b[1]-e[1],0,e[1]-b[4]),Math.max(b[2]-e[2],0,e[2]-b[5])),tileDist=(e,c)=>Math.hypot(Math.max(Math.abs(c.cx-e[0])-CH/2,0),Math.max(Math.abs(c.cz-e[2])-CH/2,0));

// ---------- house generator (local frame: door on +z, width W along x, depth D along z). Interiors go to a separate mesh (int flag).
const PAINT=[[.93,.9,.84],[.86,.9,.88],[.92,.86,.76],[.82,.86,.92],[.95,.93,.9],[.9,.82,.78]],FABRIC=[[.32,.42,.55],[.55,.3,.25],[.36,.45,.32],[.6,.55,.45],[.25,.25,.28],[.62,.42,.2]],WOODC=[[.52,.34,.2],[.36,.23,.14],[.68,.52,.34],[.6,.42,.26]];
function makeHouse(h){const P=[],slabs=[],gab=[],out={loot:[],crate:null,smoke:null,doors:[]};const W=h.W,D=h.D,st=h.st,barn=h.kind==='barn',cabin=h.kind==='cabin',SH=barn?5:3.1,th=.22,F=.35,ye=F+SH*st;
 const box=(x0,y0,z0,x1,y1,z1,c,m,s=true,ao=.18,extra)=>P.push(Object.assign({b:[x0,y0,z0,x1,y1,z1],c,m,s,ao},extra||{}));
 const wall=barn?2:h.wallMat,paint=h.paint,ix0=-W/2+th,ix1=W/2-th,iz0=-D/2+th,iz1=D/2-th;
 box(-W/2-.15,-1.2,-D/2-.15,W/2+.15,F,D/2+.15,[.6,.58,.55],barn?29:4,true,.3);
 box(ix0,F-.05,iz0,ix1,F+.02,iz1,h.floorC,31,false,0,{int:1});
 // a panel radiator with vertical fins under a window, on the inside face of the wall
 const radiator=(o,fixed,outS,axis)=>{const r0=fixed-outS*(th/2+.03),d=-outS,c=[.93,.93,.91],B2=(a,b,lo,hi,z0,z1)=>{const p=Math.min(r0+d*z0,r0+d*z1),q=Math.max(r0+d*z0,r0+d*z1);if(axis==='x')box(a,lo,p,b,hi,q,c,27,false,0,{int:1});else box(p,lo,a,q,hi,b,c,27,false,0,{int:1})};
  const a=o.a+.08,b=o.b-.08,lo=o.lo-.78,hi=o.lo-.2;B2(a,b,lo,hi,.0,.05);for(let x=a+.03;x<b-.02;x+=.055)B2(x,x+.02,lo+.02,hi-.02,.05,.09);B2(a,b,hi-.015,hi,.0,.1);B2(b-.03,b,lo+.05,lo+.12,.05,.13)};
 const run=(axis,fixed,a0,a1,y0,y1,ops,outS)=>{const cuts=[a0,a1];for(const o of ops)cuts.push(o.a,o.b);cuts.sort((p,q)=>p-q);
  for(let i=0;i<cuts.length-1;i++){const s=cuts[i],e=cuts[i+1];if(e-s<.01)continue;const mid=(s+e)/2,o=ops.find(o=>mid>o.a&&mid<o.b);
   const seg=(lo,hi)=>{if(hi-lo<.01)return;const lf=fixed-outS*(th/2+.012);if(axis==='x'){box(s,lo,fixed-th/2,e,hi,fixed+th/2,h.sid,wall);if(!barn)box(s,lo,lf-.012,e,hi,lf+.012,paint,cabin?5:19,false,0,{int:1})}
    else{box(fixed-th/2,lo,s,fixed+th/2,hi,e,h.sid,wall);if(!barn)box(lf-.012,lo,s,lf+.012,hi,e,paint,cabin?5:19,false,0,{int:1})}};
   if(!o)seg(y0,y1);else{seg(y0,o.lo);seg(o.hi,y1)}}
  for(const o of ops){if(o.door)continue;const f=fixed+outS*(th/2+.04),t=h.trim,sh=h.shut;
   const B=(a,b,lo,hi,c,depth=.1)=>{if(axis==='x')box(a,lo,Math.min(f,f+outS*depth),b,hi,Math.max(f,f+outS*depth),c,0,false,0);else box(Math.min(f,f+outS*depth),lo,a,Math.max(f,f+outS*depth),hi,b,c,0,false,0)};
   B(o.a-.12,o.b+.12,o.lo-.1,o.lo,t,.16);B(o.a-.1,o.b+.1,o.hi,o.hi+.12,t);B(o.a-.1,o.a,o.lo,o.hi,t);B(o.b,o.b+.1,o.lo,o.hi,t);
   const mid=(o.a+o.b)/2,mv=(o.lo+o.hi)/2,fi=fixed-outS*(th/2+.06);
   if(axis==='x'){box(mid-.025,o.lo,fixed-.03,mid+.025,o.hi,fixed+.03,t,0,false,0);box(o.a,mv-.025,fixed-.03,o.b,mv+.025,fixed+.03,t,0,false,0);box(o.a,o.lo,fixed-.008,o.b,o.hi,fixed+.008,[.35,.45,.52],8,false,0,{glass:1});if(!barn)box(o.a-.06,o.lo-.06,Math.min(fi,fi-outS*.12),o.b+.06,o.lo,Math.max(fi,fi-outS*.12),[.95,.95,.93],0,false,0,{int:1});if(!cabin&&!barn)radiator(o,fixed,outS,'x')}
   else{box(fixed-.03,o.lo,mid-.025,fixed+.03,o.hi,mid+.025,t,0,false,0);box(fixed-.03,mv-.025,o.a,fixed+.03,mv+.025,o.b,t,0,false,0);box(fixed-.008,o.lo,o.a,fixed+.008,o.hi,o.b,[.35,.45,.52],8,false,0,{glass:1});if(!barn)box(Math.min(fi,fi-outS*.12),o.lo-.06,o.a-.06,Math.max(fi,fi-outS*.12),o.lo,o.b+.06,[.95,.95,.93],0,false,0,{int:1});if(!cabin&&!barn)radiator(o,fixed,outS,'z')}
   if(!barn&&sh){B(o.a-.5,o.a-.12,o.lo-.02,o.hi+.02,sh,.06);B(o.b+.12,o.b+.5,o.lo-.02,o.hi+.02,sh,.06)}}};
 for(let k=0;k<st;k++){const y0=F+k*SH,y1=y0+SH,wl=y0+(barn?2.8:.95),wh=y0+(barn?3.9:2.2),wx=W/4+.25,front=[],back=[],side=[];
  if(k===0)front.push(barn?{a:-2,b:2,lo:y0,hi:y0+4,door:1}:{a:-.65,b:.65,lo:y0,hi:y0+2.35,door:1});
  front.push({a:-wx-.6,b:-wx+.6,lo:wl,hi:wh},{a:wx-.6,b:wx+.6,lo:wl,hi:wh});if(k>0)front.push({a:-.55,b:.55,lo:wl,hi:wh});
  back.push({a:-wx-.6,b:-wx+.6,lo:wl,hi:wh},{a:wx-.6,b:wx+.6,lo:wl,hi:wh});side.push({a:-.6,b:.6,lo:wl,hi:wh});
  run('x',D/2-th/2,-W/2,W/2,y0,y1,front,1);run('x',-D/2+th/2,-W/2,W/2,y0,y1,back,-1);run('z',-W/2+th/2,-D/2+th,D/2-th,y0,y1,side,-1);run('z',W/2-th/2,-D/2+th,D/2-th,y0,y1,side,1);
  if(!barn){const yc=k<st-1?y1-.22:ye,sk=[.95,.95,.93],dr=k===0?[[-.72,.72]]:[];
   // skirting boards and a cornice where wall meets ceiling, all four walls (front skirting stops at the door)
   const segs=(a0,a1,gaps)=>{const r=[];let s=a0;for(const g of gaps){if(g[0]>s)r.push([s,g[0]]);s=Math.max(s,g[1])}if(a1>s)r.push([s,a1]);return r};
   for(const[a,b]of segs(ix0,ix1,dr))box(a,y0+.02,iz1-.025,b,y0+.13,iz1,sk,0,false,0,{int:1});box(ix0,y0+.02,iz0,ix1,y0+.13,iz0+.025,sk,0,false,0,{int:1});
   for(const x of[ix0,ix1-.025])box(x,y0+.02,iz0,x+.025,y0+.13,iz1,sk,0,false,0,{int:1});
   if(!cabin){box(ix0,yc-.09,iz0,ix1,yc,iz0+.05,sk,0,false,0,{int:1});box(ix0,yc-.09,iz1-.05,ix1,yc,iz1,sk,0,false,0,{int:1});for(const x of[ix0,ix1-.05])box(x,yc-.09,iz0,x+.05,yc,iz1,sk,0,false,0,{int:1})}
   // wall sockets near the floor and a light switch inside the front door
   const sock=(x,z,ax)=>{const P=ax?[x-.004,y0+.3,z-.045,x+.004,y0+.42,z+.045]:[x-.045,y0+.3,z-.004,x+.045,y0+.42,z+.004];box(...P,[.97,.97,.95],27,false,0,{int:1})};
   for(const x of[ix0+1.1,ix1-1.1])sock(x,iz0+.004,0);sock(ix1-.004,iz1-1.4,1);sock(ix0+.004,iz0+1.6,1);
   if(k===0)box(.85,y0+1.15,iz1-.008,.95,y0+1.27,iz1,[.97,.97,.95],27,false,0,{int:1})}}
 for(const sx of[-1,1])for(const sz of[-1,1])box(sx*W/2-.14,F,sz*D/2-.14,sx*W/2+.14,ye,sz*D/2+.14,h.trim,0,false,.1);
 // ----- furniture kit: piece frame (a = right, c = forward, the piece faces +c), rotated by f in 90 degree steps
 const IN={int:1};
 const FU=(ox,oz,f,yb=F+.02)=>{f=((f%4)+4)%4;const T=(a,c)=>{const r=rotF(f,a,c);return[ox+r[0],oz+r[1]]};return{
  b(a0,y0,c0,a1,y1,c1,col,mt,solid=false,r=0){const p=T(a0,c0),q=T(a1,c1);box(Math.min(p[0],q[0]),yb+y0,Math.min(p[1],q[1]),Math.max(p[0],q[0]),yb+y1,Math.max(p[1],q[1]),col,mt,false,0,{int:1,r});if(solid)this.sol(a0,y0,c0,a1,y1,c1)},
  c(a,y0,c,rad,hh,col,mt,k=10,rt=1){const p=T(a,c);P.push({cyl:[p[0],yb+y0,p[1],rad,hh,k,rt],c:col,m:mt,int:1})},
  s(a,y,c,rx,ry,rz,col,mt){const p=T(a,c);P.push({ico:[p[0],yb+y,p[1],rx,ry,rz],c:col,m:mt,int:1})},
  // any shape, turned and tilted: yaw/pitch/roll in the piece frame (pitch>0 tips the top toward +c)
  m(pr,a,y,c,ry,rx,rz,sx,sy,sz,col,mt){const p=T(a,c);P.push({mx:[p[0],yb+y,p[1],f*Math.PI/2+ry,rx,rz,sx,sy,sz],pr,c:col,m:mt,int:1})},
  sol(a0,y0,c0,a1,y1,c1){const p=T(a0,c0),q=T(a1,c1);box(Math.min(p[0],q[0]),yb+y0,Math.min(p[1],q[1]),Math.max(p[0],q[0]),yb+y1,Math.max(p[1],q[1]),null,0,true,0,{draw:false})}}};
 const legs=(K,a0,c0,a1,c1,hh,col,t=.045)=>{for(const a of[a0,a1-t])for(const c of[c0,c1-t])K.b(a,0,c,a+t,hh,c+t,col,18)};
 const wd=h.wood,fab=h.fabric;
 const F_={
  rug(K,w=2.4,d=1.6){K.b(-w/2,0,-d/2,w/2,.012,d/2,h.rug,21)},
  counter(K,L,sink=true,stove=true){K.b(0,.1,-.3,L,.86,.3,h.cab,18,true,.01);K.b(.02,0,-.26,L-.02,.1,.26,[.1,.1,.1],0);K.b(-.02,.86,-.32,L+.02,.91,.33,h.top,29,false,.008);
   for(let a=.04;a<L-.3;a+=.6){K.b(a,.14,.3,a+.56,.64,.31,dim3(h.cab,.92),18);K.b(a+.07,.21,.31,a+.49,.57,.315,dim3(h.cab,.98),18);K.b(a,.66,.3,a+.56,.82,.31,dim3(h.cab,.92),18);
    K.b(a+.17,.73,.31,a+.39,.745,.335,[.75,.75,.78],17,false,.006);K.b(a+.47,.4,.31,a+.49,.56,.33,[.75,.75,.78],17,false,.005)}
   if(sink){const a=L*.3;K.b(a-.3,.905,-.2,a+.3,.912,.2,[.62,.64,.66],17);K.b(a-.25,.85,-.16,a+.25,.913,.16,[.18,.19,.2],17);K.c(a,.91,-.25,.018,.3,[.8,.8,.82],17,8);K.b(a-.015,1.19,-.25,a+.015,1.21,-.08,[.8,.8,.82],17)}
   if(stove){const a=L*.75;K.b(a-.32,.905,-.27,a+.32,.92,.27,[.08,.08,.09],9);for(const da of[-.15,.15])for(const dc of[-.12,.12])K.c(a+da,.92,dc,.09,.01,[.25,.25,.26],17,12);K.b(a-.3,.2,.3,a+.3,.75,.315,[.08,.08,.09],8)}
   // tiled splashback with grout lines, cooker hood, oven controls, and the things that live on a worktop
   K.b(0,.91,-.32,L,1.45,-.3,[.9,.91,.89],20);for(let y=1.01;y<1.44;y+=.1)K.b(0,y,-.3,L,y+.004,-.298,[.68,.68,.66],0);for(let a=.15;a<L;a+=.15)K.b(a,.91,-.3,a+.004,1.45,-.298,[.68,.68,.66],0);
   if(stove){const a=L*.75;for(let i=0;i<4;i++)K.s(a-.24+i*.16,.81,.325,.024,.024,.014,[.75,.75,.78],17);K.b(a-.26,.69,.33,a+.26,.705,.355,[.75,.75,.78],17,false,.006);K.b(a-.26,.24,.316,a+.26,.66,.318,[.12,.1,.08],8)}
   {const b=L*.3+.33;K.b(b,.91,.03,b+.32,.93,.24,[.72,.55,.35],18,false,.008);K.b(b+.05,.93,.11,b+.21,.934,.135,[.85,.85,.87],17);K.b(b+.21,.93,.11,b+.3,.946,.14,[.08,.08,.08],9,false,.006)}if(stove){const a=L*.75;K.b(a-.31,1.32,-.3,a+.31,1.45,.04,[.72,.73,.75],17,false,.01);K.b(a-.25,1.315,-.2,a+.25,1.322,-.02,[.25,.25,.27],9);K.b(a-.12,1.32,.02,a+.12,1.325,.04,[1,.95,.8],13)}
   if(L>2.4){const k=L*.5;K.c(k,.91,-.14,.085,.19,[.86,.87,.89],17,16,.72);K.b(k-.015,1.02,-.04,k+.015,1.1,.0,[.15,.15,.16],9);K.c(k,1.1,-.14,.03,.02,[.15,.15,.16],9,8);
    const t=k+.32;K.b(t-.13,.91,-.25,t+.13,1.09,-.11,[.72,.16,.13],27,false,.03);for(const d of[-.03,.03])K.b(t-.09,1.088,-.18+d-.008,t+.09,1.092,-.18+d+.008,[.05,.05,.05],9)}
   K.c(L-.18,.91,-.2,.06,.15,[.92,.92,.9],27,12);for(let i=0;i<4;i++)K.c(L-.2+(i%2)*.035,1.0,-.22+(i>>1)*.035,.008,.2,[.25,.2,.15],18,5);K.b(.08,.91,-.29,.42,1.22,-.265,[.68,.52,.32],18,false,.02);K.c(.2,.91,.05,.12,.05,[.95,.95,.93],27,14,1.4);for(let i=0;i<3;i++)K.s(.15+i*.05,.99,.05+(i%2)*.04,.04,.04,.04,[[.85,.2,.15],[.9,.6,.1],[.4,.6,.15]][i],0)
   K.b(0,1.45,-.3,L,2.15,.02,h.cab,18,false,.01);for(let a=.04;a<L-.3;a+=.6){K.b(a,1.48,.02,a+.56,2.12,.03,dim3(h.cab,.92),18);K.b(a+.48,1.5,.03,a+.5,1.64,.05,[.75,.75,.78],17)}},
  stoveW(K){K.b(-.35,0,-.3,.35,.75,.3,[.12,.12,.13],9,true,.03);K.b(-.22,.15,.3,.22,.5,.31,[1,.45,.15],13);K.c(0,.75,-.1,.08,1.9,[.12,.12,.13],9,10)},
  rail(K,L,y=0){for(let a=0;a<=L;a+=.5)K.b(a-.025,y,-.025,a+.025,y+.95,.025,[.95,.95,.93],18);K.b(-.04,y+.92,-.045,L+.04,y+1,.045,wd,18,false,.01)},
  hay(K){K.b(-.6,0,-.4,.6,.8,.4,[.82,.7,.38],26,true,.08)},
  sofa(K){const lg=[.1,.075,.06],acc=h.blanket;K.sol(-1.05,0,-.45,1.05,.42,.45);
   K.b(-1.02,.1,-.44,1.02,.2,.42,dim3(fab,.85),11,false,.03);for(const a of[-.95,.95])for(const c of[-.37,.35])K.m(LZ.leg,a,0,c,0,0,0,1.4,.1,1.4,lg,18);
   K.b(-1.05,.2,-.45,1.05,.82,-.25,fab,11,false,.08);for(const s of[-1,1])K.b(s>0?.85:-1.05,.2,-.45,s>0?1.05:-.85,.63,.42,fab,11,false,.09);
   for(const s of[-1,1])K.b(s>0?.015:-.845,.2,-.27,s>0?.845:-.015,.41,.43,dim3(fab,1.06),11,false,.07);
   for(const s of[-1,1])K.m(RB(.82,.46,.17,.07),s*.43,.62,-.17,0,-.18,0,1,1,1,dim3(fab,1.04),11);
   K.m(RB(.4,.4,.12,.06),-.6,.61,-.03,.3,-.3,.12,1,1,1,acc,11);K.m(RB(.36,.36,.11,.055),.64,.59,-.04,-.35,-.28,-.1,1,1,1,dim3(fab,.7),11);
   K.b(.83,.63,-.15,1.07,.655,.3,acc,11,false,.01);K.b(1.05,.3,-.15,1.075,.65,.3,acc,11,false,.005);
   for(const s of[-1,1]){K.m(RB(.24,.1,.86,.05),s*.95,.62,-.015,0,0,0,1,1,1,dim3(fab,1.02),11);K.b(s>0?.84:-1.06,.6,.42,s>0?1.06:-.84,.615,.43,dim3(fab,.7),11);
    K.b(s>0?.02:-.84,.405,.428,s>0?.84:-.02,.415,.436,dim3(fab,.7),11);K.b(s>0?.02:-.84,.2,.428,s>0?.84:-.02,.21,.436,dim3(fab,.7),11);for(const dx of[-.22,0,.22])K.s(s*.43+dx,.66,-.078,.018,.018,.012,dim3(fab,.72),11)}},
  coffee(K){K.sol(-.55,0,-.3,.55,.43,.3);K.b(-.55,.38,-.3,.55,.42,.3,wd,18,false,.02);K.b(-.5,.1,-.26,.5,.12,.26,wd,18);for(const a of[-.48,.48])for(const c of[-.24,.24])K.m(LZ.leg,a,0,c,0,0,0,1,.38,1,wd,18);
   K.m(CU,-.25,.14,0,.2,0,0,.3,.04,.22,[.6,.15,.12],11);K.m(CU,-.22,.18,.01,-.1,0,0,.26,.035,.2,[.15,.3,.5],11);
   K.m(LZ.mug,.25,.42,.08,0,0,0,1,1,1,[.93,.93,.9],27);K.b(.33,.45,.07,.35,.5,.09,[.93,.93,.9],27);K.m(CU,.02,.428,-.1,.6,0,0,.05,.016,.17,[.06,.06,.07],9);
   K.m(LZ.vase,-.3,.42,.05,0,0,0,.45,.4,.45,[.85,.82,.75],27)},
  tv(K){K.b(-.85,.06,-.22,.85,.52,.22,wd,18,true,.015);K.b(-.82,0,-.2,.82,.06,.2,[.08,.08,.08],0);
   for(const s of[-1,1]){K.b(s>0?.3:-.83,.09,.215,s>0?.83:-.3,.49,.225,dim3(wd,.88),18,false,.006);K.b(s>0?.45:-.68,.43,.225,s>0?.68:-.45,.445,.24,[.72,.72,.74],17,false,.005)}
   K.b(-.28,.09,-.2,.28,.49,-.19,[.1,.1,.1],0);K.b(-.28,.28,-.2,.28,.3,.2,wd,18);K.b(-.2,.1,-.12,.15,.16,.12,[.92,.92,.93],27,false,.02);K.b(-.1,.31,-.05,.06,.34,.08,[.08,.08,.09],9,false,.008);K.b(-.08,.315,.08,-.07,.33,.083,[.2,1,.4],13);
   K.b(-.18,.52,-.12,.18,.535,.04,[.1,.1,.11],9,false,.01);K.b(-.04,.535,-.07,.04,.7,-.04,[.1,.1,.11],9);K.b(-.7,.62,-.075,.7,1.42,-.035,[.04,.04,.045],9,false,.01);K.b(-.685,.635,-.036,.685,1.405,-.03,[.02,.025,.035],8);
   K.b(-.45,.535,.06,.45,.6,.15,[.07,.07,.075],9,false,.025);for(let i=0;i<18;i++)K.b(-.42+i*.048,.555,.149,-.4+i*.048,.58,.153,[.02,.02,.02],9);
   K.b(-.03,.64,-.034,.03,.65,-.03,[.75,.75,.78],17);K.b(.6,.638,-.034,.612,.645,-.03,[1,.2,.1],13);K.b(-.685,1.1,-.0295,-.3,1.405,-.0292,[.05,.06,.08],8);K.m(RB(.15,.035,.1,.02),.32,.535,.12,.4,0,0,1,1,1,[.1,.1,.11],9);K.m(LZ.pot,.68,.52,.02,0,0,0,.45,.45,.45,[.93,.93,.9],27);for(let i=0;i<5;i++){const a=i*1.26;K.m(SP,.68+Math.cos(a)*.05,.7,.02+Math.sin(a)*.05,Math.PI/2-a,-.7,0,.025,.012,.11,[.22,.45,.18],0)}},
  shelf(K){const sc=wd;K.b(-.5,0,-.17,-.47,1.9,.17,sc,18,true);K.b(.47,0,-.17,.5,1.9,.17,sc,18);K.b(-.5,0,-.17,.5,1.9,-.15,dim3(sc,.8),18);for(const y of[0,.47,.94,1.41,1.87])K.b(-.47,y,-.17,.47,y+.03,.17,sc,18);K.b(-.52,1.9,-.19,.52,1.94,.19,sc,18,false,.01);
   for(const y of[.03,.5,.97,1.44]){let a=-.45;while(a<.4){const bw=srn(.03,.06),bh=srn(.26,.4);if(srnd()<.85){const col=spick([[.6,.15,.12],[.15,.3,.5],[.2,.4,.25],[.75,.6,.3],[.3,.22,.18],[.85,.85,.8]]);K.b(a,y,-.13,a+bw,y+bh,.12,col,11,false,.006);K.b(a+.004,y+bh*.75,.12,a+bw-.004,y+bh*.8,.122,[.85,.75,.4],17)}a+=bw+.005}}
   K.m(LZ.vase,.3,1.9+.04,0,0,0,0,.7,.7,.7,[.2,.35,.45],27);K.b(-.35,1.94,-.08,-.1,2.12,-.06,[.15,.12,.1],18);K.b(-.33,1.96,-.06,-.12,2.1,-.058,[.8,.7,.55],0)},
  lamp(K){K.c(0,0,0,.16,.025,[.12,.12,.13],9,16);K.c(0,.025,0,.014,1.32,[.7,.6,.4],17,8);K.m(LZ.shade,0,1.22,0,0,0,0,1.25,1.2,1.25,[.95,.9,.78],11);K.s(0,1.38,0,.05,.05,.05,[1,.9,.65],13)},
  plant(K){K.m(LZ.pot,0,0,0,0,0,0,1,1,1,[.66,.36,.24],0);K.c(0,.29,0,.15,.02,[.22,.16,.1],5,12);
   for(let i=0;i<6;i++){const a=i*1.05,h0=srn(0,.3),sx=srn(.14,.2),sy=srn(.18,.26),sz=srn(.14,.2),col=[.2,.42,.15].map(v=>v*srn(.8,1.2));
    K.c(Math.cos(a)*.03,.3,Math.sin(a)*.03,.008,.25+h0*.6,[.25,.35,.15],0,5);
    for(const[o,pt,r]of[[0,-.55,.18],[.5,-.95,.1]])K.m(SP,Math.cos(a+o)*(r+sx*.3),.5+h0*.6+sy*.3,Math.sin(a+o)*(r+sx*.3),Math.PI/2-(a+o),pt,0,.075,.015,.2+sz*.4,col,0)}},
  fridge(K){K.sol(-.4,0,-.34,.4,1.85,.34);K.b(-.4,.04,-.34,.4,1.85,.32,[.88,.89,.9],27,false,.05);K.b(-.36,0,-.3,.36,.04,.3,[.15,.15,.16],9);
   K.b(-.395,.05,.32,.395,.68,.35,[.9,.91,.92],27,false,.02);K.b(-.395,.7,.32,.395,1.84,.35,[.9,.91,.92],27,false,.02);K.b(.3,.45,.35,.325,.65,.39,[.72,.72,.74],17,false,.008);K.b(.3,.76,.35,.325,1.22,.39,[.72,.72,.74],17,false,.008);
   K.b(-.22,1.32,.35,-.05,1.5,.352,[.95,.93,.85],0);K.b(-.1,1.25,.35,0,1.3,.353,[.8,.2,.2],27);K.b(-.3,1.1,.35,-.18,1.16,.353,[.2,.5,.8],27)},
  table(K){K.b(-.8,.72,-.5,.8,.76,.5,wd,18,false,.015);K.b(-.72,.64,-.42,.72,.72,.42,dim3(wd,.85),18);for(const a of[-.74,.74])for(const c of[-.44,.44])K.m(LZ.leg,a,0,c,0,0,0,1.3,.72,1.3,wd,18);
   for(const a of[-.4,.4])for(const s of[-1,1]){const q=K.at(a,s*.72);F_.chair(FUx(q[0],q[1],s>0?K.f+2:K.f,K.yb));K.b(a-.17,.76,s*.34-.12,a+.17,.763,s*.34+.12,[.82,.76,.66],11);K.m(LZ.plate,a,.763,s*.33,0,0,0,1,1,1,[.96,.96,.95],27);K.m(LZ.tumbler,a+.17,.763,s*.2,0,0,0,1,1,1,[.72,.8,.84],27)}
   K.m(LZ.vase,0,.76,0,0,0,0,.75,.85,.75,[.25,.4,.55],27);for(let i=0;i<5;i++){const a=i*1.26,t=.25;K.m(CU,Math.cos(a)*.04,1.12,Math.sin(a)*.04,Math.PI/2-a,-t,0,.006,.3,.006,[.25,.4,.15],0);K.s(Math.cos(a)*.08,1.27,Math.sin(a)*.08,.035,.025,.035,[[.95,.85,.3],[.9,.3,.4],[.95,.95,.9]][i%3],0)}},
  chair(K){K.b(-.22,.42,-.22,.22,.46,.22,wd,18,false,.01);K.b(-.2,.46,-.2,.2,.5,.19,dim3(fab,.9),11,false,.02);for(const a of[-.19,.19])for(const c of[-.19,.19])K.m(LZ.leg,a,0,c,0,0,0,.9,.43,.9,wd,18);
   for(const a of[-.19,.19])K.m(CU,a,.72,-.215,0,-.1,0,.035,.56,.035,wd,18);K.m(CU,0,.92,-.235,0,-.1,0,.38,.09,.025,wd,18);K.m(CU,0,.74,-.218,0,-.1,0,.38,.05,.02,wd,18)},
  bed(K){K.b(-.84,.1,-1.05,.84,.3,1.08,wd,18,true,.02);for(const a of[-.79,.79])for(const c of[-1.0,1.03])K.m(LZ.leg,a,0,c,0,0,0,1.3,.1,1.3,wd,18);
   K.b(-.8,.3,-1,.8,.52,1.04,[.95,.95,.93],11,false,.06);K.b(-.83,.46,-.3,.83,.6,1.07,h.blanket,h.blMat,false,.05);K.b(-.835,.58,-.38,.835,.63,-.12,[.96,.96,.94],11,false,.04);for(let z=-.05;z<1.05;z+=.22)K.b(-.82,.6,z,.82,.604,z+.012,dim3(h.blanket,.78),h.blMat);K.b(-.835,.455,1.07,.835,.47,1.08,dim3(h.blanket,.7),h.blMat);
   for(const s of[-1,1])K.m(RB(.6,.16,.38,.07),s*.37,.66,-.78,0,.35,0,1,1,1,[.97,.97,.95],11);K.m(RB(.42,.3,.12,.05),0,.72,-.55,0,-.3,0,1,1,1,dim3(h.blanket,.7),11);
   K.b(-.84,.62,.6,.84,.645,.95,dim3(h.blanket,.6),11,false,.01);for(const s of[-1,1])K.b(s>0?.83:-.855,.38,.6,s>0?.855:-.83,.645,.95,dim3(h.blanket,.6),11,false,.005);
   K.b(-.86,.3,-1.13,.86,1.2,-1.05,wd,18,false,.02);for(let i=0;i<3;i++)K.b(-.8+i*.54,.55,-1.06,-.28+i*.54,1.13,-.99,dim3(fab,.9),11,false,.04);K.sol(-.84,0,-1.12,.84,.6,-1.04)},
  stand(K){K.b(-.24,.08,-.2,.24,.55,.2,wd,18,true,.015);for(const a of[-.21,.21])for(const c of[-.17,.17])K.m(LZ.leg,a,0,c,0,0,0,1,.08,1,wd,18);
   for(const[y0,y1]of[[.32,.52],[.11,.3]]){K.b(-.21,y0,.2,.21,y1,.208,dim3(wd,.9),18,false,.006);K.s(0,(y0+y1)/2,.215,.015,.015,.015,[.8,.7,.4],17)}
   K.m(LZ.lbase,-.09,.55,-.05,0,0,0,.5,.5,.5,[.75,.7,.62],27);K.m(LZ.shade,-.09,.69,-.05,0,0,0,.7,.7,.7,[.95,.92,.85],11);K.s(-.09,.75,-.05,.03,.03,.03,[1,.9,.65],13);
   K.b(.04,.55,-.02,.2,.575,.16,[.2,.3,.5],11,false,.004);K.b(.08,.575,.0,.17,.64,.04,[.1,.1,.1],9,false,.008);K.b(.09,.585,.04,.16,.63,.042,[.3,.8,.9],13)},
  wardrobe(K){K.b(-.6,.08,-.3,.6,2.0,.3,wd,18,true,.01);K.b(-.58,0,-.28,.58,.08,.28,dim3(wd,.6),18);K.b(-.63,2.0,-.33,.63,2.07,.33,wd,18,false,.01);
   for(const s of[-1,1]){const a0=s>0?.005:-.59,a1=s>0?.59:-.005;K.b(a0,.1,.3,a1,1.98,.31,dim3(wd,1.05),18,false,.004);for(const[y0,y1]of[[1.1,1.88],[.2,1.0]])K.b(a0+.08,y0,.31,a1-.08,y1,.318,dim3(wd,.92),18,false,.012);K.b(s*.05-.008,.9,.318,s*.05+.008,1.2,.34,[.75,.75,.78],17,false,.004)}},
  desk(K){K.b(-.65,.72,-.3,.65,.75,.3,wd,18,false,.01);K.b(.25,0,-.28,.62,.72,.28,wd,18,true);for(const c of[-.25,.25])K.m(LZ.leg,-.6,0,c,0,0,0,1,.72,1,wd,18);
   for(const y of[.04,.27,.5]){K.b(.27,y,.28,.6,y+.2,.288,dim3(wd,.9),18,false,.005);K.b(.38,y+.13,.288,.49,y+.145,.3,[.75,.75,.78],17)}
   K.b(-.32,.75,-.12,.02,.768,.12,[.75,.76,.78],17,false,.006);K.b(-.29,.768,-.06,-.01,.77,.06,[.12,.12,.13],9);K.m(CU,-.15,.868,-.148,0,-.25,0,.34,.22,.012,[.7,.71,.73],17);K.m(CU,-.15,.868,-.141,0,-.25,0,.31,.19,.002,[.25,.42,.6],13);
   K.m(LZ.mug,.35,.75,-.15,0,0,0,1,1,1,[.85,.3,.2],27);for(let i=0;i<3;i++)K.m(CU,.35+i*.008,.83,-.15,0,.1*(i-1),.12*(i-1),.008,.15,.008,[[.1,.2,.6],[.8,.1,.1],[.1,.1,.1]][i],27);K.b(.05,.75,.02,.25,.758,.24,[.8,.2,.2],11);
   K.c(-.52,.75,-.18,.07,.02,[.1,.1,.1],9,12);K.m(CU,-.49,.95,-.15,0,.3,-.25,.02,.4,.02,[.1,.1,.1],9);K.m(LZ.shade,-.42,1.08,-.08,0,.5,0,.45,.45,.45,[.12,.12,.13],9);
   const q=K.at(-.1,.55);F_.chair(FUx(q[0],q[1],K.f+2,K.yb))},
  picture(K,w=.8,hh=.6,y=1.5){const pc=spick([[.35,.5,.65],[.7,.55,.3],[.3,.5,.3],[.65,.35,.3]]);K.b(-w/2,y,-.02,w/2,y+hh,.025,[.2,.15,.1],18,false,.008);K.b(-w/2+.04,y+.04,.025,w/2-.04,y+hh-.04,.027,[.95,.94,.9],0);
   K.b(-w/2+.09,y+hh*.45,.027,w/2-.09,y+hh-.09,.029,pc,0);K.b(-w/2+.09,y+hh*.25,.027,w/2-.09,y+hh*.45,.029,dim3(pc,.55),0);K.b(-w/2+.09,y+.09,.027,w/2-.09,y+hh*.25,.029,[.35,.42,.22],0)},
  ceilLamp(K,y){K.m(LZ.dome,0,y,0,0,0,0,1.1,1,1.1,[.97,.97,.95],27);K.c(0,y-.16,0,.11,.012,[1,.92,.7],13,16)},
  // bathroom
  toilet(K){K.sol(-.2,0,-.36,.2,.45,.28);K.m(LZ.bowl,0,0,.05,0,0,0,1,1,1.22,[.96,.96,.95],27);K.m(LZ.seat,0,.42,.05,0,0,0,1,1,1.22,[.97,.97,.96],27);
   K.b(-.2,.42,-.36,.2,.82,-.2,[.96,.96,.95],27,false,.03);K.c(0,.82,-.28,.025,.008,[.8,.8,.82],17,10);K.m(RB(.38,.46,.03,.012),0,.66,-.16,0,-.14,0,1,1,1,[.97,.97,.96],27);
   K.c(.17,.55,-.37,.012,.05,[.8,.8,.82],17,8);K.m(LZ.roll,.24,.62,-.35,0,0,Math.PI/2,1,1,1,[.98,.98,.97],0)},
  vanity(K,w=.8){K.sol(-w/2,0,-.24,w/2,.83,.24);K.b(-w/2,.1,-.23,w/2,.8,.23,wd,18,false,.01);K.b(-w/2+.03,0,-.2,w/2-.03,.1,.2,[.1,.1,.1],0);
   for(const s of[-1,1]){K.b(s>0?.005:-w/2+.01,.12,.23,s>0?w/2-.01:-.005,.78,.238,dim3(wd,1.05),18,false,.005);K.b(s*.05-.006,.55,.238,s*.05+.006,.72,.255,[.75,.75,.78],17)}
   K.b(-w/2-.01,.8,-.24,w/2+.01,.83,.24,[.9,.89,.86],29,false,.008);K.m(LZ.basin,0,.83,.02,0,0,0,1.15,.75,.9,[.97,.97,.96],27);
   K.c(0,.83,-.17,.018,.2,[.8,.8,.82],17,8);K.b(-.012,1.0,-.17,.012,1.022,-.05,[.8,.8,.82],17,false,.008);K.b(-.008,1.02,-.17,.008,1.04,-.12,[.8,.8,.82],17);
   K.m(LZ.tumbler,w/2-.1,.83,-.14,0,0,0,1,1,1,[.6,.8,.85],27);for(const t of[-.15,.15])K.m(CU,w/2-.1,.96,-.14,0,t,t,.008,.17,.008,[t>0?.9:.2,.5,t>0?.2:.9],27);K.b(-w/2+.08,.83,-.16,-w/2+.16,.86,-.1,[.95,.9,.8],27,false,.012);
   K.b(-w/2+.02,1.15,-.25,w/2-.02,1.95,-.23,[.15,.12,.1],18,false,.01);K.b(-w/2+.05,1.18,-.232,w/2-.05,1.92,-.228,[.8,.84,.88],27);K.b(-w/2+.02,1.98,-.24,w/2-.02,2.02,-.18,[.9,.9,.88],27,false,.01)},
  bath(K,L=1.7,Wd=.75){const wt=[.96,.96,.95];K.sol(-L/2,0,-Wd/2,L/2,.56,Wd/2);K.b(-L/2,0,Wd/2-.06,L/2,.56,Wd/2,wt,27,false,.03);K.b(-L/2,0,-Wd/2,L/2,.56,-Wd/2+.08,wt,27,false,.03);
   for(const s of[-1,1])K.b(s>0?L/2-.12:-L/2,0,-Wd/2,s>0?L/2:-L/2+.12,.56,Wd/2,wt,27,false,.03);K.b(-L/2+.1,0,-Wd/2+.07,L/2-.1,.18,Wd/2-.05,[.92,.94,.96],27,false,.05);
   K.m(CU,-L/2+.2,.37,0,0,0,.55,.04,.5,Wd-.16,[.94,.95,.96],27);K.b(-L/2+.2,.18,-Wd/2+.08,L/2-.12,.36,Wd/2-.06,[.55,.7,.78],8);
   K.c(L/2-.06,.56,-.05,.02,.12,[.8,.8,.82],17,8);K.b(L/2-.22,.66,-.065,L/2-.05,.68,-.035,[.8,.8,.82],17,false,.008);for(const c of[-.16,.06])K.c(L/2-.06,.56,c,.025,.05,[.8,.8,.82],17,10);
   K.c(L/2-.12,.56,-Wd/2+.03,.012,1.4,[.8,.8,.82],17,8);K.b(L/2-.13,1.92,-Wd/2+.02,L/2-.11,1.94,-Wd/2+.18,[.8,.8,.82],17);K.c(L/2-.12,1.86,-Wd/2+.2,.07,.03,[.8,.8,.82],17,14);
   K.b(-L/2,1.98,Wd/2-.03,L/2,2.0,Wd/2-.01,[.8,.8,.82],17);for(let i=0;i<9;i++)K.m(CU,L/2-.05-i*.032,1.18,Wd/2-.025+(i%2)*.022,i%2?.6:-.6,0,0,.05,1.6,.01,[.9,.92,.95],11)},
  towelRail(K,col){for(const a of[-.25,.25])K.b(a-.015,.7,-.06,a+.015,1.2,-.03,[.8,.8,.82],17,false,.006);for(const y of[.75,.95,1.15])K.b(-.25,y,-.03,.25,y+.02,-.01,[.8,.8,.82],17,false,.008);
   K.b(-.2,.82,-.045,.2,1.18,-.025,col,11,false,.01);K.b(-.2,.82,-.015,.2,1.18,.005,col,11,false,.01)},
  bathMat(K){K.b(-.35,0,-.25,.35,.014,.25,[.82,.86,.9],21,false,.006)}};
 const FUx=(ox,oz,f,yb=F+.02)=>{f=((f%4)+4)%4;const K=FU(ox,oz,f,yb);K.f=f;K.yb=yb;K.at=(a,c)=>{const r=rotF(f,a,c);return[ox+r[0],oz+r[1]]};return K};
 // interior wall along x at z (or along z at x) with door gaps; solid
 const iwall=(ax,fix,a0,a1,y0,doors,hh=SH)=>{const cuts=[a0];for(const d of doors)cuts.push(d[0],d[1]);cuts.push(a1);
  for(let i=0;i<cuts.length-1;i+=2){const s=cuts[i],e=cuts[i+1];if(e-s>.02){if(ax==='x')box(s,y0,fix-.06,e,y0+hh,fix+.06,paint,19,true,0,IN);else box(fix-.06,y0,s,fix+.06,y0+hh,e,paint,19,true,0,IN)}}
  for(const d of doors){if(ax==='x'){box(d[0],y0+2.15,fix-.06,d[1],y0+hh,fix+.06,paint,19,true,0,IN);box(d[0]-.06,y0,fix-.08,d[0],y0+2.2,fix+.08,[.96,.96,.94],0,false,0,IN);box(d[1],y0,fix-.08,d[1]+.06,y0+2.2,fix+.08,[.96,.96,.94],0,false,0,IN)}
   else{box(fix-.06,y0+2.15,d[0],fix+.06,y0+hh,d[1],paint,19,true,0,IN);box(fix-.08,y0,d[0]-.06,fix+.08,y0+2.2,d[0],[.96,.96,.94],0,false,0,IN);box(fix-.08,y0,d[1],fix+.08,y0+2.2,d[1]+.06,[.96,.96,.94],0,false,0,IN)}}};
 const tile=(x0,z0,x1,z1,y=F+.02)=>box(x0,y,z0,x1,y+.012,z1,h.tile,20,false,0,IN);
 const ceil=y=>box(ix0,y-.03,iz0,ix1,y,iz1,[.93,.93,.91],0,false,0,IN);
 // an interior door hung in a gap: ax/fix name the wall, d0..d1 the gap, hingeHi which end the hinges are on, sw the side it opens into.
 // Doors are their own objects (game/doors.js): they swing open and shut with E and block the way when shut. Here they are only recorded.
 const door=(ax,fix,d0,d1,y0,hingeHi,sw)=>{const hz=hingeHi?d1-.02:d0+.02,P=fix+sw*.06,w=d1-d0-.04;
  out.doors.push(ax==='x'?{hx:hz,hz:P,ac:hingeHi?Math.PI:0,ao:sw>0?-Math.PI/2:Math.PI/2,y0:y0+.02,w,h:2.06,kind:0,open:true}
   :{hx:P,hz,ac:hingeHi?Math.PI/2:-Math.PI/2,ao:sw>0?0:Math.PI,y0:y0+.02,w,h:2.06,kind:0,open:true})};
 // bathroom wall tiles on one wall face (sd = the side of the wall the room is on), skipping gaps
 const wtile=(ax,face,a0,a1,y0,y1,sd,gaps=[])=>{let a=a0;const cuts=[];for(const g of gaps){if(g[0]>a)cuts.push([a,g[0]]);a=Math.max(a,g[1])}if(a1>a)cuts.push([a,a1]);
  for(const[u,v]of cuts){if(ax==='x')box(u,y0+.02,Math.min(face,face+sd*.012),v,y1,Math.max(face,face+sd*.012),[.93,.94,.95],20,false,0,IN);else box(Math.min(face,face+sd*.012),y0+.02,u,Math.max(face,face+sd*.012),y1,v,[.93,.94,.95],20,false,0,IN)}};
 const towel=[[.85,.35,.3],[.3,.5,.7],[.9,.85,.7],[.35,.55,.4]][Math.abs(Math.floor(h.x*3+h.z*5))%4];
 if(st>1){const y=F+SH,sx0=ix0,sx1=ix0+1.3,sz0=iz0,sz1=iz0+4.3;
  box(sx1,y-.22,iz0,ix1,y,iz1,h.floorC,31,true,.18,IN);box(sx0,y-.22,sz1,sx1,y,iz1,h.floorC,31,true,.18,IN);
  box(sx0,F,sz0,sx1,y,sz1,h.floorC,2,true,0,{ramp:2,draw:false});
  for(let i=0;i<12;i++){const z1=sz1-i*(sz1-sz0)/12,z0=z1-(sz1-sz0)/12;box(sx0,F,z0,sx1,F+(i+1)*SH/12,z1,wd,18,false,.2,IN);box(sx0,F+(i+1)*SH/12,z0-.02,sx1,F+(i+1)*SH/12+.03,z1,dim3(wd,1.15),18,false,0,IN)}
  F_.rail(FUx(sx1+.04,sz1,1,y),sz1-sz0-1.3);box(sx1-.05,y,sz0+1.3,sx1+.05,y+1,sz1,null,0,true,0,{draw:false});F_.rail(FUx(sx0,sz1+.04,0,y),1.26);box(sx0,y,sz1-.05,sx1,y+1,sz1+.05,null,0,true,0,{draw:false});
  ceil(y-.22);ceil(ye);
  // ground floor: kitchen along the back right, dining in the middle, living room at the front right
  const CL=Math.min(3.6,iz1-iz0-3.4);F_.counter(FUx(ix1-.3,iz0+.32,3),CL);tile(ix1-2.2,iz0,ix1,iz0+CL+.6);F_.fridge(FUx(sx1+.75,iz0+.36,0));
  F_.table(FUx(.6,-.1,0));F_.sofa(FUx(ix1-.47,iz1-1.7,3));F_.rug(FUx(ix1-1.8,iz1-1.7,3),2,1.6);F_.coffee(FUx(ix1-1.5,iz1-1.7,1));F_.tv(FUx(sx1+.6,iz1-1.7,1));F_.lamp(FUx(ix1-.35,iz1-.4,0));F_.plant(FUx(ix0+.35,iz1-.4,0));
  F_.ceilLamp(FUx(.6,-.1,0),SH-.22);F_.ceilLamp(FUx(ix1-1.6,iz1-1.7,0),SH-.22);
  // upstairs: divider with a door, two bedrooms
  const dx=.6,yb=y+.02,zb=iz1-2.4;iwall('z',dx,iz0,iz1,y,[[iz1-3.4,iz1-2.55]]);door('z',dx,iz1-3.4,iz1-2.55,y,true,1);
  F_.bed(FUx(ix1-1.05,iz0+1.15,0,yb));F_.stand(FUx(ix1-2.15,iz0+.3,0,yb));F_.wardrobe(FUx(dx+.67,iz0+.34,0,yb));F_.desk(FUx(ix1-.32,zb-.85,3,yb));F_.rug(FUx(ix1-1.8,zb-1.1,0,yb),1.8,1.2);
  // en-suite bathroom across the front of the big bedroom: bath along the side wall, toilet and basin on the partition
  iwall('x',zb,dx,ix1,y,[[dx+.15,dx+.95]]);door('x',zb,dx+.15,dx+.95,y,false,1);tile(dx+.06,zb+.06,ix1,iz1,yb);
  wtile('z',ix1-.024,zb+.06,iz1,y,y+1.9,-1);wtile('x',iz1-.024,dx+.06,ix1,y,y+.85,-1);wtile('x',zb+.06,dx+.06,ix1,y,y+1.2,1,[[dx+.15,dx+.95]]);wtile('z',dx+.06,zb+.06,iz1,y,y+1.2,1);
  F_.bath(FUx(ix1-.4,iz1-.86,3,yb));F_.toilet(FUx(dx+1.55,zb+.42,0,yb));F_.vanity(FUx(dx+2.45,zb+.3,0,yb));F_.towelRail(FUx(ix1-.08,zb+.42,3,yb),towel);F_.bathMat(FUx(ix1-1.1,iz1-.86,3,yb));F_.ceilLamp(FUx((dx+ix1)/2,(zb+iz1)/2,0,yb),SH-.02);if(Math.abs(ix1-1.05-(W/4+.25))>1.05)F_.picture(FUx(ix1-1.05,iz0+.02,0,yb));
  F_.bed(FUx(-1.4,iz1-1.2,2,yb));F_.stand(FUx(-.2,iz1-.3,2,yb));F_.shelf(FUx(dx-.25,iz0+2.2,3,yb));F_.plant(FUx(ix0+.3,iz1-.35,0,yb));F_.ceilLamp(FUx(ix1-1.8,0,0,yb),SH-.02);F_.ceilLamp(FUx(-1.4,iz1-1.6,0,yb),SH-.02);
  out.loot.push([ix1-1.8,y,-.2],[-1.3,y,iz1-2.6],[sx1+1.2,F,0]);out.crate=[ix1-1.6,y,zb-.75]}
 else if(!barn&&!cabin){const zd=iz0+3.4,xs=.3;ceil(ye);
  iwall('x',zd,ix0,ix1,F,[[xs-1.8,xs-.1],[ix1-1.4,ix1-.5]]);iwall('z',xs,iz0,zd-.06,F,[]);door('x',zd,ix1-1.4,ix1-.5,F,true,-1);
  // bathroom (front right), clear of the front and side windows
  const xb=W/4+.25-.72,zb=iz1-2.4,bd=[iz1-1.58,iz1-.78];iwall('x',zb,xb,ix1,F,[]);iwall('z',xb,zb,iz1,F,[bd]);door('z',xb,bd[0],bd[1],F,true,-1);tile(xb+.06,zb+.06,ix1,iz1);
  wtile('z',ix1-.024,zb+.06,iz1,F,F+1.9,-1);wtile('x',iz1-.024,xb+.06,ix1,F,F+.85,-1);wtile('x',zb+.06,xb+.06,ix1,F,F+1.2,1);wtile('z',xb+.06,zb+.06,iz1,F,F+1.2,1,[bd]);
  F_.bath(FUx(ix1-.4,zb+.92,3));F_.toilet(FUx(ix1-1.02,iz1-.38,2));F_.vanity(FUx(xb+.55,zb+.3,0));F_.towelRail(FUx(xb+.14,iz1-.42,1),towel);F_.bathMat(FUx(ix1-1.05,zb+.92,3));F_.ceilLamp(FUx((xb+ix1)/2,(zb+iz1)/2,0),SH);
  // kitchen (back left)
  F_.counter(FUx(ix0+.3,zd-.1,1),2.9);tile(ix0,iz0,xs-.06,zd-.06);F_.fridge(FUx(xs-.5,iz0+.36,0));F_.table(FUx((ix0+xs)/2+.3,iz0+1.5,1));F_.ceilLamp(FUx((ix0+xs)/2,(iz0+zd)/2,0),SH);
  // bedroom (back right)
  F_.bed(FUx(ix1-1.4,iz0+1.15,0));F_.stand(FUx(ix1-.28,iz0+.28,0));F_.stand(FUx(ix1-2.52,iz0+.28,0));F_.wardrobe(FUx(xs+.7,zd-.38,2));F_.rug(FUx(ix1-1.4,iz0+2.6,0),1.8,1);if(Math.abs(ix1-1.4-(W/4+.25))>1.05)F_.picture(FUx(ix1-1.4,iz0+.02,0));F_.ceilLamp(FUx((xs+ix1)/2,(iz0+zd)/2,0),SH);
  // living room (front)
  F_.sofa(FUx(-W/4-.5,zd+.55,0));F_.rug(FUx(-W/4-.5,zd+1.9,0));F_.coffee(FUx(-W/4-.5,zd+1.6,0));F_.tv(FUx(-W/4-.5,iz1-.3,2));F_.shelf(FUx(xs+.9,zd+.24,0));F_.desk(FUx(ix1-1.1,zb-.38,2));F_.lamp(FUx(ix0+.3,iz1-1,0));F_.plant(FUx(ix0+.3,iz1-.35,0));
  F_.picture(FUx(ix0+.02,iz1-.9,1));F_.ceilLamp(FUx(-W/4,zd+1.8,0),SH);
  out.loot.push([-W/4,F,zd+2.7],[ix1-1.2,F,iz0+2.6],[ix0+1.4,F,iz0+2.6]);out.crate=[ix1-.6,F,zd+.5]}
 else if(cabin){ceil(ye);F_.bed(FUx(ix1-1.05,iz0+1.15,0));F_.stoveW(FUx(ix0+.5,iz0+.45,0));F_.table(FUx(-1.2,iz1-1.6,1));F_.rug(FUx(.3,0,0),2,1.4);F_.shelf(FUx(-.6,iz0+.2,0));F_.ceilLamp(FUx(0,0,0),SH);
  // bathroom in the front right corner, its door opening in from the living space
  const xb=1.3,zb=iz1-2,bd=[zb+.3,zb+1.1];iwall('x',zb,xb,ix1,F,[]);iwall('z',xb,zb,iz1,F,[bd]);door('z',xb,bd[0],bd[1],F,false,1);tile(xb+.06,zb+.06,ix1,iz1);
  wtile('z',ix1-.024,zb+.06,iz1,F,F+1.9,-1);wtile('x',iz1-.024,xb+.06,ix1,F,F+.85,-1);wtile('x',zb+.06,xb+.06,ix1,F,F+1.2,1);wtile('z',xb+.06,zb+.06,iz1,F,F+1.2,1,[bd]);
  F_.bath(FUx(ix1-.4,zb+1,3));F_.toilet(FUx(xb+.75,iz1-.38,2));F_.vanity(FUx(xb+1.25,zb+.3,0),.6);F_.towelRail(FUx(xb+.14,iz1-.42,1),towel);F_.bathMat(FUx(ix1-1.05,zb+1,3));F_.ceilLamp(FUx((xb+ix1)/2,(zb+iz1)/2,0),SH);
  out.loot.push([.5,F,.3],[-1.2,F,-.8]);out.crate=[ix0+.5,F,iz1-.45]}
 // roof
 const ov=.5,ang=barn?.72:.58,k=Math.tan(ang),half=D/2+ov,rise=D/2*k,ridge=ye+rise,L=half/Math.cos(ang),cy=(ye-ov*k+ridge)/2+.09/Math.cos(ang);
 slabs.push(M4.trs(0,cy,half/2,0,ang,0,W+2*ov,.18,L),M4.trs(0,cy,-half/2,0,-ang,0,W+2*ov,.18,L));
 for(const sx of[-1,1]){const x=sx*W/2;gab.push([[x,ye,-D/2],[x,ye,D/2],[x,ridge,0]])}
 box(-W/2-ov,ridge-.02,-.16,W/2+ov,ridge+.2,.16,[h.roof[0]*.7,h.roof[1]*.7,h.roof[2]*.7],3,false,0);
 box(-W/2-ov,ye-ov*k,-half,W/2+ov,ridge+.2,half,null,0,true,0,{roof:{k},draw:false});
 if(!barn){const gy=ye-ov*k-.12;for(const sz of[-1,1]){box(-W/2-ov,gy,sz*half-.07,W/2+ov,gy+.12,sz*half+.07,[.85,.85,.85],9,false,0);{const zw=sz*(D/2+.06),pc=[.85,.85,.85];box(W/2-.32,F-.2,zw-.04,W/2-.24,gy-.42,zw+.04,pc,9,false,0);box(W/2-.32,gy-.42,Math.min(zw,sz*half),W/2-.24,gy-.34,Math.max(zw,sz*half),pc,9,false,0);box(W/2-.32,gy-.34,sz*half-.04,W/2-.24,gy,sz*half+.04,pc,9,false,0)}}}
 if(!barn){box(W/2-1.7,ye+.02,-D/4-.38,W/2-.95,ridge+.9,-D/4+.38,[.62,.33,.26],4,true,.2);box(W/2-1.78,ridge+.85,-D/4-.46,W/2-.87,ridge+1,-D/4+.46,[.5,.5,.5],29,false,0);out.smoke=[W/2-1.32,ridge+1,-D/4]}
 if(h.porch&&!barn){box(-W/2+.7,-.4,D/2+.15,W/2-.7,F-.04,D/2+2.3,[.6,.45,.3],31);box(-1,-.4,D/2+2.3,1,.12,D/2+2.8,[.6,.45,.3],31);
  for(const sx of[-1,1])box(sx*(W/2-.9)-.1,F,D/2+2.05,sx*(W/2-.9)+.1,2.95,D/2+2.25,h.trim,0,true,.1);box(-W/2+.5,2.95,D/2+.1,W/2-.5,3.08,D/2+2.5,h.roof,3);
  for(const sx of[-1,1])for(let x=.85;x<W/2-1;x+=.3)box(sx*x-.03,F,D/2+2.12,sx*x+.03,F+.9,D/2+2.18,h.trim,0,false,0);for(const sx of[-1,1])box(sx>0?.8:-(W/2-.9),F+.86,D/2+2.08,sx>0?W/2-.9:-.8,F+.95,D/2+2.22,h.trim,0,true,0)}
 if(!barn)out.doors.push({hx:-.63,hz:D/2-.21,ac:0,ao:Math.PI/2+.12,y0:F,w:1.22,h:2.3,kind:1+Math.abs(Math.floor(h.x*7.3+h.z*13.7))%5,open:false});   // front door, shut
 else{for(let i=0;i<4;i++){const x=-W/2+1.4+i*1.3;box(x-.6,F,-D/2+.5,x+.6,F+.9,-D/2+1.5,[.82,.7,.38],26,true,.2)}box(-W/2+1,F+.9,-D/2+.5,-W/2+3.4,F+1.8,-D/2+1.5,[.82,.7,.38],26,true,.2);
  for(let i=0;i<3;i++){const z=-D/2+3.5+i*3.2;box(W/2-3.2,F,z-.05,W/2-.25,F+1.3,z+.05,[.45,.32,.2],5,true,.1)}box(W/2-3.25,F,-D/2+3.4,W/2-3.15,F+1.3,-D/2+3.5+6.4,[.45,.32,.2],5,true,.1);
  F_.hay(FUx(-1.5,2,0));F_.hay(FUx(-1.5,2,1,F+.82));F_.hay(FUx(0,3.4,1));
  // a small washroom in the front left corner, kept clear of the high front window, with its own low ceiling
  {const xw=-4,zb=iz1-2.4,bd=[zb+.4,zb+1.2];iwall('x',zb,ix0,xw,F,[],2.7);iwall('z',xw,zb,iz1,F,[bd],2.7);door('z',xw,bd[0],bd[1],F,false,-1);tile(ix0,zb+.06,xw-.06,iz1);
   box(ix0,F+2.66,zb,xw,F+2.7,iz1,[.93,.93,.91],0,false,0,IN);wtile('z',ix0+.012,zb+.06,iz1,F,F+1.2,1);wtile('x',zb+.06,ix0,xw-.06,F,F+1.2,1);wtile('x',iz1-.012,ix0,xw-.06,F,F+1.2,-1);
   F_.toilet(FUx(ix0+.38,iz1-.6,1));F_.vanity(FUx(ix0+.58,zb+.3,0),.6);F_.towelRail(FUx(xw-.08,iz1-.5,3),towel);F_.bathMat(FUx(ix0+1.1,iz1-.6,1));F_.ceilLamp(FUx((ix0+xw)/2,(zb+iz1)/2,0),2.64)}
  out.loot.push([0,F,0],[W/4,F,D/4]);out.crate=[W/2-1.2,F,0]}
 return{P,slabs,gab,ye,ridge,out,F,th,ang,L,cy,half,ov,SH}}
/* Everything that turns a box into a home: eaves, gable trim, dormers, porch columns, window hoods and flower boxes, a panelled front
   door, planting and ivy. Looks only: no collision and no use of the world's random sequence, so server and browser stay identical. */
function houseDeco(m,h,g,B){const W=h.W,D=h.D,st=h.st,barn=h.kind==='barn',cabin=h.kind==='cabin',{F,ye,ridge,ang,L,cy,half,ov,SH}=g,T=h.trim,k=Math.tan(ang),q=Math.abs(Math.floor(h.x*7.3+h.z*13.7)),L6=m.leaf;srand(q+5);
 const bx=(x0,y0,z0,x1,y1,z1,c,mt,ao=0)=>box3(m,B,x0,y0,z0,x1,y1,z1,c,mt,ao),rb=(x0,y0,z0,x1,y1,z1,r,c,mt)=>rb3(m,B,x0,y0,z0,x1,y1,z1,r,c,mt),at=(M,c,mt)=>m.add(pCube(),M4.mul(B,M),c,mt);
 const dark=T[0]<.5,tr=dark?[.88,.87,.83]:T;
 // boards along the sloping gable edges, a second shadow line under them, and the fascia at the eaves
 for(const sx of[-1,1])for(const sz of[-1,1]){at(M4.trs(sx*(W/2+ov+.02),cy-.05,sz*half/2,0,sz*ang,0,.07,.3,L+.04),tr,0);at(M4.trs(sx*(W/2+.06),cy-.24,sz*(half/2-ov*.2),0,sz*ang,0,.08,.2,L-ov*.9),tr,0)}
 for(const sz of[-1,1]){bx(-W/2-ov,ye-ov*k-.17,sz*half-.03,W/2+ov,ye-ov*k+.05,sz*half+.03,tr,0);at(M4.trs(0,ye-ov*k*.55-.07,sz*(D/2+ov/2),0,0,0,W+2*ov-.1,.05,ov),dim3(tr,.92),0)}
 // rain gutters along both eaves, and a downpipe at each corner that bends back to the side wall (clear of the porch) and kicks out at the ground
 if(!barn){const gc=dim3(tr,.97),cy2=(M,c)=>m.add(pCyl(10),M4.mul(B,M),c,27),gy=ye-ov*k-.11;for(const sz of[-1,1]){const gz=sz*(D/2+ov+.02);cy2(M4.trs(W/2+ov+.02,gy,gz,0,0,Math.PI/2,.14,W+2*ov+.04,.14),gc);bx(-W/2-ov,gy+.03,gz+sz*.06,W/2+ov,gy+.07,gz+sz*.075,gc,27);
  for(const sx of[-1,1]){const x=sx*(W/2+.075),zw=sz*(D/2-.14),dz=zw-gz,top=gy-.34;cy2(M4.trs(x,gy-.12,gz,0,0,0,.09,.12,.09),gc);cy2(M4.trs(x,top-.02,zw,0,Math.atan2(-dz,gy-.08-top),0,.085,Math.hypot(dz,gy-.08-top)+.04,.085),gc);
   cy2(M4.trs(x,.16,zw,0,0,0,.085,top-.16,.085),gc);{const a=Math.PI/2.6;cy2(M4.trs(x,.12-.13*Math.cos(a),zw+sz*(.09+.13*Math.sin(a)),0,-sz*a,0,.09,.26,.09),gc)}for(const y of[top*.3+.2,top*.75])bx(x-sx*.08,y-.02,zw-.05,x+sx*.01,y+.02,zw+.05,gc,27)}}}
 if(!barn)for(const sx of[-1,1]){const x=sx*(W/2+.02);bx(Math.min(x,x+sx*.07),ye-.14,-D/2,Math.max(x,x+sx*.07),ye+.06,D/2,tr,0);
  // attic window or vent in the gable
  const y=ye+(ridge-ye)*.42;if(q%3){m.add(pLoft([[0,.34,.34],[.09,.34,.34],[.09,.27,.27],[.03,.27,.27]],20,[0,0]),M4.mul(B,M4.trs(x-sx*.02,y,0,0,0,-sx*Math.PI/2,1,1,1)),tr,0);m.add(pCyl(20),M4.mul(B,M4.trs(x-sx*.02,y,0,0,0,-sx*Math.PI/2,.56,.05,.56)),[.3,.4,.48],8);bx(Math.min(x,x+sx*.06),y-.28,-.02,Math.max(x,x+sx*.06),y+.28,.02,tr,0);bx(Math.min(x,x+sx*.06),y-.02,-.28,Math.max(x,x+sx*.06),y+.02,.28,tr,0)}
  else{bx(Math.min(x,x+sx*.06),y-.36,-.32,Math.max(x,x+sx*.06),y+.36,.32,tr,0);for(let i=0;i<6;i++)at(M4.trs(x+sx*.06,y-.26+i*.105,0,0,0,sx*.6,.03,.1,.5),dim3(tr,.75),0)}}
 if(barn){for(const s of[-1,1]){const z=D/2+.06;bx(s*2.1-(s>0?0:2),F,z,s*2.1+(s>0?2:0),F+3.9,z+.08,dim3(h.sid,.95),2);const x0=s*2.1-(s>0?0:2),x1=x0+2;for(const y of[F+.02,F+1.9,F+3.72])bx(x0,y,z+.08,x1,y+.17,z+.13,tr,0);for(const x of[x0,x1-.17])bx(x,F,z+.08,x+.17,F+3.9,z+.13,tr,0);for(const e of[-1,1])at(M4.trs((x0+x1)/2,F+1+(e>0?1.87:0),z+.105,0,0,e*Math.atan2(1.7,1.72),.15,2.4,.05),tr,0)}bx(-4.3,F+4.02,D/2+.05,4.3,F+4.14,D/2+.16,[.12,.12,.13],9);
  for(const sx of[-1,1])for(const x of[sx*(W/2+.03)]){const y=ye+(ridge-ye)*.35;bx(Math.min(x,x+sx*.07),y-.7,-.7,Math.max(x,x+sx*.07),y+.7,.7,dim3(h.sid,.7),2);for(const e of[-1,1]){at(M4.trs(x+sx*.08,y,0,0,e*.785,0,.05,1.9,.13),tr,0);bx(Math.min(x,x+sx*.1),y+e*.7-.07,-.77,Math.max(x,x+sx*.1),y+e*.7+.07,.77,tr,0);bx(Math.min(x,x+sx*.1),y-.7,e*.7-.07,Math.max(x,x+sx*.1),y+.7,e*.7+.07,tr,0)}}return}
 // band between the storeys, and hoods over every front and back window
 if(st>1)bx(-W/2-.03,F+SH-.13,-D/2-.05,W/2+.03,F+SH+.07,D/2+.05,tr,0);
 const wx=W/4+.25,wins=[];for(let s=0;s<st;s++)for(const sz of[-1,1])for(const x of s&&sz>0?[-wx,0,wx]:[-wx,wx])wins.push([x,F+s*SH,sz,s]);
 for(const[x,y,sz,s]of wins){const z=sz*(D/2+.03),hw=x?.6:.55,z2=z+sz*.2;const Z=(a,b)=>[Math.min(a,b),Math.max(a,b)];let[a,b]=Z(z,z2);rb(x-hw-.2,y+2.32,a,x+hw+.2,y+2.42,b,.015,tr,0);[a,b]=Z(z,z+sz*.11);bx(x-hw-.13,y+2.2,a,x+hw+.13,y+2.33,b,tr,0);[a,b]=Z(z,z+sz*.2);rb(x-hw-.17,y+.83,a,x+hw+.17,y+.9,b,.015,tr,0);
  for(const e of[-1,1])bx(x+e*(hw-.02)-.05,y+.72,Math.min(z,z+sz*.13),x+e*(hw-.02)+.05,y+.83,Math.max(z,z+sz*.13),tr,0);
  if(h.shut)for(const e of[-1,1]){const sx=x+e*(hw+.31);for(let i=0;i<9;i++)at(M4.trs(sx,y+1.03+i*.135,z+sz*.075,0,sz*.5,0,.27,.02,.09),dim3(h.shut,1.12),0);for(const d of[-.16,.16])bx(sx+d-.028,y+.94,Math.min(z,z+sz*.1),sx+d+.028,y+2.2,Math.max(z,z+sz*.1),dim3(h.shut,.95),0)}
  // curtains just behind the glass
  const zi=sz*(D/2-.17),cu=[.92,.89,.82];for(const e of[-1,1])for(let i=0;i<4;i++)at(M4.trs(x+e*(hw-.07-i*.075),y+1.58,zi+(i%2)*.02,0,0,0,.075,1.2,.02),dim3(cu,i%2?.8:1),11);
  if(sz>0&&s===0&&(q>>2)%3!==0&&!h.porch||sz>0&&s===1&&x&&q%2){const zb=D/2+.05;rb(x-hw,y+.58,zb,x+hw,y+.82,zb+.26,.02,dim3(h.wood||[.5,.35,.2],1.05),18);for(let i=0;i<7;i++){const p=M4.pt(B,[x-hw+.1+i*(hw*2-.2)/6,y+.93,zb+.14]);clump(L6,p,.19,4,[.4,.56,.2],[p[0],p[1]-.2,p[2]],.4,.04,1,.4);if(i%2)clump(L6,V3.add(p,[0,.12,0]),.13,6,[[1,.45,.4],[1,.8,.3],[.95,.6,.9]][q%3],[p[0],p[1]-.4,p[2]],.6,.04,1,.1)}}}
 // front door: frame, transom, panels, knocker, mat and a lantern
 const z0=D/2,dc=[[.55,.12,.1],[.12,.27,.36],[.16,.32,.2],[.35,.2,.12],[.75,.55,.15]][q%5];for(const s of[-1,1])rb(s*.74-.1,F,z0-.02,s*.74+.1,F+2.42,z0+.12,.015,tr,0);rb(-.95,F+2.4,z0-.02,.95,F+2.6,z0+.17,.02,tr,0);rb(-1.02,F+2.6,z0-.02,1.02,F+2.67,z0+.23,.015,tr,0);
 // (the front door itself is a moving object: game/doors.js)
 bx(-.55,F+.0,z0+.25,.55,F+.02,z0+.85,[.35,.27,.18],21);
 const lx=1.12,ly=F+1.95;LAMPS.set('p'+h.x+','+h.z,[...M4.pt(B,[lx,ly-.05,z0+.42]),.34]);rb(lx-.05,ly-.1,z0,lx+.05,ly+.12,z0+.05,.01,[.1,.1,.11],9);bx(lx-.02,ly+.1,z0,lx+.02,ly+.13,z0+.17,[.1,.1,.11],9);rb(lx-.08,ly-.16,z0+.08,lx+.08,ly+.06,z0+.24,.01,[1,.86,.55],13);for(const a of[-.08,.08])for(const b of[.08,.24])bx(lx+a-.01,ly-.18,z0+b-.01,lx+a+.01,ly+.08,z0+b+.01,[.1,.1,.11],9);m.add(pCyl(4,.1),M4.mul(B,M4.trs(lx,ly+.07,z0+.16,Math.PI/4,0,0,.3,.12,.3)),[.1,.1,.11],9);
 // porch: turned columns, beam, sloped lip and steps
 if(h.porch){const pz=D/2+2.15,cxs=W>8.5?[-(W/2-.9),-1.15,1.15,W/2-.9]:[-(W/2-.9),W/2-.9];for(const x of cxs){const P=(r,y0)=>m.add(pLoft(r,16),M4.mul(B,M4.trs(x,y0,pz,0,0,0,1,1,1)),tr,0);rb(x-.17,F,pz-.17,x+.17,F+.2,pz+.17,.02,tr,0);P([[.2,.13,.13],[.26,.145,.145],[.32,.11,.11],[1.2,.115,.115],[2.25,.092,.092],[2.3,.125,.125],[2.36,.13,.13]],F);rb(x-.17,F+2.36,pz-.17,x+.17,F+2.5,pz+.17,.015,tr,0);for(const s of[-1,1])if(Math.abs(x+s*.4)<W/2-.6)at(M4.trs(x+s*.25,F+2.32,pz,0,0,s*.8,.05,.55,.07),tr,0)}
  bx(-W/2+.55,2.78,pz-.09,W/2-.55,2.97,pz+.09,tr,0);bx(-W/2+.46,2.93,D/2+2.44,W/2-.46,3.12,D/2+2.54,tr,0);for(const s of[-1,1])bx(s*(W/2-.5)-.04,2.93,D/2,s*(W/2-.5)+.04,3.12,D/2+2.5,tr,0);
  for(let i=0;i<3;i++)rb(-1.15,-.1,D/2+2.3+i*.3,1.15,F-.06-i*.1,D/2+2.62+i*.3,.015,dim3([.62,.47,.32],.95),31);
  // rocking bench and a pot by the door
  rb(-2.7,F+.42,D/2+.5,-1.4,F+.47,D/2+.95,.01,h.wood,18);rb(-2.7,F+.47,D/2+.45,-1.4,F+.95,D/2+.5,.01,h.wood,18);for(const x of[-2.65,-1.5])rb(x,F,D/2+.5,x+.06,F+.65,D/2+.95,.01,h.wood,18);if(W>9.5){m.add(pLoft([[0,.16,.16],[.3,.23,.23],[.34,.25,.25],[.38,.23,.23]],16),M4.mul(B,M4.trs(1.75,F,D/2+.55,0,0,0,1,1,1)),[.62,.34,.22],19);const p=M4.pt(B,[1.75,F+.62,D/2+.55]);for(let i=0;i<7;i++)clump(L6,V3.add(p,[srn(-.18,.18),srn(-.1,.25),srn(-.18,.18)]),.26,4,[.42,.58,.2],[p[0],p[1]-.3,p[2]],.6,.05,1,.4)}}
 // dormers on the front roof of single-storey houses
 if(st===1&&!cabin){for(const dx of W>9.5?[-W/4-.1,W/4+.1]:[0]){const zf=D/2*.62,yb=ye+(D/2-zf)*k,hw=.72,hh=1.05,top=yb+hh,rh=.52,zb=-0.2;rb(dx-hw,yb-.35,zb,dx+hw,top,zf,.01,h.sid,h.wallMat);
   for(const s of[-1,1]){at(M4.trs(dx+s*(hw+.13)/2,top+rh/2-.03,(zf+.16+zb)/2,0,0,-s*Math.atan2(rh,hw+.13),Math.hypot(rh,hw+.13)+.06,.09,zf+.16-zb),h.roof,3);at(M4.trs(dx+s*(hw+.13)/2,top+rh/2-.05,zf+.17,0,0,-s*Math.atan2(rh,hw+.13),Math.hypot(rh,hw+.13)+.06,.14,.05),tr,0);bx(dx+s*hw-.07,yb-.3,zf-.02,dx+s*hw+.07,top,zf+.04,tr,0)}
   const v=[[dx-hw,top,zf+.01],[dx+hw,top,zf+.01],[dx,top+rh,zf+.01]].map(p=>M4.pt(B,p));m.tri(v[0],v[1],v[2],h.sid,h.wallMat);bx(dx-.46,yb+.12,zf+.01,dx+.46,yb+.96,zf+.05,tr,0);bx(dx-.39,yb+.19,zf+.04,dx+.39,yb+.89,zf+.06,[.3,.4,.48],8);bx(dx-.02,yb+.19,zf+.05,dx+.02,yb+.89,zf+.08,tr,0);bx(dx-.39,yb+.52,zf+.05,dx+.39,yb+.56,zf+.08,tr,0);rb(dx-.55,yb+.05,zf,dx+.55,yb+.12,zf+.15,.01,tr,0)}}
 // chimney crown and pots
 {const x=W/2-1.325,z=-D/4;rb(x-.48,ridge+.55,z-.48,x+.48,ridge+.65,z+.48,.01,[.6,.32,.25],4);for(const s of[-1,1])m.add(pLoft([[0,.13,.13],[.28,.11,.11],[.32,.14,.14],[.38,.13,.13]],14),M4.mul(B,M4.trs(x+s*.18,ridge+1,z,0,0,0,1,1,1)),[.62,.34,.24],19)}
 // lived-in details (looks only): foundation vents, an electric meter, an outdoor tap with a coiled hose, an air conditioner and bins out back, a dish on some
 {const gnd=(x,z)=>{const p=M4.pt(B,[x,0,z]);return Math.max(ground(p[0],p[2]),B[13]-.4)-B[13]},side=q&2?1:-1,X=(x,s,a,b)=>[Math.min(x+s*a,x+s*b),Math.max(x+s*a,x+s*b)],metal=[.84,.85,.83],dk=[.13,.13,.14];
  for(const s of[-1,1])for(const z of[-D/4,D/4]){const x=s*(W/2+.15);let[a,b]=X(x,s,0,.02);bx(a,.06,z-.22,b,.27,z+.22,dk,9);[a,b]=X(x,s,0,.045);for(let i=0;i<4;i++)bx(a,.09+i*.045,z-.2,b,.11+i*.045,z+.2,[.34,.34,.35],9)}
  {const s=side,x=s*(W/2+.02),z=-D/2+1.15;let[a,b]=X(x,s,0,.16);rb(a,1.25,z-.2,b,1.8,z+.2,.02,metal,9);[a,b]=X(x,s,.16,.175);bx(a,1.52,z-.1,b,1.68,z+.1,[.2,.24,.26],8);[a,b]=X(x,s,.03,.09);bx(a,gnd(x,z),z-.03,b,1.25,z+.03,[.5,.5,.5],9)}
  {const s=-side,x=s*(W/2+.02),z=D/2-1.45;let[a,b]=X(x,s,0,.14);bx(a,.5,z-.025,b,.55,z+.025,[.7,.5,.3],9);[a,b]=X(x,s,.1,.16);bx(a,.53,z-.05,b,.56,z+.05,[.7,.15,.12],0);[a,b]=X(x,s,0,.1);bx(a,.8,z+.35,b,.86,z+.65,dk,9);
   const hose=[.2,.46,.24],cx=x+s*.15,cy=.83-.25,cz=z+.5;for(let k=0;k<4;k++){const P=[],R=[],r=.24+.022*k;for(let i=0;i<=16;i++){const t=i/16*6.2832;P.push(M4.pt(B,[cx+s*(k*.03-.04),cy+Math.cos(t)*r+.25-r,cz+Math.sin(t)*r*.9]));R.push(.017)}limb(m,P,R,hose,15,6)}
   const g=gnd(cx,cz),P=[[cx,cy+.25-.26-.24,cz],[cx+s*.12,g+.3,cz-.1],[cx+s*.4,g+.03,cz-.35],[cx+s*.9,g+.03,cz-.2],[cx+s*1.2,g+.03,cz+.3]].map(p=>M4.pt(B,p));limb(m,P,P.map(()=>.017),hose,15,6)}
  {const ax=-(W/4+.3),z1=-D/2-.18,z0=z1-.6,g=gnd(ax,z0);rb(ax-.56,g-.1,z0-.12,ax+.56,g+.06,z1+.08,.02,[.6,.58,.55],29);rb(ax-.45,g+.06,z0,ax+.45,g+.82,z1,.03,[.88,.88,.86],9);
   m.add(pCyl(24),M4.mul(B,M4.trs(ax,g+.44,z0-.005,0,Math.PI/2,0,.58,.02,.58)),[.08,.08,.09],9);for(let i=0;i<9;i++)bx(ax-.3,g+.17+i*.068,z0-.025,ax+.3,g+.18+i*.068,z0-.008,[.55,.56,.57],9);rb(ax-.08,g+.38,z0-.04,ax+.08,g+.5,z0-.02,.02,[.2,.2,.21],9);
   for(const e of[-1,1])for(let i=0;i<10;i++)bx(ax+e*.45-.01,g+.12+i*.065,z0+.05,ax+e*.45+.01,g+.15+i*.065,z1-.05,[.7,.7,.7],9);
   for(const[y,c]of[[.58,[.72,.44,.3]],[.66,[.08,.08,.08]]]){bx(ax+.32,g+y-.025,z1,ax+.37,g+y+.025,-D/2,c,9)}rb(ax+.26,g+.52,-D/2-.03,ax+.43,g+.72,-D/2,.01,[.86,.86,.84],9)}
  for(let i=0;i<2;i++){const bx0=W/2-.8-i*.74,zb=-D/2-.62,g=gnd(bx0,zb),c=i?[.3,.31,.33]:[.17,.34,.2];rb(bx0-.28,g+.1,zb-.34,bx0+.28,g+1.02,zb+.34,.03,c,0);rb(bx0-.31,g+1.02,zb-.39,bx0+.31,g+1.08,zb+.37,.02,dim3(c,.85),0);bx(bx0-.22,g+1.0,zb+.36,bx0+.22,g+1.04,zb+.41,dim3(c,.7),0);
   for(const e of[-1,1])m.add(pCyl(14),M4.mul(B,M4.trs(bx0+e*.27,g+.11,zb+.3,0,0,Math.PI/2,.22,.06,.22)),[.07,.07,.07],15)}
  if(q%3===0){const s=-side,x=s*(W/2+.02),y=ye-.55,z=-D/4+1.4;let[a,b]=X(x,s,0,.26);bx(a,y-.035,z-.035,b,y+.035,z+.035,[.6,.6,.6],9);[a,b]=X(x,s,0,.02);bx(a,y-.12,z-.08,b,y+.12,z+.08,[.6,.6,.6],9);
   const DM=M4.mul(B,M4.trs(x+s*.3,y+.05,z,0,0,-s*.95,1,1,1)),wc=[.9,.9,.89];m.add(pLathe([[-.012,0],[.02,.14],[.07,.26],[.1,.32],[.09,.32],[.06,.26],[.01,.14],[-.022,0]],28),DM,wc,9);
   m.add(pCyl(8),M4.mul(DM,M4.trs(0,-.01,-.26,-.6,0,0,.025,.5,.025)),[.6,.6,.6],9);m.add(pCyl(12),M4.mul(DM,M4.trs(0,.3,-.02,0,0,0,.08,.12,.08)),[.15,.15,.16],9)}
 }
 // planting along the walls
 const plant=(x,z,r,c)=>{const p=M4.pt(B,[x,0,z]);p[1]=Math.max(ground(p[0],p[2]),B[13]-.4)+r*.45;for(let i=0;i<9;i++){const d=onSphere();clump(L6,V3.add(p,[d[0]*r*.7,Math.abs(d[1])*r*.65-.05,d[2]*r*.7]),r*.62,4,c,[p[0],p[1]-r*.3,p[2]],r*1.35,.12,2,.55)}if(srnd()<.4)for(let i=0;i<3;i++)clump(L6,V3.add(p,[srn(-r,r)*.6,r*.5,srn(-r,r)*.6]),r*.35,6,[1,.7,.75],[p[0],p[1]-1,p[2]],2,.12,1,.1)};
 if(!h.porch)for(const s of[-1,1])for(let x=1.35;x<W/2-.3;x+=.95)if(srnd()<.8)plant(s*x,D/2+.62,srn(.34,.55),[.38,.55,.18].map(v=>v*srn(.8,1.15)));for(const s of[-1,1])for(let z=-D/2+.6;z<D/2-.5;z+=1.25)if(srnd()<.42)plant(s*(W/2+.62),z,srn(.36,.62),[.36,.52,.17].map(v=>v*srn(.8,1.15)));
 // ivy climbing one side wall
 if(q%4===1){const s=q&8?1:-1,x=s*(W/2+.09);for(let i=0;i<150;i++){const z=srn(-D/2+.1,D/2-.1),yy=F+srn(-.3,SH*st+.2),t=(yy-F)/(SH*st),e=noise2(z*.9+q,yy*.55)+.42-t*.75;if(e<0||(Math.abs(z)<.85&&(yy-F)%SH>.75&&(yy-F)%SH<2.45))continue;const r=srn(.3,.5),a=srn(0,6.28),d=M4.vec(B,[0,Math.sin(a)*r,Math.cos(a)*r]),e2=M4.vec(B,[0,Math.cos(a)*r,-Math.sin(a)*r]),p=M4.pt(B,[x+s*srn(.02,.13),yy,z]),n=M4.vec(B,[s*2,0,0]);card(L6,p,d,e2,srnd()<.5?7:4,[.36,.52,.18].map(v=>v*srn(.75,1.15)),V3.sub(p,n),2.1,.05,.2)}}}

const dim3=(c,k)=>[c[0]*k,c[1]*k,c[2]*k];
// furniture shapes, built once on first use (lathe profiles are [height, radius] from the bottom up)
const LZC={},lzs=(k,R,n=16)=>()=>LZC[k]||(LZC[k]=pLathe(R,n)),CU=()=>pCube(),SP=()=>pIco(1),RB=(x,y,z,r)=>()=>pRBox(x,y,z,r);
const LZ={leg:lzs('leg',[[0,.018],[.06,.024],[.09,.03],[.12,.022],[.8,.016],[.85,.024],[.92,.028],[1,.028],[1,0]],8),
 vase:lzs('vase',[[0,0],[0,.05],[.06,.085],[.16,.075],[.24,.035],[.28,.04],[.3,.048],[.3,.04],[.24,.03]]),
 plate:lzs('plate',[[0,0],[0,.075],[.012,.12],[.017,.125],[.017,.118],[.008,.08],[.008,0]],20),
 tumbler:lzs('tumbler',[[0,0],[0,.032],[.1,.037],[.1,.033],[.012,.029],[.012,0]],12),
 mug:lzs('mug',[[0,0],[0,.04],[.09,.042],[.09,.037],[.012,.035],[.012,0]],12),
 pot:lzs('pot',[[0,0],[0,.12],[.27,.155],[.29,.17],[.31,.17],[.31,.155],[.28,.145]]),
 shade:lzs('shade',[[0,.17],[.26,.12],[.26,.115],[0,.165]],20),
 lbase:lzs('lbase',[[0,0],[0,.13],[.02,.13],[.04,.05],[.1,.07],[.2,.08],[.27,.05],[.3,.02],[.33,.014],[.33,0]]),
 dome:lzs('dome',[[-.15,0],[-.15,.08],[-.13,.13],[-.09,.17],[-.04,.19],[0,.19]],20),
 bowl:lzs('bowl',[[0,.13],[.05,.12],[.2,.13],[.3,.165],[.38,.19],[.41,.19],[.41,.165],[.34,.12],[.27,.06],[.26,0]],20),
 seat:lzs('seat',[[0,.12],[0,.2],[.015,.207],[.03,.195],[.03,.135],[.018,.115],[0,.12]],20),
 basin:lzs('basin',[[0,.03],[.02,.045],[.08,.13],[.12,.2],[.14,.215],[.15,.21],[.15,.195],[.12,.18],[.06,.1],[.035,.025],[.035,0]],20),
 roll:lzs('roll',[[-.05,.022],[-.05,.055],[.05,.055],[.05,.022]],12)};
const rotF=(f,x,z)=>f===0?[x,z]:f===1?[z,-x]:f===2?[-x,-z]:[-z,x];
// a door in world space: hinge point, shut and open turn, and the box that blocks the doorway while it is shut
function addDoor(h,d,p,fa){const ac=d.ac+fa,dx=Math.cos(ac),dz=-Math.sin(ac),ex=p[0]+dx*d.w,ez=p[2]+dz*d.w,t=d.kind?.08:.06,along=Math.abs(dx)>.5;
 let da=(d.ao-d.ac)%(2*Math.PI);if(da>Math.PI)da-=2*Math.PI;if(da<-Math.PI)da+=2*Math.PI;
 const sol={x0:along?Math.min(p[0],ex):p[0]-t,x1:along?Math.max(p[0],ex):p[0]+t,z0:along?p[2]-t:Math.min(p[2],ez),z1:along?p[2]+t:Math.max(p[2],ez),y0:p[1],y1:p[1]+d.h,t:0,door:true};
 const o={i:DOORS.length,x:p[0],y0:p[1],z:p[2],ac,da,w:d.w,h:d.h,kind:d.kind,def:d.open,open:d.open,a:d.open?1:0,cx:(p[0]+ex)/2,cz:(p[2]+ez)/2,sol,solidOn:false};
 sol.doorRef=o;if(!o.open){sAdd(sol);o.solidOn=true}DOORS.push(o)}
function placeHouse(h){const g=makeHouse(h),f=h.face,ws=[],wi=[],B=h.y,fa=f*Math.PI/2,base=M4.trs(h.x,B,h.z,fa,0,0,1,1,1);
 for(const p of g.P){if(p.mx){(p.int?wi:ws).push({M:M4.mul(base,M4.trs(...p.mx)),pr:p.pr,c:p.c,m:p.m});continue}if(p.cyl||p.ico){const q=p.cyl||p.ico,r=rotF(f,q[0],q[2]);const e={x:h.x+r[0],y:B+q[1],z:h.z+r[1],q,c:p.c,m:p.m};(p.int?wi:ws).push(e);continue}
  const a=rotF(f,p.b[0],p.b[2]),b=rotF(f,p.b[3],p.b[5]),w={x0:h.x+Math.min(a[0],b[0]),x1:h.x+Math.max(a[0],b[0]),z0:h.z+Math.min(a[1],b[1]),z1:h.z+Math.max(a[1],b[1]),y0:B+p.b[1],y1:B+p.b[4]};
  if(p.s){const s={...w,t:0};if(p.ramp){s.t=1;s.dir=(p.ramp+f)%4}if(p.roof){s.t=2;s.ax=f%2===0?0:1;s.k=p.roof.k;s.y1=B+g.ridge+.2}sAdd(s)}
  if(p.draw!==false)(p.int?wi:ws).push({w,c:p.c,m:p.m,ao:p.ao,r:p.r,g:p.glass})}
 const slabs=g.slabs.map(m=>M4.mul(base,m)),gabs=g.gab.map(t=>t.map(p=>M4.pt(base,p)));
 const emit=(m,L)=>{for(const e of L){if(e.M){m.add(e.pr(),e.M,e.c,e.m);continue}if(e.w){const w=e.w;if(e.r)m.rb(w.x0,w.y0,w.z0,w.x1,w.y1,w.z1,e.r,e.c,e.m);else{const t=e.g&&m.glass||m,n0=t.n;t.box(w.x0,w.y0,w.z0,w.x1,w.y1,w.z1,e.c,e.m,e.ao);if(t===m.glass){const q=Math.abs(Math.sin(Math.round(w.x0*3)*12.9898+Math.round(w.z0*3)*78.233+Math.round(w.y0)*37.719)*43758.5453)%1,lit=q<.32?0:120+q*135;for(let i=n0;i<t.n;i++)t.u8[i*24+23]=lit}}}
  else if(e.q.length===7){const[,,,r,hh,k,rt]=e.q;m.add(pCyl(k,rt),M4.trs(e.x,e.y,e.z,0,0,0,r*2,hh,r*2),e.c,e.m)}else if(e.m===6){const[,,,rx,ry]=e.q;srand(Math.floor(e.x*91+e.z*57));for(let k=0;k<4;k++)clump(m.leaf,[e.x,e.y+srn(-.4,.4)*ry,e.z],rx*1.35,4,e.c,[e.x,e.y-ry,e.z],ry*2,.02,2,.4)}else{const[,,,rx,ry,rz]=e.q;m.add(pIco(2),M4.trs(e.x,e.y,e.z,fa,0,0,rx,ry,rz),e.c,e.m)}}};
 const wm=h.kind==='barn'?2:h.wallMat;
 addItem(h.x,h.z,m=>{emit(m,ws);for(const s of slabs)m.add(pCube(),s,h.roof,3);houseDeco(m,h,g,base);for(const t of gabs){m.tri(t[0],t[1],t[2],h.sid,wm);m.tri(t[0],t[2],t[1],h.sid,wm)}},B+g.ridge+2);
 if(wi.length)addItem(h.x,h.z,m=>emit(m,wi),B+g.ye+1,true);
 const tw=p=>{const r=rotF(f,p[0],p[2]);return[h.x+r[0],B+p[1],h.z+r[1]]};
 for(const d of g.out.doors)addDoor(h,d,tw([d.hx,d.y0,d.hz]),fa);
 for(const l of g.out.loot)LOOTSPOTS.push({p:tw(l),q:h.kind==='barn'?0:1});
 if(g.out.crate&&srnd()<.75)CRATESPOTS.push({p:tw(g.out.crate),yaw:f*Math.PI/2});
 if(g.out.smoke&&srnd()<.5)SMOKE.push(tw(g.out.smoke));
 for(let i=Math.floor((h.x-h.hw+HALF)/CR);i<=Math.ceil((h.x+h.hw+HALF)/CR);i++)for(let j=Math.floor((h.z-h.hd+HALF)/CR);j<=Math.ceil((h.z+h.hd+HALF)/CR);j++)if(i>=0&&j>=0&&i<CN&&j<CN)GRS[j*CN+i]=0}
function houseSpec(x,z,face,kind='house'){const barn=kind==='barn',W=barn?12:spick([9,10,11]),D=barn?16:spick([8,9]),st=barn?1:(srnd()<.38?2:1);
 const s={x,z,face,kind,W,D,st,sid:barn?[.62,.16,.12]:spick(PAL.siding),roof:barn?[.26,.26,.28]:spick(PAL.roof),trim:barn?[.95,.95,.93]:spick(PAL.trim),shut:srnd()<.7?spick(PAL.shutter):null,porch:!barn&&srnd()<.6,
  floorC:spick([[.6,.45,.3],[.5,.36,.24],[.68,.55,.4]]),wallMat:kind==='cabin'?5:(srnd()<.2?4:2),paint:spick(PAINT),wood:spick(WOODC),fabric:spick(FABRIC),rug:spick([[.6,.2,.15],[.25,.3,.5],[.55,.5,.4],[.3,.4,.3]]),
  cab:spick([[.92,.92,.9],[.35,.45,.55],[.55,.4,.28],[.45,.55,.45]]),top:spick([[.85,.85,.82],[.25,.25,.27],[.7,.66,.6]]),tile:spick([[.92,.92,.9],[.75,.8,.85],[.85,.8,.7]]),blanket:spick(FABRIC),blMat:srnd()<.4?23:11};if(kind==='cabin'){s.sid=[.5,.34,.22];s.st=1;s.W=8;s.D=7;s.porch=true}
 const ext=rotF(face,s.W/2+.5,s.D/2+(s.porch?3:.5));s.hw=Math.abs(ext[0]);s.hd=Math.abs(ext[1]);const e2=rotF(face,s.W/2+.5,-(s.D/2+.5));s.hw=Math.max(s.hw,Math.abs(e2[0]));s.hd=Math.max(s.hd,Math.abs(e2[1]));
 s.y=townH(x,z);return s}

// ---------- props
function box3(m,M,x0,y0,z0,x1,y1,z1,c,mat,ao=0){m.add(pCube(),M4.mul(M,M4.trs((x0+x1)/2,(y0+y1)/2,(z0+z1)/2,0,0,0,x1-x0,y1-y0,z1-z0)),c,mat,{ao,aoY:-.49})}
function segM(p0,p1,r){const Y=V3.sub(p1,p0),l=V3.len(Y);let X=V3.cross(Y,[0,0,1]);if(V3.len(X)<1e-6)X=V3.cross(Y,[1,0,0]);X=V3.mul(V3.norm(X),r*2);const Z=V3.mul(V3.norm(V3.cross(X,Y)),r*2);return M4.basis(p0,X,Y,Z)}
function rb3(m,M,x0,y0,z0,x1,y1,z1,r,c,mat){m.add(pRBox(x1-x0,y1-y0,z1-z0,r),M4.mul(M,M4.trs((x0+x1)/2,(y0+y1)/2,(z0+z1)/2,0,0,0,1,1,1)),c,mat)}
function wheel(m,M,x,y,z,r,w){const T=M4.mul(M,M4.trs(x,y,z,0,0,-Math.PI/2,1,1,1));m.add(pLoft([[-w/2,r*.72,r*.72],[-w/2+.01,r*.92,r*.92],[-w/2+.05,r,r],[w/2-.05,r,r],[w/2-.01,r*.92,r*.92],[w/2,r*.72,r*.72]],16),T,[.06,.06,.065],28);
 const s=x>0?1:-1;m.add(pLoft([[0,r*.62,r*.62],[.012,r*.6,r*.6],[.02,r*.25,r*.25]],12),M4.mul(M,M4.trs(x+s*w/2-s*.03,y,z,0,0,-s*Math.PI/2,1,1,1)),[.72,.73,.75],17)}
const PARKED=[]; // parked town cars [x,z,yaw], kept for tools and the self-test
const PARKED_CARS=[]; // the same cars for drawing: in the browser they are drawn each frame from the shared Coastline model (vehicles.js drawParked) instead of baked into the world
function propCar(x,z,yaw,col){PARKED.push([x,z,yaw]);const y=ground(x,z),M=M4.trs(x,y,z,yaw,0,0,1,1,1),dk=[.05,.05,.055],gl_=[.1,.14,.18];PARKED_CARS.push({x,y,z,M,col});addItem(x,z,m=>{if(typeof drawParked==='function')return;if(typeof salInto==='function'){salInto(m,M,col);return}
  rb3(m,M,-.9,.32,-2.2,.9,.95,2.2,.16,col,27);rb3(m,M,-.86,.85,-1.1,.86,1.05,1.65,.1,col,27);rb3(m,M,-.8,1.0,-1.25,.8,1.55,.85,.14,gl_,8);rb3(m,M,-.76,1.45,-1.05,.76,1.6,.6,.08,col,27);
  rb3(m,M,-.82,1.02,-.25,.82,1.5,-.17,.02,col,27);rb3(m,M,-.92,.3,2.05,.92,.55,2.3,.08,dk,28);rb3(m,M,-.92,.3,-2.3,.92,.55,-2.05,.08,dk,28);rb3(m,M,-.5,.48,2.21,.5,.7,2.25,.02,dk,9);
  for(const s of[-1,1]){rb3(m,M,s*.55-.18,.68,2.14,s*.55+.18,.84,2.22,.03,[1,.96,.85],13);rb3(m,M,s*.62-.16,.7,-2.22,s*.62+.16,.86,-2.15,.03,[.85,.06,.05],13);rb3(m,M,s*.9-.04,1.05,.72,s*.9+.08,1.15,.92,.02,dk,9);rb3(m,M,s*.905-.01,.78,-.3,s*.905+.02,.81,-.05,.005,[.7,.7,.72],17);rb3(m,M,s*.905-.01,.78,.75,s*.905+.02,.81,1.0,.005,[.7,.7,.72],17)}
  for(const sx of[-1,1])for(const sz of[-1.35,1.4])wheel(m,M,sx*.82,.36,sz,.36,.24)},y+2);
 const c=Math.abs(Math.sin(yaw))>.5;sAdd({x0:x-(c?2.3:.95),x1:x+(c?2.3:.95),z0:z-(c?.95:2.3),z1:z+(c?.95:2.3),y0:y,y1:y+1.6,t:0})}
function propTractor(x,z,yaw){const y=ground(x,z),M=M4.trs(x,y,z,yaw,0,0,1,1,1),g=[.15,.42,.18],yl=[.95,.75,.1];addItem(x,z,m=>{rb3(m,M,-.55,.7,-.2,.55,1.4,1.9,.1,g,27);rb3(m,M,-.75,.6,-1.5,.75,1.2,-.2,.1,g,27);rb3(m,M,-.7,1.2,-1.4,.7,2.6,-.3,.08,[.15,.2,.25],8);rb3(m,M,-.75,2.55,-1.5,.75,2.7,-.2,.06,g,27);
  m.add(pCyl(8),M4.mul(M,M4.trs(.35,1.4,1.4,0,0,0,.12,1.1,.12)),[.15,.15,.15],9);for(const s of[-1,1]){wheel(m,M,s*.95,.85,-1,.85,.5);wheel(m,M,s*.7,.45,1.4,.45,.28)}rb3(m,M,-.5,1.05,1.9,.5,1.25,1.95,.02,yl,13)},y+3);
 sAdd({x0:x-1.5,x1:x+1.5,z0:z-1.5,z1:z+1.5,y0:y,y1:y+2.7,t:0})}
function propHay(x,z){const y=ground(x,z);addItem(x,z,m=>m.add(pLoft([[-.6,.62,.62],[-.55,.7,.7],[.55,.7,.7],[.6,.62,.62]],16),M4.trs(x,y+.7,z,srn(0,3),Math.PI/2,0,1,1,1),[.82,.7,.38],26));sAdd({x0:x-.7,x1:x+.7,z0:z-.7,z1:z+.7,y0:y,y1:y+1.4,t:0})}
function propHydrant(x,z){const y=ground(x,z);addItem(x,z,m=>{m.add(pLoft([[0,.14,.14],[.05,.12,.12],[.55,.11,.11],[.6,.13,.13],[.66,.12,.12],[.78,.06,.06],[.82,.02,.02]],12),M4.trs(x,y,z,0,0,0,1,1,1),[.85,.12,.08],27);m.add(pCyl(8),M4.trs(x-.17,y+.42,z,0,0,-Math.PI/2,.09,.34,.09),[.85,.12,.08],27)})}
function propBin(x,z){const y=ground(x,z);addItem(x,z,m=>{m.add(pLoft([[0,.26,.26],[.95,.3,.3]],14),M4.trs(x,y,z,0,0,0,1,1,1),[.2,.35,.25],16);m.add(pLoft([[.95,.32,.32],[1.0,.32,.32],[1.05,.2,.2]],14),M4.trs(x,y,z,0,0,0,1,1,1),[.15,.25,.18],16)});sAdd({x0:x-.3,x1:x+.3,z0:z-.3,z1:z+.3,y0:y,y1:y+1,t:0})}
// white picket fence around a plot; gap for the path at the front (+z in the house frame)
function propFence(h){const f=h.face,hw=h.W/2+1.3,fd=h.D/2+(h.porch?3.3:1.4),bd=-h.D/2-1.3,col=[.95,.95,.93],pts=[[-hw,fd],[hw,fd],[hw,bd],[-hw,bd]];
 const seg=(a,b,gap)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.floor(L/.32);const W=p=>{const r=rotF(f,p[0],p[1]);return[h.x+r[0],h.z+r[1]]};const A=W(a),B=W(b);
  addItem(A[0],A[1],m=>{for(let i=0;i<=n;i++){const t=i/n,lx=lerp(a[0],b[0],t),lz=lerp(a[1],b[1],t);if(gap&&Math.abs(lx)<1.1)continue;const p=W([lx,lz]),yy=ground(p[0],p[1]);m.add(pRBox(.08,.95,.04,.015),M4.trs(p[0],yy+.47,p[1],f*Math.PI/2+(a[1]===b[1]?0:Math.PI/2),0,0,1,1,1),col,0);m.add(pCube(),M4.trs(p[0],yy+.93,p[1],f*Math.PI/2+Math.PI/4,0,0,.056,.06,.056),col,0)}
   const rails=(y0)=>{if(gap){for(const s of[-1,1]){const p0=W([s*1.1,a[1]]),p1=W([s*hw,a[1]]);m.add(pCyl(6),segM([p0[0],ground(p0[0],p0[1])+y0,p0[1]],[p1[0],ground(p1[0],p1[1])+y0,p1[1]],.02),col,0)}}else m.add(pCyl(6),segM([A[0],ground(A[0],A[1])+y0,A[1]],[B[0],ground(B[0],B[1])+y0,B[1]],.02),col,0)};rails(.3);rails(.72)},4);
  const x0=Math.min(A[0],B[0]),x1=Math.max(A[0],B[0]),z0=Math.min(A[1],B[1]),z1=Math.max(A[1],B[1]),yy=ground((x0+x1)/2,(z0+z1)/2);
  if(gap){for(const s of[-1,1]){const p0=W([s*1.1,a[1]]),p1=W([s*hw,a[1]]);sAdd({x0:Math.min(p0[0],p1[0])-.05,x1:Math.max(p0[0],p1[0])+.05,z0:Math.min(p0[1],p1[1])-.05,z1:Math.max(p0[1],p1[1])+.05,y0:yy-.5,y1:yy+.95,t:0})}}
  else sAdd({x0:x0-.05,x1:x1+.05,z0:z0-.05,z1:z1+.05,y0:yy-.5,y1:yy+.95,t:0})};
 seg(pts[0],pts[1],true);seg(pts[1],pts[2]);seg(pts[2],pts[3]);seg(pts[3],pts[0])}
// a road bridge over the river, axis-aligned (ax 0: along x, 1: along z)
function propBridge(x0,z0,x1,z1,ax){const y0=ground(x0,z0)+.05,y1=ground(x1,z1)+.05,L=ax===0?x1-x0:z1-z0,w=3.2,n=Math.ceil(Math.abs(L)/1.2),sg=Math.sign(L);
 const P=t=>[ax===0?x0+L*t:x0,lerp(y0,y1,t)+Math.sin(t*Math.PI)*1.2,ax===1?z0+L*t:z0];const deckC=[.55,.42,.3],rail=[.4,.3,.2],stone=[.55,.53,.5];
 addItem((x0+x1)/2,(z0+z1)/2,m=>{for(let i=0;i<n;i++){const a=P(i/n),b=P((i+1)/n),c=V3.lerp(a,b,.5),len=Math.hypot(b[0]-a[0],b[2]-a[2]),pitch=Math.atan2(b[1]-a[1],len);
   m.add(pRBox(ax===0?len+.02:w*2,.16,ax===1?len+.02:w*2,.02),M4.trs(c[0],c[1]-.08,c[2],0,ax===1?-pitch*sg:0,ax===0?pitch*sg:0,1,1,1),deckC.map(v=>v*(.9+.2*((i*.37)%1))),31)}
  for(let i=0;i<=n;i+=2)for(const s of[-1,1]){const a=P(i/n),q=[a[0]+(ax===1?s*w:0),a[1],a[2]+(ax===0?s*w:0)];m.add(pRBox(.14,1.1,.14,.02),M4.trs(q[0],q[1]+.55,q[2],0,0,0,1,1,1),rail,18)}
  for(const s of[-1,1])for(const yy of[.55,1.05])for(let i=0;i<n;i++){const a=P(i/n),b=P((i+1)/n),o=[ax===1?s*w:0,yy,ax===0?s*w:0];m.add(pCyl(6),segM(V3.add(a,o),V3.add(b,o),.04),rail,18)}
  for(let i=1;i<4;i++){const a=P(i/4);for(const s of[-1,1]){const q=[a[0]+(ax===1?s*(w-.4):0),a[1],a[2]+(ax===0?s*(w-.4):0)];m.add(pCyl(10),M4.trs(q[0],-4,q[2],0,0,0,.7,q[1]+4-.15,.7),stone,4)}}},Math.max(y0,y1)+4);
 for(let i=0;i<n;i++){const a=P(i/n),b=P((i+1)/n),lo=Math.min(a[1],b[1]),hi=Math.max(a[1],b[1]);const bx0=Math.min(a[0],b[0]),bx1=Math.max(a[0],b[0]),bz0=Math.min(a[2],b[2]),bz1=Math.max(a[2],b[2]);
  const s={x0:ax===0?bx0:bx0-w,x1:ax===0?bx1:bx1+w,z0:ax===1?bz0:bz0-w,z1:ax===1?bz1:bz1+w,y0:hi-lo>.02?lo:lo-.4,y1:hi,t:hi-lo>.02?1:0};if(s.t===1)s.dir=ax===0?(b[1]>a[1]?(sg>0?1:3):(sg>0?3:1)):(b[1]>a[1]?(sg>0?0:2):(sg>0?2:0));sAdd(s);
  for(const q of[-1,1])sAdd({x0:ax===0?bx0:a[0]+q*w-.08,x1:ax===0?bx1:a[0]+q*w+.08,z0:ax===1?bz0:a[2]+q*w-.08,z1:ax===1?bz1:a[2]+q*w+.08,y0:lo,y1:hi+1.1,t:0})}}
// ---------- utility poles and power lines along the country roads. No random numbers: they follow the roads, so the rest of the
// seeded world stays exactly where it was. Each pole: tapered wooden post, cross-arm with braces, glass insulators, and every
// fourth one a transformer can. Three lines hang between neighbouring poles with a catenary sag.
const POLES={gap:30,side:5.4,h:8.4,sag:.75};
function genPoles(){for(const r of ROADS){const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],L=Math.hypot(dx,dz),ux=dx/L,uz=dz/L,nx=uz,nz=-ux,yaw=Math.atan2(dx,dz);let prev=null,k=0;
  for(let d=POLES.gap*.5;d<L;d+=POLES.gap){const x=r.a[0]+ux*d+nx*POLES.side,z=r.a[1]+uz*d+nz*POLES.side,rv=riverAt(x,z);
   if(inTown(x,z,1.08)||rv.d<rv.w+7||nearPlot(x,z,1.5)||ground(x,z)<.6){prev=null;continue}
   const y=ground(x,z),top=y+POLES.h,cur={x,z,top,yaw};propPole(cur,k++%4===0);if(prev&&Math.hypot(prev.x-x,prev.z-z)<POLES.gap*1.2)propWires(prev,cur);prev=cur}}}
// the three insulator tops of a pole, across the road direction
const poleTips=p=>{const c=Math.cos(p.yaw),s=Math.sin(p.yaw);return[-.75,0,.75].map(o=>[p.x+c*o,p.top-.62+(o===0?.12:0),p.z-s*o])};
function propPole(p,tr){const y=ground(p.x,p.z),W=[.3,.23,.16],ST=[.25,.25,.27];addItem(p.x,p.z,m=>{const M=M4.trs(p.x,y,p.z,p.yaw,0,0,1,1,1);
  m.add(pLathe([[-.3,.15],[0,.15],[POLES.h*.5,.13],[POLES.h,.1],[POLES.h+.02,.0]],10),M,W,26);
  m.add(pRBox(1.9,.12,.11,.02),M4.mul(M,M4.trs(0,POLES.h-.72,0,0,0,0,1,1,1)),W,26);
  for(const s of[-1,1])m.add(pCyl(5),M4.mul(M,segM([0,POLES.h-1.3,0],[s*.55,POLES.h-.74,0],.022)),ST,9);
  for(const o of[-.75,0,.75]){const yy=POLES.h-.66+(o===0?.12:0);if(o===0)m.add(pRBox(.1,.12,.1,.01),M4.mul(M,M4.trs(0,POLES.h-.6,0,0,0,0,1,1,1)),W,26);
   m.add(pLathe([[0,.045],[.02,.06],[.04,.045],[.06,.06],[.08,.045],[.1,.05],[.12,.0]],10),M4.mul(M,M4.trs(o,yy,0,0,0,0,1,1,1)),[.45,.62,.55],8)}
  if(tr){m.add(pLathe([[0,.0],[.0,.28],[.85,.28],[.9,.24],[.92,.0]],14),M4.mul(M,M4.trs(0,POLES.h-2.6,-.42,0,0,0,1,1,1)),[.5,.52,.5],9);m.add(pRBox(.2,.5,.2,.02),M4.mul(M,M4.trs(0,POLES.h-2.2,-.18,0,0,0,1,1,1)),ST,9);
   m.add(pLathe([[0,.05],[.06,.065],[.12,.05],[.18,.06],[.22,.0]],8),M4.mul(M,M4.trs(0,POLES.h-1.68,-.42,0,0,0,1,1,1)),[.45,.62,.55],8)}
  // a guy wire's ground anchor plate and a number tag
  m.add(pRBox(.12,.18,.01,.004),M4.mul(M,M4.trs(0,1.9,.16,0,0,0,1,1,1)),[.75,.72,.5],19)},p.top+1);
 sAdd({x0:p.x-.17,x1:p.x+.17,z0:p.z-.17,z1:p.z+.17,y0:y,y1:p.top,t:0})}
function propWires(a,b){const A=poleTips(a),B=poleTips(b),mx=(a.x+b.x)/2,mz=(a.z+b.z)/2;addItem(mx,mz,m=>{for(let i=0;i<3;i++){const p0=A[i],p1=B[i],n=10;let q=p0;
  for(let k=1;k<=n;k++){const t=k/n,s=POLES.sag*4*t*(1-t),c=[p0[0]+(p1[0]-p0[0])*t,p0[1]+(p1[1]-p0[1])*t-s,p0[2]+(p1[2]-p0[2])*t];m.add(pCyl(4),segM(q,c,.014),[.04,.04,.045],9);q=c}}},Math.max(a.top,b.top)+1)}
function propLamp(x,z){const y=ground(x,z);LAMPS.set('s'+x+','+z,[x+.85,y+4.8,z,1]);addItem(x,z,m=>{m.add(pCyl(6,.7),M4.trs(x,y,z,0,0,0,.18,5.2,.18),[.15,.16,.17],9);m.box(x-.05,y+5.1,z-.05,x+.9,y+5.2,z+.05,[.15,.16,.17],9,0);m.box(x+.6,y+4.85,z-.2,x+1.1,y+5.15,z+.2,[.15,.16,.17],9,0);m.box(x+.65,y+4.82,z-.15,x+1.05,y+4.86,z+.15,[1,.85,.55],13,0)},y+6);
 sAdd({x0:x-.12,x1:x+.12,z0:z-.12,z1:z+.12,y0:y,y1:y+5.2,t:0})}
function propBench(x,z,yaw){const y=ground(x,z),M=M4.trs(x,y,z,yaw,0,0,1,1,1);addItem(x,z,m=>{for(let i=0;i<3;i++)box3(m,M,-.9,.42,-.2+i*.15,.9,.46,-.08+i*.15,[.55,.36,.2],31);box3(m,M,-.9,.55,.22,.9,.85,.27,[.55,.36,.2],31);for(const sx of[-.8,.8])box3(m,M,sx-.04,0,-.22,sx+.04,.85,.25,[.12,.12,.13],9)})}
function propCrates(x,z){const y=ground(x,z);addItem(x,z,m=>{m.box(x-.6,y,z-.6,x+.6,y+1.2,z+.6,[.62,.46,.28],31);m.box(x+.7,y,z-.5,x+1.7,y+1,z+.5,[.58,.42,.26],31);m.box(x-.4,y+1.2,z-.4,x+.4,y+2,z+.4,[.66,.5,.3],31)});
 sAdd({x0:x-.6,x1:x+.6,z0:z-.6,z1:z+.6,y0:y,y1:y+2,t:0});sAdd({x0:x+.7,x1:x+1.7,z0:z-.5,z1:z+.5,y0:y,y1:y+1,t:0})}
function propStall(x,z,yaw,col){const y=ground(x,z),M=M4.trs(x,y,z,yaw,0,0,1,1,1);addItem(x,z,m=>{box3(m,M,-1.5,0,-.5,1.5,1,.5,[.55,.4,.26],31,.2);for(const sx of[-1.45,1.45])for(const sz of[-.45,1.4])box3(m,M,sx-.05,0,sz-.05,sx+.05,2.5,sz+.05,[.4,.3,.2],31);
  for(let i=0;i<6;i++)m.add(pCube(),M4.mul(M,M4.trs(-1.5+.25+i*.5,2.55,.5,0,-.25,0,.5,.05,2.2)),i%2?[.95,.94,.9]:col,11);
  for(let i=0;i<5;i++)m.add(pIco(1),M4.mul(M,M4.trs(-1.1+i*.55,1.12,0,0,0,0,.18,.15,.18)),spick([[.85,.2,.1],[.95,.7,.1],[.3,.6,.15],[.9,.45,.1]]),0)});
 const s=Math.abs(Math.sin(yaw))>.5;sAdd({x0:x-(s?.5:1.5),x1:x+(s?.5:1.5),z0:z-(s?1.5:.5),z1:z+(s?1.5:.5),y0:y,y1:y+1,t:0})}
function propMonument(x,z){const y=ground(x,z);addItem(x,z,m=>{m.box(x-4,y-.5,z-4,x+4,y+.5,z+4,[.72,.7,.66],4);m.box(x-3,y+.5,z-3,x+3,y+1.2,z+3,[.75,.73,.68],4);m.box(x-1.6,y+1.2,z-1.6,x+1.6,y+2.6,z+1.6,[.78,.76,.7],4);
  m.add(pCyl(4,.35),M4.trs(x,y+2.6,z,Math.PI/4,0,0,3.2,13,3.2),[.86,.84,.78],4,{ao:.2,aoY:.01});m.add(pIco(2),M4.trs(x,y+16.6,z,0,0,0,1.1,1.1,1.1),[1,.76,.32],9);
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2;m.add(pCube(),M4.trs(x+Math.cos(a)*1.7,y+16.6,z+Math.sin(a)*1.7,-a,0,0,1.3,.12,.12),[1,.76,.32],9)}},y+19);
 sAdd({x0:x-4,x1:x+4,z0:z-4,z1:z+4,y0:y-.5,y1:y+.5,t:0});sAdd({x0:x-3,x1:x+3,z0:z-3,z1:z+3,y0:y,y1:y+1.2,t:0});sAdd({x0:x-1.6,x1:x+1.6,z0:z-1.6,z1:z+1.6,y0:y,y1:y+2.6,t:0});sAdd({x0:x-1.1,x1:x+1.1,z0:z-1.1,z1:z+1.1,y0:y,y1:y+15.6,t:0})}
function propWell(x,z){const y=ground(x,z);addItem(x,z,m=>{m.add(pCyl(16),M4.trs(x,y-.2,z,0,0,0,3.4,1,3.4),[.62,.6,.57],4,{ao:.25,aoY:.01});m.add(pCyl(16),M4.trs(x,y+.6,z,0,0,0,2.9,.08,2.9),[.25,.45,.55],8);m.add(pCyl(8),M4.trs(x,y,z,0,0,0,.5,1.8,.5),[.62,.6,.57],4);m.add(pIco(1),M4.trs(x,y+1.9,z,0,0,0,.45,.3,.45),[.62,.6,.57],4)});
 sAdd({x0:x-1.6,x1:x+1.6,z0:z-1.6,z1:z+1.6,y0:y-.2,y1:y+.8,t:0})}
function propTower(x,z){const y=ground(x,z)+.0,H=9;addItem(x,z,m=>{for(const sx of[-1.7,1.7])for(const sz of[-1.7,1.7]){m.box(x+sx-.15,y-.5,z+sz-.15,x+sx+.15,y+H+3,z+sz+.15,[.45,.32,.2],5,.2)}
  for(const s of[-1.7,1.7]){m.add(pCube(),M4.trs(x,y+H/2,z+s,0,0,Math.atan2(H,3.4),.12,Math.hypot(H,3.4),.12),[.42,.3,.2],5);m.add(pCube(),M4.trs(x+s,y+H/2,z,Math.PI/2,0,Math.atan2(H,3.4),.12,Math.hypot(H,3.4),.12),[.42,.3,.2],5)}
  m.box(x-2.1,y+H,z-2.1,x+2.1,y+H+.3,z+2.1,[.6,.45,.3],31);for(const[a,b,c,d]of[[-2.1,-2.1,2.1,-2],[-2.1,2,2.1,2.1],[-2.1,-2.1,-2,2.1],[2,-2.1,2.1,2.1]])m.box(x+a,y+H+.3,z+b,x+c,y+H+1.3,z+d,[.55,.4,.27],31,0);
  m.add(pCyl(4,0),M4.trs(x,y+H+3,z,Math.PI/4,0,0,6.6,2.2,6.6),[.35,.22,.16],3)},y+H+6);
 for(const sx of[-1.7,1.7])for(const sz of[-1.7,1.7])sAdd({x0:x+sx-.15,x1:x+sx+.15,z0:z+sz-.15,z1:z+sz+.15,y0:y,y1:y+H+3,t:0});
 sAdd({x0:x-2.1,x1:x+2.1,z0:z-2.1,z1:z+2.1,y0:y+H,y1:y+H+.3,t:0});LOOTSPOTS.push({p:[x,y+H+.3,z],q:2})}
function propLighthouse(x,z){const y=ground(x,z);addItem(x,z,m=>{for(let i=0;i<5;i++){const r0=3.3-i*.22,r1=3.3-(i+1)*.22;m.add(pCyl(16,r1/r0),M4.trs(x,y+i*4.4,z,0,0,0,r0*2,4.4,r0*2),i%2?[.75,.12,.1]:[.95,.94,.9],0,{ao:i?0:.3,aoY:.01})}
  m.add(pCyl(16),M4.trs(x,y+22,z,0,0,0,7.2,.35,7.2),[.25,.25,.27],9);for(let i=0;i<16;i++){const a=i/16*Math.PI*2;m.box(x+Math.cos(a)*3.5-.04,y+22.3,z+Math.sin(a)*3.5-.04,x+Math.cos(a)*3.5+.04,y+23.4,z+Math.sin(a)*3.5+.04,[.2,.2,.22],9,0)}
  m.add(pCyl(16),M4.trs(x,y+23.35,z,0,0,0,7.1,.08,7.1),[.2,.2,.22],9);m.add(pCyl(12),M4.trs(x,y+22.35,z,0,0,0,3.6,2.4,3.6),[1,.92,.6],13);m.add(pCyl(12,0),M4.trs(x,y+24.7,z,0,0,0,4.2,2.2,4.2),[.7,.12,.1],0);
  for(let i=0;i<6;i++){const a=i/6*Math.PI*2+.3,r=srn(4,7);m.add(pRock(i*3.1),M4.trs(x+Math.cos(a)*r,y-.5,z+Math.sin(a)*r,a,0,0,srn(1.5,2.5),srn(1.2,2),srn(1.5,2.5)),[.45,.43,.4],7,{flat:true})}},y+28);
 sAdd({x0:x-2.6,x1:x+2.6,z0:z-2.6,z1:z+2.6,y0:y,y1:y+22.35,t:0});sAdd({x0:x-3.4,x1:x+3.4,z0:z-3.4,z1:z+3.4,y0:y+22,y1:y+22.35,t:0});LOOTSPOTS.push({p:[x+2.6,y+22.35,z],q:2})}
function propDock(x0,z0,ax,sg){const dx=ax===0?sg:0,dz=ax===1?sg:0,len=46,Y=1.4,w=1.7;addItem(x0+dx*len/2,z0+dz*len/2,m=>{
  for(let i=0;i<len;i+=.5){const x=x0+dx*i,z=z0+dz*i;if(ax===0)m.box(x,Y-.18,z-w,x+.46*sg,Y,z+w,[.58,.44,.3],31,0);else m.box(x-w,Y-.18,z,x+w,Y,z+.46*sg,[.58,.44,.3],31,0)}
  for(let i=0;i<=len;i+=4)for(const s of[-1,1]){const x=x0+dx*i+(ax===1?s*w:0),z=z0+dz*i+(ax===0?s*w:0);m.add(pCyl(6),M4.trs(x,-5,z,0,0,0,.3,Y+5.4,.3),[.38,.28,.2],5)}
  for(const[o,col]of[[18,[.9,.9,.88]],[34,[.2,.4,.6]]]){const x=x0+dx*o+(ax===1?4.2:0),z=z0+dz*o+(ax===0?4.2:0),M=M4.trs(x,.15,z,ax===0?Math.PI/2:0,0,0,1,1,1);box3(m,M,-1.2,-.3,-2.8,1.2,.7,2.6,col,9,.2);m.add(pCyl(4,.01),M4.mul(M,M4.trs(0,-.3,2.6,0,Math.PI/2,Math.PI/4,1.7,1.4,1.0)),col,9);box3(m,M,-.8,.7,-1.6,.8,1.6,.2,[.92,.92,.9],0);box3(m,M,-.75,1.05,-.25,.75,1.45,.22,[.15,.2,.25],8)}
 },6);const a=[x0,z0],b=[x0+dx*len,z0+dz*len];sAdd({x0:Math.min(a[0],b[0])-(ax===1?w:0),x1:Math.max(a[0],b[0])+(ax===1?w:0),z0:Math.min(a[1],b[1])-(ax===0?w:0),z1:Math.max(a[1],b[1])+(ax===0?w:0),y0:Y-.2,y1:Y,t:0});
 LOOTSPOTS.push({p:[b[0]-dx*2,Y,b[1]-dz*2],q:1})}
// ---------- nature
const LEAF=[[.36,.51,.2],[.4,.55,.22],[.45,.57,.23],[.33,.48,.19],[.5,.58,.24]];  // natural, slightly olive greens
// a smooth tube through points P with radii R (trunks and branches)
function limb(m,P,R,c,mt,k=8){const n=P.length,rings=[];let ref=null;for(let i=0;i<n;i++){const d=V3.norm(V3.sub(P[Math.min(n-1,i+1)],P[Math.max(0,i-1)]));if(!ref)ref=Math.abs(d[1])>.9?[1,0,0]:[0,1,0];const x=V3.norm(V3.cross(ref,d)),y=V3.cross(d,x);ref=y;const row=[];for(let j=0;j<k;j++){const a=j/k*6.2832,q=V3.add(V3.mul(x,Math.cos(a)),V3.mul(y,Math.sin(a)));row.push([V3.add(P[i],V3.mul(q,R[i])),q])}rings.push(row)}
 for(let i=0;i<n-1;i++)for(let j=0;j<k;j++){const a=rings[i][j],b=rings[i][(j+1)%k],d=rings[i+1][(j+1)%k],e=rings[i+1][j];for(const q of[a,b,d,a,d,e])m.v(q[0],q[1],c,mt,0)}}
// one leaf card. N points away from `cc` (the middle of the crown), so the whole crown shades like one soft shape
function card(L,o,X,Y,ly,c,cc,rad,sw,shade=.5){const V=[[-1,-1,0,1],[1,-1,1,1],[1,1,1,0],[-1,1,0,0]].map(([a,b,u,v])=>{const p=[o[0]+X[0]*a+Y[0]*b,o[1]+X[1]*a+Y[1]*b,o[2]+X[2]*a+Y[2]*b],d=V3.sub(p,cc),l=V3.len(d),n=V3.norm([d[0],d[1]+rad*.22,d[2]]),k=(1-shade)+shade*clamp(l/rad,0,1)*(.72+.28*clamp(d[1]/rad*.5+.5,0,1));return[p,n,[c[0]*k,c[1]*k,c[2]*k],u,v]});
 for(const i of[0,1,2,0,2,3]){const q=V[i];L.v(q[0],q[1],q[2],6,sw,q[3],q[4],ly)}}
function clump(L,p,s,ly,c,cc,rad,sw,n=2,shade=.5){for(let i=0;i<n;i++){const a=srn(0,6.28),t=srn(-.75,.75),X=[Math.cos(a)*s,srn(-.25,.25)*s,Math.sin(a)*s],Y=V3.mul(V3.norm(V3.cross(X,[Math.sin(a)*t,-1+Math.abs(t)*.6,-Math.cos(a)*t])),s);const d=srn(.86,1.12);card(L,V3.add(p,[srn(-.18,.18)*s,srn(-.15,.15)*s,srn(-.18,.18)*s]),X,Y,ly,[c[0]*d,c[1]*d,c[2]*d*srn(.8,1.15)],cc,rad,sw,shade)}}
const onSphere=()=>{const y=srn(-1,1),a=srn(0,6.283),r=Math.sqrt(1-y*y);return[Math.cos(a)*r,y,Math.sin(a)*r]};
function treeOak(m,x,y,z,s,seed){srand(seed);const L=m.leaf,H=srn(2.7,3.7)*s,bark=[.42,.33,.25],b0=[x,y,z],lx=srn(-.35,.35)*s,lz=srn(-.35,.35)*s,top=[x+lx,y+H,z+lz],w=.36*s;
 limb(m,[[x,y-.5,z],[x,y+.05,z],[x+lx*.12,y+.45,z+lz*.12],[x+lx*.45,y+H*.45,z+lz*.45],top],[w*1.75,w*1.4,w*.98,w*.82,w*.7],bark,5,11);
 for(let i=0;i<6;i++){const a=i*1.05+srn(-.3,.3),l=srn(.8,1.3)*s;limb(m,[[x,y+.5*s,z],[x+Math.cos(a)*w*1.2,y+.16,z+Math.sin(a)*w*1.2],[x+Math.cos(a)*l,y-.2,z+Math.sin(a)*l]],[w*.4,w*.42,w*.12],bark,5,6)}
 const lc=spick(LEAF).map(v=>v*srn(.88,1.12)),lobes=[],nb=5+Math.floor(srnd()*2),cc=[x+lx*1.3,y+H+1.7*s,z+lz*1.3];
 for(let i=0;i<nb;i++){const a=i/nb*6.283+srn(-.35,.35),r=srn(1.35,2.15)*s,up=srn(.7,1.9)*s,e=[top[0]+Math.cos(a)*r,top[1]+up,top[2]+Math.sin(a)*r],mid=V3.add(V3.lerp(top,e,.5),[0,-.12*s,0]);limb(m,[V3.add(top,[0,-.35*s,0]),mid,e,V3.add(e,[Math.cos(a)*.5*s,.5*s,Math.sin(a)*.5*s])],[w*.5,w*.34,w*.2,w*.06],bark,5,7);
  for(let q=0;q<2;q++){const b=a+srn(-1,1),f=V3.add(mid,[Math.cos(b)*1.1*s,srn(.4,1.1)*s,Math.sin(b)*1.1*s]);limb(m,[mid,f],[w*.2,w*.05],bark,5,5)}lobes.push([e,srn(1.45,1.95)*s])}
 lobes.push([[top[0]+srn(-.4,.4)*s,top[1]+2.6*s,top[2]+srn(-.4,.4)*s],2.1*s]);
 // each lobe of the crown has its own shade, and the sunlit top of a lobe is a touch warmer and lighter than its shaded underside
 for(const[o,r]of lobes){const n=24,hq=Math.abs(Math.sin(o[0]*12.9+o[2]*78.2))%1,lt=.86+.26*hq,lw=.1*((hq*7.3)%1)-.04;for(let i=0;i<n;i++){const d=onSphere();if(d[1]<-.55&&srnd()<.6)continue;const up=d[1]*.5+.5,k=lt*(.84+.3*up),c=[lc[0]*k*(1+lw*up*2),lc[1]*k,lc[2]*k*(1-lw*up)];
  clump(L,[o[0]+d[0]*r*.82,o[1]+d[1]*r*.68,o[2]+d[2]*r*.82],srn(.72,1.02)*s,0,c,V3.lerp(o,cc,.4),r*1.5,.42,2,.45)}}}
function treePine(m,x,y,z,s,seed){srand(seed);const L=m.leaf,H=srn(9.5,14)*s,w=.27*s,lx=srn(-.25,.25),lz=srn(-.25,.25);limb(m,[[x,y-.5,z],[x,y+.1,z],[x+lx*.1,y+.7,z+lz*.1],[x+lx*.5,y+H*.5,z+lz*.5],[x+lx,y+H*.99,z+lz]],[w*1.6,w*1.25,w,w*.62,.02],[.4,.29,.21],5,9);
 const c0=[.34,.5,.33].map((v,i)=>v*srn(.85,1.18)),T=Math.round(15+H*.5);for(let i=0;i<T;i++){const f=i/(T-1),yy=y+H*(.13+f*.83),r=((1-f)*2.75+.32)*s*srn(.85,1.12)*(f<.08?.75:1),cx=x+lx*f,cz=z+lz*f,n=f>.9?4:7,rot=srn(0,6.28);
  for(let k=0;k<n;k++){const a=rot+k/n*6.283+srn(-.2,.2),l=r*srn(.8,1.12),dr=-.16-.34*(1-f)+srn(-.08,.08)+(f>.85?.75:0),d=V3.norm([Math.cos(a),dr,Math.sin(a)]),X=V3.mul(d,l*.52),o=V3.add([cx,yy,cz],V3.mul(d,l*.5)),sd=V3.norm([-Math.sin(a),0,Math.cos(a)]),up=V3.norm(V3.cross(sd,d)),W=l*.56+.2,k0=srn(.8,1.15)*(.72+.45*f),c=c0.map(v=>v*k0),sw=.12+.32*f;
   const rl=srn(-.4,.4),Y1=V3.add(V3.mul(sd,W*Math.cos(rl)),V3.mul(up,W*Math.sin(rl)));card(L,o,X,Y1,2,c,[cx,yy-1.3*s,cz],r*1.15,sw,.62);{const r2=rl+1.25,Y2=V3.add(V3.mul(sd,W*.72*Math.cos(r2)),V3.mul(up,W*.72*Math.sin(r2)));card(L,o,X,Y2,2,c,[cx,yy-1.3*s,cz],r*1.15,sw,.62)}}}
 for(let i=0;i<3;i++){const a=i*2.09;card(L,[x+lx,y+H*.99,z+lz],[0,.75*s,0],[Math.cos(a)*.3*s,0,Math.sin(a)*.3*s],2,c0.map(v=>v*1.25),[x,y+H-1,z],1.4,.5,.2)}}
function treeBirch(m,x,y,z,s,seed){srand(seed);const L=m.leaf,H=srn(7,9.5)*s,a0=srn(0,6.28),ln=srn(.3,.9),dx=Math.cos(a0)*ln,dz=Math.sin(a0)*ln,w=.15*s,at=f=>[x+dx*f*f,y+H*f,z+dz*f*f],wt=[.95,.94,.9];
 limb(m,[[x,y-.4,z],[x,y+.1,z],at(.25),at(.5),at(.75),at(.97)],[w*1.5,w*1.15,w*.95,w*.72,w*.45,w*.1],wt,25,9);
 const lc=[.6,.72,.24].map(v=>v*srn(.86,1.14)),cc=at(.68);for(let i=0;i<13;i++){const f=.32+i/13*.62,a=i*2.4+srn(-.3,.3),l=srn(1,1.75)*s*(1.15-f*.6),p=at(f),e=V3.add(p,[Math.cos(a)*l,l*.75,Math.sin(a)*l]);limb(m,[p,V3.lerp(p,e,.55),e],[w*.42*(1.2-f),w*.26*(1.2-f),w*.05],wt,25,5);
  for(let q=0;q<8;q++){const t=srn(.4,1.2),o=V3.add(V3.lerp(p,e,t),[srn(-.4,.4)*s,srn(-.55,.25)*s,srn(-.4,.4)*s]);clump(L,o,srn(.5,.74)*s,1,lc,cc,2.3*s,.5,2,.42)}}}
function treePalm(m,x,y,z,s,seed){srand(seed);const L=m.leaf,H=srn(6.8,9.5)*s,lean=srn(.6,2.1),a=srn(0,6.3),dx=Math.cos(a)*lean,dz=Math.sin(a)*lean,P=[],R=[],n=13;for(let i=0;i<=n;i++){const t=i/n;P.push([x+dx*t*t,y-.3+H*t,z+dz*t*t]);R.push((i===0?.34:i===1?.27:.2-.06*t)*s*(1+.05*(i%2)))}limb(m,P,R,[.56,.47,.37],5,10);
 const p=P[n];for(let i=0;i<n;i++){const q=P[i];if(i>1)limb(m,[V3.add(q,[0,-.045,0]),V3.add(q,[0,.045,0])],[R[i]*1.13,R[i]*1.02],[.44,.36,.28],5,10)}
 const c=[.34,.5,.17].map(v=>v*srn(.88,1.14)),nf=14;for(let i=0;i<nf;i++){const b=i/nf*6.283*2+srn(-.2,.2),old=i%2,ln=srn(2.9,3.7)*s,up=old?srn(-.05,.25):srn(.6,1.05),f=[Math.cos(b),0,Math.sin(b)],sd=[-f[2],0,f[0]],K=6;let q=[p[0],p[1]+.12,p[2]],pit=up;const pts=[[q,pit]];for(let k=0;k<K;k++){const st=ln/K;q=[q[0]+f[0]*Math.cos(pit)*st,q[1]+Math.sin(pit)*st,q[2]+f[2]*Math.cos(pit)*st];pit-=(old?.3:.33)+k*.028;pts.push([q,pit])}
  const W=.92*s,cl=old?c.map((v,j)=>v*[.98,.86,.8][j]):c;for(let k=0;k<K;k++){const A=pts[k],B=pts[k+1],u0=k/K,u1=(k+1)/K,g=t=>.35+.65*Math.min(1,t*2.2);for(const sg of[-1,1]){const V=(Q,u,e)=>{const nn=V3.norm([-Math.sin(Q[1])*f[0]+sd[0]*sg*.45,Math.cos(Q[1])+.25,-Math.sin(Q[1])*f[2]+sd[2]*sg*.45]),pp=e?[Q[0][0]+sd[0]*sg*W,Q[0][1]-W*.34,Q[0][2]+sd[2]*sg*W]:Q[0],kk=(e?1:.8)*(.7+.35*u);L.v(pp,nn,cl.map(v=>v*kk),6,.2+.5*u,u,e?(sg>0?1:0):.5,3)};
    V(A,u0,0);V(A,u0,1);V(B,u1,1);V(A,u0,0);V(B,u1,1);V(B,u1,0)}}}
 for(let i=0;i<5;i++)m.add(pIco(2),M4.trs(p[0]+Math.cos(i*1.26)*.24,p[1]-.18,p[2]+Math.sin(i*1.26)*.24,0,0,0,.15,.17,.15),[.36,.25,.14],16)}
function bush(m,x,y,z,seed){srand(seed);const L=m.leaf,t=srnd();if(t<.28){for(let i=0;i<3;i++){const px=x+srn(-.9,.9),pz=z+srn(-.9,.9),py=ground(px,pz),s=srn(.42,.7),a=srn(0,3.1),c=[.36,.5,.2].map(v=>v*srn(.85,1.1));for(let k=0;k<3;k++){const b=a+k*1.047;card(L,[px,py+s*.86,pz],[Math.cos(b)*s,0,Math.sin(b)*s],[0,s*.92,0],5,c,[px,py-.3,pz],s*2.2,.2,.55)}}return}
 const n=3+Math.floor(srnd()*3),c0=spick(LEAF);for(let i=0;i<n;i++){const r=srn(.45,.95),c=c0.map(v=>v*srn(.8,1.1)),o=[x+srn(-.8,.8),0,z+srn(-.8,.8)];o[1]=ground(o[0],o[2])+r*.42;for(let k=0;k<9;k++){const d=onSphere();d[1]=Math.abs(d[1])*.9-.1;clump(L,V3.add(o,[d[0]*r*.72,d[1]*r*.7,d[2]*r*.72]),srn(.34,.5)*(.5+r*.6),4,c,[o[0],o[1]-r*.3,o[2]],r*1.35,.2,2,.6)}}
 if(srnd()<.35)for(let k=0;k<3;k++){const px=x+srn(-1.2,1.2),pz=z+srn(-1.2,1.2),s=srn(.3,.45),b=srn(0,3.1);for(const q of[0,1.57])card(L,[px,ground(px,pz)+s*.9,pz],[Math.cos(b+q)*s,0,Math.sin(b+q)*s],[0,s,0],6,[.95,.95,.9],[px,y-1,pz],3,.2,.1)}}
function rock(m,x,y,z,sx,sy,sz,yaw,seed){const c=[.5,.49,.46].map(v=>v*(.88+.25*((seed*7.13)%1)));m.add(crag(seed,sx>2?3:2),M4.trs(x,y,z,yaw,0,0,sx,sy,sz),c,7);if(sx>1.6)for(let i=0;i<3;i++){const a=seed*1.7+i*2.2,d=sx*1.02,r=sx*(.16+.1*((seed*3.7+i*.31)%1)),px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d*sz/sx;m.add(crag(seed+i*7+1,2),M4.trs(px,ground(px,pz)+r*.1,pz,a,0,0,r,r*.8,r),c,7)}}
// broken stone: a sphere cut by random planes, then roughened, with normals worked out from the finished shape
const CRAG=new Map();function crag(seed,sub){seed=Math.abs(Math.floor(seed))%40;const key=seed*10+sub;if(CRAG.has(key))return CRAG.get(key);const s=pIco(sub),cut=[];let q=seed*12.9+3;const r=()=>{q=Math.sin(q*78.233+1.3)*43758.5453;q-=Math.floor(q);return q};for(let i=0;i<19;i++){const y=r()*1.4-.55,a=r()*6.283,k=Math.sqrt(Math.max(0,1-y*y*.35));cut.push([V3.norm([Math.cos(a)*k,y,Math.sin(a)*k]),.7+.2*r()])}cut.push([V3.norm([r()*.3-.15,1,r()*.3-.15]),.55+.15*r()]);const lay=r()*6;
 const P=[],fn=p=>{let t=1.12;for(const[n,d]of cut){const e=V3.dot(p,n);if(e>.05)t=Math.min(t,d/e)}t+=.065*noise2(p[0]*3.1+seed,p[1]*3.3+p[2]*2.7)+.035*noise2(p[2]*8+seed,p[0]*8-p[1]*6)+.015*noise2(p[0]*19-seed,p[2]*19+p[1]*11)-.018*Math.abs(Math.sin(p[1]*14+lay+noise2(p[0]*2,p[2]*2)*2));let y=p[1]*t*.8;if(y<-.25)y=-.25+(y+.25)*.3;return[p[0]*t,y,p[2]*t]};for(const p of s.P)P.push(fn(p));
 const acc=new Map(),kk=p=>Math.round(p[0]*400)+','+Math.round(p[1]*400)+','+Math.round(p[2]*400),F=[];for(let i=0;i<P.length;i+=3){let n=V3.cross(V3.sub(P[i+1],P[i]),V3.sub(P[i+2],P[i]));if(V3.dot(n,P[i])<0)n=V3.mul(n,-1);const u=V3.norm(n);F.push(u);for(let j=0;j<3;j++){const k=kk(P[i+j]);acc.set(k,V3.add(acc.get(k)||[0,0,0],n))}}
 const N=P.map((p,i)=>V3.norm(V3.add(V3.mul(V3.norm(acc.get(kk(p))),.55),V3.mul(F[Math.floor(i/3)],.45))));const o={P,N};CRAG.set(key,o);return o}
function logFallen(m,x,y,z,yaw,L,r){const M=M4.trs(x,y+r*.8,z,yaw,Math.PI/2,0,1,1,1);m.add(pLoft([[-L/2,r,r],[-L/2+.05,r*1.05,r*1.02],[L/2,r*.9,r*.92]],10),M,[.36,.28,.2],5);m.add(pCyl(10),M4.mul(M,M4.trs(0,-L/2-.005,0,0,0,0,r*1.9,.01,r*1.9)),[.7,.55,.36],18)}
function stump(m,x,y,z,r){m.add(pLoft([[-.3,r*1.5,r*1.5],[0,r*1.2,r*1.2],[.3,r,r],[.55,r,r]],10),M4.trs(x,y,z,0,0,0,1,1,1),[.36,.28,.2],5);m.add(pCyl(10),M4.trs(x,y+.55,z,0,0,0,r*1.9,.01,r*1.9),[.72,.58,.38],18)}
// ---------- terrain colouring + grass mask
const CG=new Float32Array(CN*CN*3),NG=new Float32Array(CN*CN*3),GRS=new Uint8Array(CN*CN),SHD=new Float32Array(CN*CN),SPL=new Uint8Array(CN*CN*4); // SPL: how much dirt, sand, ploughed soil and leaf litter
function buildColors(){for(let j=0;j<CN;j++)for(let i=0;i<CN;i++){const x=-HALF+i*CR,z=-HALF+j*CR,k=j*CN+i,h=HG[(j*2)*HN+i*2],n=gnorm(x,z);NG[k*3]=n[0];NG[k*3+1]=n[1];NG[k*3+2]=n[2];
  const n1=fbm(x*.01,z*.01,3),n2=noise2(x*.05,z*.05);let c,g=1;
  const lush=[lerp(.33,.45,n1+.5),lerp(.46,.55,n1+.5),lerp(.2,.25,n1+.5)];c=lush;if(n2>.25)c=V3.lerp(c,[.6,.6,.3],smooth(.25,.55,n2)*.6);
  const sh=SHD[k];if(sh>0)c=V3.lerp(c,[.2,.33,.12],clamp(sh,0,1)*.7);
  if(h>50){c=V3.lerp(c,[.5,.48,.43],smooth(50,75,h)*.8);if(h>62)g=0}
  if(n[1]<.88){c=V3.lerp(c,[.45,.37,.27],smooth(.88,.75,n[1]));g=n[1]>.84?g:0}
  const fld=inField(x,z);if(fld){const u=fld.ax?x:z;c=Math.floor(u/2.2)%2?[.4,.29,.19]:[.52,.6,.22];g=0}
  const rv=riverAt(x,z),lk=Math.hypot(x-LAKE.x,z-LAKE.z)-LAKE.r,rd2=Math.min(rv.d-rv.w,lk);
  if(rd2<40){if(rd2<10){c=V3.lerp(c,[.38,.34,.27],smooth(10,2,rd2));if(rd2<5)g=0}if(h<.6)c=V3.lerp([.36,.32,.25],[.3,.28,.22],smooth(.6,-3,h))}
  else if(h<3.2){c=V3.lerp(c,[.92,.84,.63],smooth(3.2,2,h));g=h>2.9?g:0}
  if(h<.4&&rd2>=40)c=V3.lerp([.8,.72,.52],[.5,.46,.35],smooth(.4,-6,h));
  const rd=roadDist(x,z);if(rd<5&&h>1){c=V3.lerp(c,[.56,.47,.34],smooth(5,2.5,rd));if(rd<4)g=0}
  SPL[k*4]=255*clamp(Math.max(rd<5&&h>1?smooth(5,2,rd):0,rd2<10?smooth(10,2,rd2)*.9:0,n[1]<.88?smooth(.88,.78,n[1])*.8:0),0,1);SPL[k*4+1]=255*(rd2>=40?smooth(3.3,2.2,h):h<.6?1:0);SPL[k*4+2]=fld?255:0;SPL[k*4+3]=255*clamp((sh-.25)*1.3,0,.9);
  CG[k*3]=c[0];CG[k*3+1]=c[1];CG[k*3+2]=c[2];GRS[k]=g}}
function terrainInto(m,c){const x0=-HALF+c.i*CH,z0=-HALF+c.j*CH,n=CH/CR,i0=c.i*n,j0=c.j*n,P=[],N=[],C=[];
 for(let gz=0;gz<n;gz++)for(let gx=0;gx<n;gx++){const i=i0+gx,j=j0+gz;if(i>=CN-1||j>=CN-1)continue;
  const ks=[j*CN+i,(j+1)*CN+i,(j+1)*CN+i+1,j*CN+i+1],hs=ks.map(k=>{const ii=k%CN,jj=(k/CN)|0;return HG[jj*2*HN+ii*2]});if(hs[0]<-8&&hs[1]<-8&&hs[2]<-8&&hs[3]<-8)continue;const mh=Math.max(hs[0],hs[1],hs[2],hs[3]);if(mh+2>c.ymax)c.ymax=mh+2;
  const pts=ks.map((k,q)=>[-HALF+(k%CN)*CR,hs[q],-HALF+((k/CN)|0)*CR]);
  const V=q=>{const k=ks[q];m.v(pts[q],[NG[k*3],NG[k*3+1],NG[k*3+2]],[CG[k*3],CG[k*3+1],CG[k*3+2]],1,0)};V(0);V(1);V(2);V(0);V(2);V(3)}}
// ---------- world generation
let WORLD_READY=false,depthTex=null,mapCanvas=null;
function genWorld(){srand(2026);for(const t of TOWNS)t.h=Math.max(3.6,rawH(t.x,t.z));
 const H=[];
 for(const t of TOWNS){const n=Math.floor(t.r*.85/17),lots=[];for(let i=-n;i<=n;i++){if(!i)continue;lots.push([t.x+i*17,t.z-14,0],[t.x+i*17,t.z+14,2],[t.x-14,t.z+i*17,1],[t.x+14,t.z+i*17,3])}
  for(const[x,z,f]of lots){if(Math.hypot(x-t.x,z-t.z)>t.r*.92||srnd()<.12||nearRiver(x,z,16))continue;if(H.some(h=>Math.hypot(h.x-x,h.z-z)<15.5))continue;H.push(houseSpec(x,z,f))}
  POI.push({x:t.x,z:t.z,n:t.n})}
 // farms, cabins, towers
 const free=(x,z,r)=>Math.hypot(x,z)<430&&!nearRiver(x,z,r*.4+14)&&!TOWNS.some(t=>Math.hypot(x-t.x,z-t.z)<t.r+r)&&!H.some(h=>Math.hypot(h.x-x,h.z-z)<r)&&townH(x,z)>5&&Math.hypot(x-PEAK.x,z-PEAK.z)>150;
 let farms=0;for(let tries=0;tries<400&&farms<2;tries++){const x=srn(-420,420),z=srn(-420,420);if(!free(x,z,70))continue;const f=Math.floor(srnd()*4);H.push(houseSpec(x,z,f,'barn'));H.push(houseSpec(x+24,z+4,(f+1)%4));
  FIELDS.push({x0:x-30,x1:x-12,z0:z-28,z1:z+26,ax:srnd()<.5});POI.push({x,z,n:farms?'Ridge Farm':'Sundown Farm'});farms++}
 let cabins=0;for(let tries=0;tries<500&&cabins<7;tries++){const x=srn(-480,480),z=srn(-480,480);if(!free(x,z,45)||fbm(x*.008,z*.008,3)<0)continue;H.push(houseSpec(x,z,Math.floor(srnd()*4),'cabin'));cabins++}
 const towers=[];for(let tries=0;tries<400&&towers.length<5;tries++){const x=srn(-450,450),z=srn(-450,450);if(!free(x,z,40)||towers.some(t=>Math.hypot(t[0]-x,t[1]-z)<160))continue;towers.push([x,z]);PLOTS.push({x,z,hw:3,hd:3,h:townH(x,z)})}
 for(const h of H){PLOTS.push({x:h.x,z:h.z,hw:h.hw,hd:h.hd,h:h.y});HOUSES.push(h)}
 // lighthouse + dock
 const lb=TOWNS[3],ld=V3.norm([lb.x+60,0,lb.z]);let lp=null;for(let r=0;r<300;r+=3){const x=lb.x+60+ld[0]*r,z=lb.z+ld[2]*r;if(townH(x,z)<.5){lp=[x-ld[0]*9,z-ld[2]*9];break}}
 if(lp){PLOTS.push({x:lp[0],z:lp[1],hw:6,hd:6,h:3})}
 const hg=TOWNS[1];let dock=null,bd=1e9;for(const[ax,sg]of[[0,1],[0,-1],[1,1],[1,-1]])for(let r=20;r<260;r+=2){const x=hg.x+(ax===0?sg*r:0),z=hg.z+(ax===1?sg*r:0);if(townH(x,z)<-.4){if(r<bd){bd=r;dock={ax,sg,x:hg.x+(ax===0?sg*(r-8):0),z:hg.z+(ax===1?sg*(r-8):0)}}break}}
 for(const t of TOWNS.slice(1))ROADS.push({a:[TOWNS[0].x,TOWNS[0].z],b:[t.x,t.z]});ROADS.push({a:[TOWNS[1].x,TOWNS[1].z],b:[TOWNS[4].x,TOWNS[4].z]},{a:[TOWNS[2].x,TOWNS[2].z],b:[TOWNS[3].x,TOWNS[3].z]},{a:[TOWNS[2].x,TOWNS[2].z],b:[TOWNS[5].x,TOWNS[5].z]});
 // heights
 for(let j=0;j<HN;j++){const z=-HALF+j*HR;for(let i=0;i<HN;i++){const x=-HALF+i*HR;HG[j*HN+i]=finalH(x,z)}}
 // bridges where roads cross the river
 const BR=[];for(const r of ROADS){const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],L=Math.hypot(dx,dz);for(let d=0;d<L;d+=1){const x=r.a[0]+dx*d/L,z=r.a[1]+dz*d/L,rv=riverAt(x,z);if(rv.d<rv.w*.5){const ax=Math.abs(dx)>Math.abs(dz)?0:1,sg=Math.sign(ax===0?dx:dz);
   const out=dir=>{let k=0;for(;k<90;k+=.5){const px=x+(ax===0?dir*k:0),pz=z+(ax===1?dir*k:0),q=riverAt(px,pz);if(q.d>q.w+12&&ground(px,pz)>1.8)break}return k+1.5};const k0=out(-sg),k1=out(sg);
   const p0=[x+(ax===0?-sg*k0:0),z+(ax===1?-sg*k0:0)],p1=[x+(ax===0?sg*k1:0),z+(ax===1?sg*k1:0)];BR.push([p0[0],p0[1],p1[0],p1[1],ax]);break}}}
 // nature positions (forest shade feeds the terrain colours)
 // TREE_COUNT: how many trees the island grows (720 at first, 500 more added on request); tries is how many spots are tested
 const TREE_COUNT={max:1220,tries:20000},TR=[];for(let q=0;q<TREE_COUNT.tries&&TR.length<TREE_COUNT.max;q++){const x=srn(-560,560),z=srn(-560,560),h=ground(x,z);if(h<1.3)continue;const forest=fbm(x*.008+9,z*.008,3);const palm=h<4.6;if(!palm&&forest<-.05&&srnd()<.8)continue;
  if(inTown(x,z,.95)||nearPlot(x,z,3)||roadDist(x,z)<4.5||inField(x,z)||gnorm(x,z)[1]<.72||nearRiver(x,z,4))continue;const rv=nearRiver(x,z,40);if(TR.some(t=>Math.abs(t.x-x)<4&&Math.abs(t.z-z)<4))continue;
  const type=palm&&!rv?'palm':rv&&srnd()<.55?'birch':(h>30||forest>.18?(srnd()<.75?'pine':'oak'):(srnd()<.55?'oak':srnd()<.5?'birch':'pine'));TR.push({x,z,y:h,type,s:srn(.85,1.25),seed:Math.floor(srnd()*1e6)});
  const gi=Math.round((x+HALF)/CR),gj=Math.round((z+HALF)/CR);for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++){const ii=gi+a,jj=gj+b;if(ii>=0&&jj>=0&&ii<CN&&jj<CN)SHD[jj*CN+ii]+=(type==='palm'?.15:.45)/(1+a*a+b*b)}}
 buildColors();
 for(const h of HOUSES){placeHouse(h);if(h.kind==='house'&&inTown(h.x,h.z,1.1)&&srnd()<.5)propFence(h);if(h.kind==='barn'){const r=rotF(h.face,h.W/2+3.5,h.D/2-2);propTractor(h.x+r[0],h.z+r[1],h.face*Math.PI/2+.4);for(let i=0;i<4;i++){const q=rotF(h.face,-h.W/2-4-srn(0,6),srn(-6,6));propHay(h.x+q[0],h.z+q[1])}}}
 genPoles();
 for(const b of BR)propBridge(...b);
 for(const[x,z]of towers)propTower(x,z);
 if(lp)propLighthouse(lp[0],lp[1]);if(dock)propDock(dock.x,dock.z,dock.ax,dock.sg);
 // town dressing: streets, plaza, lamps, cars, stalls
 for(const t of TOWNS){const L=t.r*.82,y=t.h+.06,pz=t===TOWNS[0]?12:8;addItem(t.x,t.z,m=>{m.box(t.x-L,y-.3,t.z-3.6,t.x+L,y,t.z+3.6,[1,1,1],30,0);m.box(t.x-3.6,y-.3,t.z-L,t.x+3.6,y+.002,t.z+L,[1,1,1],30,0);
   for(const s of[-1,1]){m.box(t.x-L,y-.3,t.z+s*4.75-.9,t.x+L,y+.07,t.z+s*4.75+.9,[.66,.65,.62],29,0);m.box(t.x+s*4.75-.9,y-.3,t.z-L,t.x+s*4.75+.9,y+.072,t.z+L,[.66,.65,.62],29,0);m.box(t.x+s*(pz+L)/2-(L-pz)/2,y-.2,t.z-3.6,t.x+s*(pz+L)/2+(L-pz)/2,y+.004,t.z+3.6,[1,1,1],30,0);m.box(t.x-3.6,y-.2,t.z+s*(pz+L)/2-(L-pz)/2,t.x+3.6,y+.004,t.z+s*(pz+L)/2+(L-pz)/2,[1,1,1],30,0);
    for(let d=pz+2;d<L-2;d+=4.2){m.box(t.x+s*d-(s<0?1.9:0),y,t.z-.07,t.x+s*d+(s>0?1.9:0),y+.012,t.z+.07,[.93,.72,.2],0,0);m.box(t.x-.07,y,t.z+s*d-(s<0?1.9:0),t.x+.07,y+.012,t.z+s*d+(s>0?1.9:0),[.93,.72,.2],0,0)}
    for(let i=-3;i<=3;i++){m.box(t.x+s*(pz+.5)-(s<0?1.6:0),y,t.z+i*.95-.26,t.x+s*(pz+.5)+(s>0?1.6:0),y+.012,t.z+i*.95+.26,[.93,.93,.9],0,0);m.box(t.x+i*.95-.26,y,t.z+s*(pz+.5)-(s<0?1.6:0),t.x+i*.95+.26,y+.012,t.z+s*(pz+.5)+(s>0?1.6:0),[.93,.93,.9],0,0)}}m.box(t.x-pz,y-.29,t.z-pz,t.x+pz,y+.01,t.z+pz,[.74,.69,.6],10,0);
   for(const s of[-1,1]){m.box(t.x-L,y-.3,t.z+s*3.6-.3,t.x+L,y+.12,t.z+s*3.6+.3,[.72,.7,.66],4,0);m.box(t.x+s*3.6-.3,y-.3,t.z-L,t.x+s*3.6+.3,y+.12,t.z+L,[.72,.7,.66],4,0)}},t.h+2);
  for(let i=Math.floor(-L/14);i<=Math.floor(L/14);i++){if(Math.abs(i*14)<pz+3)continue;propLamp(t.x+i*14,t.z+4.6);propLamp(t.x-4.6,t.z+i*14)}
  if(t===TOWNS[0]){propMonument(t.x,t.z);for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;propBench(t.x+Math.cos(a)*8,t.z+Math.sin(a)*8,-a+Math.PI/2)}
   propStall(t.x+9.5,t.z+18,0,[.85,.2,.15]);propStall(t.x-9.5,t.z-18,Math.PI,[.15,.45,.75]);propStall(t.x+18,t.z-9.5,Math.PI/2,[.95,.7,.15])}
  else propWell(t.x,t.z);
  for(let i=-3;i<=3;i++){if(!i)continue;if(srnd()<.4)propHydrant(t.x+i*14+5,t.z-4.45);if(srnd()<.35)propBin(t.x+4.5,t.z+i*14+3)}
  for(let i=0;i<5;i++){const along=srn(-L+6,L-6);if(Math.abs(along)<pz+4)continue;const side=srnd()<.5?-1:1,col=spick([[.75,.1,.1],[.1,.25,.55],[.9,.9,.88],[.15,.15,.16],[.2,.45,.3],[.85,.6,.15]]);
   if(srnd()<.5)propCar(t.x+along,t.z+side*2.3,Math.PI/2,col);else propCar(t.x+side*2.3,t.z+along,0,col)}
  for(let i=0;i<3;i++){const a=srn(0,6.28),d=srn(pz+3,L);const x=t.x+Math.cos(a)*d,z=t.z+Math.sin(a)*d;if(!nearPlot(x,z,1)&&Math.abs(x-t.x)>5&&Math.abs(z-t.z)>5)propCrates(x,z)}
  for(let i=Math.floor((t.x-L+HALF)/CR);i<=Math.ceil((t.x+L+HALF)/CR);i++)for(let j=Math.floor((t.z-L+HALF)/CR);j<=Math.ceil((t.z+L+HALF)/CR);j++){const x=-HALF+i*CR,z=-HALF+j*CR;if(Math.abs(x-t.x)<5.5||Math.abs(z-t.z)<5.5||(Math.abs(x-t.x)<pz+1&&Math.abs(z-t.z)<pz+1))GRS[j*CN+i]=0}}
 // trees, bushes, rocks
 for(const t of TR){const fn=t.type==='oak'?treeOak:t.type==='pine'?treePine:t.type==='birch'?treeBirch:treePalm;const it=addItem(t.x,t.z,m=>fn(m,t.x,t.y,t.z,t.s,t.seed),t.y+18);t.item=it;t.hp=150;
  const r=t.type==='pine'?.36*t.s:t.type==='palm'?.25:t.type==='birch'?.2*t.s:.5*t.s;t.solid=sAdd({x0:t.x-r,x1:t.x+r,z0:t.z-r,z1:t.z+r,y0:t.y-.5,y1:t.y+(t.type==='pine'?9:t.type==='birch'?6:4),t:0,tree:t});trees.push(t)}
 for(let q=0;q<4600;q++){const x=srn(-540,540),z=srn(-540,540),h=ground(x,z);if(h<2.5||nearPlot(x,z,2)||inTown(x,z,.9)||roadDist(x,z)<3.5||inField(x,z)||nearRiver(x,z,3))continue;const seed=Math.floor(srnd()*1e6);
  if(q%23===0&&SHD[Math.round((z+HALF)/CR)*CN+Math.round((x+HALF)/CR)]>.3){const yaw=srn(0,6.3),L=srn(3,5.5),r=srn(.22,.34);addItem(x,z,m=>logFallen(m,x,h,z,yaw,L,r),h+2);continue}
  if(q%31===0&&SHD[Math.round((z+HALF)/CR)*CN+Math.round((x+HALF)/CR)]>.2){const r=srn(.25,.4);addItem(x,z,m=>stump(m,x,h,z,r),h+2);sAdd({x0:x-r,x1:x+r,z0:z-r,z1:z+r,y0:h-.3,y1:h+.55,t:0});continue}
  if(q%9===0){const s=srn(1.2,3.6)*(Math.hypot(x-PEAK.x,z-PEAK.z)<170?1.8:1),sy=s*srn(.6,1),yaw=srn(0,6.3);addItem(x,z,m=>rock(m,x,h-s*.25,z,s,sy,s*srn(.8,1.2),yaw,seed%97),h+s);sAdd({x0:x-s*.75,x1:x+s*.75,z0:z-s*.75,z1:z+s*.75,y0:h-1,y1:h+sy*.55,t:0})}
  else if(q%3===0&&SHD[Math.round((z+HALF)/CR)*CN+Math.round((x+HALF)/CR)]>.2)addItem(x,z,m=>bush(m,x,h,z,seed),h+3)}
 // the island's depth map for the water shader and the map image
 const DN=512,dd=new Uint8Array(DN*DN*4);for(let j=0;j<DN;j++)for(let i=0;i<DN;i++){const x=-HALF+(i+.5)/DN*HALF*2,z=-HALF+(j+.5)/DN*HALF*2,h=ground(x,z),o=(j*DN+i)*4;dd[o]=clamp((2-h)/12,0,1)*255;
  const rv=riverAt(x,z),lk=Math.hypot(x-LAKE.x,z-LAKE.z)-LAKE.r,cst=smooth(560,500,Math.hypot(x,z));let mk=Math.max(smooth(rv.w+25,rv.w+8,rv.d),smooth(25,8,lk)*.85)*cst;dd[o+1]=mk*255;
  const fl=lk<rv.d-rv.w?0:1;dd[o+2]=(rv.dx*fl*.5+.5)*255;dd[o+3]=(rv.dz*fl*.5+.5)*255}
 depthTex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,depthTex);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,DN,DN,0,gl.RGBA,gl.UNSIGNED_BYTE,dd);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 mapCanvas=document.createElement('canvas');mapCanvas.width=mapCanvas.height=CN;const mc=mapCanvas.getContext('2d'),img=mc.createImageData(CN,CN);
 for(let j=0;j<CN;j++)for(let i=0;i<CN;i++){const k=j*CN+i,h=HG[j*2*HN+i*2],o=k*4;let c;if(h<0){const d=clamp(-h/10,0,1);c=[lerp(.3,.08,d),lerp(.65,.28,d),lerp(.7,.45,d)]}else{const sh=clamp(.75+(NG[k*3]*-.6+NG[k*3+2]*-.4)*1.6,.45,1.25);c=[CG[k*3]*sh,CG[k*3+1]*sh,CG[k*3+2]*sh]}
  img.data[o]=c[0]*255;img.data[o+1]=c[1]*255;img.data[o+2]=c[2]*255;img.data[o+3]=255}mc.putImageData(img,0,0);
 mc.fillStyle='#e8e2d4';for(const t of TOWNS){const L=t.r*.82/CR;mc.fillRect((t.x+HALF)/CR-L,(t.z+HALF)/CR-1,L*2,2);mc.fillRect((t.x+HALF)/CR-1,(t.z+HALF)/CR-L,2,L*2)}
 mc.fillStyle='#5a4a40';for(const h of HOUSES)mc.fillRect((h.x-h.hw*.7+HALF)/CR,(h.z-h.hd*.7+HALF)/CR,h.hw*1.4/CR,h.hd*1.4/CR);
 if(typeof genVehSpots==='function')genVehSpots();
 WORLD_READY=true}
