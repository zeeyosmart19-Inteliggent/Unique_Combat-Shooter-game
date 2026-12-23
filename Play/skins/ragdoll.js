'use strict';
/* What happens to a body when someone is eliminated. The joints become points with weight, joined by rods that keep their length; gravity, the push of
   the last hit and the ground do the rest, so nobody falls the same way twice. Only for show: the rules forget a person the moment they are out.
   motionPose() (skins/motion.js) hands over to ragPose() while u.dead. */
const RAG={g:17,step:1/90,iter:9,drag:.992,limp:.35,push:3.4,lift:1.2,friction:.55,time:6,sink:1.2}; // limp: seconds until the muscles have let go; time: how long a body stays, the last `sink` seconds going into the ground
// points: hips 0-1, shoulders 2-3, head 4, elbows 5-6, wrists 7-8, knees 9-10, ankles 11-12 (left first)
const RAGPT={rad:[.1,.1,.1,.1,.11,.05,.05,.04,.04,.06,.06,.075,.075],hit:[.5,.5,1,1,1.2,.8,.8,.7,.7,.2,.2,0,0]};
function ragStart(u,A,rg,t){const BM=A.B.BM,P=[],n=rg.skel.neck,both=f=>{for(const i of[0,1])P.push(f(i,i?-1:1))};
 both((i,s)=>bonePt(BM,BONE.thigh+i,[s*rg.hx,rg.hy,0]));both((i,s)=>bonePt(BM,BONE.arm+i,[s*rg.sh0[0],rg.sh0[1],rg.sh0[2]]));P.push(bonePt(BM,BONE.head,[n[0],n[1]+.15,n[2]]));
 both((i,s)=>bonePt(BM,BONE.fore+i,[s*rg.el0[0],rg.el0[1],rg.el0[2]]));both(i=>[...A.B.hand[i].slice(12,15)]);both((i,s)=>bonePt(BM,BONE.shin+i,[s*rg.kn0[0],rg.kn0[1],0]));both((i,s)=>bonePt(BM,BONE.foot+i,[s*rg.hx,rg.an,0]));
 const by=u.lastBy,far=by&&by!==u?Math.hypot(u.x-by.x,u.z-by.z):0,d=far>.1?[(u.x-by.x)/far,(u.z-by.z)/far]:[-Math.sin(u.yaw),-Math.cos(u.yaw)],k=RAG.push*(.8+Math.random()*.5),h=RAG.step,side=(Math.random()-.5)*1.6,vx=clamp(A.wx||0,-12,12)*.8,vz=clamp(A.wz||0,-12,12)*.8,vy=clamp(A.vy||0,-16,7);
 const Q=P.map((p,i)=>{const w=RAGPT.hit[i];return[p[0]-(vx+(d[0]*k-d[1]*side)*w)*h,p[1]-(vy+RAG.lift*w)*h,p[2]-(vz+(d[1]*k+d[0]*side)*w)*h]});
 const T=Math.hypot(rg.sx-rg.hx,rg.sy-rg.hy,rg.sz),X=Math.hypot(rg.sx+rg.hx,rg.sy-rg.hy,rg.sz),H=Math.hypot(rg.sx,n[1]+.15-rg.sy,n[2]-rg.sz),leg=rg.th+rg.sh,arm=rg.ua+rg.fa;
 // rods keep a length; stops only push apart
 const rods=[[0,1,2*rg.hx],[2,3,2*rg.sx],[0,2,T],[1,3,T],[0,3,X],[1,2,X],[4,2,H],[4,3,H],[2,5,rg.ua],[3,6,rg.ua],[5,7,rg.fa],[6,8,rg.fa],[0,9,rg.th],[1,10,rg.th],[9,11,rg.sh],[10,12,rg.sh]],
  stops=[[2,7,arm*.34],[3,8,arm*.34],[0,11,leg*.4],[1,12,leg*.4],[9,10,.15],[11,12,.13],[4,0,T+.13],[4,1,T+.13],[9,2,T*.75],[10,3,T*.75],[5,0,.2],[6,1,.2],[7,4,.16],[8,4,.16]];
 A.rag={P,Q,rods,stops,t0:t,t,acc:0,still:0,g:P.map(()=>-1e3)}}
function ragStep(G,age){const{P,Q,rods,stops}=G,h=RAG.step,tone=clamp(1-age/RAG.limp,0,1);let mv=[0,0,0];P.forEach((p,i)=>{for(let c=0;c<3;c++)mv[c]+=(p[c]-Q[i][c])/P.length});
 P.forEach((p,i)=>{const q=Q[i];for(let c=0;c<3;c++){let v=p[c]-q[c];v=mv[c]+(v-mv[c])*(1-tone*.1);q[c]=p[c];p[c]+=v*RAG.drag-(c===1?RAG.g*h*h:0)}});
 const pull=(a,b,len,only)=>{const p=P[a],q=P[b],x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2],l=Math.hypot(x,y,z)||1e-4;if(only&&l>=len)return;const k=(l-len)/l*.5;p[0]+=x*k;p[1]+=y*k;p[2]+=z*k;q[0]-=x*k;q[1]-=y*k;q[2]-=z*k};
 for(let n=0;n<RAG.iter;n++){for(const[a,b,l]of rods)pull(a,b,l);for(const[a,b,l]of stops)pull(a,b,l,1);
  // knees only bend forward, elbows only back
  const up=V3.sub(V3.lerp(P[2],P[3],.5),V3.lerp(P[0],P[1],.5)),Z=V3.norm(V3.cross(V3.sub(P[0],P[1]),up));for(const[a,m,b,s]of[[0,9,11,1],[1,10,12,1],[2,5,7,-1],[3,6,8,-1]]){const d=(((P[m][0]-(P[a][0]+P[b][0])/2)*Z[0]+(P[m][1]-(P[a][1]+P[b][1])/2)*Z[1]+(P[m][2]-(P[a][2]+P[b][2])/2)*Z[2])*s-.012);if(d<0)for(let c=0;c<3;c++){P[m][c]-=Z[c]*s*d*.4;P[a][c]+=Z[c]*s*d*.2;P[b][c]+=Z[c]*s*d*.2}}
  for(let i=0;i<13;i++){const y=G.g[i]+RAGPT.rad[i];if(P[i][1]<y){P[i][1]=y;const q=Q[i];q[0]+=(P[i][0]-q[0])*RAG.friction/RAG.iter*3;q[2]+=(P[i][2]-q[2])*RAG.friction/RAG.iter*3;if(q[1]>P[i][1]||P[i][1]-q[1]>0)q[1]=P[i][1]}}}}
