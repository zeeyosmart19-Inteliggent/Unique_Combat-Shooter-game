'use strict';
/* UNIQUE COMBAT · people. One continuous body per person, modelled as "digital clay" (signed distance shapes blended together, then turned
   into a surface) and bent by ten bones on the graphics card. Clothes, hands, faces, hair, vests and backpacks are made the same way.
   Everything is original and generated here; the body mesh is shared, each outfit only supplies its own colours and fabrics (uPal). */

// ---------- clay maths
const sminK=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25};
const smaxK=(a,b,k)=>-sminK(-a,-b,k);
const ell=(x,y,z,a,b,c)=>{const k0=Math.sqrt(x*x/(a*a)+y*y/(b*b)+z*z/(c*c)),k1=Math.sqrt(x*x/(a*a*a*a)+y*y/(b*b*b*b)+z*z/(c*c*c*c));return k1<1e-6?-Math.min(a,b,c):k0*(k0-1)/k1};
function cone2(x,y,z,A,B,ra,rb){const bx=B[0]-A[0],by=B[1]-A[1],bz=B[2]-A[2],px=x-A[0],py=y-A[1],pz=z-A[2],t=clamp((px*bx+py*by+pz*bz)/(bx*bx+by*by+bz*bz),0,1),dx=px-bx*t,dy=py-by*t,dz=pz-bz*t;return Math.sqrt(dx*dx+dy*dy+dz*dz)-(ra+(rb-ra)*t)}
const rbox=(x,y,z,a,b,c,r)=>{const qx=Math.abs(x)-a+r,qy=Math.abs(y)-b+r,qz=Math.abs(z)-c+r,mx=Math.max(qx,0),my=Math.max(qy,0),mz=Math.max(qz,0);return Math.sqrt(mx*mx+my*my+mz*mz)+Math.min(Math.max(qx,qy,qz),0)-r};
const hash3=(i,j,k)=>{let n=Math.imul(i,374761393)+Math.imul(j,668265263)+Math.imul(k,2147483647^0x5bd1e995);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967296};
function noi(x,y,z){const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);x-=i;y-=j;z-=k;const u=x*x*(3-2*x),v=y*y*(3-2*y),w=z*z*(3-2*z),L=(a,b,t)=>a+(b-a)*t;
 return L(L(L(hash3(i,j,k),hash3(i+1,j,k),u),L(hash3(i,j+1,k),hash3(i+1,j+1,k),u),v),L(L(hash3(i,j,k+1),hash3(i+1,j,k+1),u),L(hash3(i,j+1,k+1),hash3(i+1,j+1,k+1),u),v),w)}
const gau=(v,c,r)=>Math.exp(-(((v-c)/r)**2)),ridge=f=>{const s=.5+.5*Math.sin(f);return s*s};
let REG=0; // set by the shape functions: which part (fabric, skin, strap ...) the nearest surface belongs to
/* turn a shape function into quads. b=[x0,y0,z0,x1,y1,z1], h=cell size, eps=distance used for normals (finer than the cells keeps small folds) */
function clay(f,b,h,eps=.0028,aoR=.03){const nx=Math.ceil((b[3]-b[0])/h)+1,ny=Math.ceil((b[4]-b[1])/h)+1,nz=Math.ceil((b[5]-b[2])/h)+1,V=new Float32Array(nx*ny*nz),id=(i,j,k)=>i+nx*(j+ny*k),B=6,live=[];
 for(let k=0;k<nz;k+=B)for(let j=0;j<ny;j+=B)for(let i=0;i<nx;i+=B){const i1=Math.min(i+B,nx),j1=Math.min(j+B,ny),k1=Math.min(k+B,nz),d=f(b[0]+(i+B/2)*h,b[1]+(j+B/2)*h,b[2]+(k+B/2)*h),far=Math.abs(d)>h*B*1.15+.012;
  for(let c=k;c<k1;c++)for(let q=j;q<j1;q++)for(let a=i;a<i1;a++)V[id(a,q,c)]=far?d:f(b[0]+a*h,b[1]+q*h,b[2]+c*h)}
 const C=new Int32Array(nx*ny*nz).fill(-1),P=[],off=[[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]],E=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]],v=new Float32Array(8);
 for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){let neg=0;for(let q=0;q<8;q++){v[q]=V[id(i+off[q][0],j+off[q][1],k+off[q][2])];if(v[q]<0)neg++}if(!neg||neg===8)continue;
  let x=0,y=0,z=0,n=0;for(const[a,c]of E){if((v[a]<0)===(v[c]<0))continue;const t=v[a]/(v[a]-v[c]);x+=off[a][0]+(off[c][0]-off[a][0])*t;y+=off[a][1]+(off[c][1]-off[a][1])*t;z+=off[a][2]+(off[c][2]-off[a][2])*t;n++}
  C[id(i,j,k)]=P.length;P.push([b[0]+(i+x/n)*h,b[1]+(j+y/n)*h,b[2]+(k+z/n)*h])}
 const N=[],A=[],R=[];for(const p of P){let[x,y,z]=p;const g=()=>{const dx=f(x+eps,y,z)-f(x-eps,y,z),dy=f(x,y+eps,z)-f(x,y-eps,z),dz=f(x,y,z+eps)-f(x,y,z-eps),l=Math.hypot(dx,dy,dz)||1;return[dx/l,dy/l,dz/l]};let n=g();const d=clamp(f(x,y,z),-h*.4,h*.4);p[0]=x-=n[0]*d;p[1]=y-=n[1]*d;p[2]=z-=n[2]*d;n=g();f(x,y,z);R.push(REG);N.push(n);
  const a1=f(x+n[0]*aoR*.3,y+n[1]*aoR*.3,z+n[2]*aoR*.3)/(aoR*.3),a2=f(x+n[0]*aoR,y+n[1]*aoR,z+n[2]*aoR)/aoR;A.push(clamp(.46+.27*clamp(a1,0,1)+.3*clamp(a2,0,1),.35,1))}
 const Q=[];const quad=(a,c,d,e,fl)=>{if(a<0||c<0||d<0||e<0)return;Q.push(fl?[a,e,d,c]:[a,c,d,e])};
 for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const s=V[id(i,j,k)]<0;if(s!==(V[id(i+1,j,k)]<0))quad(C[id(i,j-1,k-1)],C[id(i,j,k-1)],C[id(i,j,k)],C[id(i,j-1,k)],!s);if(s!==(V[id(i,j+1,k)]<0))quad(C[id(i-1,j,k-1)],C[id(i-1,j,k)],C[id(i,j,k)],C[id(i,j,k-1)],!s);if(s!==(V[id(i,j,k+1)]<0))quad(C[id(i-1,j-1,k)],C[id(i,j-1,k)],C[id(i,j,k)],C[id(i-1,j,k)],!s)}
 return{P,N,A,R,Q}}
// write clay into a mesh; paint(region,p,n) returns [colour, material]
// (geometry is laid out once per shape; dressing someone only copies it and fills in the colours)
function clayInto(m,c,paint,M){if(!M){if(!c.buf){const t=new Mesh(c.Q.length*6);c.ix=new Uint32Array(c.Q.length*6);for(const q of c.Q)for(const i of[q[0],q[1],q[2],q[0],q[2],q[3]]){c.ix[t.n]=i;t.v(c.P[i],c.N[i],WHITE,0,0)}c.buf=new Uint8Array(t.ab,0,t.n*24)}
  const n=c.ix.length;while(m.n+n>m.cap)m.grow(m.cap*2);const o=m.n*24,u=new Uint8Array(m.ab);u.set(c.buf,o);const np=c.P.length,C=new Uint8Array(np*4);for(let i=0;i<np;i++){const[k,mt]=paint(c.R[i],c.P[i],c.N[i]),a=c.A[i]*255;C[i*4]=Math.min(255,k[0]*a);C[i*4+1]=Math.min(255,k[1]*a);C[i*4+2]=Math.min(255,k[2]*a);C[i*4+3]=mt}
  for(let v=0;v<n;v++){const b=o+v*24,i=c.ix[v]*4;u[b+16]=C[i];u[b+17]=C[i+1];u[b+18]=C[i+2];u[b+20]=C[c.ix[v-v%6]*4+3]}m.n+=n;return}
 const cv=c.P.map((p,i)=>paint(c.R[i],p,c.N[i])),pt=M?c.P.map(p=>M4.pt(M,p)):c.P,nm=M?c.N.map(n=>V3.norm(M4.vec(M,n))):c.N;
 for(const q of c.Q){const r=cv[q[0]][1];for(const i of[q[0],q[1],q[2],q[0],q[2],q[3]]){const k=c.A[i],cc=cv[i][0];m.v(pt[i],nm[i],[cc[0]*k,cc[1]*k,cc[2]*k],r,0)}}}

// ---------- the body. Rest pose: standing, arms 40 degrees out. +z is forward, +x is the person's left.
const BD={hip:.98,hx:.098,th:.44,sh:.44,sx:.204,sy:1.475,ua:.29,fa:.262,dir:[.643,-.766,0]};
// the measurements the animation works from: the game's own people (BD), or a converted character's own (its catalogue rig, made by
// Tools/skins/import.mjs), so every character keeps its build. hy hip joints, hip the pelvis pivot above them, an ankle height with the foot planted,
// stand pelvis height standing, reach longest leg, gLeg the leg the hips ride on in the gait, sh0/el0/kn0 rest shoulder, elbow and knee (+x side),
// armK/legK arm and leg length against the game's own
function rigDerive(r){const d=BD.dir,leg=r.th+r.sh,legK=leg/(BD.th+BD.sh);return{...r,leg,legK,armK:(r.ua+r.fa)/(BD.ua+BD.fa),reach:leg*.991,gLeg:GAIT.leg*legK,
 stand:r.stand??r.an+.025+leg*.951,kn0:r.kn0||[r.hx,r.hy-r.th],sh0:[r.sx,r.sy,r.sz],el0:[r.sx+d[0]*r.ua,r.sy+d[1]*r.ua,r.sz]}}
let RIG0=null;
function rigOf(o,mdl){const r=mdl&&o.model&&o.model.rig;if(r)return o.model._rig||(o.model._rig=rigDerive(r));
 return RIG0||(RIG0=rigDerive({hip:BD.hip,hx:BD.hx,hy:.955,kn0:[.1,.54],th:BD.th,sh:BD.sh,an:.106,sx:BD.sx,sy:BD.sy,sz:0,ua:BD.ua,fa:BD.fa,stand:.968}))}
const TORSO={m:[[-.2,.09,.08,0],[-.14,.128,.098,-.004],[-.07,.142,.103,-.004],[0,.14,.098,-.002],[.09,.139,.095,.002],[.19,.153,.105,.006],[.29,.176,.121,.01],[.38,.19,.126,.01],[.45,.181,.114,.0],[.51,.135,.09,-.008],[.56,.085,.07,-.01],[.61,.06,.06,.002],[.72,.056,.056,.012]],
 f:[[-.2,.1,.085,0],[-.14,.15,.105,-.006],[-.07,.16,.11,-.007],[0,.143,.1,-.004],[.09,.126,.092,.002],[.19,.134,.096,.008],[.29,.152,.112,.016],[.38,.16,.113,.012],[.45,.152,.1,0],[.51,.12,.082,-.008],[.56,.072,.062,-.008],[.61,.05,.05,.002],[.72,.047,.047,.012]]};
