'use strict';
/* The skeleton people move on, and how a converted character's skin follows it.
   The model files (Tools/skins/import.mjs) bind every vertex to ten stiff parts: chest and head in one piece, shin and foot in one piece, and
   a hard step from thigh to shin at the knee. When a file has loaded, rigBind() binds its vertices again to the 25 bones below: a head and a neck,
   feet and toes, a waist, and a bone in the middle of every knee, elbow, hip and shoulder that turns half as far as the joint does,
   so a bent joint keeps its volume instead of folding flat. A vertex still follows at most two bones, so the vertex format is unchanged.
   Every weight depends only on where the vertex is, so neighbouring pieces (both sides of a texture seam) move together and no gaps open.
   The numbers are bone slots; limbs have two, the first for the person's left (+x), the next for the right. */
const BONE={pelvis:0,chest:1,arm:2,fore:4,thigh:6,shin:8,head:10,neck:11,foot:12,toe:14,knee:16,elbow:18,hip:20,shoulder:22,waist:24},NBONE=25;
// how far the bend spreads round each joint, in metres
const JOINTS={hip:[-.05,.11],hipTop:.055,hipBack:.035,crotch:[.045,.12,.19],knee:.09,ankle:[-.045,.035],toe:[-.02,.03],ball:.7,waist:[.055,.29],neck:.055,elbow:.07,headR:.06,armpit:[.092,.128,-.06,.28]};
// a character's own measurements that the catalogue does not hold: where the neck is narrowest, and each foot's heel, ball and toe (metres ahead of the ankle)
function rigMeasure(def,f,n,label){const rig=def.rig,head=def.head,top=def.height||1.8,lo=rig.sy+.03,hi=top-.17,step=.02,S=Array.from({length:Math.max(1,Math.ceil((hi-lo)/step))},()=>[]),ft=[[9,-9,0,0],[9,-9,0,0]];
 for(let i=0;i<n;i++){const x=f[i*6],y=f[i*6+1],z=f[i*6+2],b=label(i);
  if(b<=1&&y>=lo&&y<hi&&Math.abs(x)<.2&&z>-.16)S[Math.min(S.length-1,Math.floor((y-lo)/step))].push([x,z]);
  if(b>=8&&y<rig.an){const F=ft[b&1];F[0]=Math.min(F[0],z);F[1]=Math.max(F[1],z)}}
 let best=null;S.forEach((s,i)=>{if(s.length<12)return;const q=(k,p)=>{const v=s.map(a=>a[k]).sort((a,b)=>a-b);return v[Math.floor((v.length-1)*p)]},w=q(0,.95)-q(0,.05);if(!best||w<best.w)best={w,y:lo+(i+.5)*step,x:q(0,.5),z:(q(1,.1)+q(1,.9))/2}});
 if(!best)best={y:head.top-.24,x:0,z:head.c[2]};
 // the ball of each foot: how far to the side it is (feet point outward a little)
 const bx=[0,0],bn=[0,0];for(let i=0;i<n;i++){const b=label(i),y=f[i*6+1];if(b<8||y>.07)continue;const F=ft[b&1],zb=F[0]+(F[1]-F[0])*JOINTS.ball;if(Math.abs(f[i*6+2]-zb)<.03){bx[b&1]+=f[i*6];bn[b&1]++}}
 return{neck:[best.x,best.y,best.z],headR:Math.max(.15,head.w/2+JOINTS.headR),
  foot:ft.map((F,s)=>F[1]>F[0]?{heel:F[0],ball:F[0]+(F[1]-F[0])*JOINTS.ball,toe:F[1],bx:bn[s]?bx[s]/bn[s]:(s?-1:1)*rig.hx}:{heel:-.09,ball:.09,toe:.17,bx:(s?-1:1)*rig.hx})}}
// how much of vertex i follows an arm in the file, and where it is along the arm (t), towards the ribs (q)
const armShare=(u,i)=>{const o=i*24,w=u[o+23]/255,a=u[o+21],b=u[o+22];return(a>=2&&a<=5?w:0)+(b>=2&&b<=5?1-w:0)};
/* The converter was told the shoulder's height and width but not its depth for some characters. The middle of the sleeve is where the arm's bones
   belong: measured round the elbow and used for both arms, so elbows bend in the middle and hands sit in the middle of the cuffs. */
function rigArms(rig,dir,f,u,n){const Z=[],Q=[],mid=a=>{a.sort((x,y)=>x-y);return(a[Math.floor((a.length-1)*.03)]+a[Math.floor((a.length-1)*.97)])/2};
 for(const s of[0,1]){const z=[],q=[];for(let i=0;i<n;i++){const x=f[i*6];if((x<0?1:0)!==s||armShare(u,i)<.98)continue;const ax=(s?-x:x)-rig.sx,ay=f[i*6+1]-rig.sy,t=ax*dir[0]+ay*dir[1],k=ax*dir[1]-ay*dir[0];if(t>rig.ua*.6&&t<rig.ua*1.3&&k<.09){z.push(f[i*6+2]);q.push(k)}}if(z.length>30){Z.push(mid(z));Q.push(mid(q))}}
 if(!Z.length)return;const z=Z.reduce((a,b)=>a+b)/Z.length,q=clampTo(Q.reduce((a,b)=>a+b)/Q.length,.045);rig.sz=z;rig.sx+=dir[1]*q;rig.sy-=dir[0]*q}
