'use strict';
/* Motion-captured movement (skins/anim/clips.*, made by Tools/anim/convert.mjs) laid over the pose from skins/motion.js.
   Only turns of the joints are stored, so every character moves the same way with its own, unchanged bone lengths.
   Until the files have loaded, or if they cannot, the poses from motion.js are simply used as they are. Browser only, for show. */
const CLIPS={meta:null,data:null,failed:false};
const CLIPMOVE={from:3.6,full:4.8,        // running takes over between these speeds (m/s)
 reach:1.95,bounce:.42,                   // the longest a stride may be stretched; share of the recorded rise and fall of the hips that is kept
 runT:.336,strafeT:.03,strafeMax:4.4,     // where in the clips the left foot comes down (share); fastest side-step
 reloadIn:.14,reloadOut:.16,die:.18};     // seconds to go from one kind of motion to the other
function clipsLoad(){const base=(typeof document!=='undefined'&&/\/skins\//.test(location.pathname)?'':'skins/')+'anim/';Promise.all([fetch(base+'clips.json').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}),fetch(base+'clips.bin').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.arrayBuffer()})])
 .then(([m,b])=>{CLIPS.data=new Int16Array(b);CLIPS.meta=m}).catch(e=>{CLIPS.failed=true;console.warn('motion clips did not load:',e.message)})}
if(typeof fetch==='function'&&typeof document!=='undefined')clipsLoad();
const qmul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
function qmix(a,b,k){const s=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]<0?-k:k,q=[a[0]*(1-k)+b[0]*s,a[1]*(1-k)+b[1]*s,a[2]*(1-k)+b[2]*s,a[3]*(1-k)+b[3]*s],l=Math.hypot(...q)||1;return q.map(v=>v/l)}
function qmat([x,y,z,w],p=[0,0,0]){return new Float32Array([1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),0,2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),0,2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y),0,p[0],p[1],p[2],1])}
// a clip at time s: q, the 17 turns; h, the middle of the hips; n, the neck from there (metres of the recorded person). mir: left and right swapped.
const MIRJ=[0,1,2,4,3,6,5,8,7,10,9,12,11,14,13,16,15];
function clipAt(id,s,loop,mir){const M=CLIPS.meta,c=M.clips[id],D=CLIPS.data,T=c.secs;s=loop?((s%T)+T)%T:clamp(s,0,T);const f=s*M.fps,i=Math.min(c.n-2,Math.floor(f)),k=f-i,a=c.at+i*M.stride,b=a+M.stride,q=[],o=M.joints*4,v=j=>(D[a+o+j]+(D[b+o+j]-D[a+o+j])*k)/1000;
 for(let j=0;j<M.joints;j++){const e=(mir?MIRJ[j]:j)*4,x=qmix([D[a+e],D[a+e+1],D[a+e+2],D[a+e+3]],[D[b+e],D[b+e+1],D[b+e+2],D[b+e+3]],k);q.push(mir?[x[0],-x[1],-x[2],x[3]]:x)}
 const h=[v(0),v(1),v(2)],n=[v(3),v(4),v(5)];if(mir){h[0]*=-1;n[0]*=-1}return{q,h,n}}
const QARM=[1,-1].map(s=>quatOf(turn(ARM0[s>0?0:1],[s,0,0]))); // the clips' rest pose has the arms straight out, ours has them lowered
const QHAND=[1,-1].map(s=>quatOf(handAt(ID4,[s,0,0],[0,-1,0],[0,0,0],0,0)));
const slotQ=(BM,slot)=>quatOf(BM.subarray(slot*16,slot*16+16));
/* Lay clip pose p over the bones in B. R: the ground frame it stands in. w: how much {low: hips and legs, up: chest, arms and head, head}.
   o.stretch: length of the stride; o.hipY: height of the hips to use; o.feet: keep the feet on uneven ground (share) */