const RowT={};for(const k in TORSO)RowT[k]=(()=>{const f=(()=>{const R=TORSO[k];return y=>{let i=0;while(i<R.length-2&&y>R[i+1][0])i++;const a=R[i],b=R[i+1],p=R[i-1]||a,q=R[i+2]||b,h=b[0]-a[0],t=clamp((y-a[0])/h,0,1),t2=t*t,t3=t2*t;return[1,2,3].map(c=>{const m0=i?(b[c]-p[c])/(b[0]-p[0])*h:b[c]-a[c],m1=R[i+2]?(q[c]-a[c])/(q[0]-a[0])*h:b[c]-a[c];return(2*t3-3*t2+1)*a[c]+(t3-2*t2+t)*m0+(3*t2-2*t3)*b[c]+(t3-t2)*m1})}})(),n=256,T=new Float32Array((n+1)*3);for(let i=0;i<=n;i++)T.set(f(-.2+.92*i/n),i*3);return{T,n}})();
// bare torso with neck and shoulder slope. y is measured from the hips here.
function torsoD(x,y,z,kind){const{T,n}=RowT[kind],g=clamp((y+.2)/.92,0,1)*n,i=Math.min(n-1,g|0),t=g-i,a=i*3,rx=T[a]+(T[a+3]-T[a])*t,rz=T[a+1]+(T[a+4]-T[a+1])*t,oz=T[a+2]+(T[a+5]-T[a+2])*t,q=z-oz,k0=Math.sqrt(x*x/(rx*rx)+q*q/(rz*rz)),k1=Math.sqrt(x*x/(rx**4)+q*q/(rz**4));
 let d=k1<1e-5?-rz:k0*(k0-1)/k1;const ax=Math.abs(x);d=sminK(d,cone2(ax,y,z,[.03,.585,-.02],[.165,.505,-.006],.038,.048),.07);
 if(kind==='m'){d=sminK(d,ell(ax-.075,y-.375,z-.082,.074,.06,.048),.05);d=sminK(d,ell(ax-.105,y-.4,z+.075,.075,.1,.045),.06)}else d=sminK(d,ell(ax-.068,y-.345,z-.075,.062,.06,.052),.055);
 return Math.max(d,-.2-y,y-.72)}
const SH=[BD.sx,BD.sy,0],EL=V3.add(SH,V3.mul(BD.dir,BD.ua)),WR=V3.add(EL,V3.mul(BD.dir,BD.fa));
function armD(ax,y,z,f){let d=cone2(ax,y,z,SH,EL,f?.052:.062,f?.036:.045);d=sminK(d,cone2(ax,y,z,EL,WR,f?.036:.045,f?.025:.03),.03);d=sminK(d,cone2(ax,y,z,V3.lerp(EL,WR,.12),V3.lerp(EL,WR,.4),f?.037:.047,f?.034:.042),.03);return d}
// legs: thigh with its outer muscle, kneecap, calf that sits high on the back, seat
function legD(ax,y,z,f){let d=cone2(ax,y,z,[.088,.94,0],[.096,.55,.006],f?.081:.078,.05);d=sminK(d,cone2(ax,y,z,[.096,.55,.004],[.1,.1,-.006],.047,.034),.035);
 d=sminK(d,ell(ax-.108,y-.735,z-.016,.058,.165,.064),.04);d=sminK(d,ell(ax-.096,y-.535,z-.027,.032,.045,.03),.03);d=sminK(d,ell(ax-.101,y-.405,z+.026,.045,.115,.05),.04);return sminK(d,ell(ax-.07,y-.905,z+.048,f?.075:.069,.085,.066),.05)}
// cloth folds: narrow raised creases with flat cloth between them, never evenly spaced
const fold=f=>{const s=1-Math.abs(Math.sin(f));return s*s*(1.4-.4*s)};
/* dressed body: a jacket (or T-shirt) over the torso and arms, trousers with stacked hems, each with its own folds */
const FOLD=1.5;   // depth of the sculpted creases in sleeves, jacket and trousers (1 = the first, shallower version)
function bodyF(kind,sleeves,part,cargo){const f=kind==='f',D=BD.dir;return(x,y,z)=>{const ax=Math.abs(x),sd=x<0?-1:1,ty=y-BD.hip,s=(ax-SH[0])*D[0]+(y-SH[1])*D[1],nn=noi(x*9+5,y*9,z*9+3)-.5,nb=noi(x*21,y*21+9,z*21)-.5;
 const dt=torsoD(x,ty,z,kind),da=armD(ax,y,z,f);let top=1,skin=1,bot=1;
 const px=ax-SH[0]-D[0]*s,py=y-SH[1]-D[1]*s,th=Math.atan2(z,px*.766+py*.643);
 {const w=sleeves?gau(s,.285,.07)*(.55+.45*Math.cos(th-1.2))+.8*gau(s,.5,.055)+.3*gau(s,.08,.07):.45*gau(s,.12,.06),af=FOLD*w*.0105*(fold(s*48+1.1*Math.sin(th+sd)+3.4*nn+sd*.7)-.3)+.0035*nn;
  const at=Math.atan2(x,z),tf=FOLD*((.0095*gau(ty,.0,.05)+.0055*gau(ty,.13,.08))*(fold(ty*40+1.3*Math.sin(at*2+1)+3.6*nn)-.3)+.004*nn+.0065*gau(ax,.15,.055)*gau(ty,.36,.1)*(fold((ty*.75-ax)*46+2.4*nn)-.3));
  let a2=da-(sleeves?.0115:.0105)-af,cut=sleeves?s-(BD.ua+BD.fa-.012):s-.175;a2=smaxK(a2,cut,.008);
  if(sleeves){const cuff=smaxK(da-.0145,Math.abs(s-(BD.ua+BD.fa-.034))-.019,.006);a2=Math.min(a2,cuff)}else a2=Math.min(a2,smaxK(da-.0135,Math.abs(s-.165)-.012,.004));
  // the jacket hangs off the chest and ends over the hips, with a ribbed hem
  const hang=sleeves?.006*smooth(.3,.1,ty)+.02*smooth(.0,-.09,ty):0;let t2=smaxK(dt-(sleeves?.0125:.009)-hang-tf,ty-.578,.01);const hem=sleeves?-.112:-.035;t2=smaxK(t2,hem-ty,.012);if(sleeves)t2=Math.min(t2,smaxK(dt-.0375-tf*.5,Math.abs(ty+.093)-.02,.008));
  top=sminK(t2,a2,.04);REG=0;if(sleeves&&(s>BD.ua+BD.fa-.055&&a2<t2||Math.abs(ty+.093)<.022&&t2<a2))REG=3}
 skin=smaxK(dt,.5-ty,.01);if(!sleeves)skin=Math.min(skin,smaxK(da,s-(BD.ua+BD.fa-.004),.006));
 // trousers
 {const dl=legD(ax,y,z,f),pel=smaxK(dt+.004,ty-.06,.02),ang=Math.atan2(ax-.1,z),back=.45+.55*smooth(.02,-.03,z);
  const lf=FOLD*(.0085*gau(y,.545,.06)*back*(fold(y*52+1.5*Math.sin(ang+sd)+3*nn)-.3)+.0105*gau(y,.165,.05)*(fold(y*58+1.2*Math.sin(ang+sd*1.3)+3*nn)-.3)+.005*gau(y,.35,.08)*back*(fold(y*36+2*ang*.5+3*nn)-.3)+.0065*gau(y,.875,.07)*(fold((y-ax*1.1)*44+3*nn)-.3)+.0035*nn+.001*nb);
  bot=sminK(pel,dl,.04)-.0098-lf-.007*smooth(.42,.14,y);if(sleeves)bot+=.016*smooth(-.115,-.06,ty);bot=smaxK(bot,.118-y,.01);bot=smaxK(bot,ty-.0-(sleeves?-.03:0),.01);
  bot+=.003*gau(z,.004,.0035)*smooth(.12,.15,ax)*(y<.9?1:0);
  // a real opening between the thighs, and big flapped pockets on work trousers
  if(cargo){const q=bot-.0085-.003*nn,py=Math.abs(y-.685),pz=Math.abs(z+.004);let pk=smaxK(q,Math.max(py-.078,pz-.062,.1-ax),.008);pk=Math.min(pk,smaxK(q-.0035,Math.max(Math.abs(y-.752)-.02,pz-.066,.1-ax),.004));bot=Math.min(bot,pk)}}
 if(part===1){REG=1;return bot}if(part===2){REG=2;return skin}return top}}
function boneOf(p,kind){const x=p[0],y=p[1],z=p[2],ax=Math.abs(x),L=x>=0?0:1,ty=y-BD.hip,D=BD.dir,s=(ax-SH[0])*D[0]+(y-SH[1])*D[1];
 if(y>1.02){const dt=torsoD(x,ty,z,kind),da=armD(ax,y,z,kind==='f'),w=smooth(-.05,.045,dt-da);if(w>.001){const e=smooth(BD.ua-.055,BD.ua+.055,s);return e>.001&&w>.99?[4+L,2+L,e]:[2+L,1,w]}return[1,0,smooth(-.1,.07,ty)]}
 // the hands hang below hip height only in the rest pose's arms, so everything lower is hips and legs unless it is far out
 if(ax>.3){const e=smooth(BD.ua-.055,BD.ua+.055,s);return[4+L,2+L,e]}
 if(y>.74){const w=smooth(1.0,.83,y)*lerp(smooth(0,.06,ax),1,smooth(.88,.8,y));if(w<=.001)return[1,0,smooth(-.1,.07,ty)];return[6+L,0,w]}
 return[8+L,6+L,smooth(.6,.485,y)]}
const BODY={};
function bodyMesh(kind,sleeves,hi,far,cargo){cargo=!!cargo&&!far;const key=kind+(sleeves?1:0)+(hi?'h':far?'f':'l')+(cargo?'c':'');if(BODY[key])return BODY[key];const m=new Mesh(90000);
 for(const part of[0,1,2]){const c=clay(bodyF(kind,sleeves,part,cargo),part===2?[-.62,.6,-.2,.62,1.72,.2]:[-.62,.09,-.2,.62,1.72,.2],(hi?.0086:far?.034:.0185)*(part===2&&hi?1.15:1),hi?.0052:.009),B=c.P.map(p=>boneOf(p,kind));
  for(const q of c.Q){const r=c.R[q[0]];for(const i of[q[0],q[1],q[2],q[0],q[2],q[3]]){const k=c.A[i],b=B[i];m.v(c.P[i],c.N[i],[k,k,k],r,0,b[0]/255+.0001,b[1]/255+.0001,Math.round(b[2]*255))}}}
 const g=m.upload();g.skin=true;return BODY[key]=g}

// ---------- hands: wrist at the origin, fingers toward -y, palm facing +z, thumb on +x (left hand; the right hand is mirrored)
const HANDS={};
function handF(pose,glove){const g=pose==='grip',o=glove?.0016:0,L=[.066,.076,.071,.056],X=[.029,.0095,-.0105,-.029],F=[];
 for(let i=0;i<4;i++){let y=-.088+Math.abs(i-1.3)*.003,z=.002,a=g?(i?.72:.35):.16+i*.05,x=X[i];const P=[[x*.92,-.045,.0],[x,y,z]];for(const s of[.44,.31,.25]){y-=Math.cos(a)*L[i]*s;z+=Math.sin(a)*L[i]*s;P.push([x*(g?.94:1.02),y,z]);a+=g?(i?1.02:.75):.3}F.push(P)}
 const T=g?[[.02,-.02,.004],[.037,-.044,.018],[.034,-.072,.036],[.014,-.09,.045]]:[[.02,-.018,.004],[.041,-.042,.014],[.05,-.068,.022],[.05,-.09,.028]];
 return(x,y,z)=>{let d=rbox(x,y+.052,z,.041+o,.042,.0145+o,.0135);d=sminK(d,cone2(x,y,z,[0,.03,0],[0,-.03,0],.0265+o,.026+o),.03);d=sminK(d,ell(x-.024,y+.04,z-.011,.017+o,.03,.014),.014);d=sminK(d,ell(x+.027,y+.052,z-.009,.014+o,.032,.011),.012);
  for(let i=0;i<4;i++){const P=F[i],r=(i===3?.0078:.0089)+o;let e=cone2(x,y,z,P[0],P[1],r*.95,r*1.08);for(let j=1;j<4;j++)e=sminK(e,cone2(x,y,z,P[j],P[j+1],r*(1.06-j*.05),r*(1.02-j*.07)),.004);d=sminK(d,e,.0055)}
  let e=cone2(x,y,z,T[0],T[1],.0145+o,.0125+o);e=sminK(e,cone2(x,y,z,T[1],T[2],.0122+o,.0105+o),.006);e=sminK(e,cone2(x,y,z,T[2],T[3],.0105+o,.0086+o),.005);d=sminK(d,e,.012);REG=0;
  if(glove){const c=smaxK(cone2(x,y,z,[0,.045,0],[0,-.02,0],.037,.033),Math.abs(y-.012)-.021,.006);if(c<d){d=c;REG=1}const k=rbox(x,y+.082,z+.012,.036,.011,.007,.005);if(k<d){d=k;REG=1}}
  return d}}