const clampTo=(v,m)=>Math.max(-m,Math.min(m,v));
/* Some exports have wrong hand weights, so their sleeves were cut off a little before the wrist. A sleeve that ends short is drawn out to the wrist,
   from the elbow down, so it always meets the hand. */
function rigSleeves(rig,dir,f,u,n){const end=[0,0],wrist=rig.ua+rig.fa,at=(i,s)=>((s?-f[i*6]:f[i*6])-rig.sx)*dir[0]+(f[i*6+1]-rig.sy)*dir[1],side=i=>{const b=u[i*24+23]>=128?u[i*24+21]:u[i*24+22];return b===4||b===5?b&1:-1};
 for(let i=0;i<n;i++){const s=side(i);if(s>=0)end[s]=Math.max(end[s],at(i,s))}
 const k=end.map(e=>e>rig.ua+.05&&e<wrist-.02?(wrist-.004-rig.ua)/(e-rig.ua):1);if(k[0]===1&&k[1]===1)return k;
 for(let i=0;i<n;i++){const s=side(i);if(s<0||k[s]===1)continue;const t=at(i,s)-rig.ua;if(t<=0)continue;const d=t*(k[s]-1);f[i*6]+=(s?-1:1)*d*dir[0];f[i*6+1]+=d*dir[1]}return k}
/* Some characters were modelled with their elbows a little bent, so in the file the forearm leaves the straight line the game's arm lies on: the
   sleeve ended up to 13 cm in front of the hand. The middle of the forearm is measured in slices, and each slice is moved back onto the line.
   Nothing changes size. Pieces far outside the sleeve (a holster beside a hanging hand) are not arm at all and go to the leg. */
const FORE={slice:.04,half:.095,min:6,edge:.105};
function rigFore(rig,dir,f,u,n){return[0,1].map(s=>{const B=[];for(let i=0;i<n;i++){const b=u[i*24+23]>=128?u[i*24+21]:u[i*24+22];if((b!==2+s&&b!==4+s))continue;const ax=(s?-f[i*6]:f[i*6])-rig.sx,ay=f[i*6+1]-rig.sy,t=ax*dir[0]+ay*dir[1]-rig.ua,q=ax*dir[1]-ay*dir[0],k=Math.round(t/FORE.slice);if(k<0||Math.abs(q)>FORE.half)continue;(B[k]=B[k]||[]).push([q,f[i*6+2]-rig.sz])}
  const mid=(v,j)=>{const a=v.map(p=>p[j]).sort((x,y)=>x-y),e=Math.floor(a.length*.06);return(a[e]+a[a.length-1-e])/2},C=[];B.forEach((v,k)=>{if(v&&v.length>=FORE.min)C.push([k*FORE.slice,mid(v,0),mid(v,1)])});return C})}
const foreAt=(C,t)=>{if(C.length<2||t<=-.05)return[0,0];let i=1;while(i<C.length-1&&t>C[i][0])i++;const a=C[i-1],b=C[i],k=Math.max(0,Math.min(1.5,(t-a[0])/(b[0]-a[0]))),x=Math.max(0,Math.min(1,(t+.05)/.09)),w=x*x*(3-2*x);return[(a[1]+(b[1]-a[1])*k)*w,(a[2]+(b[2]-a[2])*k)*w]};
function rigStraight(rig,dir,f,u,n,C){const i8=new Int8Array(u.buffer,u.byteOffset,n*24);for(let i=0;i<n;i++){const o=i*24,b0=u[o+21],b1=u[o+22],w=u[o+23]/255,big=w>=.5?b0:b1;if(big<2||big>5)continue;const s=big&1,ax=(s?-f[i*6]:f[i*6])-rig.sx,ay=f[i*6+1]-rig.sy,t=ax*dir[0]+ay*dir[1]-rig.ua;if(t<=-.05)continue;const q=ax*dir[1]-ay*dir[0],c=foreAt(C[s],t);
   if(t>.04&&Math.hypot(q-c[0],f[i*6+2]-rig.sz-c[1])>FORE.edge&&q>c[0]){u[o+21]=u[o+22]=6+s;u[o+23]=255;continue} // not sleeve
   const e=foreAt(C[s],t+.01),dq=(e[0]-c[0])/.01,dz=(e[1]-c[1])/.01,sx=s?-1:1,N=[i8[o+12]*sx,i8[o+13],i8[o+14]],nq=N[0]*dir[1]-N[1]*dir[0],k=nq*dq+N[2]*dz,M=[N[0]+dir[0]*k,N[1]+dir[1]*k,N[2]],l=Math.hypot(...M)/Math.max(1,Math.hypot(...N))||1;
   f[i*6]-=sx*dir[1]*c[0];f[i*6+1]+=dir[0]*c[0];f[i*6+2]-=c[1];i8[o+12]=Math.round(sx*M[0]/l);i8[o+13]=Math.round(M[1]/l);i8[o+14]=Math.round(M[2]/l)}}