function clipLay(u,B,rg,R,p,w,o={}){const BM=B.BM,K=CLIPS.meta.ref,qR=quatOf(R),lk=rg.leg/(K.hip-K.ankle),W=(j)=>qmul(qR,p.q[j]),low=w.low||0,up=w.up||0,hr=[0,rg.hy,0],h0=bonePt(BM,BONE.pelvis,hr);let hip=h0;
 if(low>0){const F=qmix(slotQ(BM,BONE.pelvis),W(0),low),FM=qmat(F),hc=M4.pt(R,[p.h[0]*lk,o.hipY??rg.an+(p.h[1]-K.ankle)*lk,p.h[2]*lk]);hip=V3.lerp(h0,hc,low);setBone(BM,BONE.pelvis,FM,hip,hr);
  // everything above rides on the hips
  const d=V3.sub(hip,h0);for(const s of[BONE.chest,BONE.head,BONE.neck,BONE.arm,BONE.arm+1,BONE.fore,BONE.fore+1,BONE.elbow,BONE.elbow+1,BONE.shoulder,BONE.shoulder+1,BONE.waist])for(let c=0;c<3;c++)BM[s*16+12+c]+=d[c];
  for(const M of new Set([B.C,B.U,B.Wm,B.head,...B.hand]))if(M)for(let c=0;c<3;c++)M[12+c]+=d[c];for(const q of['magAt','shellAt'])if(B[q])B[q]=V3.add(B[q],d);
  for(let i=0;i<2;i++){const s=i?-1:1,hj=M4.pt(FM,[s*rg.hx,0,0]),hp=V3.add(hj,hip),qT=qmix(slotQ(BM,BONE.thigh+i),W(9+i),low),qS=qmix(slotQ(BM,BONE.shin+i),W(11+i),low),T=qmat(qT),N=qmat(qS),dk=[s*(rg.kn0[0]-rg.hx),-rg.th,0],da=[s*(rg.hx-rg.kn0[0]),-rg.sh,0];
   let kn=V3.add(hp,M4.vec(T,dk)),an=V3.add(kn,M4.vec(N,da)),qF=qmix(slotQ(BM,BONE.foot+i),W(13+i),low);
   if(o.stretch&&o.stretch!==1){const D=M4.vec(R,o.dir),r=V3.sub(an,hip),a=V3.dot(r,D)*(o.stretch-1)*low;an=V3.add(an,V3.mul(D,a))}
   if(o.feet){const dy=footAt(an[0],an[2],u.y)-u.y;an=V3.add(an,[0,dy*o.feet*low,0]);const fl=footAt(an[0],an[2],u.y)+rg.an*.86;if(an[1]<fl)an[1]=lerp(an[1],fl,low)}
   const pole=V3.sub(kn,V3.lerp(hp,an,.5)),fz=M4.vec(FM,[0,0,1]),pl=V3.len(pole)>.02?V3.add(pole,V3.mul(fz,.02)):fz,D=V3.sub(an,hp),l=V3.len(D);if(l>rg.reach)an=V3.add(hp,V3.mul(D,rg.reach/l));
   const J=ik(hp,an,rg.th,rg.sh,pl);kn=J[0];an=J[1];legBones(BM,i,FM,hp,kn,an,pl,rg);const FF=qmat(qF),sk=rg.skel.foot[i],b0=[sk.bx,.03,sk.ball];setBone(BM,BONE.foot+i,FF,an,[s*rg.hx,rg.an,0]);
   setBone(BM,BONE.toe+i,qmat(qmix(slotQ(BM,BONE.toe+i),W(15+i),low)),bonePt(BM,BONE.foot+i,b0),b0);B.foot[i]=at0(FF,an);const f=u.anim.F&&u.anim.F[i];if(f){f.ax=an[0];f.ay=an[1];f.az=an[2]}}}
 if(up>0){const n0=[rg.skel.neck[0],rg.skel.neck[1]-.05,rg.skel.neck[2]],nk=(n0[1]-rg.hy)/K.neck,c0=slotQ(BM,BONE.chest),nc=bonePt(BM,BONE.chest,n0),np=V3.lerp(nc,V3.add(hip,M4.vec(R,V3.mul(p.n,nk))),up),CM=qmat(qmix(c0,W(1),up));setBone(BM,BONE.chest,CM,np,n0);B.C=qmat(quatOf(CM),bonePt(BM,BONE.chest,[0,rg.hip,0]));B.U=B.C;
  const cr=clipRight(p,o);for(let i=0;i<2;i++){const s=i?-1:1,sh0=[s*rg.sh0[0],rg.sh0[1],rg.sh0[2]],el0=[s*rg.el0[0],rg.el0[1],rg.el0[2]],qa=qmix(slotQ(BM,BONE.arm+i),qmul(W(3+i),QARM[i]),up),qf=qmix(slotQ(BM,BONE.fore+i),qmul(W(5+i),QARM[i]),up),sh=bonePt(BM,BONE.chest,sh0),A1=qmat(qa),A2=qmat(qf),el=V3.add(sh,M4.vec(A1,V3.mul(ARM0[i],rg.ua))),wr=V3.add(el,M4.vec(A2,V3.mul(ARM0[i],rg.fa)));
   setBone(BM,BONE.arm+i,A1,sh,sh0);setBone(BM,BONE.fore+i,A2,el,el0);setBone(BM,BONE.shoulder+i,halfRot(CM,A1),sh,sh0);setBone(BM,BONE.elbow+i,halfRot(A1,A2),el,el0);B.hand[i]=qmat(qmix(quatOf(B.hand[i]),qmul(W(7+i),QHAND[i]),up),wr)}
  const hq=w.head??up;if(hq>0||up>0){const h1=[rg.skel.neck[0],rg.skel.neck[1]+.02,rg.skel.neck[2]],HM=qmat(qmix(slotQ(BM,BONE.head),W(2),hq));setBone(BM,BONE.neck,halfRot(CM,HM),bonePt(BM,BONE.chest,n0),n0);setBone(BM,BONE.head,HM,bonePt(BM,BONE.neck,h1),h1);if(B.head)B.head=M4.mul(at0(HM,bonePt(BM,BONE.chest,[0,rg.hip+.583,.005])),M4.trs(0,.115,.015,0,0,0,.94,.94,.94))}
  // whatever the right hand holds goes with it
  if(B.Wm){const rel=cr||GRIPINV(),Wc=M4.mul(B.hand[1],rel),q=qmix(quatOf(B.Wm),quatOf(Wc),up),g=M4.vec(qmat(q),[0,-.05,-.012]),hd=B.hand[1],Y=M4.vec(hd,[0,.072,-.026]);B.Wm=qmat(q,[hd[12]-Y[0]-g[0],hd[13]-Y[1]-g[1],hd[14]-Y[2]-g[2]])}}
 const fo=bonePt(BM,BONE.pelvis,[0,rg.hip,0]),co=bonePt(BM,BONE.chest,[0,rg.hip,0]);setBone(BM,BONE.waist,halfRot(BM.subarray(0,16),BM.subarray(16,32)),V3.lerp(fo,co,.5),[0,rg.hip,0])}