function handMesh(pose,glove,right,hi){const key=pose+(glove?1:0)+(right?1:0)+(hi?1:0);if(HANDS[key])return HANDS[key];const c=clay(handF(pose,glove),[-.07,-.2,-.05,.08,.06,.1],hi?.0042:.0085,.0016,.012),m=new Mesh(c.Q.length*6);clayInto(m,c,(r)=>[r?[.55,.55,.55]:WHITE,glove?22:12]);
 if(right)mirrorX(m);return HANDS[key]=m.upload()}
function mirrorX(m){for(let i=0;i<m.n;i++){m.f[i*6]*=-1;m.i8[i*24+12]*=-1}const t=new Uint8Array(24),u=new Uint8Array(m.ab);for(let i=0;i<m.n;i+=3){t.set(u.subarray((i+1)*24,(i+2)*24));u.copyWithin((i+1)*24,(i+2)*24,(i+3)*24);u.set(t,(i+2)*24)}}

// ---------- boots, ankle at the origin
const BOOTS={};
function bootMesh(hi,far){const key=hi?2:far?0:1;if(BOOTS[key])return BOOTS[key];const f=(x,y,z)=>{let d=cone2(x,y,z,[0,.12,-.008],[0,-.02,-.006],.052,.047);d=sminK(d,ell(x,y+.052,z-.02,.046,.045,.085),.03);d=sminK(d,ell(x,y+.062,z-.105,.047,.036,.062),.035);d=sminK(d,ell(x,y+.055,z+.03,.041,.045,.045),.03);
   d-=.0035*gau(y,.02,.035)*ridge(y*120+2*Math.sin(x*40)+z*30);d=smaxK(d,y-.125,.008);d+=.003*gau(z-.075-y*.4,0,.004)*(y<0?1:0);REG=0;
   const wy=y+.094,sole=smaxK(sminK(ell(x,0,z-.1,.052,1,.071),ell(x,0,z+.018,.044,1,.062),.05),Math.abs(wy)-.0125,.004);let s2=sole;if(y<-.1)s2+=.004*(Math.sin(z*150)>.2?1:0);const rnd=sminK(sole,rbox(x,y+.077,z-.045,.03,.012,.06,.006),.008);if(sole<d){d=s2;REG=1}
   const col=smaxK(cone2(x,y,z,[0,.12,-.008],[0,.09,-.008],.0565,.0565),Math.abs(y-.108)-.013,.006);if(col<d){d=col;REG=2}return d};
 const c=clay(f,[-.075,-.12,-.1,.075,.14,.2],hi?.0062:far?.026:.014,.002,.02),m=new Mesh(c.Q.length*6),K=bk(m);clayInto(m,c,r=>r===1?[[.16,.16,.16],28]:r===2?[[.62,.62,.62],22]:[WHITE,22]);
 if(hi)for(let i=0;i<6;i++){const y=-.022+i*.02,z=.071-i*.0085+(i<1?.012:0),e=.02;for(const s of[-1,1]){sweep(m,[[-s*e,y-.004,z-.012],[0,y+.004,z+.003],[s*e,y+.012,z-.011]],.0024,[1.7,1.6,1.4],11,5,3);K.el(s*(e+.003),y+.002,z-.013,.0042,.0042,.0042,[2.2,2.1,1.9],9,1)}}
 return BOOTS[key]=m.upload()}

// ---------- vest, backpack, belt, collar, hood: soft shapes hugging the torso (origin at the hips)
const GEAR={};
const G_COL=o=>[o.shirt,dim(o.shirt,.8),o.vest||WHITE,o.vest?dim(o.vest,.74):WHITE,o.pack,dim(o.pack,.8),[.07,.065,.06],o.acc||WHITE,[.34,.28,.2],[.11,.08,.055]];
const GL_OF=[0,0,1,2,3,4,5,2,6,0];// colour slot -> layer, so each piece has its own clean edge
function gearF(kind,fl,part){const{vest,pack,collar,hood,roll}=fl;return(x,y,z)=>{const ax=Math.abs(x),dt=torsoD(x,y,z,kind);if(dt>.24)return dt-.2;let d=1,r=0;const put=(v,q)=>{if(GL_OF[q]===part&&v<d){d=v;r=q}},nn=noi(x*14,y*14+3,z*14)-.5;
 // belt and its pouches
 if(vest)put(smaxK(dt-.0275,Math.abs(y-.012)-.019,.005),9);
 if(collar){const q=dt-.0155,ring=smaxK(Math.abs(q-.004)-.0062,Math.max(.562-y,y-.632+.35*Math.max(0,z)),.006);put(smaxK(ring,.012-ax-Math.max(0,.05-z)*10,.006),1)}
 else if(!hood)put(smaxK(Math.abs(dt-.008)-.0065,Math.abs(y-.572+z*.12)-.016,.006),1);
 if(hood){const a=Math.atan2(x,z),R=.098+.012*Math.cos(a)*-1,q=Math.hypot(x,z+.03)-R,yy=y-.565-.018*Math.cos(a);let h=Math.hypot(q,yy*.85)-(.027+.02*smooth(.3,-1,Math.cos(a)))-.005*ridge(a*7+yy*60+4*nn);h=sminK(h,ell(x,y-.52,z+.135,.095,.085,.045)-.006*nn,.05);put(h,1)}
 if(vest){let v=smaxK(dt-.029-.003*nn,Math.max(.095-y,y-.465),.012);v=smaxK(v,-(cone2(ax,y,z,[.225,.47,0],[.235,.34,0],0.083,.058)),.012);v=smaxK(v,-(cone2(x,y,z,[0,.56,.13],[0,.475,.15],.085,.05)),.012);
   v+=.0022*smooth(-.1,.75,Math.cos(y*163))*smooth(.15,.17,y)*smooth(.41,.39,y);put(v,2);
   put(sminK(rbox(x,y-.33,z-.148,.105,.095,.013,.01),1,.01),2);
   for(const cx of[-.078,0,.078]){const dz=z-.158+Math.abs(cx)*.18;put(rbox(x-cx,y-.185,dz,.034,.052,.0205,.01)-.003*nn,3);put(rbox(x-cx,y-.222,dz-.004,.036,.021,.0215,.006),2)}
   put(rbox(ax-.165,y-.2,z-.045,.022,.05,.04,.012),3);put(smaxK(smaxK(dt-.0325,Math.abs(ax-.112)-.0245,.006),.42-y,.01),3);put(rbox(x-.075,y-.4,z-.158,.024,.034,.0125,.006),6);put(rbox(x+.06,y-.405,z-.157,.036,.018,.004,.003),7)}
 if(pack){const pf=.006*nn+.0032*ridge(y*46+x*14+5*nn)*smooth(.06,.0,Math.abs(ax-.1));let p=rbox(x,y-.315,z+.205,.132,.185,.074,.052)-pf-.008*gau(y,.27,.1);const st=smaxK(p-.004,Math.abs(ax-.078)-.0115,.003);p=sminK(p,rbox(ax-.142,y-.23,z+.2,.026,.085,.047,.022)-pf,.008);put(p,4);
   put(rbox(x,y-.505,z+.207,.138,.034,.084,.03)-pf,5);put(rbox(x,y-.235,z+.287,.096,.088,.028,.022)-pf,5);put(rbox(x,y-.312,z+.289,.099,.0125,.0315,.007),4);put(st-.0028,6);
   // straps run over the shoulders and hug the chest
   const sx=.112+.012*smooth(.4,.1,y),base=vest?dt-.0425:dt-.0225-.006*smooth(.3,.1,y);put(smaxK(smaxK(Math.abs(base)-.0062,Math.abs(ax-sx)-.0215,.005),Math.max(.13-y,z>0?-1:.44-y,y-.62),.008),6);
   if(!vest)put(smaxK(smaxK(Math.abs(dt-.0235)-.0045,Math.abs(y-.355)-.0095,.004),Math.max(ax-.1,-z),.006),6);
   if(roll)put(smaxK(Math.hypot(y-.585,z+.205)-.052-.0035*ridge(x*60)-.003*nn,ax-.165,.012),8);if(roll)for(const cx of[-.09,.09])put(smaxK(Math.hypot(y-.585,z+.205)-.0585,Math.abs(x-cx)-.012,.004),6)}
 else if(false)put(1,0);
 if(vest)put(rbox(ax-.105,y-.0,z+.122,.032,.036,.02,.01),9);REG=r;return d}}
// distance from the body axis to the dressed surface, for laying zips, pockets and buttons on it
function frontZ(kind,x,y,off=.0135){let a=.02,b=.24;for(let i=0;i<22;i++){const m=(a+b)/2;torsoD(x,y,m,kind)-off<0?a=m:b=m}return a}
const gearFlags=o=>({vest:!!o.vest,pack:!o.noPack,collar:!!o.collar,hood:!!o.hood,roll:!!o.roll||!o.def&&!o.noPack&&o.id!=='urban'&&o.id!=='night'}),gearKey=(k,fl,hi)=>k+Object.values(fl).map(v=>v?1:0).join('')+(hi?'h':'l');
function gearClay(kind,fl,key,hi){if(GEAR[key])return GEAR[key];const L=[0];if(fl.vest)L.push(1,2);if(fl.pack)L.push(3,4,5);if(fl.roll)L.push(6);return GEAR[key]=L.map(p=>clay(gearF(kind,fl,p),p===3||p===4||p===6?[-.21,.02,-.35,.21,.68,-.08]:[-.21,-.08,-.35,.21,.68,.22],hi?.0074:.0195,hi?.002:.005,.024)).filter(c=>c.Q.length)}
function gearMesh(o,hi,extra){HELM_HI=hi;const kind=o.build||'m',fl=gearFlags(o),key=gearKey(kind,fl,hi);
 const cs=gearClay(kind,fl,key,hi),m=new Mesh(cs.reduce((t,c)=>t+c.Q.length*6,6000)),K=bk(m),C=G_COL(o),MT=[o.shirtM,o.shirtM,11,11,11,11,16,o.glow?13:27,11,22];
 for(const c of cs)clayInto(m,c,r=>[C[r],MT[r]]);const am=o.glow?13:27,fz=(x,y,q)=>frontZ(kind,x,y,q);
 if(hi){const zipC=[.42,.42,.44],trim=dim(o.shirt,.62);
  if(o.vest){K.rb(0,.012,fz(0,.012,.023)+.002,.05,.034,.008,.004,[.62,.6,.54],17);K.rb(0,.012,fz(0,.012,.023)+.007,.03,.018,.004,.002,[.1,.09,.08],22)}
  if(!o.vest&&o.sleeves!==false){const Z=[],W=[];for(let y=-.045;y<.55;y+=.035){Z.push([0,y,fz(0,y)+.0025])}sweep(m,Z,.0032,zipC,17,6,2);for(const s of[-1,1]){sweep(m,Z.map(p=>[s*.012,p[1],fz(s*.012,p[1])+.001]),.0022,trim,11,5,2)}K.rb(0,.47,fz(0,.47)+.008,.008,.02,.004,.0015,[.7,.7,.7],17);
   for(const s of[-1,1]){const x=s*.082,y=.385,z=fz(x,y),ya=s*.5;K.rb(x,y,z+.001,.074,.024,.01,.004,dim(o.shirt,.9),o.shirtM,-.12,ya);K.rb(x,y-.04,z-.002,.07,.075,.006,.003,dim(o.shirt,.95),o.shirtM,-.02,ya);K.el(x,y-.004,z+.0075,.0048,.0048,.003,zipC,17,1);
    const P=[];for(let i=0;i<5;i++){const yy=.05+i*.022,xx=s*(.105+i*.006);P.push([xx,yy,fz(xx,yy)+.0015])}sweep(m,P,.0028,trim,11,5,2)}}
  if(!o.noPack){for(const s of[-1,1]){K.rb(s*.078,.455,-.293,.03,.02,.008,.003,[.09,.09,.09],16);K.rb(s*.105,.27,fz(s*.105,.27,o.vest?.046:.026)+.003,.05,.02,.008,.003,[.1,.1,.1],16)}K.rb(0,.3,-.323,.14,.004,.004,.001,zipC,17);K.rb(.05,.297,-.326,.005,.022,.004,.0015,o.acc,am);K.rb(0,.565,-.14,.05,.012,.012,.005,[.09,.09,.09],16);
   if(!o.def){K.lo([[.13,.032,.032],[.27,.033,.033],[.29,.026,.026],[.3,.017,.017]],[.24,.4,.46],27,M4.trs(.182,.02,-.2,0,0,0,1,1,1),18);K.lo([[.3,.02,.02],[.325,.02,.02]],[.12,.12,.13],16,M4.trs(.182,.02,-.2,0,0,0,1,1,1),14)}}}
 if(o.stripes){for(const[y,h]of[[.37,.04],[.28,.022]])for(let i=-6;i<=6;i++){const x=i*.0155;K.rb(x,y,fz(x,y)+.0015,.0165,h,.004,.001,o.acc,am,0,Math.atan2(fz(x-.01,y)-fz(x+.01,y),.02))}}
 if(o.cross&&!o.noPack){K.rb(0,.4,-.292,.1,.03,.006,.002,[.85,.1,.1],0);K.rb(0,.4,-.292,.03,.1,.006,.002,[.85,.1,.1],0)}
 if(extra){HELM_HI=hi;extra(hi?bkS(m):K)};return m.upload()}

