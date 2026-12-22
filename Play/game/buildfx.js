'use strict';
/* Build and break effects for player-built pieces. Client only: the server never loads this file, so nothing here can change
   the match. It watches S.pieces every frame, which makes it work the same offline and online (online the pieces come from the
   server's snapshots):
   - a new piece puffs sawdust along its base and sheds a few shavings while it grows into place;
   - a piece that loses health throws splinters from its face;
   - a broken piece bursts into tumbling planks and chunks that bounce, slide and settle, with a dust cloud and splinters.
   The planks are real little meshes with simple physics (gravity, ground bounce, friction, spin), drawn in the solid pass. */
const BUILDFX={maxFrags:160,life:[2.4,3.6],gravity:15,bounce:.32,friction:.55,dust:1};
const BFX={seen:new Map(),frags:[],mesh:null};
const bfxR=(a,b)=>a+Math.random()*(b-a);
// plank and chunk meshes, white so each fragment can take the wood colour as a tint
function bfxMeshes(){if(BFX.mesh)return BFX.mesh;
 const plank=meshOf(m=>{m.add(pRBox(1,1,1,.06),M4.trs(0,0,0,0,0,0,1,1,1),[.95,.95,.95],2);
  // splintered ends
  for(const s of[-1,1])for(let i=0;i<3;i++)m.add(pCube(),M4.trs(s*(.5+.05*i),bfxR(-.25,.25),bfxR(-.3,.3),bfxR(-.3,.3),0,0,.12,.4-.1*i,.3),[.86,.83,.8],2)},512);
 const chunk=meshOf(m=>{m.add(pCube(),M4.trs(0,0,0,0,0,0,1,1,1),[.95,.95,.95],2);m.add(pCube(),M4.trs(.3,.2,0,.5,.3,0,.6,.5,.7),[.8,.78,.75],2)},256);
 return BFX.mesh={plank,chunk}}
function bfxFrag(p,v,size,kind,col,life){if(BFX.frags.length>=BUILDFX.maxFrags)BFX.frags.shift();
 BFX.frags.push({p:p.slice(),v:v.slice(),r:[bfxR(0,6.3),bfxR(0,6.3),bfxR(0,6.3)],w:[bfxR(-9,9),bfxR(-9,9),bfxR(-9,9)],s:size,kind,col,t:0,life:life||bfxR(...BUILDFX.life),rest:0})}
// wood colours a little apart from each other, like real boards
const BFX_WOOD=[[.66,.5,.32],[.58,.42,.26],[.72,.56,.36],[.42,.3,.2]];
function bfxPart(q){if(S.parts.length<1500){q.max=q.life;S.parts.push(q)}}  // same limits and fields as burst() in game.js
function bfxSaw(x,y,z,n,spread){for(let i=0;i<n;i++)bfxPart({p:[x+bfxR(-spread,spread),y+bfxR(0,.25),z+bfxR(-spread,spread)],v:[bfxR(-1.6,1.6),bfxR(.3,1.8),bfxR(-1.6,1.6)],life:bfxR(.6,1.3),size:bfxR(.35,.8),col:[.78,.68,.52,.3*BUILDFX.dust],add:0,g:-.25,drag:2.2,grow:.9})}
function bfxSplinters(x,y,z,n,sp,nx,nz){for(let i=0;i<n;i++)bfxPart({p:[x+bfxR(-sp,sp),y+bfxR(-sp,sp),z+bfxR(-sp,sp)],v:[(nx||0)*bfxR(1,4)+bfxR(-3,3),bfxR(1,6),(nz||0)*bfxR(1,4)+bfxR(-3,3)],life:bfxR(.5,1.1),size:bfxR(.05,.11),col:[.74,.58,.38,1],add:0,g:15,drag:.5})}
// the corners of a piece's outline, and points spread over its face
function bfxCentre(b){return[(b.x0+b.x1)/2,(b.y0+b.y1)/2,(b.z0+b.z1)/2]}
function bfxBuilt(b){const c=bfxCentre(b),w=b.x1-b.x0,d=b.z1-b.z0;
 // dust runs along the bottom edge of walls and ramps, around the rim of floors
 for(let i=0;i<10;i++){const a=i/9-.5;bfxSaw(c[0]+a*w*.95,b.y0+.05,c[2]+a*d*.95,1,.15)}
 bfxSplinters(c[0],b.y0+.4,c[2],6,.6);
 if(typeof AU!=='undefined'&&AU.noise)AU.noise(c,{f:1600,dur:.06,vol:.18})}
function bfxHit(b,lost){const c=bfxCentre(b),thinX=b.x1-b.x0<.5,thinZ=b.z1-b.z0<.5,e=CAM.eye;
 // throw splinters toward the side the camera sees, so hits on your own wall show
 const nx=thinX?Math.sign(e[0]-c[0])||1:0,nz=thinZ?Math.sign(e[2]-c[2])||1:0;
 bfxSplinters(c[0]+nx*.15,c[1]+bfxR(-.6,.6),c[2]+nz*.15,Math.min(14,4+Math.round(lost/12)),.5,nx,nz);
 if(lost>40)bfxSaw(c[0]+nx*.2,c[1],c[2]+nz*.2,3,.6)}