// the gun seen from the hand: held as in motion.js, or (reloading) as the recorded person held theirs, barrel towards the other hand
let GRIPQ=null,RELQ=null;const qinv=q=>[-q[0],-q[1],-q[2],q[3]];
const GRIPINV=()=>GRIPQ||(GRIPQ=qmat(qinv(quatOf(handAt(ID4,[.12,-.3,1],[1,0,.12],[0,0,0],0,0)))));
function clipRight(p,o){if(!o.rifle)return null;if(RELQ)return RELQ;const q=qmul(clipAt('reload',0).q[8],QHAND[1]),Z=V3.norm([.03,-.02,1]),X=V3.norm(V3.cross([0,1,0],Z)),g=quatOf(M4.basis([0,0,0],X,V3.cross(Z,X),Z));return RELQ=qmat(qmul(qinv(q),g))}
const clipEmote=u=>{const e=u.emo&&typeof EMOTES!=='undefined'&&EMOTES[emoteAt(u.emo.id)];return e&&e.clip?e:null};
// called by motionPose() once its own pose is ready
function clipPose(u,A,rg,t,B){if(!CLIPS.meta||u.veh||u.down)return;const st=u.state,onG=st==='ground'&&!u.air,dt=A.dt||0,yaw=u.yaw+(A.fd||0),G=(id,v,r)=>A[id]=(A[id]||0)+clamp(v-(A[id]||0),-dt*r,dt*r),y=B.R[13];
 // dances and the flip: the whole body
 const e=clipEmote(u);if(e&&A.ce!==u.emo){A.ce=u.emo;A.ceT=t;A.ceC=e.clip;A.ceL=!e.dur}const cw=smooth(0,1,G('cew',e?1:0,4.5));
 // running and side-stepping: legs from the clips at the pace the feet are going, arms too when they are free
 const sp=A.sp||0,go=onG&&A.mode==='go'&&!u.swim&&A.sl<.3&&A.cr<.4,side=Math.abs(A.mv[0]),str=go&&sp>.9&&sp<CLIPMOVE.strafeMax&&side>.8?1:onG&&sp<CLIPMOVE.strafeMax&&A.mode==='go'&&side>.8&&!u.swim&&A.sl<.3?.75:0;
 const sw=smooth(0,1,G('csw',str,5)),rw=smooth(0,1,G('crw',go&&!str?smooth(CLIPMOVE.from,CLIPMOVE.full,sp):0,6)),C=CLIPS.meta.clips,lk=rg.leg/(CLIPS.meta.ref.hip-CLIPS.meta.ref.ankle);
 if(rw>.001){const hy=A.hy||0,back=A.back,s=(back?-1:1)*(A.cy)*C.run.secs+CLIPMOVE.runT*C.run.secs,p=clipAt('run',s,true),base=C.run.travel[1]*lk,stretch=clamp(sp/((A.G?A.G.rate:1.9)*base),.6,CLIPMOVE.reach),mean=.955,R=M4.trs(u.x,y,u.z,yaw+hy,(A.lp||0)*.25,(A.lr||0)*.6,1,1,1);p.h[0]*=.6;p.h[2]=0;
  const free=B.g?A.run:1,up=free*(1-(A.swc||0))*(A.swing>0?0:1)*(u.rl>0?0:1)*(u.chan?0:1)*(back?0:1)*(side>.7?0:1);
  const hipY=rg.an+((mean-CLIPS.meta.ref.ankle)+(p.h[1]-mean)*CLIPMOVE.bounce)*lk+(A.pd||0)-Math.max(0,stretch-1)*.03+clamp(A.hs||0,-.3,.04);
  clipLay(u,B,rg,R,p,{low:rw*(1-cw),up:rw*up*(1-cw),head:0},{stretch,dir:[0,0,1],hipY,feet:1});if(up*rw>.5)B.grip[0]=B.grip[1]=true;
  A.fan=0}
 if(sw>.001){const right=A.mv[0]<0,s=(A.cy+(right?.5:0)+CLIPMOVE.strafeT)*C.strafe.secs,p=clipAt('strafe',s,true,right),base=Math.abs(C.strafe.travel[0])*lk,stretch=clamp(sp/((A.G?A.G.rate:1.6)*base),.6,1.7),R=M4.trs(u.x,y,u.z,yaw,0,(A.lr||0)*.4,1,1,1);p.h[0]=p.h[2]=0;
  clipLay(u,B,rg,R,p,{low:sw*(1-cw),up:0},{stretch,dir:[1,0,0],hipY:rg.an+(.92-CLIPS.meta.ref.ankle)*lk+(A.pd||0)-A.cr*.27*rg.legK,feet:1})}
 // reloading, stretched or squeezed to the gun's own reload time
 const rl=B.g&&B.Wm&&u.rl>0&&A.rlM>0&&!u.chan&&!u.emo&&st==='ground';if(rl){const r=clamp(1-u.rl/A.rlM,0,1),w=smooth(0,CLIPMOVE.reloadIn/A.rlM,r)*(1-smooth(1-CLIPMOVE.reloadOut/A.rlM,1,r)),p=clipAt('reload',r*C.reload.secs),R=M4.trs(u.x,y,u.z,yaw,-clamp(u.pitch,-.8,.8)*.35,0,1,1,1);
  clipLay(u,B,rg,R,p,{up:w,head:w*.6},{rifle:true});B.shellAt=null;B.magAt=null;const h=B.hand[0],q=[h[12],h[13]-.02,h[14]],in_=r>.2&&r<.5;B.grip[0]=true;if(in_&&w>.9){if(B.g.pel&&!B.g.hand)B.shellAt=q;else if(!B.g.rocket)B.magAt=q}}
 if(cw>.001&&A.ceC){const c=C[A.ceC],p=clipAt(A.ceC,t-A.ceT,A.ceL),R=M4.trs(u.x,y,u.z,yaw,0,0,1,1,1);if(A.ceC==='flip')p.h[2]=0;clipLay(u,B,rg,R,p,{low:cw,up:cw},{feet:A.ceC==='flip'?.3:1});if(cw>.5)B.grip[0]=B.grip[1]=false}else if(!e)A.ce=null;}