// ---------- heads
const HEADS={},HAIRS={};
const faceP=f=>f?{jaw:.9,brow:.55,lip:1.18,nose:.86,neck:.046,eye:1.06,ch:.86}:{jaw:1.06,brow:1.05,lip:.92,nose:1,neck:.0575,eye:1,ch:1.08};
// eyeballs: centre and radius, shared with the eye shader in gl.js
const EYE={x:.0322,y:.0135,z:.0765,r:.0142};
/* The head is built from the planes of a real skull: brain case, cheekbones, jaw corners, chin, brow ridge and eye sockets, then the soft
   parts on top. x is measured from the middle, so both halves match. */
function headF(f){const q=faceP(f);return(x,y,z)=>{const ax=Math.abs(x);
 let d=ell(x,y-.046,z+.012,.081,.0925,.1015);d=sminK(d,ell(x,y-.028,z-.028,.0665,.066,.066),.04);            // brain case, forehead
 d=sminK(d,ell(x,y+.022,z-.017,.0595*(f?.98:1),.078,.0735),.035);                                                // middle of the face
 d=sminK(d,cone2(ax,y,z,[.052*q.jaw,-.058,-.004],[.0165*q.jaw,-.1,.0715],.0165,.0165),.026);                  // jaw line, corner to chin
 d=sminK(d,ell(x,y+.066,z-.028,.047*q.jaw,.04,.05),.03);d=sminK(d,ell(x,y+.1035,z-.0765,.0205*q.ch,.0145,.0135),.018);// under the mouth, chin
 d=sminK(d,cone2(ax,y,z,[.0625,-.004,.022],[.0445,-.0125,.0655],.0105,.0125),.026);                              // cheekbone
 d=sminK(d,ell(ax-.0385,y+.043,z-.054,.021,.026,.021),.028);                                                    // cheek
 d=smaxK(d,-ell(ax-.0905,y-.022,z-.052,.02,.03,.03),.03);                                                       // temple
 d=sminK(d,cone2(ax,y,z,[.0125,.0305,.0855],[.0475,.0365,.0675],.0075*q.brow,.0066*q.brow),.017);                // brow ridge
 d=smaxK(d,-ell(ax-.0325,y-.0125,z-.1085,.0215,.0135,.0255),.013);                                              // eye socket
 // eyelids: a thin shell round the eyeball with an almond opening, a crease above and a soft bag below
 {const ex=ax-EYE.x,ey=y-EYE.y-ex*.1,ez=z-EYE.z,e=Math.sqrt(ex*ex+(y-EYE.y)*(y-EYE.y)+ez*ez),w=ex/.0156,ed=Math.max(0,1-w*w),up=.0056*Math.pow(ed,.62),lo=-.0043*Math.pow(ed,.8),open=Math.min(up-ey,ey-lo);
  let lid=Math.max(e-(EYE.r+.0021),EYE.r-.001-e,-.028-ez);lid=smaxK(lid,open*.9,.0012);d=sminK(d,lid,.0048);d+=.0011*gau(ey-up-.0045,0,.0013)*(ez>.004&&ax<.052&&ax>.016?1:0);if(open>0&&ez>.003)d=Math.max(d,-(e-(EYE.r-.0004)))}
 // nose: straight bridge, soft tip, wings, nostrils
 {const n=q.nose;let k=cone2(x,y,z,[0,.024,.0845],[0,-.0205,.1035*Math.sqrt(n)],.0058,.0076*n);k=sminK(k,ell(x,y+.0275,z-.1065*Math.sqrt(n),.0092*n,.0083,.0092),.007);k=sminK(k,ell(ax-.0098*n,y+.0312,z-.0965,.0062*n,.0062,.0088),.005);k=sminK(k,cone2(x,y,z,[0,-.033,.103],[0,-.0355,.093],.0036,.004),.004);d=sminK(d,k,.0115);d=smaxK(d,-ell(ax-.0056*n,y+.0378,z-.102,.0031,.0032,.0052),.0022)}
 // mouth: the muscle ring, two lips that meet in a fine line, corners tucked in
 {const L=q.lip;d=sminK(d,ell(x,y+.066,z-.0755,.029,.0175,.0175),.016);d+=.0014*gau(x,0,.0032)*gau(y,-.0495,.0075)*(z>.08?1:0);
  let u=cone2(ax,y,z,[.0185,-.0668,.0865],[.0045,-.0618,.0945],.0021,.0042*L),w=cone2(ax,y,z,[.0165,-.0693,.0865],[0,-.0738,.0938],.0026,.0054*L);d=sminK(d,u,.005);d=sminK(d,w,.005);
  d=smaxK(d,-cone2(ax,y,z,[.0215,-.0668,.0925],[0,-.0673,.1015],.0009,.0012),.0024);d=smaxK(d,-ell(x,y+.0865,z-.0995,.0165,.0045,.0065),.008);d=smaxK(d,-ell(ax-.0265,y+.0675,z-.0965,.0035,.0045,.0075),.006)}
 // ears
 {const c=Math.cos(.34),s=Math.sin(.34),X=(ax-.0815)*c+(z+.012)*s,Z=-(ax-.0815)*s+(z+.012)*c,Y=y-.003+Z*.18;let e=ell(X,Y,Z,.0058,.0295,.0172+.0035*clamp(Y/.03,-1,1));e=smaxK(e,-ell(X-.0058,Y-.004,Z-.0005,.0042,.0205,.0108),.0032);e=sminK(e,ell(X-.0005,Y+.001,Z-.011,.0034,.0056,.0036),.003);e=sminK(e,cone2(X,Y,Z,[.0012,.011,-.002],[.0012,-.009,-.006],.0021,.0021),.003);d=sminK(d,e,.006)}
 // neck with its two long muscles, and an Adam's apple for men
 d=sminK(d,cone2(x,y,z,[0,-.24,-.03],[0,-.05,-.026],q.neck,q.neck*.93),.024);d=sminK(d,cone2(ax,y,z,[.013,-.205,.016],[.054,-.045,-.026],.0095,.0125),.013);if(!f)d=sminK(d,ell(x,y+.142,z-.0245,.0085,.012,.0095),.012);
 REG=0;return Math.max(d,-.225-y)}}
const headClay=(f,hi)=>HEADS[(f?1:0)+(hi?'h':'l')]||(HEADS[(f?1:0)+(hi?'h':'l')]=clay(headF(f),[-.115,-.24,-.13,.115,.155,.14],hi?.0036:.0105,hi?.0009:.0026,.012));
/* hair is a volume over the skull with combed locks cut into it; the style decides length, hairline and flow */
const HS={short:{t:.0125,l:.0095,fr:0},buzz:{t:.0035,l:.0012,fr:0},slick:{t:.013,l:.006,fr:.01,back:1},long:{t:.0135,l:.008,fr:0,len:.2},pony:{t:.009,l:.0045,fr:.004,back:1,tail:1},bun:{t:.009,l:.0045,fr:.004,back:1,bun:1},braids:{t:.008,l:.005,fr:0},curly:{t:.022,l:.0,fr:0,curl:1},afro:{t:.05,l:0,fr:.004,curl:1},mohawk:{t:.0035,l:.001,fr:0,hawk:1}};
function hairF(st){const s=HS[st]||HS.short;return(x,y,z)=>{const ax=Math.abs(x);let d=ell(x,y-.045,z+.013,.0835,.0945,.1035);const a=Math.atan2(x,z+.03),el=Math.atan2(y-.02,Math.hypot(x,z+.03)),n=noi(x*26+3,y*26,z*26)-.5;
  let lock=0;if(s.curl)lock=.011*(ridge(x*95+4*n)*ridge(y*95+4*n+1)*ridge(z*95+2))+.01*n;else if(s.back)lock=s.l*(ridge(x*210+3*n+(z+y)*12)-.5);else lock=s.l*(ridge(a*17+el*3.2+5.5*n)-.45)+s.l*.55*(ridge(a*41+el*7+7*n)-.5);
  const thick=s.t*(.55+.6*smooth(-.03,.09,y))+(st==='short'?.009*smooth(.02,.09,z)*smooth(.07,.12,y)*(1+.5*Math.sin(x*22+.6)):0);const line=z>-.02?lerp(-.02,.078-s.fr*.3+.003*Math.sin(x*70+1)-.005*smooth(.03,.0,Math.abs(x+.012)),smooth(-.004,.052,z)):lerp(-.088,-.02,smooth(-.075,-.02,z)),edge=s.curl?1:smooth(-.004,.034,y-line);d-=(thick+lock)*(.18+.82*edge);
  // hairline: high on the forehead, down past the ears to the nape
  let cut=(line-y)*.8;const ear=.028-Math.hypot(ax-.095,(y-.0)*.8,z+.008);d=smaxK(d,cut,.009);d=smaxK(d,ear,.008);
  if(s.len){const w=.088-.02*smooth(-.05,-.2,y);let l=ell(ax-.045,y+.075,z+.055,.058,.135,.05)-.007*(ridge(x*150+4*n)-.4);l=smaxK(l,-ell(x,y+.05,z-.025,.082,.2,.078),.012);l=smaxK(l,-.2-y,.02);d=sminK(d,l,.03)}
  if(s.tail){d=sminK(d,ell(x,y-.045,z+.125,.021,.021,.021),.012);let l=cone2(x,y,z,[0,.045,-.14],[0,-.04,-.168],.021,.027);l=sminK(l,cone2(x,y,z,[0,-.04,-.168],[0,-.15,-.15],.027,.006),.02);d=sminK(d,l-.004*(ridge(x*240+z*90+3*n)-.4),.01)}
  if(s.bun)d=sminK(d,ell(x,y-.1,z+.1,.04,.037,.037)-.004*ridge(Math.atan2(y-.1,x)*3+z*120+3*n),.012);
  if(s.hawk)d=sminK(d,rbox(x+.004*Math.sin(z*70),y-.15+z*z*4,z+.02,.012,.045,.115,.011)-.006*(ridge(z*170+y*30)-.4),.012);REG=0;return d}}