function bfxBreak(b){const c=bfxCentre(b),w=b.x1-b.x0,h=b.y1-b.y0,d=b.z1-b.z0,thinX=w<.5,thinZ=d<.5;bfxMeshes();
 // planks along the long side of the piece, chunks from the frame, scattered over its area
 const n=b.kind===2?12:b.kind===3?12:14;
 for(let i=0;i<n;i++){const u=bfxR(-.5,.5),v=bfxR(-.5,.5),p=[c[0]+u*w,c[1]+v*h*(b.kind===2?0:1),c[2]+(thinX?u:v)*d];
  const out=[thinX?bfxR(-3,3):(p[0]-c[0])*1.2,bfxR(2,6.5),thinZ?bfxR(-3,3):(p[2]-c[2])*1.2];
  const L=bfxR(.7,1.3);bfxFrag(p,[out[0]+bfxR(-1.5,1.5),out[1],out[2]+bfxR(-1.5,1.5)],[L,bfxR(.08,.12),bfxR(.22,.32)],'plank',BFX_WOOD[i%4])}
 for(let i=0;i<10;i++){const p=[c[0]+bfxR(-.5,.5)*w,c[1]+bfxR(-.5,.5)*h,c[2]+bfxR(-.5,.5)*d];const s=bfxR(.07,.16);bfxFrag(p,[bfxR(-4,4),bfxR(2,7),bfxR(-4,4)],[s*bfxR(.8,2.2),s*bfxR(.5,1),s*bfxR(.6,1.4)],'chunk',BFX_WOOD[3-(i%2)],bfxR(1.6,2.6))}
 // dust cloud the size of the piece and a spray of splinters
 for(let i=0;i<22;i++)bfxPart({p:[c[0]+bfxR(-.5,.5)*w,c[1]+bfxR(-.5,.5)*h,c[2]+bfxR(-.5,.5)*d],v:[bfxR(-1.5,1.5),bfxR(.2,1.6),bfxR(-1.5,1.5)],life:bfxR(1,2.2),size:bfxR(.7,1.5),col:[.72,.64,.5,.32*BUILDFX.dust],add:0,g:-.15,drag:1.6,grow:.8});
 bfxSplinters(c[0],c[1],c[2],26,.8)}
// how big a hit has to be before it shows, so slow regen or rounding never sprays splinters
const BFX_HIT_MIN=3;
function buildFxTick(dt){if(!S||!S.pieces)return;if(BFX.S!==S){BFX.S=S;BFX.seen.clear();BFX.frags.length=0;BFX.ready=false}const now=new Set();
 for(const b of S.pieces){now.add(b);const was=BFX.seen.get(b);
  if(was===undefined){// a piece just made shows dust; pieces present when the effect first runs (or after a resync) stay quiet
   if(BFX.ready&&S.t-(b.born||S.t)<1)bfxBuilt(b)}
  else if(b.hp<was-BFX_HIT_MIN)bfxHit(b,was-b.hp);
  BFX.seen.set(b,b.hp)}
 // a piece that leaves the list broke, unless it was a build the server turned down. Many at once means a resync or a new
 // match, not a fight, so those stay quiet
 const gone=[];for(const[b]of BFX.seen)if(!now.has(b))gone.push(b);for(const b of gone)BFX.seen.delete(b);
 if(gone.length<=10)for(const b of gone)if(!b.dropped)bfxBreak(b);
 BFX.ready=true;
 // fragment physics
 const G=BUILDFX.gravity;for(let i=BFX.frags.length-1;i>=0;i--){const f=BFX.frags[i];f.t+=dt;if(f.t>f.life){BFX.frags.splice(i,1);continue}
  if(!f.rest){f.v[1]-=G*dt;for(let k=0;k<3;k++){f.p[k]+=f.v[k]*dt;f.r[k]+=f.w[k]*dt}
   const g=ground(f.p[0],f.p[2]),r=f.s[1]*.5;
   if(f.p[1]<g+r){f.p[1]=g+r;if(g<-.05&&f.v[1]<-2&&typeof SPLASH!=='undefined')SPLASH.bullet(f.p[0],f.p[2]);
    if(Math.abs(f.v[1])<1.2){f.rest=1;f.r[0]=Math.round(f.r[0]/Math.PI)*Math.PI;f.r[2]=Math.round(f.r[2]/Math.PI)*Math.PI}
    f.v[1]*=-BUILDFX.bounce;f.v[0]*=BUILDFX.friction;f.v[2]*=BUILDFX.friction;for(let k=0;k<3;k++)f.w[k]*=.5}}}}
// draw the fragments: called from the solid pass and the shadow pass
function drawBuildFx(P,shadow){if(!BFX.frags.length)return;const M=bfxMeshes();
 for(const f of BFX.frags){const fade=clamp((f.life-f.t)/.45,0,1),s=fade<1?.25+.75*fade:1;
  const T=M4.trs(f.p[0],f.p[1]-(1-s)*.1,f.p[2],f.r[1],f.r[0],f.r[2],f.s[0]*s,f.s[1]*s,f.s[2]*s);drawMesh(P,f.kind==='plank'?M.plank:M.chunk,T,shadow?undefined:f.col)}}