// bind n vertices (f: their floats, u: the same memory as bytes; 24 bytes a vertex) to the skeleton above
function rigBind(rig,skel,dir,f,u,n){const J=JOINTS,sm=(a,b,x)=>{const t=x<=a?0:x>=b?1:(x-a)/(b-a);return t*t*(3-2*t)},kn=rig.hy-rig.th,[nx,ny,nz]=skel.neck,R2=skel.headR**2,q8=v=>Math.round(Math.min(1,Math.max(0,v))*255);
 for(let i=0;i<n;i++){const o=i*24,x=f[i*6],y=f[i*6+1],z=f[i*6+2],b0=u[o+21],b1=u[o+22],w=u[o+23]/255,d=w>=.5?b0:b1;let a=0,b=0,k=1;
  // two parts with the half-way bone h between them: k 0 is all p, 1 all c
  const link=(p,h,c,t)=>{if(t<.5){a=h;b=p;k=t*2}else{a=c;b=h;k=t*2-1}};
  const armOf=b0>=2&&b0<=5?b0:b1>=2&&b1<=5&&w<.98?b1:0;
  if(armOf){const s=armOf&1,ax=(s?-x:x)-rig.sx,ay=y-rig.sy,t=ax*dir[0]+ay*dir[1],q=ax*dir[1]-ay*dir[0]; // t along the arm, q from its axis towards the ribs
   // the side of a vest is close to a hanging arm but belongs to the chest: left on the arm, it is dragged up into a wing when the arm is raised
   let share=armShare(u,i);if(t>J.armpit[2]&&t<J.armpit[3]&&q>-.05)share*=1-sm(J.armpit[0],J.armpit[1],Math.hypot(Math.max(0,q),z-rig.sz))*sm(-.05,-.015,q);
   if(share<.995)link(BONE.chest,BONE.shoulder+s,BONE.arm+s,share);else link(BONE.arm+s,BONE.elbow+s,BONE.fore+s,sm(rig.ua-J.elbow,rig.ua+J.elbow,t))}
  else if(d>=6||y<rig.hy+J.hipTop){const s=d>=6?d&1:x<0?1:0,ax=s?-x:x,F=skel.foot[s];
   if(y>kn+J.knee){const down=(ax-rig.hx)*.643-(y-rig.hy)*.766-J.hipBack*sm(0,.1,-z);
    link(BONE.pelvis,BONE.hip+s,BONE.thigh+s,sm(J.hip[0],J.hip[1],down)*sm(-J.hipTop,.03,rig.hy-y)*Math.max(sm(0,J.crotch[0],ax),sm(J.crotch[1],J.crotch[2],rig.hy-y)))}
   else if(y>kn-J.knee)link(BONE.thigh+s,BONE.knee+s,BONE.shin+s,sm(-J.knee,J.knee,kn-y));
   else{const t=y>rig.an+.09?0:sm(J.ankle[0],J.ankle[1],(rig.an-y)*.8+z*.6);if(t<1){a=BONE.foot+s;b=BONE.shin+s;k=t}else{a=BONE.toe+s;b=BONE.foot+s;k=y<.13?sm(J.toe[0],J.toe[1],z-F.ball):0}}}
  else if(y>ny-J.neck&&(x-nx)*(x-nx)+(z-nz)*(z-nz)<R2)link(BONE.chest,BONE.neck,BONE.head,sm(ny-J.neck,ny+J.neck,y));
  else link(BONE.pelvis,BONE.waist,BONE.chest,sm(rig.hy+J.waist[0],rig.hy+J.waist[1],y));
  u[o+21]=a;u[o+22]=b;u[o+23]=q8(k)}}
// a freshly loaded character file: measure it on its lightest level, then bind every level; the measurements go into its rig
function rigModel(def,ab,dir){const view=([off,n])=>[new Float32Array(ab,off,n*6),new Uint8Array(ab,off,n*24),n],[f,u,n]=view(def.lods[def.lods.length-1]);rigArms(def.rig,dir,f,u,n);
 const skel=rigMeasure(def,f,n,i=>u[i*24+23]>=128?u[i*24+21]:u[i*24+22]);for(const l of def.lods){const[F,U,N]=view(l);rigSleeves(def.rig,dir,F,U,N);if(!def._fore)def._fore=rigFore(def.rig,dir,F,U,N);rigStraight(def.rig,dir,F,U,N,def._fore);rigBind(def.rig,skel,dir,F,U,N)}
 def.rig.skel=skel;return skel}