const hairClay=(st,hi)=>HAIRS[st+(hi?'h':'l')]||(HAIRS[st+(hi?'h':'l')]=clay(hairF(st),[-.155,-.225,-.205,.155,.225,.165],hi?.0046:.0135,.0013,.02));
function beardF(x,y,z){const ax=Math.abs(x),h=headF(false)(x,y,z),n=noi(x*30,y*30,z*30)-.5;let d=h-.0085-.005*(ridge(x*190+y*60+5*n)-.4)-.01*smooth(-.09,-.14,y)*smooth(0,.07,z);d=smaxK(d,y+.045-.03*smooth(.045,.08,ax)-.0*z,.008);d=smaxK(d,-ell(x,y+.073,z-.105,.0215,.0085,.03),.004);d=smaxK(d,-.155-y,.01);d=smaxK(d,-(z+.005),.012);REG=0;return d}
function headMesh(o,hi,extra){const f=o.build==='f',c=headClay(f,hi),m=new Mesh(c.Q.length*6+8000),K=bk(m),sk=o.skin,hc=o.hairC,am=o.glow?13:0,n0=m.n;
 // lips, brows, lashes, stubble and pores are painted per pixel (material 34 in gl.js); the mesh only says how much of each
 clayInto(m,c,()=>[sk,o.masked?12:34]);{const u=new Uint8Array(m.ab),st=o.masked?0:f?0:o.stubble?200:46,lum=clamp((hc[0]*.5+hc[1]*.35+hc[2]*.15)*255,6,255);for(let i=n0;i<m.n;i++){u[i*24+21]=st;u[i*24+22]=f?255:0;u[i*24+23]=lum}}
 for(const s of[-1,1])K.el(s*EYE.x,EYE.y,EYE.z,EYE.r,EYE.r,EYE.r,o.eye,35,hi?3:2);
 const hat=o.hat,hs=o.hairS||'short',covered=hat==='helmet'||hat==='beanie'||hat==='cap';if(hs!=='bald'&&!o.masked){const key=covered&&['curly','afro','mohawk','short'].includes(hs)?'buzz':hs;clayInto(m,hairClay(HS[key]?key:'short',hi),(r,p)=>[dim(hc,.8+.35*noi(p[0]*60,p[1]*14,p[2]*60)),15]);
  if(hs==='pony')K.el(0,.045,-.129,.0165,.0165,.0125,o.acc||[.8,.2,.2],11,1);
  if(hs==='braids')for(const s of[-1,1])for(let j=0;j<3;j++){const P=[];for(let i=0;i<6;i++)P.push([s*(.082+.004*j+.004*(i%2)),.0-i*.034,-.05+j*.03-i*.004]);sweep(m,P,[.0095,.0085,.0095,.008,.0085,.005],hc,15,8,3)}}
 if(o.beard&&!f){const b=HAIRS['beard'+(hi?1:0)]||(HAIRS['beard'+(hi?1:0)]=clay(beardF,[-.11,-.175,-.03,.11,-.0,.15],hi?.0042:.0095,.0013,.014));clayInto(m,b,(r,p)=>[dim(hc,.8+.35*noi(p[0]*60,p[1]*20,p[2]*60)),15])}
 if((o.stache||o.beard)&&!f)for(const s of[-1,1])sweep(m,[[s*.001,-.0555,.1085],[s*.012,-.058,.1055],[s*.023,-.066,.097]],[.0042,.0046,.0022],hc,15,8,3);
 if(o.scar)sweep(m,[[.046,.045,.0905],[.044,.03,.0945],[.047,-.005,.0905],[.05,-.03,.088]],.0016,[sk[0]*.92,sk[1]*.55,sk[2]*.5],12,5,3);
 hats(K,m,o,hi);if(extra){HELM_HI=hi;extra(hi?bkS(m):K)};return m.upload()}
const HATS={};
function hats(K,m,o,hi){const hat=o.hat,hc=o.hatC||o.hairC,am=o.glow?13:27;if(!hat||hat==='none'){}else{
  const F={beanie:(x,y,z)=>{const c=Math.cos(.24),s=Math.sin(.24),Y=y*c-z*s*-1*-1,Z=z*c+y*s,n=noi(x*20,y*20,z*20)-.5,a=Math.atan2(x,Z+.012);let d=ell(x,Y-.05,Z+.014,.1025,.115,.12)-.004*n-.0045*gau(Y,.13,.03)*ridge(a*7+4*n);d=smaxK(d,.018-Y,.006);REG=0;const cuff=smaxK(ell(x,Y-.045,Z+.013,.107,.13,.1245)-.0012*Math.sin(a*64),Math.abs(Y-.04)-.023,.01);if(cuff<d){d=cuff;REG=1}return d},
   cap:(x,y,z)=>{const c=Math.cos(.12),s=Math.sin(.12),Y=y*c-z*s,Z=z*c+y*s,a=Math.atan2(x,Z+.01);let d=ell(x,Y-.05,Z+.012,.1005,.108,.117)+.0016*gau(((a*6/(2*Math.PI))%1+1)%1,.5,.035);d=smaxK(d,.034-Y,.005);REG=0;const bx=x/.092,b=smaxK(Math.max((Math.hypot(x*.86,Z-.075)-.103),.075-Z),Math.abs(Y-.046+x*x*2.6+(Z-.1)*.16)-.0032,.004);if(b<d){d=b;REG=1}const bt=ell(x,Y-.159,Z+.012,.0075,.005,.0075);if(bt<d){d=bt;REG=1}return d},
   helmet:(x,y,z)=>{const c=Math.cos(.1),s=Math.sin(.1),Y=y*c-z*s,Z=z*c+y*s,ax=Math.abs(x);let d=ell(x,Y-.045,Z+.014,.122,.123,.137);const low=.03-.06*smooth(.05,-.03,Z);d=smaxK(d,low-Y,.007);REG=0;const rim=smaxK(ell(x,Y-.045,Z+.014,.1255,.1265,.1405),Math.abs(Y-low-.004)-.005,.003);if(rim<d){d=rim;REG=1}const rl=rbox(ax-.119,Y-.06,Z+.012,.0065,.0125,.055,.003);if(rl<d){d=rl;REG=1}const mt=rbox(x,Y-.095,Z-.12,.021,.02,.0125,.004);if(mt<d){d=mt;REG=1}const pad=rbox(x,Y-.155+Z*Z*3,Z+.015,.05,.008,.06,.006);if(pad<d){d=pad;REG=2}const st=smaxK(Math.abs(headF(false)(x,y,z)-.004)-.0025,Math.max(Math.abs(z-.012-(y+.1)*.12)-.0085,y-.04,-.13-y),.003);if(st<d){d=st;REG=3}return d},
   bandana:(x,y,z)=>{const n=noi(x*18,y*18,z*18)-.5,yy=y+z*.12;let d=smaxK(ell(x,y-.045,z+.013,.0985,.105,.116)-.004*ridge(yy*150+4*n),Math.abs(yy-.078)-.0225,.006);const k=ell(x,y-.055,z+.125,.021,.016,.014);d=sminK(d,k,.008);for(const s of[-1,1])d=Math.min(d,rbox(x-s*.018-s*(.05-y)*.12,y-.01,z+.133,.013,.045,.003,.002));REG=0;return d}}[hat];
  if(F){const k=hat+(hi?1:0),c=HATS[k]||(HATS[k]=clay(hat==='helmet'?F:(x,y,z)=>F(x/.975,(y-.03)/.975+.03,(z-.002)/.985)*.975,[-.15,-.15,-.17,.15,.2,.22],hi?.0047:.0105,.0014,.02)),mt=hat==='helmet'?16:11;clayInto(m,c,r=>r===3?[[.08,.08,.08],11]:r===2?[dim(hc,.8),11]:[r?dim(hc,.8):hc,mt])}
  if(hat==='beanie')clayInto(m,HATS['pom'+(hi?1:0)]||(HATS['pom'+(hi?1:0)]=clay((x,y,z)=>{REG=0;return Math.hypot(x,y,z)-.024-.006*ridge(x*260+1)*ridge(y*260)*ridge(z*260+2)},[-.04,-.04,-.04,.04,.04,.04],hi?.004:.011,.001,.01)),()=>[dim(hc,1.12),11],M4.trs(0,.155,-.054,0,0,0,1,1,1));
  if(hat==='cap')K.rb(0,.088,.0985,.036,.024,.004,.002,o.acc,am,-.4)}
 if(o.goggles){const y=hat==='helmet'?.088:.1,z=hat==='helmet'?.135:.112;K.rb(0,y,z-.004,.128,.05,.03,.014,[.05,.05,.055],16,-.2);for(const s of[-1,1])m.add(pIco(2),M4.trs(s*.032,y+.001,z+.01,s*.25,-.2,0,.0275,.019,.009),o.glow?[.15,.9,.85]:[.32,.5,.52],o.glow?13:8)}
 if(o.shades){for(const s of[-1,1]){m.add(pIco(2),M4.trs(s*.034,.0135,.102,s*.3,0,0,.0225,.0165,.004),[.03,.035,.04],8);sweep(m,[[s*.056,.018,.0955],[s*.078,.016,.06],[s*.091,.012,.005]],.0022,[.05,.05,.05],16,6,3)}sweep(m,[[-.013,.018,.108],[0,.021,.1115],[.013,.018,.108]],.0022,[.05,.05,.05],16,6,3)}}

// ---------- looks: hook the new parts into the outfit system
function peopleGear(o,def,hi){let coat=null;const torso=gearMesh(o,hi,def&&(K=>{K.coat=new Mesh(2048);def.torso(K,o);coat=K.coat}));return{torso,coat:coat&&coat.n?coat.upload():null,head:headMesh(o,hi,def&&(K=>def.head(K,o)))}}
skinLo=function(def){return SKIN_LO[def.id]||(SKIN_LO[def.id]=peopleGear(skinBase(def),def,false))};
skinHi=function(def){let h=SKIN_HI[def.id];if(h!==undefined)return h;if(hiBudget<=0)return null;hiBudget--;try{h=peopleGear(skinBase(def),def,true)}catch(e){console.error('skin '+def.id,e);h=null}return SKIN_HI[def.id]=h};
makeLook=function(oid,player){const base=OUTFITS.find(o=>o.id===oid)||OUTFITS[0];if(base.def){const o={...skinBase(base.def),id:base.id,def:base.def,shared:true};o.mesh=skinLo(base.def);return o}
 const j=c=>c&&(player?c:c.map(v=>clamp(v*rnd(.82,1.15),0,1))),o={...base,shirt:j(base.shirt),pants:j(base.pants),vest:j(base.vest),pack:j(base.pack),hatC:j(base.hatC)};
 o.build=player?'m':Math.random()<.42?'f':'m';const f=o.build==='f';o.skin=player?SKIN[1]:pick(SKIN);o.hairC=player?HAIRC[1]:pick(HAIRC);o.eye=player?EYEC[1]:pick(EYEC);o.hairS=player?'short':pick(f?['long','pony','pony','bun','short','curly','braids']:['short','short','buzz','slick','curly','bald']);
 if(!player){o.beard=!f&&Math.random()<.25;o.stubble=!f&&Math.random()<.5;if(o.hat!=='helmet'&&Math.random()<.4)o.hat=pick(['none','cap','beanie'])}
 o.glider=o.acc;return o};
freeLook=function(o){if(!o||o.shared)return;for(const s of[o.mesh,o.hiMesh])if(s)for(const k of['torso','head','coat'])if(s[k])gl.deleteBuffer(s[k].b);o.mesh=o.hiMesh=null};
let dressN=0;// at most one new outfit is dressed per frame, so a match starts without a pause
function lookLo(o){if(!o.mesh){dressN--;o.mesh=peopleGear(o,null,false)}return o.mesh}
function dressQueue(){dressN=1;if(S&&S.units)for(const u of S.units)if(u.look&&!u.look.mesh&&!u.look.shared){lookLo(u.look);break}}
function lookHi(o){if(o.def)return skinHi(o.def)||o.mesh;if(o.hiMesh)return o.hiMesh;if(hiBudget<=0)return lookLo(o);hiBudget--;return o.hiMesh=peopleGear(o,null,true)}

// ---------- pose and draw
const BPAL=new Float32Array(32),BMAT=new Float32Array(160);
// smallest rotation that turns unit vector a into b, as a 4x4
function turn(a,b){const v=V3.cross(a,b),c=V3.dot(a,b),k=1/(1+Math.max(c,-.995));return M4.basis([0,0,0],[v[0]*v[0]*k+c,v[1]*v[0]*k+v[2],v[2]*v[0]*k-v[1]],[v[0]*v[1]*k-v[2],v[1]*v[1]*k+c,v[2]*v[1]*k+v[0]],[v[0]*v[2]*k+v[1],v[1]*v[2]*k-v[0],v[2]*v[2]*k+c])}
const inRot=(M,v)=>V3.norm([M[0]*v[0]+M[1]*v[1]+M[2]*v[2],M[4]*v[0]+M[5]*v[1]+M[6]*v[2],M[8]*v[0]+M[9]*v[1]+M[10]*v[2]]);
const shift=(x,y,z)=>M4.trs(x,y,z,0,0,0,1,1,1),at0=(M,p)=>{const Q=M.slice?M.slice():Float32Array.from(M);Q[12]=p[0];Q[13]=p[1];Q[14]=p[2];return Q};
const ARM0=[1,-1].map(s=>[s*BD.dir[0],BD.dir[1],0]),DOWN=[0,-1,0];
// bones 2..9 from joint positions: the parent's turn is carried down the limb so sleeves and trousers never twist
function limbBones(slot,F,rest,J0,J1,J2,r0,r1){const d1=inRot(F,V3.sub(J1,J0)),d2=inRot(F,V3.sub(J2,J1)),q1=turn(rest,d1),q2=M4.mul(turn(d1,d2),q1);BMAT.set(M4.mul(at0(M4.mul(F,q1),J0),shift(-r0[0],-r0[1],-r0[2])),slot*16);const Lw=M4.mul(F,q2);BMAT.set(M4.mul(at0(Lw,J1),shift(-r1[0],-r1[1],-r1[2])),(slot+2)*16);return Lw}
function handAt(W,fing,palm,grip,along=.072,back=.026){const Y=V3.mul(V3.norm(fing),-1);let Z=V3.sub(palm,V3.mul(Y,V3.dot(palm,Y)));Z=V3.norm(Z);const X=V3.cross(Y,Z);return M4.mul(W,M4.basis(V3.add(V3.add(grip,V3.mul(Y,along)),V3.mul(Z,-back)),X,Y,Z))}
/* gait: stride and cadence come from speed so a planted foot does not slide. st is the share of the cycle a foot is on the ground
   (walk about .6, sprint about .27, which leaves a flight phase); A is half the distance a planted foot travels under the body. */