function ragPose(u,A,rg,t,B,MDL){if(!A.rag)ragStart(u,A,rg,t);const G=A.rag,P=G.P;if(t>G.t&&G.still<.5){G.acc=Math.min(.12,G.acc+t-G.t);G.g=P.map((p,i)=>{const y=heightAt(p[0],p[2],p[1]-.2);return y>p[1]+.35?G.g[i]:y});
  const before=P.map(p=>p.slice());while(G.acc>=RAG.step){G.acc-=RAG.step;ragStep(G,G.t-G.t0)}let m=0;P.forEach((p,i)=>{m=Math.max(m,V3.len(V3.sub(p,before[i])))});G.still=m<.0012&&t-G.t0>.8?G.still+(t-G.t):0}
 G.t=t;const down=-smooth(RAG.time-RAG.sink,RAG.time,t-G.t0)*.5,pt=i=>[P[i][0],P[i][1]+down,P[i][2]],BM=B.BM,hipM=V3.lerp(pt(0),pt(1),.5),shM=V3.lerp(pt(2),pt(3),.5),up=V3.norm(V3.sub(shM,hipM));
 const frame=(x,y)=>{const Y=V3.norm(y);let X=V3.sub(x,V3.mul(Y,V3.dot(x,Y)));X=V3.norm(X);return M4.basis([0,0,0],X,Y,V3.cross(X,Y))},F=frame(V3.sub(pt(0),pt(1)),up),C=frame(V3.sub(pt(2),pt(3)),up),dh=rg.hip-rg.hy,org=V3.add(hipM,V3.mul(up,dh)),r0=[0,rg.hip,0],so=[0,rg.sy,rg.sz];
 setBone(BM,BONE.pelvis,F,org,r0);setBone(BM,BONE.chest,C,shM,so);setBone(BM,BONE.waist,halfRot(F,C),V3.lerp(org,bonePt(BM,BONE.chest,r0),.5),r0);
 const fZ=[F[8],F[9],F[10]];for(let i=0;i<2;i++){const s=i?-1:1,hip=pt(i),kn=pt(9+i),an=pt(11+i),b=V3.sub(kn,V3.lerp(hip,an,.5)),pole=V3.add(b,V3.mul(fZ,.03));legBones(BM,i,F,hip,kn,an,pole,rg);
  const o=(BONE.shin+i)*16,N=M4.basis([0,0,0],[BM[o],BM[o+1],BM[o+2]],[BM[o+4],BM[o+5],BM[o+6]],[BM[o+8],BM[o+9],BM[o+10]]),Fm=M4.mul(N,M4.trs(0,0,0,s*.15,.55,0,1,1,1)),sk=rg.skel.foot[i],b0=[sk.bx,.03,sk.ball];setBone(BM,BONE.foot+i,Fm,an,[s*rg.hx,rg.an,0]);setBone(BM,BONE.toe+i,Fm,bonePt(BM,BONE.foot+i,b0),b0);B.foot[i]=at0(Fm,an);
  const sh=pt(2+i),el=pt(5+i),wr=pt(7+i);armBones(BM,i,C,sh,el,wr,[s*rg.sh0[0],rg.sh0[1],rg.sh0[2]],[s*rg.el0[0],rg.el0[1],rg.el0[2]]);const q=(BONE.fore+i)*16,A2=M4.basis([0,0,0],[BM[q],BM[q+1],BM[q+2]],[BM[q+4],BM[q+5],BM[q+6]],[BM[q+8],BM[q+9],BM[q+10]]);B.hand[i]=at0(M4.mul(A2,handAt(ID4,ARM0[i],[-s*.766,-.643,.1],[0,0,0],0,0)),wr);B.grip[i]=false}
 const n=rg.skel.neck,n0=[n[0],n[1]-.05,n[2]],h0=[n[0],n[1]+.02,n[2]],H=frame(V3.sub(pt(2),pt(3)),V3.sub(pt(4),bonePt(BM,BONE.chest,n0))),nk=halfRot(C,H);setBone(BM,BONE.neck,nk,bonePt(BM,BONE.chest,n0),n0);setBone(BM,BONE.head,H,bonePt(BM,BONE.neck,h0),h0);
 const Cm=at0(C,bonePt(BM,BONE.chest,r0));Object.assign(B,{C:Cm,U:Cm,R:M4.trs(u.x,u.y,u.z,u.yaw,0,0,1,1,1),Wm:null,magAt:null,shellAt:null,foodN:null,go:0,lean:0,head:MDL?null:M4.mul(at0(H,M4.pt(Cm,[0,.583,.005])),M4.trs(0,.115,.015,0,0,0,.94,.94,.94))})}