/* Eliminated: the recorded fall, played where they stood, left or right side at random. In the air, in a car or next to a wall the
   ragdoll (skins/ragdoll.js) is used instead, because the clip needs open ground in front. */
function clipDie(u,A,rg,t,B){if(!CLIPS.meta)return false;if(!A.dead){A.dead={t,clip:false};const f=[Math.sin(u.yaw),0,Math.cos(u.yaw)],o=[u.x,u.y+.6,u.z],g=ground(u.x,u.z);
  if(!u.air&&u.state==='ground'&&!u.swim&&g>-.3&&A.dn<.5&&castSolids(o,f,2.3).t>=2.29&&castSolids([u.x,u.y+1.3,u.z],f,1.6).t>=1.59&&Math.abs(heightAt(u.x+f[0]*1.8,u.z+f[2]*1.8,u.y)-u.y)<1){const h=heightAt(u.x+f[0]*1.6,u.z+f[2]*1.6,u.y)-u.y;Object.assign(A.dead,{clip:true,BM:B.BM.slice(),hand:B.hand.map(m=>m.slice()),mir:Math.random()<.5,yaw:u.yaw,x:u.x,z:u.z,y:u.y,tilt:-Math.atan2(h,1.6)})}}
 const D=A.dead;if(!D.clip)return false;const s=t-D.t;B.BM.set(D.BM);D.hand.forEach((m,i)=>B.hand[i]=m.slice());B.Wm=B.magAt=B.shellAt=B.foodN=null;B.go=B.lean=0;B.grip[0]=B.grip[1]=false;
 const R=M4.trs(D.x,D.y+.02-smooth(RAG.time-RAG.sink,RAG.time,s)*.5,D.z,D.yaw,D.tilt*smooth(.7,1.9,s),0,1,1,1);B.R=R;clipLay(u,B,rg,R,clipAt('die',s,false,D.mir),{low:smooth(0,CLIPMOVE.die,s),up:smooth(0,CLIPMOVE.die,s)});return true}