// hips: walking rides over the planted leg (lowest at heel strike); running squats on the planted leg and rises in the flight between steps
const FALLA={exit:1.1,tumble:.35,arch:1.3,dive:.4,bank:.035,bankMax:.55,flutter:.045,ease:3}; // skydiving: tumble out of the bay, belly-down arch, head-down dive, bank into turns, wind flutter
const ANIM2={kick:20,stiff:420,damp:24,turnRate:1.7,turnA:.13,adsLean:.07,cheek:.16,lag:.03,accLean:.011}; // recoil spring, turning on the spot, aiming and gun lag
const GAIT={st:[.6,.27],run:[2,6.5],maxA:[.36,.46],rate:[.5,2.2],lift:[.08,.3],leg:.86,dip:.075,dipRun:.13,bank:.006,amp:[.04,.025],runBob:.55}; // amp: how far the hips rise above their lowest point in a step, walking and running (real people: about 4 cm and 2-3 cm on top of the run bounce)
function gaitOf(sp,cr){const r=smooth(GAIT.run[0],GAIT.run[1],sp),st=lerp(GAIT.st[0],GAIT.st[1],r),mA=lerp(GAIT.maxA[0],GAIT.maxA[1],r)*(1-.15*cr);
 const rate=clamp(sp*st/(2*mA),GAIT.rate[0]*smooth(.05,.8,sp),GAIT.rate[1]);return{r,st,rate,A:rate>0?Math.min(GAIT.maxA[1],sp*st/(2*rate)):0}}
function footPath(u,A,lift,st){u=((u%1)+1)%1;if(u<st){const t=u/st;return[A*(1-2*t),0,t<.18?-.32*(1-t/.18):t>.7?.75*(t-.7)/.3:0]}const v=(u-st)/(1-st),e=v*v*(3-2*v);return[-A+2*A*e,lift*Math.sin(Math.PI*Math.pow(v,.8)),lerp(.95,-.32,smooth(.1,.85,v))]}
// ---------- one-off motions, as keyframes [time 0..1, values...] eased with smoothstep between keys
function kfv(p,K){if(p<=K[0][0])return K[0].slice(1);for(let i=1;i<K.length;i++)if(p<=K[i][0]){const a=K[i-1],b=K[i],x=(p-a[0])/(b[0]-a[0]),e=x*x*(3-2*x);return a.slice(1).map((v,j)=>v+(b[j+1]-v)*e)}return K[K.length-1].slice(1)}
// pickaxe: quick wind-up over the shoulder, a hard strike down and through, a short hold, then recovery.
// values: lift, push forward, pitch (negative raises the head of the tool), sideways, yaw, torso twist, body lean
const ANIM_PICK=[[0,0,0,0,0,0,0,0],[.2,.3,-.06,-2.4,.02,.25,.3,-.06],[.38,.02,.15,1.05,-.04,-.15,-.3,.17],[.5,0,.12,.95,-.03,-.12,-.25,.14],[1,0,0,0,0,0,0,0]];
// reload, the gun: lower, cant to the side and tilt the magazine toward the off hand, hold, then come back. values: lift, push, pitch, roll, sideways
const ANIM_RELOAD=[[0,0,0,0,0,0],[.12,-.07,-.05,.34,.55,.03],[.84,-.06,-.04,.3,.5,.03],[1,0,0,0,0,0]];
let SHELL_MESH=null;const shellMesh=()=>SHELL_MESH||(SHELL_MESH=meshOf(m=>{m.add(pCyl(10),M4.trs(0,0,-.03,0,Math.PI/2,0,.0185,.06,.0185),[.62,.1,.08],32);m.add(pCyl(10),M4.trs(0,0,-.034,0,Math.PI/2,0,.0205,.016,.0205),[.8,.62,.3],33)},256)); // a 12-gauge shell: red hull, brass head
let MAG_MESH=null;const magMesh=()=>MAG_MESH||(MAG_MESH=meshOf(m=>{m.add(pRBox(.028,.15,.064,.008),M4.trs(0,-.07,0,0,0,0,1,1,1),[.13,.13,.14],33);m.add(pRBox(.032,.012,.07,.004),M4.trs(0,-.148,0,0,0,0,1,1,1),[.08,.08,.085],32)},256));
drawUnit=function(P,u,t,lod){const o=u.look;if(!o||!o.skin)return;const MDL=!!(o.model&&typeof modelReady==='function'&&modelReady(o)),rg=rigOf(o,MDL); // a converted character (and its own measurements) (skins/models.js) once its files have loaded
 const hi=lod===0,A=u.anim,st=u.state,dead=u.dead,sat=!!u.veh&&!dead,uyaw=sat?u.veh.yaw:u.yaw,w=u.slots&&u.slots[u.cur],wn=w?w.n:'pickaxe',g=GUN[wn],chan=st==='ground'&&u.chan&&!sat;
 const vx=u.mvx||u.vx||0,vz=u.mvz||u.vz||0,speed=Math.hypot(vx,vz),onG=st==='ground'&&!u.air&&!sat&&!dead;
 // eased values so changes of stance flow instead of snapping
 if(A.tt===undefined||t<A.tt){A.tt=t;A.sp=speed;A.cr=0;A.run=0;A.ad=0;A.cy=A.ph/6.28;A.mv=[0,1];A.air=0;A.tw=0;A.ly=u.yaw;A.yr=0;A.gt=gaitOf(speed,0)}
 const dt=Math.min(.1,t-A.tt);if(dt>0){A.tt=t;const E=(k,v,r)=>A[k]+=(v-A[k])*(1-Math.exp(-dt*r));E('sp',onG?speed:0,11);E('cr',u.crouch&&onG?1:0,13);E('run',onG&&speed>6.4&&!u.ads&&!(A.kick>.02)&&!u.cd&&!u.crouch?1:0,9);E('ad',u.ads?1:0,16);E('air',onG?0:1,14);A.gt=gaitOf(A.sp,A.cr);A.cy+=A.gt.rate*dt;{let dy=uyaw-(A.ly??uyaw);while(dy>Math.PI)dy-=Math.PI*2;while(dy<-Math.PI)dy+=Math.PI*2;A.ly=uyaw;E('yr',onG?clamp(dy/dt,-6,6):0,8)}if(speed>.4){const c=Math.cos(uyaw),s=Math.sin(uyaw),lx=(vx*c-vz*s)/speed,lz=(vx*s+vz*c)/speed,k=1-Math.exp(-dt*10);A.mv=[A.mv[0]+(lx-A.mv[0])*k,A.mv[1]+(lz-A.mv[1])*k]}}
 // events that start one-off motions: landing (with how hard), weapon swap, reload length, each shot's recoil roll
 if(dt>0){const vy=A.py===undefined?0:(u.y-A.py)/dt;A.py=u.y;A.vy=(A.vy||0)+(clamp(vy,-30,20)-(A.vy||0))*(1-Math.exp(-dt*12));const flying=!onG&&!sat&&!dead;if(flying)A.vyl=A.vy;
  if(onG&&A.wasAir&&(A.vyl||0)<-2.5){A.land=1;A.landK=clamp(-A.vyl/13,.3,1)}A.wasAir=flying?1:0;A.land=Math.max(0,(A.land||0)-dt*3.1);
  if(A.wc!==u.cur){if(A.wc!==undefined)A.swc=1;A.wc=u.cur}A.swc=Math.max(0,(A.swc||0)-dt*3.6);
  const hpN=(u.hp||0)+(u.sh||0);if(A.hpL!==undefined&&hpN<A.hpL-1&&!dead){A.hit=1;A.hk=Math.random()*2-1}A.hpL=hpN;A.hit=Math.max(0,(A.hit||0)-dt*4.5);
  if(dead&&A.dside===undefined)A.dside=Math.random()<.5?-1:1;if(!dead)A.dside=undefined;
  if((u.rl||0)>(A.rlL||0)+.05)A.rlM=u.rl;A.rlL=u.rl||0;if((A.kick||0)>(A.kp||0)+.3){A.kr=Math.random()*2-1;A.rv=(A.rv||0)+ANIM2.kick*(g?g.pel||/Sniper|Revolver|DMR/.test(g.cls)?1.7:g.hand?1.15:g.auto?.8:1.1:1)}A.kp=A.kick||0;
  // recoil is a damped spring: the gun drives back into the shoulder, overshoots a little forward and settles
  for(let n=Math.ceil(dt/.008),h=dt/n,i=0;i<n;i++){A.rv=(A.rv||0)+(-ANIM2.stiff*(A.rs||0)-ANIM2.damp*(A.rv||0))*h;A.rs=(A.rs||0)+A.rv*h}
  const acc=(A.sp-(A.spL??A.sp))/dt;A.spL=A.sp;A.ac=(A.ac||0)+(clamp(acc,-25,25)-(A.ac||0))*(1-Math.exp(-dt*6));
  A.tk=(A.tk||0)+((onG&&!sat?smooth(.9,2.6,Math.abs(A.yr||0))*(1-smooth(.4,1.4,A.sp)):0)-(A.tk||0))*(1-Math.exp(-dt*8));if(A.tk>.02)A.cy+=A.tk*ANIM2.turnRate*dt}
 const inAir=!onG&&!sat&&!dead&&st!=='fall'&&st!=='glide',PK=!g&&A.swing>0&&!sat&&!dead&&!chan?kfv(1-A.swing,ANIM_PICK):null,LD=onG&&A.land>0?Math.sin(Math.PI*Math.min(1,(1-A.land)*1.25+.12))*(A.landK||.5):0;
 const mv=A.mv,cr=A.cr,go=smooth(.15,1.6,A.sp),runK=smooth(3.5,7.5,A.sp);let rx=0,rzF=0,fx=1,dv=0,fl=0;if(st==='fall'){fx=u.exitT!=null?clamp((t-u.exitT)/FALLA.exit,0,1):1;A.dv=(A.dv||0)+((u.dive?1:0)-(A.dv||0))*Math.min(1,dt*FALLA.ease);dv=A.dv;
  const cy=Math.cos(uyaw),sy=Math.sin(uyaw),lv=(u.vx||0)*cy-(u.vz||0)*sy;A.fb=(A.fb||0)+(clamp(-lv*FALLA.bank,-FALLA.bankMax,FALLA.bankMax)*fx-(A.fb||0))*Math.min(1,dt*2.5);
  fl=FALLA.flutter*(1+dv*1.5);const e=1-Math.pow(1-fx,3),ob=fx<1?Math.sin(fx*Math.PI)*.25:0; // out of the bay: upright, rolling forward into the arch with a little overshoot
  rx=lerp(.2,FALLA.arch,e)+ob+dv*FALLA.dive+Math.sin(t*7.3)*fl*.5;rzF=A.fb+(1-fx)*Math.sin(t*8.5+(u.id||0))*FALLA.tumble+Math.sin(t*5.9+(u.id||0))*fl}const fallT=dead?Math.min(1,(t-u.deathT)*2.2):0;if(dead)rx=-1.5*(1-(1-fallT)*(1-fallT));
 const R=sat?M4.mul(u.veh.M,(sp=>shift(sp[0],sp[1]-.62,sp[2]))(u.seat?u.veh.T.pseats[u.seat-1]:u.veh.T.seat)):st==='fall'?M4.mul(M4.trs(u.x,u.y+1,u.z,uyaw,rx,rzF,1,1,1),shift(0,-1,0)):M4.trs(u.x,u.y+(dead?.12*fallT:0),u.z,uyaw+(dead?(A.dside||1)*.5*fallT:0),rx*(dead?.92:1),dead?(A.dside||1)*.42*fallT*fallT:0,1,1,1);
 const GT=A.gt||gaitOf(A.sp,cr),cyc=A.cy,bob=(()=>{if(!onG||GT.A<.01)return 0;let reach=9,comp=0,down=0;const a0=rg.an+.025,gl=rg.gLeg,low=a0+Math.sqrt(Math.max(0,gl*gl-GT.A*GT.A));
  for(const ofs of[0,.5]){const q=(((cyc+ofs)%1)+1)%1;if(q<GT.st){const x=GT.A*(1-2*q/GT.st);reach=Math.min(reach,a0+Math.sqrt(Math.max(0,gl*gl-x*x)));comp=Math.max(comp,Math.sin(Math.PI*q/GT.st));down=1}}
  const walk=Math.max(-lerp(GAIT.dip,GAIT.dipRun,GT.r),Math.min(0,reach-rg.stand,low+lerp(GAIT.amp[0],GAIT.amp[1],GT.r)-rg.stand)),run=(down?-.035*comp:.03)*go*GAIT.runBob;return walk+run*GT.r})(),br=Math.sin(t*1.7+(u.id||0)*1.3+A.ph*.01),gun=!!g&&!sat&&!chan&&!dead&&(st==='ground'||st==='air');
 const hipY=sat?.62:rg.stand-(cr*.33+LD*.15)*rg.legK+bob-.02*runK-(onG&&gun?.012:0),aim=dead||sat?0:clamp(u.pitch,-1.1,1.1);let lean=onG?(.05+.2*runK*mv[1])*go:0;if(sat)lean=u.veh.T.lean;if(st==='glide')lean=-.05;lean+=(gun&&onG?ANIM2.adsLean*A.ad:0)+(onG?clamp((A.ac||0)*ANIM2.accLean,-.14,.16)*(1-cr*.5):0)+cr*.3+LD*.24+(PK?PK[6]:0)+(inAir?.06+.08*clamp(A.vy/7,-1,1):0);
 const hipYaw=onG?go*.16*Math.sin(cyc*2*Math.PI)*mv[1]+(gun&&!go?0:0):0,tw=gun?-.42*(1-.55*A.run):0,wsh=onG?Math.sin(t*.55+(u.id||0)*2.1)*.014*(1-go)*(1-cr):0,F=M4.mul(R,M4.trs(wsh,hipY,0,hipYaw+tw*.35*(1-go),lean*.35,go*.035*Math.sin(cyc*2*Math.PI),1,1,1));
 const hE=A.hit>0?Math.sin(Math.PI*(1-A.hit))*(dead?0:1):0,sl=onG?-mv[0]*go*.075*(1-cr*.5)+wsh*-1.2-clamp((A.yr||0)*A.sp*GAIT.bank,-.13,.13):0;
 const U=M4.mul(R,M4.trs(wsh,hipY,0,hE*.12*(A.hk||0),lean-aim*.42-hE*.1,sl,1,1,1)),C=M4.mul(U,M4.trs(0,0,0,tw-hipYaw*.9*(gun?.3:1)+(PK?PK[5]:0)+hE*.22*(A.hk||0),.012*br+(gun?-.06*clamp(A.rs||0,-.6,1.8):0)-hE*.2,-go*.03*Math.sin(cyc*2*Math.PI),1+.004*br,1,1+.008*br));
 BMAT.set(M4.mul(F,shift(0,-rg.hip,0)),0);BMAT.set(M4.mul(C,shift(0,-rg.hip,0)),16);
 // ---- legs
 const pose=(side)=>{if(sat)return[1.42,1.5];if(st==='fall'){const kick=(1-fx)*Math.sin(t*9+side*1.7)*.5,w=Math.sin(t*11.3+side*2.1)*fl*2;return[lerp(-.3,-.06,dv)+kick*.6+w,lerp(1.35,.12,dv)+kick+w*.6]}if(st==='glide')return side>0?[.22,.4]:[.05,.3];if(dead)return side>0?[.12,.35]:[-.05,.12];
  // jump: drive one knee up and trail the other on the way up, tuck at the top, reach for the ground coming down
  const r=smooth(-7,4,A.vy||0),ap=clamp(1-Math.abs(A.vy||0)/6,0,1)*.6;return side>0?[lerp(.4,.8,r)+ap*.25,lerp(.5,1.3,r)+ap*.4]:[lerp(.14,-.3,r)+ap*.3,lerp(.42,.28,r)+ap*.5]};
 const flat=onG&&hi&&typeof ground==='function'&&Math.abs(ground(u.x,u.z)-u.y)<.12;
 for(const side of[1,-1]){const hip=M4.pt(F,[side*rg.hx,-.025,0]);let knee,ank,fp,fy=0,toe=side*.12;
  if(onG){const tk=A.tk||0,ts=Math.sign(A.yr||0),mvL=tk>.02?[mv[0]*(1-tk),mv[1]*(1-tk)+(side>0?-ts:ts)*tk]:mv, /* turning on the spot: one foot steps forward, the other back */ph=footPath(cyc+(side>0?0:.5),GT.A+tk*ANIM2.turnA,lerp(GAIT.lift[0],GAIT.lift[1],GT.r)*Math.max(go,tk*.55)*(1-cr*.4),tk>.02?lerp(GT.st,.55,tk):GT.st),sx=gun?(side>0?.02:.05):.012,sz=(gun?(side>0?.13:-.13):side*.02)*(1-go);
   const p=[side*(rg.hx+sx*(1-go)+cr*.05)+mvL[0]*ph[0],rg.an+ph[1],sz+mvL[1]*ph[0]+(cr*(side>0?.16:-.16))*(1-go*.6)];ank=M4.pt(R,p);if(flat)ank[1]+=clamp(ground(ank[0],ank[2])-u.y,-.22,.22)*(1-ph[1]*2);fp=ph[2]*go*(mv[1]>-.2?1:-.4)+(cr&&side<0?.5*cr*(1-go):0);if(fp>0)ank[1]+=fp*.07;toe=side*(gun&&side<0?.42:.14)*(1-go)+side*.06;
   const D=V3.sub(ank,hip),l=V3.len(D);if(l>rg.reach)ank=V3.add(hip,V3.mul(D,rg.reach/l));knee=ik(hip,ank,rg.th,rg.sh,M4.vec(R,[side*.16+cr*side*.25,0,1]))[0]}
  else{const[s,k]=pose(side),sp=st==='fall'?lerp(.42,.07,dv):sat?.12:.05,td=M4.vec(R,V3.norm([side*sp,-Math.cos(s),Math.sin(s)])),sd=M4.vec(R,V3.norm([side*sp*.5,-Math.cos(s-k),Math.sin(s-k)]));knee=V3.add(hip,V3.mul(td,rg.th));ank=V3.add(knee,V3.mul(sd,rg.sh));fp=rx+(sat?.05:(k-s)*.8+.2)}
  limbBones(side>0?6:7,F,DOWN,hip,knee,ank,[side*rg.hx,rg.hy,0],[side*rg.kn0[0],rg.kn0[1],0]);u._f=u._f||{};const Bm=M4.trs(ank[0],ank[1],ank[2],uyaw+toe,fp,0,1,1,1);if(!MDL)drawMesh(P,bootMesh(hi,lod>1),Bm,o.boots)}
 // ---- weapon and hands
 const kick=clamp(A.rs||0,-.6,1.8),run=A.run,ad=A.ad,arc=Math.sin(Math.PI*clamp(ad,0,1)),lagY=clamp(-(A.yr||0)*ANIM2.lag,-.13,.13);let Wm=null,HR=null,HL=null,gripR=true,gripL=true,foodN=null;const sway=go*(1-ad*.7);
 if(sat){if(g){let dy=u.yaw-uyaw;while(dy>Math.PI)dy-=Math.PI*2;while(dy<-Math.PI)dy+=Math.PI*2;Wm=M4.mul(U,M4.trs(-.16,.42,.3-kick*.06,clamp(dy,-1.9,1.9),-clamp(u.pitch,-.9,.9)*.8-kick*.2,0,1,1,1))}
  const sM=u.seat?null:u.veh.stM,h=u.veh.T.hands;if(sM){HR=handAt(sM,[0,.35,1],[.5,-1,.2],[-h,0,0]);HL=handAt(sM,[0,.35,1],[-.5,-1,.2],[h,0,0])}else{HR=handAt(U,[.1,-.35,1],[0,-1,-.2],[-.17,.13,.36],.05,.03);HL=handAt(U,[-.1,-.35,1],[0,-1,-.2],[.17,.13,.36],.05,.03);gripR=gripL=false}}
 else if(dead){HR=handAt(C,[-.7,-.75,0],[.3,-.3,1],[-.5,.14,.02]);HL=handAt(C,[.75,-.45,0],[-.3,-.3,1],[.55,.24,.02]);gripR=gripL=false}
 else if(st==='fall'){const fa=(1-fx),wv=k=>Math.sin(t*12.7+k)*fl*1.5,hp=sd=>[sd*lerp(.58,.3,dv)+fa*Math.sin(t*8+sd)*.25+wv(sd),lerp(.72,-.28,dv)+fa*Math.sin(t*9.5+sd*2)*.3+wv(sd+1),lerp(.26,-.22,dv)+wv(sd+2)];
  HR=handAt(U,[-1,.12,0],[0,-.2,1],hp(-1));HL=handAt(U,[1,.12,0],[0,-.2,1],hp(1));gripR=gripL=false}
 else if(st==='glide'){HR=handAt(U,[0,1,.35],[0,-.3,1],[-.26,1.0,.06]);HL=handAt(U,[0,1,.35],[0,-.3,1],[.26,1.0,.06])}
 else if(chan&&u.chan.k==='food'&&typeof FOOD!=='undefined'&&FOOD[u.chan.food]){foodN=u.chan.food;HR=foodPose(U,u.chan,FOOD[foodN]);gripR=true;HL=handAt(U,[.08,-1,.05],[-1,0,.1],[.25,.02,.07]);gripL=false}
 else if(chan){const q=Math.sin(t*5)*.015;HL=handAt(U,[-.7,.1,.5],[0,1,0],[.05,.27+q,.31]);HR=handAt(U,[.7,-.1,.6],[.2,-1,0],[-.03,.33-q,.33]);gripR=false}
 else if(!g){const K=PK||[0,0,0,0,0,0,0],on=PK?1:0,s2=Math.sin(cyc*2*Math.PI)*go*(1-on*.8),se=(A.swc||0)**2;Wm=M4.mul(U,M4.trs(-.23+K[3],.2+K[0]+Math.abs(s2)*.02-se*.25,.24+s2*.1+K[1],.12*(1-on)+K[4],.15+K[2]+s2*.15+se*.9,0,1,1,1));
  // the free arm swings back to balance the strike
  HL=handAt(U,[.02,-.92,.3+s2*-.55],[-1,0,.1],[.285+K[5]*.15,-.02+Math.abs(s2)*.1*runK+K[0]*.25,.07-s2*(.16+.12*runK)-K[5]*.35]);gripL=false}
 else{const b2=Math.sin(cyc*4*Math.PI)*.012*sway,b1=Math.sin(cyc*2*Math.PI)*.02*sway,hand=g.hand,rp=u.rl>0&&A.rlM>0?clamp(1-u.rl/A.rlM,0,1):-1,RK=rp>=0?kfv(rp,ANIM_RELOAD):[0,0,0,0,0],sw=A.swc||0,se=sw*sw*(3-2*sw),rn=run*(rp>=0?.3:1);
  Wm=M4.mul(U,M4.trs(lerp(-.1,-.055,ad)+b1+rn*.05+RK[4]-lagY*.25+Math.sin(cyc*2*Math.PI)*.008*go*(1-ad*.6),lerp(.385,.505,ad)+b2+.004*br+.005*br*(1-go)-rn*.075+RK[0]-se*.3-arc*.02,(hand?.4:.255)-kick*(hand?.05:.075)-rn*(hand?.12:.02)+RK[1]-se*.08,rn*(hand?.15:.75)+lagY,-aim*.56-kick*(hand?.3:.15)+rn*(hand?.75:.42)+RK[2]+se*1.1,rn*(hand?0:-.25)+RK[3]+kick*.07*(A.kr||0)+arc*(hand?.05:.14)+lagY*.5,1,1,1))}
 // a converted character with its own arms: the gun stays at its right shoulder (a pistol or the pickaxe, held at arm's length, comes in with shorter arms),
 // and hands held against the body (gliding, falling, dead, riding along) keep their pose at its arm length
 if(rg!==RIG0){const sD=q=>M4.pt(C,[q*BD.sx,BD.sy-BD.hip,0]),sR=q=>M4.pt(C,[q*rg.sx,rg.sy-rg.hip,rg.sz]),rgFit=(M,q,k)=>{if(!M)return M;const a=sD(q),b=sR(q),Q=M.slice();for(let c=0;c<3;c++)Q[12+c]=b[c]+(M[12+c]-a[c])*k;return Q};
  if(Wm)Wm=rgFit(Wm,-1,!g||g.hand?rg.armK:1);if(!(sat&&!u.seat&&u.veh.stM)){if(!foodN)HR=rgFit(HR,-1,rg.armK);HL=rgFit(HL,1,rg.armK)}}
 if(Wm){HR=handAt(Wm,[.12,-.3,1],[1,0,.12],[0,-.05,-.012]);if(g&&!(sat&&(g.hand||!u.seat))){const h=g.hold;HL=g.hand?handAt(Wm,[-.22,-.35,1],[-1,.15,.1],[.012,-.062,.012],.066,.03):handAt(Wm,[-.62,.12,.75],[.1,1,.05],[h[0],h[1]-.005,h[2]],.056,.03)}}
 // reload, the off hand: grip → magazine → pull it out and down → pouch on the belt → seat the new one → charging handle → grip
 let magAt=null,shellAt=null;
 // shotguns load shell by shell: pouch on the belt -> loading port under the receiver -> thumb it in, four times
 if(Wm&&g&&!sat&&!dead&&!chan&&u.rl>0&&A.rlM>0&&g.pel&&!g.hand){const rp=clamp(1-u.rl/A.rlM,0,1),h=g.hold,Wp=q=>M4.pt(Wm,q),n=4,q=clamp((rp-.1)/.8,0,1)*n,f=q-Math.min(n-1,Math.floor(q)),pouch=M4.pt(U,[.2,-.03,.13]),port=Wp([0,-.045,.12]),E2=x=>x*x*(3-2*x);
  let pos;if(rp<.1)pos=V3.add(Wp(h),V3.mul(V3.sub(port,Wp(h)),E2(rp/.1)));else if(rp>.9)pos=V3.add(port,V3.mul(V3.sub(Wp(h),port),E2((rp-.9)/.1)));
  else pos=f<.4?V3.add(port,V3.mul(V3.sub(pouch,port),E2(f/.4))):f<.85?V3.add(pouch,V3.mul(V3.sub(port,pouch),E2((f-.4)/.45))):V3.add(port,V3.mul(M4.vec(Wm,[0,0,1]),.03*Math.sin(Math.PI*(f-.85)/.15)));
  HL=(HL||handAt(Wm,[-.62,.12,.75],[.1,1,.05],h,.056,.03)).slice();HL[12]=pos[0];HL[13]=pos[1];HL[14]=pos[2];gripL=true;if(rp>.1&&rp<.9&&f>.22&&f<.92)shellAt=pos}
 else if(Wm&&g&&!sat&&!dead&&!chan&&u.rl>0&&A.rlM>0&&!g.rocket){const rp=clamp(1-u.rl/A.rlM,0,1),mg=g.hand?[0,-.15,-.01]:[0,-.13,.1],h=g.hold,Wp=q=>M4.pt(Wm,q);
  const K=[[0,Wp(h)],[.14,Wp(mg)],[.27,Wp([mg[0]+.03,mg[1]-.17,mg[2]-.05])],[.43,M4.pt(U,[.21,-.02,.13])],[.6,Wp([mg[0],mg[1]-.07,mg[2]])],[.7,Wp(mg)],[.83,Wp(g.hand?[-.02,.05,-.06]:[.035,.07,-.04])],[1,Wp(h)]];
  let i=1;while(i<K.length-1&&rp>K[i][0])i++;const a=K[i-1],b=K[i],x=clamp((rp-a[0])/(b[0]-a[0]),0,1),e=x*x*(3-2*x),pos=V3.add(a[1],V3.mul(V3.sub(b[1],a[1]),e));
  HL=HL||handAt(Wm,[-.62,.12,.75],[.1,1,.05],h,.056,.03);HL=HL.slice();HL[12]=pos[0];HL[13]=pos[1];HL[14]=pos[2];gripL=true;if(rp>.15&&rp<.69)magAt=pos}
 const sideV=M4.vec(R,[1,0,0]),fwdV=M4.vec(R,[0,0,1]),dnV=M4.vec(R,DOWN),col=o.gloves||o.skin;
 for(const side of[1,-1]){const Hm=side>0?HL:HR,up=side>0?gripL:gripR,sh=M4.pt(C,[side*rg.sx,rg.sy-rg.hip,rg.sz]),pole=st==='glide'||st==='fall'?V3.add(V3.mul(sideV,side),V3.mul(fwdV,-.4)):V3.add(V3.add(dnV,V3.mul(sideV,side*(side>0?.35:.62))),V3.mul(fwdV,-.15));
  let tH=[Hm[12],Hm[13],Hm[14]];
  // the support hand on a long gun: if the arm cannot reach the fore grip, it holds the gun further back (up to 32 cm), not in the air in front of it
  if(side>0&&Wm&&g&&!g.hand&&gripL&&!(u.rl>0&&A.rlM>0)){const ax=V3.norm(M4.vec(Wm,[0,0,-1])),d=V3.sub(tH,sh),Rr=(rg.ua+rg.fa)*.985,dl=V3.len(d);
   if(dl>Rr){const b=V3.dot(d,ax),disc=b*b-(dl*dl-Rr*Rr);tH=V3.add(tH,V3.mul(ax,clamp(disc>=0?-b-Math.sqrt(disc):-b,0,.32)))}}
  const[E,H]=ik(sh,tH,rg.ua,rg.fa,pole);limbBones(side>0?2:3,C,ARM0[side>0?0:1],sh,E,H,[side*rg.sh0[0],rg.sh0[1],rg.sh0[2]],[side*rg.el0[0],rg.el0[1],rg.el0[2]]);
  if(lod<2){const M=at0(Hm,H);drawMesh(P,handMesh(up?'grip':'open',!!o.gloves,side<0,hi),M,col);if(side<0&&foodN)drawFoodHeld(P,foodN,M4.mul(M,foodInHand()))}}
 // ---- body: one draw, colours and fabrics from the outfit
 if(MDL)drawModelBody(P,o,lod);else{const pal=[[o.shirt,o.shirtM],[o.pants,o.pantsM],[o.skin,12],[dim(o.shirt,.86),o.shirtM]];pal.forEach(([c,mt],i)=>{BPAL[i*4]=c[0];BPAL[i*4+1]=c[1];BPAL[i*4+2]=c[2];BPAL[i*4+3]=mt});
  if(P.U.uB)gl.uniformMatrix4fv(P.U.uB.l,false,BMAT);if(P.U.uPal)gl.uniform4fv(P.U.uPal.l,BPAL);gl.uniform1f(P.U.uSk.l,1);drawMesh(P,bodyMesh(o.build||'m',o.sleeves!==false,hi,lod>1,o.pantsM===24),ID4);gl.uniform1f(P.U.uSk.l,0)}
 const rlK=u.rl>0&&A.rlM>0&&gun?Math.sin(Math.PI*clamp(1-u.rl/A.rlM,0,1)):0,HEADM=M4.mul(U,M4.trs(gun?-.018*ad:0,.698-(gun?.012*ad:0),.02,-hipYaw*.2,-aim*.36-lean*.75+(gun?.07*ad+.32*rlK+.05*clamp(A.rs||0,0,1.5):0),gun?-ANIM2.cheek*ad:0,.94,.94,.94));
 const mesh=MDL?null:hi?lookHi(o):lookLo(o);if(mesh){drawMesh(P,mesh.torso,C);if(mesh.coat){const s2=Math.abs(Math.sin(cyc*2*Math.PI))*go;drawMesh(P,mesh.coat,M4.mul(C,M4.mul(M4.trs(0,.08,0,0,-(sat?1.2:s2*.35)-lean*.6,0,1,1,1+s2*.3),shift(0,-.08,0))))}
 drawMesh(P,mesh.head,HEADM)}
 if(o.mask&&typeof drawMask==='function')drawMask(P,o,MDL?null:HEADM,lod);
 if(shellAt&&lod<2){const M=Wm.slice();M[12]=shellAt[0];M[13]=shellAt[1]-.012;M[14]=shellAt[2];drawMesh(P,shellMesh(),M)}
 if(magAt&&lod<2){const M=Wm.slice();M[12]=magAt[0];M[13]=magAt[1]-.02;M[14]=magAt[2];drawMesh(P,magMesh(),M)}
 if(Wm&&!dead){drawMesh(P,(lod>1?MB.wl:MB.w)[wn],Wm);const ac=(lod>1?MB.accl:MB.acc)[wn];if(ac){const rc=g?RAR[w.r||0].c:[.18,.75,.7];drawMesh(P,ac,Wm,[.16+rc[0]*.22,.16+rc[1]*.22,.17+rc[2]*.22])}} // rarity shows as a faint painted mark on the gun in hand; menu icons keep the full colour
 if(st==='glide'&&!dead)drawMesh(P,MB.glider,M4.mul(R,shift(0,3.4,0)),o.glider)};
installSkins=function(){for(const d of SKINS)if(!OUTFITS.some(o=>o.id===d.id))OUTFITS.push({...d.base,id:d.id,name:d.name,rarity:d.rarity,tag:d.tag,def:d});for(const h of[true,false]){bodyMesh('m',true,h);bootMesh(h)}bootMesh(false,true);for(const k of['m','f'])for(const q of[true,false])bodyMesh(k,q,false,true);bodyMesh('f',true,false);bodyMesh('m',false,false);bodyMesh('f',false,false);warmPeople()};

function warmPeople(){const Q=[],seen=new Set();for(const o of OUTFITS)for(const k of o.def?['m']:['m','f'])for(const hi of[false,true]){const b=o.def?skinBase(o.def):o,fl=gearFlags(o.def?{...b,def:1}:b),key=gearKey(k,fl,hi);if(!seen.has(key)){seen.add(key);Q.push([hi?1:0,()=>gearClay(k,fl,key,hi)])}}
 for(const k of['m','f'])for(const s of[true,false])Q.push([1,()=>bodyMesh(k,s,true)],[1,()=>bodyMesh(k,s,true,false,true)],[0,()=>bodyMesh(k,s,false,false,true)]);for(const f of[false,true])Q.push([1,()=>headClay(f,true)]);for(const h in HS)Q.push([1,()=>hairClay(h,true)],[0,()=>hairClay(h,false)]);for(const g of[false,true])for(const r of[false,true])for(const p of['grip','open'])Q.push([1,()=>handMesh(p,g,r,true)],[0,()=>handMesh(p,g,r,false)]);
 for(const f of[false,true])Q.push([0,()=>headClay(f,false)]);for(const h of['beanie','cap','helmet','bandana'])for(const hi of[false,true])Q.push([hi?1:0,()=>{const m=new Mesh(8192);hats(bk(m),m,{hat:h,hatC:WHITE,hairC:WHITE,acc:WHITE},hi)}]);
 if(typeof helmWarm==='function')helmWarm(Q);Q.sort((a,b)=>a[0]-b[0]);const step=()=>{const q=Q.shift();if(!q)return;try{q[1]()}catch(e){console.error('warm',e)}setTimeout(step,S&&S.units&&!document.getElementById('menu').offsetParent?120:25)};setTimeout(step,600)}
