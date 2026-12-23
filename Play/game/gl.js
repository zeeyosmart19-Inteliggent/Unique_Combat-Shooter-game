'use strict';
/* UNIQUE COMBAT · browser prototype · rendering core.
   Raw WebGL 2, no libraries. Every model, texture and sound is generated in code (original art). */
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.floor(Math.random()*a.length)];
let _sd=1;const srand=s=>{_sd=s>>>0},srnd=()=>{_sd=(_sd+0x6D2B79F5)>>>0;let t=_sd;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296},srn=(a,b)=>a+srnd()*(b-a),spick=a=>a[Math.floor(srnd()*a.length)];
const V3={add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul:(a,s)=>[a[0]*s,a[1]*s,a[2]*s],dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len:a=>Math.hypot(a[0],a[1],a[2]),norm:a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l]},
 lerp:(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]};

// ---------- gradient noise (seeded, so the island is the same every match)
const PERM=new Uint8Array(512);{srand(1337);const p=[];for(let i=0;i<256;i++)p.push(i);for(let i=255;i>0;i--){const j=Math.floor(srnd()*(i+1)),t=p[i];p[i]=p[j];p[j]=t}for(let i=0;i<512;i++)PERM[i]=p[i&255]}
function gr(h,x,y){switch(h&7){case 0:return x+y;case 1:return y-x;case 2:return x-y;case 3:return -x-y;case 4:return x;case 5:return -x;case 6:return y;default:return -y}}
function noise2(x,y){const X=Math.floor(x),Y=Math.floor(y),xf=x-X,yf=y-Y,xi=X&255,yi=Y&255,u=xf*xf*xf*(xf*(xf*6-15)+10),v=yf*yf*yf*(yf*(yf*6-15)+10),A=PERM[xi]+yi,B=PERM[xi+1]+yi;
 const n00=gr(PERM[A],xf,yf),n10=gr(PERM[B],xf-1,yf),n01=gr(PERM[A+1],xf,yf-1),n11=gr(PERM[B+1],xf-1,yf-1),a=n00+u*(n10-n00),b=n01+u*(n11-n01);return(a+v*(b-a))*.7}
function fbm(x,y,o=5){let s=0,a=.5,f=1;for(let i=0;i<o;i++){s+=a*noise2(x*f,y*f);f*=2.03;a*=.5}return s}

// ---------- 4x4 matrices, column-major
const M4={
 id(){const m=new Float32Array(16);m[0]=m[5]=m[10]=m[15]=1;return m},
 mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++){const b0=b[c*4],b1=b[c*4+1],b2=b[c*4+2],b3=b[c*4+3];for(let r=0;r<4;r++)o[c*4+r]=a[r]*b0+a[4+r]*b1+a[8+r]*b2+a[12+r]*b3}return o},
 persp(fy,asp,n,f){const t=1/Math.tan(fy/2),m=new Float32Array(16);m[0]=t/asp;m[5]=t;m[10]=(f+n)/(n-f);m[11]=-1;m[14]=2*f*n/(n-f);return m},
 ortho(l,r,b,t,n,f){const m=M4.id();m[0]=2/(r-l);m[5]=2/(t-b);m[10]=-2/(f-n);m[12]=-(r+l)/(r-l);m[13]=-(t+b)/(t-b);m[14]=-(f+n)/(f-n);return m},
 look(e,c,up=[0,1,0]){const z=V3.norm(V3.sub(e,c));let x=V3.cross(up,z);if(V3.len(x)<1e-6)x=[1,0,0];x=V3.norm(x);const y=V3.cross(z,x),m=new Float32Array(16);
  m[0]=x[0];m[4]=x[1];m[8]=x[2];m[1]=y[0];m[5]=y[1];m[9]=y[2];m[2]=z[0];m[6]=z[1];m[10]=z[2];m[12]=-V3.dot(x,e);m[13]=-V3.dot(y,e);m[14]=-V3.dot(z,e);m[15]=1;return m},
 // translate * rotY * rotX * rotZ * scale.  rotY(a) turns +Z toward +X; rotX(a>0) tips +Z downward.
 trs(x,y,z,ry,rx,rz,sx,sy,sz){const cy=Math.cos(ry),sny=Math.sin(ry),cx=Math.cos(rx),snx=Math.sin(rx),cz=Math.cos(rz),snz=Math.sin(rz);
  const a00=cy,a01=sny*snx,a02=sny*cx,a11=cx,a12=-snx,a20=-sny,a21=cy*snx,a22=cy*cx;
  const r00=a00*cz+a01*snz,r01=-a00*snz+a01*cz,r10=a11*snz,r11=a11*cz,r20=a20*cz+a21*snz,r21=-a20*snz+a21*cz,m=new Float32Array(16);
  m[0]=r00*sx;m[1]=r10*sx;m[2]=r20*sx;m[4]=r01*sy;m[5]=r11*sy;m[6]=r21*sy;m[8]=a02*sz;m[9]=a12*sz;m[10]=a22*sz;m[12]=x;m[13]=y;m[14]=z;m[15]=1;return m},
 basis(o,X,Y,Z){const m=new Float32Array(16);m[0]=X[0];m[1]=X[1];m[2]=X[2];m[4]=Y[0];m[5]=Y[1];m[6]=Y[2];m[8]=Z[0];m[9]=Z[1];m[10]=Z[2];m[12]=o[0];m[13]=o[1];m[14]=o[2];m[15]=1;return m},
 pt(m,p){return[m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]]},
 vec(m,p){return[m[0]*p[0]+m[4]*p[1]+m[8]*p[2],m[1]*p[0]+m[5]*p[1]+m[9]*p[2],m[2]*p[0]+m[6]*p[1]+m[10]*p[2]]},
 nm(m){const a=m[0],b=m[1],c=m[2],d=m[4],e=m[5],f=m[6],g=m[8],h=m[9],i=m[10],o=new Float32Array(9);
  o[0]=e*i-h*f;o[3]=-(b*i-h*c);o[6]=b*f-e*c;o[1]=-(d*i-g*f);o[4]=a*i-g*c;o[7]=-(a*f-d*c);o[2]=d*h-g*e;o[5]=-(a*h-g*b);o[8]=a*e-d*b;return o}
};
const ID4=M4.id(),ID3=M4.nm(ID4),WHITE=[1,1,1];

// ---------- GL context
const cv=$('gl');const gl=cv.getContext('webgl2',{antialias:false,powerPreference:'high-performance'});
if(!gl){document.body.innerHTML='<p style="padding:40px;font:18px sans-serif">This browser cannot run WebGL 2, which the game needs. Please update it, or try Chrome, Edge, Firefox or Safari 15 and newer.</p>';throw new Error('no webgl2')}

// ---------- mesh builder: 24-byte vertices (pos f32x3, normal i8x4, colour u8x4 with wind-sway in alpha, then material, u, v, leaf layer as u8)
// a mesh may own a second mesh, .leaf, for alpha-tested foliage cards that need their own shader
const ORD_N=[0,1,2],ORD_F=[0,2,1];
class Mesh{
 constructor(cap=8192){this.n=0;this.ab=null;this.grow(cap)}
 grow(c){const ab=new ArrayBuffer(c*24);if(this.ab)new Uint8Array(ab).set(new Uint8Array(this.ab,0,this.n*24));this.ab=ab;this.f=new Float32Array(ab);this.i8=new Int8Array(ab);this.u8=new Uint8ClampedArray(ab);this.cap=c}
 v(p,n,c,mat,sw,tu=0,tv=0,ly=0){if(this.n>=this.cap)this.grow(this.cap*2);const o=this.n*6,b=this.n*24,f=this.f,i=this.i8,u=this.u8;
  f[o]=p[0];f[o+1]=p[1];f[o+2]=p[2];i[b+12]=Math.round(n[0]*127);i[b+13]=Math.round(n[1]*127);i[b+14]=Math.round(n[2]*127);u[b+16]=c[0]*255;u[b+17]=c[1]*255;u[b+18]=c[2]*255;u[b+19]=sw*255;u[b+20]=mat;u[b+21]=tu*255;u[b+22]=tv*255;u[b+23]=ly;this.n++}
 tri(a,b,c,col,mat=0,sw=0,ca,cb,cc){const n=V3.norm(V3.cross(V3.sub(b,a),V3.sub(c,a)));this.v(a,n,ca||col,mat,sw);this.v(b,n,cb||col,mat,sw);this.v(c,n,cc||col,mat,sw)}
 quad(a,b,c,d,col,mat=0,sw=0){this.tri(a,b,c,col,mat,sw);this.tri(a,c,d,col,mat,sw)}
 add(pr,m,col,mat=0,o={}){const nm=M4.nm(m),P=pr.P,N=pr.N,ws=[0,0,0],ns=[0,0,0],cs=[0,0,0],sws=[0,0,0];
  for(let i=0;i<P.length;i+=3){for(let j=0;j<3;j++){const p=P[i+j];ws[j]=M4.pt(m,p);const n=N[i+j];ns[j]=V3.norm([nm[0]*n[0]+nm[3]*n[1]+nm[6]*n[2],nm[1]*n[0]+nm[4]*n[1]+nm[7]*n[2],nm[2]*n[0]+nm[5]*n[1]+nm[8]*n[2]]);
    let c=o.cf?o.cf(p,ws[j],ns[j]):col;if(o.ao&&p[1]<o.aoY){const k=1-o.ao;c=[c[0]*k,c[1]*k,c[2]*k]}cs[j]=c;sws[j]=typeof o.sw==='function'?o.sw(p,ws[j]):(o.sw||0)}
   const fr=V3.cross(V3.sub(ws[1],ws[0]),V3.sub(ws[2],ws[0])),flip=V3.dot(fr,V3.add(V3.add(ns[0],ns[1]),ns[2]))<0,fn=o.flat?V3.norm(flip?V3.mul(fr,-1):fr):null;
   const ord=flip?ORD_F:ORD_N;for(let q=0;q<3;q++){const j=ord[q];this.v(ws[j],fn||ns[j],cs[j],mat,sws[j])}}}
 box(x0,y0,z0,x1,y1,z1,col,mat=0,ao=.18){this.add(pCube(),M4.trs((x0+x1)/2,(y0+y1)/2,(z0+z1)/2,0,0,0,x1-x0,y1-y0,z1-z0),col,mat,{ao,aoY:-.49})}
 rb(x0,y0,z0,x1,y1,z1,r,col,mat=0){if(r<=.0015)return this.box(x0,y0,z0,x1,y1,z1,col,mat,0);this.add(pRBox(x1-x0,y1-y0,z1-z0,r),M4.trs((x0+x1)/2,(y0+y1)/2,(z0+z1)/2,0,0,0,1,1,1),col,mat)}
 bbox(){const a=[1e9,1e9,1e9],b=[-1e9,-1e9,-1e9];for(let i=0;i<this.n;i++)for(let k=0;k<3;k++){const v=this.f[i*6+k];if(v<a[k])a[k]=v;if(v>b[k])b[k]=v}return[a,b]}
 upload(){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(this.ab,0,this.n*24),gl.STATIC_DRAW);return{b,n:this.n}}
}
/* A map mesh whose parts are sorted from large to small, so a distant tile can stop drawing early: what would be under about two pixels is left out.
   A part is one shape passed to add(); loose triangles (terrain, gables) always count as large. Group k holds parts smaller than PART[k-1] metres. */
const PART=[.8,.4,.2,.1];
function partSize(pr,m){let e=pr.ext;if(!e){const a=[1e9,1e9,1e9],b=[-1e9,-1e9,-1e9];for(const p of pr.P)for(let k=0;k<3;k++){if(p[k]<a[k])a[k]=p[k];if(p[k]>b[k])b[k]=p[k]}e=pr.ext=[b[0]-a[0],b[1]-a[1],b[2]-a[2]]}
 return Math.max(e[0]*Math.hypot(m[0],m[1],m[2]),e[1]*Math.hypot(m[4],m[5],m[6]),e[2]*Math.hypot(m[8],m[9],m[10]))}
class PartMesh extends Mesh{
 constructor(cap=8192){super(cap);this.small=PART.map(()=>new Mesh(512))}
 add(pr,m,col,mat,o){const s=partSize(pr,m);let k=0;while(k<PART.length&&s<PART[k])k++;if(k)this.small[k-1].add(pr,m,col,mat,o);else super.add(pr,m,col,mat,o)}
 upload(){const all=[this,...this.small],n=all.reduce((t,q)=>t+q.n,0),u=new Uint8Array(n*24),lod=[];let o=0;for(const q of all){u.set(new Uint8Array(q.ab,0,q.n*24),o*24);o+=q.n;lod.push(o)}
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,u,gl.STATIC_DRAW);return{b,n,lod}}
 box6(){const[a,b]=this.bbox();for(const q of this.small)if(q.n){const[c,d]=q.bbox();for(let k=0;k<3;k++){a[k]=Math.min(a[k],c[k]);b[k]=Math.max(b[k],d[k])}}return[...a,...b]}
}
// how many vertices of a sorted mesh to draw when nothing smaller than `min` metres would be seen
function partN(mesh,min){const l=mesh.lod;if(!l)return mesh.n;let k=PART.length;while(k>0&&PART[k-1]<min)k--;return l[k]}
// ---------- primitive shapes (local space, triangle lists)
const PR={};
function pCube(){if(PR.cube)return PR.cube;const P=[],N=[];const f=(n,u,v)=>{const c=V3.mul(n,.5),hu=V3.mul(u,.5),hv=V3.mul(v,.5),a=V3.sub(V3.sub(c,hu),hv),b=V3.sub(V3.add(c,hu),hv),d=V3.add(V3.add(c,hu),hv),e=V3.add(V3.sub(c,hu),hv);P.push(a,b,d,a,d,e);for(let i=0;i<6;i++)N.push(n)};
 f([0,0,1],[1,0,0],[0,1,0]);f([0,0,-1],[-1,0,0],[0,1,0]);f([1,0,0],[0,0,-1],[0,1,0]);f([-1,0,0],[0,0,1],[0,1,0]);f([0,1,0],[1,0,0],[0,0,-1]);f([0,-1,0],[1,0,0],[0,0,1]);return PR.cube={P,N}}
function pCyl(k=10,rt=1,caps=true){const key='cyl'+k+'_'+rt+caps;if(PR[key])return PR[key];const P=[],N=[],sl=.5*(1-rt);
 for(let i=0;i<k;i++){const a=i/k*Math.PI*2,b=(i+1)/k*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
  const B0=[ca*.5,0,sa*.5],B1=[cb*.5,0,sb*.5],T0=[ca*.5*rt,1,sa*.5*rt],T1=[cb*.5*rt,1,sb*.5*rt],n0=V3.norm([ca,sl,sa]),n1=V3.norm([cb,sl,sb]);
  P.push(B0,T0,T1,B0,T1,B1);N.push(n0,n0,n1,n0,n1,n1);
  if(caps){if(rt>0){P.push([0,1,0],T1,T0);N.push([0,1,0],[0,1,0],[0,1,0])}P.push([0,0,0],B0,B1);N.push([0,-1,0],[0,-1,0],[0,-1,0])}}
 return PR[key]={P,N}}
function pIco(s=1){const key='ico'+s;if(PR[key])return PR[key];const t=(1+Math.sqrt(5))/2;const V=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(V3.norm);
 let T=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]].map(f=>f.map(i=>V[i]));
 for(let k=0;k<s;k++){const O=[];for(const[a,b,c]of T){const ab=V3.norm(V3.lerp(a,b,.5)),bc=V3.norm(V3.lerp(b,c,.5)),ca=V3.norm(V3.lerp(c,a,.5));O.push([a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca])}T=O}
 const P=[],N=[];for(let tr of T){const n=V3.cross(V3.sub(tr[1],tr[0]),V3.sub(tr[2],tr[0]));if(V3.dot(n,tr[0])<0)tr=[tr[0],tr[2],tr[1]];for(const p of tr){P.push(p);N.push(p)}}return PR[key]={P,N}}
// capsule for limbs: radius r1 at the joint (y=0), r2 at the far end (y=-L)
function pCaps(r1,r2,L){const key='cap'+r1+'_'+r2+'_'+L;if(PR[key])return PR[key];const s=pIco(2),P=[],N=[];
 for(let i=0;i<s.P.length;i++){const p=s.P[i];P.push(p[1]>=0?[p[0]*r1,p[1]*r1,p[2]*r1]:[p[0]*r2,p[1]*r2-L,p[2]*r2]);N.push(s.N[i])}return PR[key]={P,N}}
// lumpy rock: icosphere displaced by layered noise, flattened base
function pRock(seed,sub=1){const s=pIco(sub),P=[],N=[];for(let i=0;i<s.P.length;i++){const p=s.P[i];let d=1+.3*noise2(p[0]*1.4+seed,p[1]*1.6+p[2]*1.2+seed*.7)+.12*noise2(p[2]*3.3+seed,p[0]*3.1-p[1]*2)+.05*noise2(p[0]*7+p[1]*5,p[2]*7+seed)-.08*Math.abs(noise2(p[1]*2.6+seed*1.3,p[0]*2.5+p[2]*2.1));
 let y=p[1]*.8;if(y<-.22)y=-.22+(y+.22)*.3;P.push([p[0]*d,y*d,p[2]*d]);N.push(p)}return{P,N}}
// rounded box centred at origin (sx,sy,sz full size, r edge radius)
// rounded box as a chamfered box with smooth normals: 6 faces, 12 edge strips and 8 corner triangles (132 vertices, was 324).
// The normals blend across each bevel, so it shades as rounded. Shapes are cached by size.
const RBC=new Map();
function pRBox(sx,sy,sz,r){const key=sx+','+sy+','+sz+','+r;let g=RBC.get(key);if(g)return g;const h=[sx/2,sy/2,sz/2];r=Math.min(r,h[0]*.98,h[1]*.98,h[2]*.98);const ins=[h[0]-r,h[1]-r,h[2]-r],P=[],N=[];
 const fn=(ax,sg)=>{const n=[0,0,0];n[ax]=sg;return n},fp=(ax,sg,a,sa,b,sb)=>{const q=[0,0,0];q[ax]=sg*h[ax];q[a]=sa*ins[a];q[b]=sb*ins[b];return q};
 const quad=(A,B,C,D,na,nb,nc,nd)=>{P.push(A,B,C,A,C,D);N.push(na,nb,nc,na,nc,nd)};
 for(let ax=0;ax<3;ax++)for(const sg of[-1,1]){const u=(ax+1)%3,v=(ax+2)%3,n=fn(ax,sg);quad(fp(ax,sg,u,-1,v,-1),fp(ax,sg,u,1,v,-1),fp(ax,sg,u,1,v,1),fp(ax,sg,u,-1,v,1),n,n,n,n)}
 for(let c=0;c<3;c++){const a=(c+1)%3,b=(c+2)%3;for(const sa of[-1,1])for(const sb of[-1,1]){const na=fn(a,sa),nb=fn(b,sb);quad(fp(a,sa,b,sb,c,-1),fp(a,sa,b,sb,c,1),fp(b,sb,a,sa,c,1),fp(b,sb,a,sa,c,-1),na,na,nb,nb)}}
 for(const x of[-1,1])for(const y of[-1,1])for(const z of[-1,1]){P.push(fp(0,x,1,y,2,z),fp(1,y,0,x,2,z),fp(2,z,0,x,1,y));N.push(fn(0,x),fn(1,y),fn(2,z))}
 g={P,N};if(RBC.size<6000)RBC.set(key,g);return g}
// loft: rings [y,rx,rz,ox,oz] stacked along +y, smooth normals; caps=[bottom,top]
function pLoft(R,k=16,caps=[1,1]){const n=R.length,G=R.map(([y,rx,rz,ox=0,oz=0])=>{const row=[];for(let i=0;i<k;i++){const a=i/k*Math.PI*2;row.push([ox+Math.sin(a)*Math.max(rx,.0005),y,oz+Math.cos(a)*Math.max(rz,.0005)])}return row});
 const ctr=r=>[R[r][3]||0,R[r][0],R[r][4]||0];
 const NN=G.map((row,r)=>row.map((p,c)=>{const tu=V3.sub(row[(c+1)%k],row[(c-1+k)%k]),tv=V3.sub(G[Math.min(n-1,r+1)][c],G[Math.max(0,r-1)][c]);let nn=V3.cross(tv,tu);if(V3.len(nn)<1e-10)nn=V3.sub(p,ctr(r));nn=V3.norm(nn);if(V3.dot(nn,V3.sub(p,ctr(r)))<0)nn=V3.mul(nn,-1);return nn}));
 const P=[],N=[];for(let r=0;r<n-1;r++)for(let c=0;c<k;c++){const c1=(c+1)%k,q=[[r,c],[r,c1],[r+1,c1],[r+1,c]],pp=q.map(([a,b])=>G[a][b]),nn=q.map(([a,b])=>NN[a][b]);P.push(pp[0],pp[1],pp[2],pp[0],pp[2],pp[3]);N.push(nn[0],nn[1],nn[2],nn[0],nn[2],nn[3])}
 const cap=(r,s)=>{const o=ctr(r),n0=[0,s,0];for(let c=0;c<k;c++){P.push(o,G[r][c],G[r][(c+1)%k]);N.push(n0,n0,n0)}};if(caps[0])cap(0,-1);if(caps[1])cap(n-1,1);return{P,N}}
// surface of revolution around y from a profile [[y,r],...]. Normals come from the profile itself (perpendicular to it, on the side
// the profile turns away from), so walls that face along the axis, like a tyre's side wall, shade and cull correctly.
function pLathe(R,k=24){const n=R.length,P=[],N=[],seg=[];for(let i=0;i<n-1;i++){const dy=R[i+1][0]-R[i][0],dr=R[i+1][1]-R[i][1],l=Math.hypot(dy,dr)||1;seg.push([dy/l,-dr/l])}
 const vn=R.map((_,i)=>{const a=seg[Math.max(0,i-1)],b=seg[Math.min(n-2,i)],x=a[0]+b[0],y=a[1]+b[1],l=Math.hypot(x,y)||1;return[x/l,y/l]});
 const V=(i,c)=>{const a=c/k*Math.PI*2,s=Math.sin(a),co=Math.cos(a);return[[s*R[i][1],R[i][0],co*R[i][1]],[s*vn[i][0],vn[i][1],co*vn[i][0]]]};
 for(let i=0;i<n-1;i++)for(let c=0;c<k;c++){const q=[V(i,c),V(i,c+1),V(i+1,c+1),V(i+1,c)];for(const j of[0,1,2,0,2,3]){P.push(q[j][0]);N.push(q[j][1])}}return{P,N}}
function meshOf(fn,cap=2048){const m=new Mesh(cap);fn(m);const o=m.upload();o.bb=m.bbox();return o}

// ---------- shaders (GLSL ES 3.00). Lighting is linear HDR; render.js turns it into a picture (bloom, exposure, film curve).
const MAT_N=32;
const COMMON=`
uniform vec3 uSun,uSunC,uEye;uniform float uT,uFog,uExp,uHDR;uniform vec3 uAmb,uGnd,uSkyH,uSkyZ;uniform sampler2D uSkyT;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1.,0.,0.)),f.x),mix(h3(i+vec3(0.,1.,0.)),h3(i+vec3(1.,1.,0.)),f.x),f.y),mix(mix(h3(i+vec3(0.,0.,1.)),h3(i+vec3(1.,0.,1.)),f.x),mix(h3(i+vec3(0.,1.,1.)),h3(i+vec3(1.,1.,1.)),f.x),f.y),f.z);}
float fb2(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn2(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s/.9375;}
float fb3(vec3 p){float s=0.,a=.5;for(int i=0;i<3;i++){s+=a*vn3(p);p=p*2.07+vec3(1.7,9.2,3.1);a*=.5;}return s/.875;}
vec3 skyCol(vec3 d){float y=d.y,k=clamp(y,0.,1.);vec3 c=mix(uSkyH,uSkyZ,1.-pow(1.-k,3.2)*(1.-.35*k));c=mix(c,mix(uSkyH,vec3(dot(uSkyH,vec3(.333))),.45)*1.12,exp(-k*13.)*.6);c=mix(c,uSkyH*.62+uGnd*.2,1.-smoothstep(-.3,0.,y));
 float s=max(dot(d,uSun),0.);c+=uSunC*(vec3(.16,.31,.42)*pow(s,5.)*.11+vec3(.42,.38,.30)*pow(s,60.)*.3);return c;}
vec2 skyUV(vec3 d){d.y=max(d.y,0.);return d.xz/(1.+d.y)*.485+.5;}
// sky with its clouds, blurred by roughness: used for every reflection
vec3 skyRef(vec3 d,float r){vec3 c=textureLod(uSkyT,skyUV(d),r*7.).rgb;return mix(uGnd*.55+uSkyH*.12,c,smoothstep(-.22-.3*r,.08+.2*r,d.y));}
vec3 tm(vec3 c){c*=uExp*.92;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(.4545));}
vec3 outc(vec3 c){return uHDR>.5?min(c,vec3(60.)):tm(c);}
vec3 fogit(vec3 c,vec3 w){vec3 d=w-uEye;float L=length(d);float f=1.-exp(-pow(L*uFog,1.35));f*=clamp(1.08-max(w.y,0.)*.005,.5,1.);vec3 v=d/max(L,.001);v.y=abs(v.y)*.3+.035;return mix(c,skyCol(normalize(v)),clamp(f,0.,.985));}
// lawns and meadows are not one green: broad lighter and deeper patches, and a few sun-dried ones
vec3 lawn(vec3 c,vec2 p){float a=vn2(p*.05)*.62+vn2(p*.17+3.)*.38,b=vn2(p*.021+9.);c=mix(vec3(dot(c,vec3(.25,.65,.1))),c,.86);return c*mix(vec3(.70,.84,.78),vec3(1.14,1.09,.98),smoothstep(.22,.78,a))*mix(vec3(1.),vec3(1.16,1.,.66),smoothstep(.6,.92,b)*.55);}
`;
// three shadow maps, near to far, sampled with the hardware comparison filter
const SHADOW_GL=`
uniform highp sampler2DArrayShadow uShA;uniform mat4 uCS[3];uniform vec3 uCT;uniform float uShOn;
float shTap(vec3 c,float k,float b,float r){vec2 t=vec2(r/float(textureSize(uShA,0).x));float s=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture(uShA,vec4(c.xy+vec2(float(i),float(j))*t,k,c.z-b));return s/9.;}
float shadowF(vec3 w,vec3 N,float nl){if(uShOn<.5)return 1.;
 for(int k=0;k<3;k++){float tx=uCT[k];vec3 q=w+N*tx*(1.2+2.2*(1.-nl));vec3 c=(uCS[k]*vec4(q,1.)).xyz*.5+.5;vec2 e=abs(c.xy-.5);float m=max(e.x,e.y);if(m>.485||c.z>1.)continue;
  float s=shTap(c,float(k),k==0?.00005:k==1?.00012:.0004,k==0?2.2:k==1?1.5:1.2);if(k==2)s=mix(s,1.,smoothstep(.4,.485,m));
  else if(m>.43){vec3 c2=(uCS[k+1]*vec4(w+N*uCT[k+1]*2.,1.)).xyz*.5+.5;s=mix(s,shTap(c2,float(k+1),k==0?.00012:.0004,1.2),smoothstep(.43,.485,m));}
  return s;}return 1.;}
`;
const LIGHT_GL=`
float ggx(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(3.14159*d*d);}
vec3 envB(vec3 f0,float r,float nv){vec4 q=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;vec2 ab=vec2(-1.04,1.04)*a+q.zw;return f0*ab.x+ab.y;}
vec3 hemi(vec3 N){float u=N.y*.5+.5;return mix(uGnd*.72,mix(uAmb,uSkyH,.22)*.88,mix(u,u*u*(3.-2.*u),.4))*(.94+.2*dot(N,normalize(vec3(uSun.x,.1,uSun.z))));}
uniform vec4 uFlash;uniform vec3 uStorm;
// street lamps and porch lanterns near the camera, for dusk and night (render.js picks them). w: strength, below .5 a lantern that shines all round
uniform vec4 uLamp[12];uniform float uNight;
vec3 lamps(vec3 w,vec3 N){vec3 c=vec3(0.);for(int i=0;i<12;i++){vec4 q=uLamp[i];if(q.w<=0.)continue;vec3 d=q.xyz-w;float l2=dot(d,d);if(l2>300.)continue;d*=inversesqrt(max(l2,.04));
 c+=(q.w>=.5?smoothstep(.12,.8,d.y):1.)*(max(dot(N,d),0.)*.85+.15)*q.w/(1.+l2*.09)*(1.-smoothstep(170.,300.,l2));}return c*vec3(5.,3.1,1.45)*uNight;}
vec3 stormTint(vec3 c,vec3 w){float so=smoothstep(0.,35.,length(w.xz-uStorm.xy)-uStorm.z);return mix(c,c*vec3(.55,.35,.95)+vec3(.02,0.,.05),so*.6);}
`;
const VS_MAIN=`layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aC;layout(location=3) in vec4 aM;layout(location=4) in vec2 aT;
uniform mat4 uVP,uM;uniform mat3 uNM;uniform vec3 uTint,uEye;uniform float uT,uWind;
out vec3 vW,vN,vC,vL,vLN;out vec2 vM;out vec2 vUV;out vec2 vT;
// people: position and normal come from two bones, colour and fabric from the outfit's palette
uniform mat4 uB[25];uniform vec4 uPal[8];uniform float uSk;
void main(){vL=aP;vLN=aN;float s=aC.a;vUV=aM.yz/255.;vT=aT;
 if(uSk>.5){float k=aM.w/255.;mat4 B=uB[int(aM.y+.5)]*k+uB[int(aM.z+.5)]*(1.-k);vec4 q=B*vec4(aP,1.);vec4 C=uPal[int(aM.x+.5)];vW=q.xyz;vN=mat3(B)*aN;vC=pow(aC.rgb*C.rgb,vec3(2.2));vM=vec2(C.a,0.);gl_Position=uVP*q;return;}
 vec4 w=uM*vec4(aP,1.);
 if(s>0.){float ph=uT*1.35+w.x*.15+w.z*.12;w.x+=s*(sin(ph)*.13+sin(ph*2.7)*.04)*uWind;w.z+=s*cos(ph*.85)*.1*uWind;
  if(aM.x>5.5&&aM.x<6.5){vec3 q=w.xyz*2.3;w.xyz+=s*.05*uWind*vec3(sin(uT*4.+q.y+q.x),sin(uT*4.7+q.x+q.z),cos(uT*4.3+q.z));}}
 vW=w.xyz;vN=uNM*aN;vC=pow(aC.rgb*uTint,vec3(2.2));vM=vec2(aM.x,aM.w);gl_Position=uVP*w;}`;
/* Materials: each id picks a generated texture layer (textures.js), its real-world size, roughness, metalness and relief. */
const FS_MAIN=`precision highp float;precision highp sampler2DArray;
in vec3 vW,vN,vC,vL,vLN;in vec2 vM;in vec2 vUV;in vec2 vT;out vec4 oC;
uniform sampler2DArray uAlb,uNrm;uniform sampler2D uSplat,uSkT;uniform float uAlpha,uHalfW,uIn,uSk,uGlass;uniform mat3 uNM;
${COMMON}${SHADOW_GL}${LIGHT_GL}
vec3 gx,gy,pn;vec4 TA,TB;
void one(float lay,float s,int ax,float w){vec2 u,dx,dy;if(ax==1){u=vL.xz;dx=gx.xz;dy=gy.xz;}else if(ax==0){u=vL.zy;dx=gx.zy;dy=gy.zy;}else{u=vL.xy;dx=gx.xy;dy=gy.xy;}
 vec4 a=textureGrad(uAlb,vec3(u*s,lay),dx*s,dy*s),b=textureGrad(uNrm,vec3(u*s,lay),dx*s,dy*s);vec2 n=b.xy*2.-1.;TA+=a*w;TB+=b*w;
 pn+=w*(ax==1?vec3(n.x,0.,n.y):ax==0?vec3(0.,n.y,n.x):vec3(n.x,n.y,0.));}
void uvs(float lay,vec2 u,vec2 dx,vec2 dy,vec3 T,vec3 B){vec4 a=textureGrad(uAlb,vec3(u,lay),dx,dy),b=textureGrad(uNrm,vec3(u,lay),dx,dy);vec2 n=b.xy*2.-1.;TA=a;TB=b;pn=T*n.x+B*n.y;}
void tri(float lay,float s,vec3 ln){vec3 w=pow(abs(ln),vec3(5.));w/=w.x+w.y+w.z;w=max(w-.03,0.);w/=w.x+w.y+w.z;TA=vec4(0.);TB=vec4(0.);pn=vec3(0.);if(w.x>0.)one(lay,s,0,w.x);if(w.y>0.)one(lay,s,1,w.y);if(w.z>0.)one(lay,s,2,w.z);}
void flat1(float lay,float s,vec3 ln){vec3 a=abs(ln);TA=vec4(0.);TB=vec4(0.);pn=vec3(0.);one(lay,s,a.y>.7?1:a.x>a.z?0:2,1.);}
/* creases of worn cloth, as a height in metres: long wrinkles running round the limb (axis A), gathered where the body bends */
float crH(vec3 p,vec3 A){float t=dot(p,A);vec3 q=(p-A*t)*5.5+A*t*25.;q+=(vn3(p*8.)-.5)*1.7;float a=1.-abs(vn3(q)*2.-1.),b=1.-abs(vn3(q*2.4+5.)*2.-1.);return a*a*a*.0052+b*b*.0011;}
vec4 grunge(vec2 u){return texture(uAlb,vec3(u,21.));}
void main(){vec3 w=vW,N=normalize(vN);float m=floor(vM.x+.5);if(uSk>1.5){if(dot(N,uEye-w)<0.)N=-N;}else if(!gl_FrontFacing)N=-N;vec3 alb=vC;if(uSk>1.5&&uSk<2.5)alb=pow(texture(uSkT,vT).rgb,vec3(2.2));float L=length(uEye-w);vec3 V=(uEye-w)/max(L,.001),ln=normalize(vLN+vec3(1e-4));
 if(m==13.){oC=vec4(outc(fogit(alb*(uHDR>.5?7.:3.5),w)),uAlpha);return;}
 gx=dFdx(vL);gy=dFdy(vL);TA=vec4(1.);TB=vec4(.5,.5,.6,1.);pn=vec3(0.);
 float ro=.6,me=0.,bk=1.,ao=1.,sss=0.,shn=0.,cc=0.;
 if(m==1.){ // ---- ground: grass, dirt, sand, ploughed soil, leaf litter and rock, blended by height so edges look natural
  vec4 G=grunge(w.xz*.021),G2=grunge(w.zx*.0043+.37);vec4 S=texture(uSplat,(w.xz/uHalfW)*.5+.5);S=clamp(S+(G.g-.5)*.55*step(.02,S)*step(S,vec4(.98)),0.,1.);
  TA=vec4(0.);TB=vec4(0.);pn=vec3(0.);one(0.,.42,1,1.);vec4 A=TA,B=TB;vec3 P=pn;TA=vec4(0.);TB=vec4(0.);pn=vec3(0.);one(0.,.13,1,1.);
  // the grass picture only gives grain: its own average is divided out, and it fades with distance so no repeating pattern shows
  float far=smoothstep(10.,60.,L);vec3 av=textureLod(uAlb,vec3(.5,.5,0.),12.).rgb;A.rgb=mix(A.rgb,TA.rgb,.35+.4*far)/av;B=mix(B,TB,.3);P=mix(P,pn,.3)*(1.-.75*far);
  vec3 col=lawn(alb,w.xz)*mix(vec3(1.),A.rgb,.5-.32*far)*mix(.58,.98,smoothstep(3.,46.,L))*(.93+.14*G.r);
  float hh=A.a*.6;vec4 K;float q;
  #define LAY(l,s,wt,tint) if(wt>.01){TA=vec4(0.);TB=vec4(0.);pn=vec3(0.);one(l,s,1,1.);q=smoothstep(-.12,.12,wt*1.6-.8+(TA.a-hh)*.55*(1.-abs(wt*2.-1.)));col=mix(col,TA.rgb*(tint),q);B=mix(B,TB,q);P=mix(P,pn,q);hh=mix(hh,TA.a,q);}
  LAY(17.,.36,S.a,vec3(1.))
  LAY(1.,.33,S.r,vec3(.85+.4*G.r))
  LAY(1.,.27,S.b,alb*2.3)
  LAY(2.,.3,S.g,vec3(.62,.61,.62)*(.86+.24*G.r))
  float rk=1.-smoothstep(.66,.82,N.y+(G.g-.5)*.22);if(rk>.01){tri(3.,.17,ln);vec3 rc=TA.rgb*(.75+.5*G.r);q=smoothstep(.3,.7,rk+(TA.a-.5)*.4);col=mix(col,rc,q);B=mix(B,TB,q);P=mix(P,pn*1.5,q);}
  alb=col;TB=B;pn=P;ro=B.b;ao=B.a;bk=1.;}
 else if(m==3.){float k=1./max(.35,sqrt(1.-min(ln.y*ln.y,.92)));bool ax=abs(ln.x)>abs(ln.z);float U=ax?vL.z:vL.x;vec2 u=vec2(U,vL.y*k)/2.4,dx=vec2(ax?gx.z:gx.x,gx.y*k)/2.4,dy=vec2(ax?gy.z:gy.x,gy.y*k)/2.4;
  if(abs(ln.y)>.96){u=vL.xz/2.4;dx=gx.xz/2.4;dy=gy.xz/2.4;}vec3 T=ax?vec3(0.,0.,1.):vec3(1.,0.,0.),Bt=normalize(cross(ln,T));if(Bt.y<0.)Bt=-Bt;uvs(7.,u,dx,dy,T,Bt);
  vec4 G=grunge(vL.xz*.09);alb*=TA.rgb*(.95+.3*G.r);alb=mix(alb,vec3(.1,.14,.05),smoothstep(.66,.9,G.g)*.25*smoothstep(.2,.8,TA.a));ro=TB.b;ao=TB.a;bk=1.2;}
 else if(m==2.){if(abs(ln.y)>.7){flat1(6.,.5,ln);}else flat1(5.,.625,ln);vec4 G=grunge(vec2(vL.x+vL.z,vL.y)*.11);alb*=TA.rgb*(.94+.16*G.r);alb*=1.-.1*smoothstep(.55,.85,G.g);ro=TB.b;ao=mix(1.,TB.a,.8);bk=.8;}
 else if(m==4.){bool br=vC.r>vC.b*1.9;flat1(br?8.:9.,br?.625:.55,ln);if(!br){float l=dot(alb,vec3(.3,.59,.11));alb=mix(vec3(l)*vec3(1.05,1.,.9),alb,.3);} // stone keeps a natural sandstone-grey, only a hint of the paint colour
  vec4 G=grunge(vec2(vL.x+vL.z,vL.y)*.13);alb*=TA.rgb*(.9+.26*G.r);alb=mix(alb,alb*vec3(.72,.76,.6),smoothstep(.6,.85,G.g)*.35);ro=TB.b;ao=TB.a;bk=1.1;}
 else if(m==5.){tri(11.,.55,ln);alb*=TA.rgb*1.25;ro=TB.b;ao=TB.a;bk=1.5;}
 else if(m==25.){tri(19.,.7,ln);alb*=TA.rgb;ro=TB.b;ao=TB.a;}
 else if(m==7.){tri(3.,.38,ln);vec3 A=TA.rgb,P=pn;vec4 B=TB;tri(3.,.09,ln);vec4 G=grunge(vL.xz*.11);alb=alb*(A*.55+TA.rgb*.6)*2.6;pn=P*.9+pn*1.2;ro=B.b;ao=B.a*TB.a;float ms=smoothstep(.5,.85,N.y+(G.g-.5)*.7)*smoothstep(.35,.6,G.r);alb=mix(alb,vec3(.045,.075,.018)*(.6+A.g*1.6),ms*.85);ro=mix(ro,.95,ms);bk=1.4;}
 else if(m==8.){ro=.06;cc=1.;alb*=.12;vec4 G=grunge(vec2(vL.x+vL.z,vL.y)*.35);ro+=.08*G.g;}
 else if(m==9.){flat1(14.,.9,ln);alb*=.85+.2*TA.r;ro=.38+.22*TB.b;me=.55;bk=.5;}
 else if(m==10.){flat1(4.,.42,ln);vec4 G=grunge(vL.xz*.05);alb*=TA.rgb*(.72+.5*G.r);alb=mix(alb,alb*vec3(.55,.56,.5),smoothstep(.5,.8,G.g)*.55);ro=TB.b;ao=TB.a;bk=1.3;}
 else if(m==11.||m==23.||m==24.){tri(13.,8.5,ln);vec3 fa=TA.rgb;vec4 G=grunge(vL.xy*.8+vL.z*.6);
  if(m==23.){vec2 u=vec2(vL.x+vL.z,vL.y)*7.;float a=step(.55,fract(u.x)),b=step(.55,fract(u.y));alb*=1.-.55*max(a,b)-.25*a*b;alb+=vec3(.03)*step(.92,fract(u.x*2.))*(1.-b);}
  if(m==24.){float n=vn3(vL*6.)+.5*vn3(vL*13.);vec3 c2=alb*vec3(.38,.42,.3),c3=alb*vec3(1.6,1.4,.75);alb=mix(c2,alb,smoothstep(.56,.6,n));alb=mix(alb,c3,smoothstep(.96,1.,n));}
  float lu=dot(alb,vec3(.3,.55,.15));alb=mix(vec3(lu),alb,.87);vec3 cn=vec3(0.);float cv2=.35;
  if(L<70.){vec3 p=vL,A=vec3(0.,1.,.25);float sg=sign(p.x),ax=abs(p.x),k=.3;
   if(uSk>.5&&uSk<1.5){if(p.y>1.02||ax>.3){float s=(ax-.204)*.643-(p.y-1.475)*.766;if(s>.03&&ax>.2){A=normalize(vec3(sg*.643,-.766,.35));k=.25+.75*exp(-pow((s-.285)/.085,2.))+.8*exp(-pow((s-.5)/.06,2.));}else{A=normalize(vec3(sg*.62,.8,-.15));k=.22+.5*smoothstep(.09,.18,ax)*smoothstep(1.2,1.34,p.y)+.6*smoothstep(1.12,.95,p.y);}}
    else{A=normalize(vec3(-sg*.35,1.,.3*sg));k=.2+.75*exp(-pow((p.y-.54)/.08,2.))*smoothstep(.06,-.03,p.z)+.8*smoothstep(.27,.13,p.y)+.6*smoothstep(.78,.9,p.y);}}
   k*=(smoothstep(.25,.6,vn3(p*6.+2.))*.8+.35)*1.7*(1.-smoothstep(40.,70.,L));float e=.0035,h=crH(p,A);cn=(vec3(crH(p+vec3(e,0.,0.),A),crH(p+vec3(0.,e,0.),A),crH(p+vec3(0.,0.,e),A))-h)*(k/e);cv2=.35+(h/.0052-.35)*k;}
  if(uSk>.5&&uSk<1.5){ // the worn garment: seams with stitches, worn knees and seat, dusty hems
   vec3 p=vL;float ax=abs(p.x),sm=1e3;if(p.y<.95&&ax<.3){sm=min(abs(p.z-.004+.01*sin(p.y*5.)),abs(ax-.012)+step(p.y,.8)*9.);if(ax<.1)sm=max(sm,step(p.z,0.)*step(.012,abs(p.z)));}else if(p.y>1.02){sm=abs(p.y-1.42+ax*.12)+step(.19,ax)*9.;sm=min(sm,abs(p.z+.004)+step(1.4,p.y)*9.);}
   float sd=smoothstep(.0035,.0008,sm),dsh=smoothstep(.0012,.0004,abs(sm-.0058))*step(.42,fract((p.y+p.z)*130.));alb*=1.-.55*sd;alb+=alb*.55*dsh;ao*=1.-.4*sd;
   float wr=p.y<.75?exp(-pow((p.y-.535)/.075,2.))*smoothstep(-.02,.05,p.z)*.15+smoothstep(.27,.13,p.y)*.32*G.g:.0;alb=mix(alb,mix(vec3(lu)*1.25+.02,vec3(.16,.12,.075),smoothstep(.3,.15,p.y)),wr);}
  pn=pn*.5-cn*1.4;alb*=fa*(.76+.28*G.r)*(.86+.3*cv2);ro=.9;ao=TB.a*clamp(.72+.7*cv2,.45,1.);bk=1.;shn=.34;}
 else if(m==37.){tri(13.,8.5,ln);alb*=.93+.14*TA.r;pn*=.35;ro=.84;bk=1.;shn=.28;} // imported: cloth
 else if(m==38.){tri(16.,9.,ln);alb*=.97+.06*TA.r;pn*=.35;ro=.5;bk=.2;sss=1.;} // imported: skin
 else if(m==39.){flat1(14.,.9,ln);pn*=.25;ro=.36;me=.12;bk=.6;} // imported: hard gear (helmets, goggles, plates)
 else if(m==12.){tri(16.,9.,ln);alb*=vec3(.68,.63,.6);float b=vn3(vL*34.),fl=vn3(vL*13.);alb*=(.92+.12*TA.r)*(.95+.07*b);alb*=mix(vec3(1.),vec3(1.08,.86,.82),smoothstep(.5,.85,fl)*.8);ro=.44+.12*TB.b;bk=.2;sss=1.;}
 else if(m==34.){ // ---- face, in head space: skin, lips, brows, lashes, stubble
  vec3 p=vL;float ax=abs(p.x),fem=vUV.y,stb=vUV.x,hl=vM.y/255.;tri(16.,11.,ln);alb*=vec3(.68,.63,.6);float b=vn3(p*vec3(60.)),fl=vn3(p*23.),fr=smoothstep(.035,.06,p.z);vec3 sk=alb;alb*=(.97+.04*TA.r)*(.95+.08*b);
  float warm=.5*exp(-dot(vec2(ax-.047,p.y+.018)/vec2(.02,.019),vec2(ax-.047,p.y+.018)/vec2(.02,.019)))+.55*exp(-dot(vec2(p.x,p.y+.028)/vec2(.013,.012),vec2(p.x,p.y+.028)/vec2(.013,.012)))+.6*smoothstep(.074,.083,ax)*step(abs(p.y-.003),.04)+.25*exp(-dot(vec2(p.x,p.y+.104)/vec2(.02,.014),vec2(p.x,p.y+.104)/vec2(.02,.014)));
  alb*=mix(vec3(1.),vec3(1.04,.8,.77),clamp(warm*fr+smoothstep(.55,.9,fl)*.3+.6*smoothstep(.074,.083,ax),0.,1.));
  float ey=p.y-.0135-(ax-.0322)*.1,ex=(ax-.0322)/.0156,ed=max(0.,1.-ex*ex),up=.0056*pow(ed,.62),lo=-.0043*pow(ed,.8);
  alb*=1.-.3*exp(-dot(vec2(ex*.75,(ey+.001)/.0115),vec2(ex*.75,(ey+.001)/.0115)))*fr*vec3(.75,1.,.95);
  // lashes: a dark line on the edge of the upper lid, faint on the lower
  if(p.z>.06&&abs(ex)<1.08){float dU=ey-up,dL=lo-ey;float la=smoothstep(-.0012,.0,dU)*(1.-smoothstep(mix(.0007,.0013,fem),mix(.0015,.0026,fem),dU))*(.65+.35*smoothstep(-1.,.8,ex)),lb=smoothstep(-.001,0.,dL)*(1.-smoothstep(.0004,.0012,dL))*.45;alb=mix(alb,vec3(.012,.008,.007),clamp(la+lb,0.,1.)*.93*smoothstep(1.08,.86,abs(ex)));alb*=1.-.28*exp(-pow((dU-.0048)/.0011,2.))*ed;}
  // brows: hair strokes that lean outwards
  {float t=(ax-.0115)/.0405;if(t>-.1&&t<1.1&&p.z>.045){float yc=.0318+.0068*sin(clamp(t,0.,1.)*2.35)-.0018*t,th=mix(.0037,.0026,fem)*smoothstep(-.06,.16,t)*(1.-.72*smoothstep(.45,1.02,t));float s=vn2(vec2(ax*760.-p.y*620.,p.y*90.+ax*120.)),q=(p.y-yc)/max(th,1e-4);float k=(1.-smoothstep(.45,1.15,abs(q)+(s-.5)*.75))*smoothstep(-.08,.05,t)*(1.-smoothstep(.95,1.06,t));alb=mix(alb,vec3(1.,.66,.42)*pow(hl,2.)*(.35+.5*s)+.004,clamp(k*1.25,0.,1.)*.92);ro=.5;}}
  // lips
  {float lx=ax/.0225,cu=max(0.,1.-lx*lx),yt=-.0668+(.0072-.0011*exp(-pow(ax/.0035,2.)))*pow(cu,.75)*mix(.92,1.12,fem),yb=-.0668-.0096*pow(cu,.62)*mix(.9,1.12,fem);float k=smoothstep(-.0008,.0011,yt-p.y)*smoothstep(-.0008,.0014,p.y-yb)*step(.075,p.z)*step(ax,.0232);float ln2=vn2(vec2(p.x*900.,p.y*120.));vec3 lc=sk*mix(vec3(.84,.5,.48),vec3(.86,.38,.4),fem)*(.86+.2*ln2);alb=mix(alb,lc,k*mix(.72,.9,fem));alb*=1.-.62*exp(-pow((p.y+.0671+.0006*lx)/.00085,2.))*step(ax,.0225)*step(.075,p.z);ro=mix(.45,.3,k);}
  // shaved beard and hair shadow
  if(stb>0.){float area=smoothstep(-.036,-.058,p.y+.35*(.05-p.z)*step(p.z,.05)-.0)*smoothstep(-.125,-.108,p.y+.02)*smoothstep(-.012,.02,p.z)+smoothstep(.0245,.012,ax)*smoothstep(-.038,-.044,p.y)*smoothstep(-.064,-.056,p.y);area*=1.-.8*smoothstep(.028,.018,ax)*smoothstep(-.058,-.064,p.y)*smoothstep(-.082,-.076,p.y);float dts=smoothstep(.5,.8,vn3(p*1500.));alb=mix(alb,alb*vec3(.5,.5,.55)*(1.-.5*dts),clamp(area,0.,1.)*stb*.85);}
  ro=clamp(min(ro,.5)-.07*exp(-dot(vec2(ax/.028,(p.y-.055)/.03),vec2(ax/.028,(p.y-.055)/.03)))+.1*TB.b,.24,.7);bk=.16;sss=1.;}
 else if(m==35.){ // ---- eye: white, ringed iris with fibres, pupil, shade from the upper lid; the clear coat makes it wet
  vec3 c=vec3(sign(vL.x)*.0322,.0135,.0765),e=(vL-c)/.0142;float r=length(e.xy-vec2(-sign(vL.x)*.02,.0))/.455,a=atan(e.y,e.x),fb=vn2(vec2(a*9.,r*2.))*.6+vn2(vec2(a*23.,r*3.))*.4;vec3 ir=alb*(.6+1.1*fb*smoothstep(.3,.8,r))*(.75+.9*smoothstep(.4,-.7,e.y/.455));ir=mix(ir,alb*vec3(1.6,1.2,.7),smoothstep(.62,.42,r)*.6);ir*=1.-.88*smoothstep(.8,1.,r);ir*=smoothstep(.36,.44,r);
  vec3 wh=vec3(.5,.47,.445)*(1.-.22*smoothstep(1.2,2.1,r)*vec3(.3,1.,1.));alb=mix(ir,wh,smoothstep(.95,1.06,r));alb*=mix(.32,1.,smoothstep(.44,.12,e.y))*mix(.72,1.,smoothstep(2.15,1.45,r));if(length(e.xy-vec2(.17,.19))<.065)alb=vec3(3.);ro=.14;cc=.75;}
 else if(m==15.){float n=vn3(vec3(vL.x*150.,vL.y*26.,vL.z*150.)),n2=vn3(vec3(vL.x*46.,vL.y*9.,vL.z*46.));alb*=.45+.55*n+.45*n2;ro=.62;ao=.6+.4*n2;shn=.2;N=normalize(N+(vec3(n,n2,vn3(vL*90.))-.5)*.22);}
 else if(m==32.){float n=vn3(vL*900.),k=vn3(vL*60.),ed=smoothstep(90.,320.,length(fwidth(N))/max(length(fwidth(w)),1e-5))*step(L,25.);alb*=(.86+.2*k+.1*n)*(1.+.45*ed);ro=.5+.14*k-.18*ed;pn=(vec3(n,vn3(vL*900.+9.),vn3(vL*900.+17.))-.5)*.25;bk=1.;}
 else if(m==33.){float n=vn3(vL*vec3(500.,500.,40.)),k=vn3(vL*38.),s=smoothstep(.8,.86,vn3(vL*vec3(120.,700.,30.))),ed=smoothstep(70.,280.,length(fwidth(N))/max(length(fwidth(w)),1e-5))*step(L,25.)*smoothstep(.3,.6,vn3(vL*90.));
  alb*=.86+.2*k+.06*n;alb+=s*.012;alb=mix(alb,vec3(.5,.51,.53),ed*.55);ro=.34+.18*k-.05*s-.14*ed;me=.82+.15*ed;pn=(vec3(n,vn3(vL*vec3(500.,500.,40.)+7.),.5)-.5)*.1;bk=1.;}
 else if(m==16.||m==28.){tri(15.,9.,ln);alb*=.8+.3*TA.r;ro=m==28.?.85:.5;ao=TB.a;bk=.4;}
 else if(m==22.){tri(15.,2.1,ln);alb*=.72+.42*TA.r;ro=.42+.2*TB.b;ao=TB.a;bk=.7;shn=.12;}
 else if(m==17.){tri(14.,1.4,ln);alb*=.8+.3*TA.r;ro=.2+.3*TB.b;me=1.;bk=.35;}
 else if(m==18.){vec3 a=abs(ln);flat1(18.,.8,ln);alb*=TA.rgb*1.15;ro=TB.b;ao=TB.a;bk=.7;}
 else if(m==19.){flat1(10.,.4,ln);alb*=TA.rgb*1.08;ro=.9;ao=TB.a;bk=.6;}
 else if(m==20.){flat1(23.,.78,ln);alb*=TA.rgb;ro=TB.b;ao=TB.a;bk=.8;}
 else if(m==21.){flat1(13.,1.4,ln);vec2 u=abs(ln.y)>.7?vL.xz:vL.xy;float pat=step(.5,fract(u.x*2.5))*.5+step(.5,fract(u.y*2.5))*.5;alb*=(.7+.35*pat)*TA.rgb;ro=.95;ao=TB.a;bk=1.4;shn=.4;}
 else if(m==26.){tri(22.,.7,ln);alb*=TA.rgb*1.2;ro=.95;ao=TB.a;bk=1.6;}
 else if(m==36.){ // ---- car paint: clear coat over metallic flake, a little orange peel, road dust low down and along the sills
  float fl=vn3(vL*1400.),fk=step(.8,fl),op=vn3(vL*90.);vec4 G=grunge(vec2(vL.x+vL.z,vL.y)*.6);float du=smoothstep(.6,.25,vL.y+(G.g-.5)*.25)*.6;
  alb*=.93+.06*G.r;alb+=fk*.05*(.35+alb);alb=mix(alb,vec3(.4,.36,.3),du*.65);pn=(vec3(op,vn3(vL*90.+5.),.5)-.5)*.03;ro=mix(.12+.06*fl,.8,du);cc=1.-du*.85;me=.3*(1.-du);bk=.7;}
 else if(m==27.){vec4 G=grunge(vec2(vL.x+vL.z,vL.y+vL.z*.4)*.5);ro=.32+.12*G.g;cc=.85;alb*=.94+.08*G.r;me=.0;}
 else if(m==29.){flat1(12.,.42,ln);vec4 G=grunge(vec2(vL.x+vL.z,vL.y)*.11);alb*=TA.rgb*1.1*(.7+.55*G.r);ro=TB.b;ao=TB.a;bk=1.;}
 else if(m==30.){flat1(20.,.36,ln);vec4 G=grunge(vL.xz*.045),G2=grunge(vL.zx*.013);alb*=TA.rgb*(.7+.5*G.r)*(.8+.4*G2.g);ro=TB.b-.12*smoothstep(.55,.8,G.g);ao=TB.a;bk=1.1;}
 else if(m==31.){bool fl=abs(ln.y)>.7;flat1(6.,fl?.9:.5,ln);if(!fl){vec4 G=grunge(vec2(vL.x+vL.z,vL.y)*.21);alb*=.75+.45*G.r;}alb*=TA.rgb*1.1;if(fl){float l=dot(alb,vec3(.3,.59,.11));alb=mix(vec3(l),alb,.8);} // narrower, less orange floorboards
  ro=TB.b;ao=TB.a;bk=1.2;}
 else{flat1(10.,.5,ln);vec4 G=grunge((abs(ln.y)>.7?vL.xz:vec2(vL.x+vL.z,vL.y+vL.z*.5))*.4); // flat faces use their own plane, so ceilings get no long streaks
  bool hz=abs(ln.y)>.7;if(hz)pn*=.1;alb*=(hz?.97:.92+.1*TA.r)*(hz?.97+.05*G.r:.88+.2*G.r);ro=.55+.1*G.g;bk=.18;}
 float nd=1.-smoothstep(60.,220.,L);N=normalize(N+uNM*pn*bk*nd*(gl_FrontFacing?1.:-1.)/max(length(uNM[0]),1e-4));
 ao=mix(1.,ao,.85*nd);ro=clamp(ro+(1.-nd)*.1,.05,1.);alb=clamp(alb,0.,.93);
 float nl0=dot(N,uSun),nl=max(nl0,0.),nv=max(dot(N,V),1e-3);vec3 H=normalize(uSun+V);float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.);
 float s=shadowF(w,normalize(vN)*(gl_FrontFacing?1.:-1.),max(dot(normalize(vN),uSun),0.));
 vec3 f0=mix(vec3(.04),alb,me),dif=alb*(1.-me);float a=ro*ro,k=(ro+1.)*(ro+1.)*.125;
 vec3 F=f0+(1.-f0)*pow(1.-vh,5.);float sp=min(ggx(nh,max(a,.004)),60.)*.25/((nl*(1.-k)+k)*(nv*(1.-k)+k));
 vec3 sun=uSunC*s,am=hemi(N)*ao;
 // rooms: daylight bounced off pale walls plus warm lamps, instead of open sky above and grass below
 if(uIn>.5){float day=dot(hemi(vec3(0.,1.,0.)),vec3(.333));am=mix(am,(vec3(1.,.95,.87)*(day*.98+.13)*(.9+.1*N.y)+vec3(.09,.065,.035)+uNight*vec3(.42,.29,.15))*.8,.88)*ao;} // indoors: softer bounce light, ceilings a little darker than floors
 vec3 c=dif*(sun*nl*(1.-F)+am)+sun*nl*sp*F;
 vec3 R=reflect(-V,N);float so=clamp(pow(nv+ao,a)-1.+ao,0.,1.);
 vec3 room=vec3(.3,.28,.25)*(.55+.45*clamp(R.y*.5+.5,0.,1.)); // indoors there is no sky to reflect, only the room
 c+=(uIn>.5?room:skyRef(R,ro))*envB(f0,ro,nv)*so*mix(.55,1.,s);
 if(cc>0.){float f=.04+.96*pow(1.-nv,5.);vec3 Rg=reflect(-V,normalize(vN)*(gl_FrontFacing?1.:-1.));c=c*(1.-f*cc)+(uIn>.5?room*1.4:skyRef(Rg,m==8.?.02:.1))*(m==8.?max(f,.16):f)*cc+sun*min(ggx(nh,.012),160.)*.02*cc*step(0.,nl0);}
 if(uNight>.02&&uIn<.5)c+=dif*lamps(w,N)*ao;
 if(sss>0.){float wr=clamp((nl0+.35)/1.35,0.,1.)-nl;c+=alb*sun*vec3(1.,.42,.28)*wr*.5;c+=alb*uSunC*vec3(1.,.3,.16)*pow(max(dot(-V,uSun),0.),4.)*pow(1.-nv,2.)*.5*s;}
 if(shn>0.)c+=alb*(am+sun*.35)*pow(1.-nv,3.5)*shn*1.6;
 if(uSk>.5){float e=1.-nv,rim=e*e*e*(.4+.6*clamp(N.y*.6+.55,0.,1.));vec3 sk=mix(uAmb,uSkyH,.5);c+=(sk*(.085+.6*alb)*rim+sun*.07*rim*clamp(nl0+.6,0.,1.))*ao*(uIn>.5?.4:1.);c+=(alb+.012)*sk*.26*ao;}
 if(uFlash.w>0.){vec3 fd=uFlash.xyz-w;c+=alb*vec3(1.,.66,.32)*uFlash.w*1.6/(1.+dot(fd,fd)*.35)*max(dot(N,normalize(fd)),0.);}
 if(w.y<-.03&&uIn<.5){float dp=-w.y,ca=0.;vec2 q=w.xz*.95;for(int i=0;i<2;i++){float a=vn2(q+uT*vec2(.33,.21)),b=vn2(q*1.27-uT*vec2(.24,.3)+3.1);ca+=pow(max(0.,1.-abs(a-b)*3.4),5.);q=q*1.9+7.3;}
  c+=alb*uSunC*s*max(uSun.y,0.)*ca*1.4*exp(-dp*.32)*smoothstep(.0,.25,dp);c*=exp(-dp*vec3(.75,.16,.12));c+=vec3(.0,.13,.15)*(uSunC*s*.32*max(uSun.y,0.)+uAmb*.5)*(1.-exp(-dp*.42));}
 c=stormTint(c,w);float al=uAlpha;if(uGlass>.5){float f=.04+.96*pow(1.-nv,5.);al=mix(clamp(.13+f*1.1+dot(c,vec3(.3))*.12,0.,.92),1.,smoothstep(26.,46.,L));float li=vM.y/255.*uNight;c+=vec3(1.5,.86,.36)*li*(.75+.25*vn2(vec2(vL.x+vL.z,vL.y)*1.3));al=max(al,li*.42);}oC=vec4(outc(fogit(c,w)),al);}`;
/* Leaves: alpha-tested cards that carry the crown's normal, so a whole tree shades as one soft volume. */
const FS_LEAF=`precision highp float;precision highp sampler2DArray;
in vec3 vW,vN,vC,vL,vLN;in vec2 vM;in vec2 vUV;out vec4 oC;uniform sampler2DArray uLeaf;uniform float uA2C;
${COMMON}${SHADOW_GL}${LIGHT_GL}
void main(){vec4 t=texture(uLeaf,vec3(vUV,floor(vM.y+.5)));vec2 ts=vec2(textureSize(uLeaf,0).xy);vec2 dx=dFdx(vUV)*ts,dy=dFdy(vUV)*ts;float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))));
 float a=t.a*(1.+lod*(abs(vM.y-3.)<.4?.06:.2));if(uA2C>.5){a=(a-.42)/max(fwidth(a),1e-3)+.5;if(a<.06)discard;}else if(a<.42)discard;
 vec3 w=vW,N=normalize(vN),V=uEye-w;float L=length(V);V/=L;vec3 alb=vC*t.rgb*1.5;
 float nl=dot(N,uSun),d=clamp((nl+.42)/1.42,0.,1.);d*=d;float s=mix(.24,1.,shadowF(w,N,.4));float back=pow(max(dot(-V,uSun),0.),3.);
 vec3 sun=uSunC*s;vec3 c=alb*(sun*d*1.02+hemi(normalize(N+vec3(0.,.35,0.)))*1.62);c+=alb*vec3(1.15,1.25,.42)*sun*(back*1.05+.32*clamp(-nl+.4,0.,1.));if(uNight>.02)c+=alb*lamps(w,N);
 vec3 H=normalize(uSun+V);c+=sun*pow(max(dot(N,H),0.),22.)*.05*t.g;
 if(uFlash.w>0.){vec3 fd=uFlash.xyz-w;c+=alb*vec3(1.,.66,.32)*uFlash.w/(1.+dot(fd,fd)*.35);}
 c=stormTint(c,w);oC=vec4(outc(fogit(c,w)),uA2C>.5?clamp(a,0.,1.):1.);}`;
const FS_SHADOW=`precision mediump float;out vec4 o;void main(){o=vec4(1.);}`;
const FS_SHLEAF=`precision highp float;precision highp sampler2DArray;in vec2 vUV;in vec2 vM;uniform sampler2DArray uLeaf;out vec4 o;void main(){if(texture(uLeaf,vec3(vUV,floor(vM.y+.5))).a<.4)discard;o=vec4(1.);}`;
/* Grass: one tile of blades drawn around the camera. Height, colour and where it grows come from textures of the island.
   Blades take the ground's own colour and slope, so a lawn reads as one surface; gusts of wind roll over it as lighter waves, and people push it aside (uFoot). */
const VS_GRASS=`layout(location=0) in vec4 aP;layout(location=1) in vec4 aD;uniform mat4 uVP;uniform vec2 uO;uniform float uWide,uMax,uHalfW,uCell,uFlw;uniform highp sampler2D uHgt;uniform sampler2D uCol;uniform vec4 uFoot[6];
${COMMON}
out vec3 vW,vN,vC;out float vK;
vec3 hAt(vec2 p){vec2 g=(p+uHalfW)/uCell;ivec2 i=ivec2(floor(g));vec2 f=g-vec2(i);float a=texelFetch(uHgt,i,0).r,b=texelFetch(uHgt,i+ivec2(0,1),0).r,c=texelFetch(uHgt,i+ivec2(1,1),0).r,d=texelFetch(uHgt,i+ivec2(1,0),0).r;
 return vec3(f.y>f.x?a+f.y*(b-a)+f.x*(c-b):a+f.x*(d-a)+f.y*(c-d),mix(d-a,c-b,f.y)/uCell,mix(b-a,c-d,f.x)/uCell);} // height and slope
void main(){vec2 b=aP.xy+uO;ivec2 n=textureSize(uCol,0);vec4 C=texture(uCol,((b+uHalfW)/uCell+.5)/vec2(n));float dist=length(b-uEye.xz);
 float grow=smoothstep(.45,.75,C.a+(aD.w-.5)*.35)*(1.-smoothstep(uMax*.66,uMax,dist+aD.w*uMax*.16));
 if(grow<.05){vW=vN=vC=vec3(0.);vK=0.;gl_Position=vec4(0.,0.,-9.,1.);return;}
 vec3 g=hAt(b);float t=min(aP.w,1.),ang=aD.x*6.2832,mead=smoothstep(.42,.78,vn2(b*.043+3.)),H=(.13+.13*aD.y+mead*(.1+.24*aD.y))*grow;vec2 dr=vec2(cos(ang),sin(ang)),sd=vec2(-dr.y,dr.x);
 float gust=smoothstep(.34,.86,vn2(b*.06-uT*vec2(.55,.33))),sway=gust*1.15+(.18+.3*gust)*sin(uT*(2.6+aD.y)+b.x*.7+b.y*.5+aD.x*5.);
 vec2 bend=dr*(.1+.4*aD.z)*H*t*t*1.3+vec2(.84,.54)*sway*.5*t*t*H;
 for(int i=0;i<6;i++){vec4 q=uFoot[i];if(q.w<=0.)continue;vec2 d=b-q.xz;float l=length(d),k=(1.-smoothstep(.1,q.w,l))*step(abs(q.y-g.x),.9);bend+=d/max(l,.04)*k*t*H*.95;H*=1.-.62*k;}
 vec3 w=vec3(b.x+bend.x+sd.x*aP.z*uWide,g.x-.02+H*t*(1.-.25*aD.z*t),b.y+bend.y+sd.y*aP.z*uWide);
 vW=w;vK=t;vN=normalize(vec3(-g.y,1.,-g.z)+vec3(dr.x,0.,dr.y)*.22*t+vec3(sd.x,0.,sd.y)*sign(aP.z)*.2);
 vec3 lw=lawn(pow(C.rgb,vec3(2.2)),b);float dry=step(.955,fract(aD.x*37.1+aD.y*11.3));
 if(uFlw>.5){float pk=smoothstep(.54,.68,vn2(b*.055+31.));if(aD.w>pk*.92||C.a<.8||grow<.4){vW=vN=vC=vec3(0.);vK=0.;gl_Position=vec4(0.,0.,-9.,1.);return;}
  if(aP.w>1.5){float r=fract(aP.w*.5)*2.,R=(.021+.013*aD.y)*uWide;vec3 n=normalize(vec3(bend.x,H*.9,bend.y)+uSun*H*.8),T=normalize(cross(n,vec3(.31,.1,.95))),B=cross(n,T);bool eye=aP.w>3.5;w=vec3(b.x+bend.x,g.x-.02+H,b.y+bend.y)+(T*cos(aP.z)+B*sin(aP.z))*R*r+n*R*(eye?.16:.3*r);
   float kd=fract(floor(vn2(b*.013+50.)*5.)*.25+step(.74,aD.x)*.25);vC=eye?vec3(.72,.34,.015):kd<.2?vec3(.80,.80,.76):kd<.45?vec3(.90,.56,.02):kd<.7?vec3(.30,.13,.66):vec3(.70,.035,.02);vC*=eye?1.:mix(.72,1.05,r);vW=w;vN=n;vK=.35;gl_Position=uVP*vec4(w,1.);return;}}
 vC=lw*mix(.58,1.16+.2*gust,t)*(.86+.28*aD.y)*mix(vec3(1.),vec3(1.16,1.06,.74),t*aD.w*.8);vC=mix(vC,vec3(.42,.36,.17)*(.6+.6*t),dry*.6*(.4+.6*mead));
 gl_Position=uVP*vec4(w,1.);}`;
const FS_GRASS=`precision highp float;in vec3 vW,vN,vC;in float vK;out vec4 oC;${COMMON}${SHADOW_GL}${LIGHT_GL}
void main(){vec3 w=vW,N=normalize(vN),V=uEye-w;float L=length(V);V/=L;float s=shadowF(w,vec3(0.,1.,0.),.8);vec3 sun=uSunC*s;float d=max(dot(N,uSun),0.),bk=pow(max(dot(-V,uSun),0.),3.);
 vec3 c=vC*(sun*d*(.72+.28*vK)+hemi(N)*(.55+.45*vK));c+=vC*vec3(1.05,1.12,.5)*sun*(bk*vK*.5+.05*vK);if(uNight>.02)c+=vC*lamps(w,vec3(0.,1.,0.));vec3 H=normalize(uSun+V);c+=sun*pow(max(dot(N,H),0.),26.)*.035*vK;
 if(uFlash.w>0.){vec3 fd=uFlash.xyz-w;c+=vC*vec3(1.,.66,.32)*uFlash.w/(1.+dot(fd,fd)*.35);}
 c=stormTint(c,w);oC=vec4(outc(fogit(c,w)),1.);}`;
const VS_FULL=`layout(location=0) in vec2 aP;out vec2 vU;void main(){vU=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}`;
const VS_SKY=`layout(location=0) in vec2 aP;uniform vec3 uF,uR,uU;out vec3 vD;void main(){vD=uF+aP.x*uR+aP.y*uU;gl_Position=vec4(aP,.99999,1.);}`;
const CLOUD={wind:[.0085,.0036],h:2.05}; // drift per second, and the height the picture of the clouds is moved at, in cloud units
const FS_SKY=`precision highp float;in vec3 vD;out vec4 oC;uniform float uStormIn;uniform vec3 uAge;${COMMON}
// The dome is repainted a strip at a time. uAge: seconds since the new part and the old part were painted, and where they meet.
// Every look-up is moved by the wind since then, so the clouds glide although each strip is only painted every couple of seconds.
vec2 drift(vec3 d,float age){float k=${CLOUD.h}/(max(d.y,0.)+.045);vec3 p=d*k;p.xz+=vec2(${CLOUD.wind})*age;return skyUV(normalize(p));}
vec3 clouds(vec3 d){vec2 a=drift(d,uAge.x),b=drift(d,uAge.y),u=a.y<uAge.z?a:b;vec2 q=d.xz*${CLOUD.h}/(max(d.y,0.)+.045)+vec2(${CLOUD.wind})*uT,n=vec2(vn2(q*24.),vn2(q*24.+17.))+.6*vec2(vn2(q*57.+5.),vn2(q*57.+29.))-.8;u+=n*.0015*smoothstep(.02,.12,d.y);vec2 t=.75/vec2(textureSize(uSkyT,0));
 return(textureLod(uSkyT,u+t*vec2(-1.,-1.),0.).rgb+textureLod(uSkyT,u+t*vec2(1.,-1.),0.).rgb+textureLod(uSkyT,u+t*vec2(-1.,1.),0.).rgb+textureLod(uSkyT,u+t,0.).rgb)*.25;}
void main(){vec3 d=normalize(vD);vec3 c=mix(skyCol(d),clouds(d),smoothstep(-.005,.03,d.y));float s=max(dot(d,uSun),0.);
 c+=uSunC*smoothstep(.99935,.9997,s)*14.*smoothstep(1.6,.6,textureLod(uSkyT,skyUV(d),3.).r/max(uSunC.r*.6,.2)-.5);
 c=mix(c,vec3(.16,.05,.3),uStormIn*.6);oC=vec4(outc(c),1.);}`;
/* The sky dome, painted a strip at a time into a texture. Clouds are a layer of real volume: shapes from the 3D noise block (textures.js), edges carved
   by smaller cells, flat bases, taller where the weather is thicker. Light reaches in from the sun, scattered a few times, so tops are white and bases soft blue. */
const FS_SKYGEN=`precision highp float;precision highp sampler3D;in vec2 vU;out vec4 oC;uniform float uCloud;uniform sampler3D uN3;${COMMON}
float rm(float v,float a,float b){return clamp((v-a)/(b-a),0.,1.);}
float dens(vec3 p,float h,float fine){vec3 o=p+vec3(${CLOUD.wind[0]},0.,${CLOUD.wind[1]})*uT;
 float w=vn2(o.xz*.21+4.)*.62+vn2(o.xz*.53+11.)*.38,cv=clamp((w-uCloud)*3.1,0.,1.);if(cv<=0.)return 0.;
 float top=mix(.3,1.,cv),pr=smoothstep(0.,.1,h)*(1.-smoothstep(top*.5,top,h));vec4 n=textureLod(uN3,o*vec3(.33,.36,.33),0.);
 float b=rm(n.r*(.62+.38*pr)*pr,.62-.42*cv,1.);if(b<=0.)return 0.;
 vec3 e=textureLod(uN3,o*1.27+vec3(.3,.1,.7),0.).gba;float k=mix(e.x,1.-e.x,.65*smoothstep(.0,.5,h))*.62+e.y*.26+e.z*.12;b=rm(b,k*.46*fine,1.);
 return b;}
void main(){vec2 q=(vU-.5)/.485;float r2=dot(q,q);float y=(1.-r2)/(1.+r2);vec3 d=normalize(vec3(q.x*(1.+max(y,0.)),max(y,0.),q.y*(1.+max(y,0.))));vec3 c=skyCol(d);
 if(r2<1.08&&d.y>.006){float iy=1./(d.y+.045),t0=1.6*iy,t1=2.75*iy;float NS=mix(72.,44.,smoothstep(.05,.6,d.y)),dt=(t1-t0)/NS,T=1.;vec3 acc=vec3(0.);float mu=dot(d,uSun);
  float ph=.62+.5*pow(max(mu,0.),3.)+1.5*pow(max(mu,0.),24.);vec3 lo=mix(uAmb,uSkyH,.55)*.62+uGnd*.16,hi=mix(uSkyH,vec3(1.)*dot(uSkyH,vec3(.34)),.3)*1.02;
  float t=t0+dt*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  for(float i=0.;i<NS;i++){vec3 p=d*t;float h=(p.y+.045*t-1.6)/1.15,D=dens(p,h,1.);
   if(D>.004){float ls=0.,st=.055;vec3 lp=p;for(int j=0;j<5;j++){lp+=uSun*st;ls+=dens(lp,(lp.y+.045*t-1.6)/1.15,j<2?1.:0.)*st;st*=1.7;}
    float od=ls*26.,li=exp(-od)*.6+exp(-od*.3)*.26+exp(-od*.08)*.12,pw=1.-exp(-D*9.-h*1.2);
    vec3 cl=uSunC*vec3(1.,.975,.93)*(li*ph*(.35+.65*pw)*.72)+mix(lo,hi,smoothstep(0.,.9,h))*(.55+.3*pw);
    float a=1.-exp(-D*dt*13.);acc+=T*a*cl;T*=1.-a;if(T<.02)break;}t+=dt;}
  float fd=smoothstep(.006,.16,d.y);c=mix(c,c*T+acc,fd);
  float ci=fb2(d.xz/(d.y+.12)*vec2(.8,2.4)+uT*.002);c+=mix(uSkyH,uSunC*.35,.45)*smoothstep(.52,.95,ci)*.13*fd*T;}
 oC=vec4(max(c,0.),1.);}`;
const VS_WATER=`layout(location=0) in vec3 aP;uniform mat4 uVP;out vec3 vW;void main(){vW=aP;gl_Position=uVP*vec4(aP,1.);}`;
const FS_WATER=`precision highp float;in vec3 vW;out vec4 oC;uniform sampler2D uDep;uniform float uHalf;${COMMON}${SHADOW_GL}
uniform vec3 uStorm;uniform vec4 uRip[24];uniform float uRipT;
// rings spreading from splashes: slope of the surface (xy) and fresh foam (z)
vec3 rings(vec2 p){vec3 o=vec3(0.);for(int i=0;i<24;i++){vec4 R=uRip[i];float age=uRipT-R.z;if(R.w<=0.||age<0.||age>3.2)continue;vec2 d=p-R.xy;float sc=.55+.45*R.w,r=length(d)/sc+1e-3;if(r>7.)continue;
  float front=age*(1.15+.25*R.w),x=r-front,env=exp(-x*x/(.05+age*.6))*min(R.w,1.6)*exp(-age*1.05)/(1.+r*.5),k=10./(1.+age*.7);o.xy+=d/(r*sc)*cos(x*k)*k*env*.07;
  o.z+=(smoothstep(.2,0.,abs(x+.02))*.5*exp(-age*1.6)+exp(-r*r*3.)*exp(-age*2.5))*min(R.w,1.5);}return o;}
vec2 ng(vec2 q){float a=vn2(q),b=vn2(q+vec2(.12,0.)),c=vn2(q+vec2(0.,.12));return vec2(b-a,c-a)/.12;}
void main(){vec3 w=vW;vec2 tc=w.xz/(2.*uHalf)+.5;vec4 D=vec4(1.,0.,.5,.5);if(tc.x>0.&&tc.x<1.&&tc.y>0.&&tc.y<1.)D=texture(uDep,tc);
 float dep=D.r*12.-2.,riv=smoothstep(.2,.8,D.g),oc=1.-riv;vec2 fl=D.ba*2.-1.;float L=length(uEye-w);
 vec2 g=(vec2(.8,.6)*.054*cos(dot(w.xz,vec2(.8,.6))*.9+uT*1.3)+vec2(-.5,.86)*.048*cos(dot(w.xz,vec2(-.5,.86))*1.6+uT*1.9)+vec2(.2,-.98)*.0435*cos(dot(w.xz,vec2(.2,-.98))*2.9+uT*2.6)+vec2(-.93,-.37)*.0376*cos(dot(w.xz,vec2(-.93,-.37))*4.7+uT*3.4))*oc;
 vec2 dr=vec2(uT*.35,uT*.2)*oc;float p0=fract(uT*.22),p1=fract(uT*.22+.5),bl=abs(p0*2.-1.);
 vec2 a0=w.xz*1.7+dr-fl*p0*4.*riv,a1=w.xz*1.7+dr-fl*p1*4.*riv+vec2(.43,.71);
 g+=mix(ng(a0),ng(a1),riv*bl)*.045*(1.+riv*.7)+ng(w.xz*4.3+dr*2.-fl*uT*1.8*riv)*.016+ng(w.xz*.31+dr*.4)*.05*oc;
 g*=mix(1.,.3,smoothstep(50.,400.,L));vec3 RG=L<140.?rings(w.xz):vec3(0.);g+=RG.xy;g+=(vec2(vn2(w.xz*9.+uT*vec2(.9,.4)),vn2(w.xz*9.3-uT*vec2(.5,.8)+7.))-.5)*.035*(1.-.7*riv)*(1.-smoothstep(10.,60.,L));
  // far away the waves are smaller than a pixel; their slopes still count: the mirror shows higher, bluer sky and is weaker at flat angles
 float rg=smoothstep(15.,320.,L)*oc;vec3 N=normalize(vec3(-g.x,1.,-g.y)),V=(uEye-w)/L,R0=reflect(-V,N);R0.y=abs(R0.y);vec3 R=normalize(R0+vec3(0.,.3*rg,0.));
 float fr=.02+.98*pow(1.-max(dot(N,V),0.),5.)/(1.+1.5*rg);float sh=shadowF(w,vec3(0.,1.,0.),1.);
 vec3 deep=mix(vec3(.004,.09,.21),vec3(.016,.07,.06),riv),shal=mix(vec3(.02,.36,.42),vec3(.07,.19,.14),riv);
 vec3 wc=mix(shal,deep,1.-exp(-max(dep,0.)*mix(.36,.9,riv)));float sun=max(uSun.y,0.);vec3 amb=uAmb*.7;
 vec3 c=wc*(amb+uSunC*sun*.45*(.4+.6*sh));
 c+=wc*uSunC*pow(clamp(dot(-V,uSun)*.5+.5,0.,1.),4.)*.25*sh;
 float sha=1.-smoothstep(0.,4.,dep),c1=vn2(w.xz*1.2+uT*vec2(.3,.2)),c2=vn2(w.xz*1.55-uT*vec2(.22,.31)+3.1),ca=pow(max(0.,1.-abs(c1-c2)*3.),6.);c+=vec3(.7,.9,.85)*ca*sha*.28*sun*sh*(1.-riv*.85);
 c=mix(c,skyRef(R,.03+.25*smoothstep(60.,500.,L)),fr*mix(1.,.82,rg));float sd=max(dot(R0,uSun),0.);c+=uSunC*(pow(sd,1400.)*mix(40.,10.,riv)+pow(sd,90.)*.22)*sh;float gl2=vn2(w.xz*26.+uT*vec2(1.7,-1.1))*vn2(w.xz*31.-uT*vec2(1.2,1.6));c+=uSunC*smoothstep(.62,.82,gl2)*pow(sd,12.)*1.1*sh*(1.-smoothstep(15.,90.,L));
 // foam: a wash that runs up the sand and back, and thin breaking lines that roll in; both are lace, not a white sheet
 float lace=vn2(w.xz*1.9+vec2(uT*.22,-uT*.1))*.5+vn2(w.xz*5.3-uT*.35)*.32+vn2(w.xz*13.+uT*.5)*.18,run=.42+.26*sin(uT*.55+vn2(w.xz*.07)*7.);
 float fo=(1.-smoothstep(0.,run,dep))*.72+(1.-smoothstep(run,run+.9,dep))*.34*oc;
 float ph=fract(dep*.3+uT*.09+vn2(w.xz*.045)*.8),sw=oc*(1.-smoothstep(.8,5.,dep))*smoothstep(.1,.7,dep);fo+=smoothstep(.8,.965,ph)*(1.-smoothstep(.975,1.,ph))*sw*.95;
 fo+=riv*(1.-smoothstep(0.,.8,dep))*.5*vn2(w.xz*2.-fl*uT*3.);fo=smoothstep(.36,.95,fo*(.35+1.25*lace));fo+=RG.z*(.55+.6*vn2(w.xz*7.+uT));fo=clamp(fo,0.,1.);
 c=mix(c,vec3(.8,.86,.9)*(amb+uSunC*.4*sh),fo*.85);
 float so=smoothstep(0.,35.,length(w.xz-uStorm.xy)-uStorm.z);c=mix(c,c*vec3(.55,.35,.95),so*.6);
 float al=mix(1.-exp(-max(dep,0.)*.3),mix(.62,.97,smoothstep(0.,1.4,dep)),riv)*.97+.03;al=max(al,smoothstep(2.2,5.8,dep)*oc);float dz=h2(gl_FragCoord.xy+fract(uT*7.)*91.)-.5;al+=dz*.02;c+=dz*.006;
 oC=vec4(outc(fogit(c,w)),max(max(al,fo*.85),fr));}`;
const VS_PART=`layout(location=0) in vec3 aP;layout(location=1) in vec4 aC;layout(location=2) in float aS;uniform mat4 uVP;uniform float uPH;out vec4 vC;out float vB;
void main(){vec4 c=uVP*vec4(aP,1.);gl_Position=c;vB=step(aS,0.);float s=abs(aS);gl_PointSize=clamp(s*uPH/max(c.w,.1),vB>.5?2.:1.,260.);vC=vec4(pow(max(aC.rgb,0.),vec3(2.2)),aC.a*smoothstep(.2,1.4,c.w));}`;
const FS_PART=`precision mediump float;in vec4 vC;in float vB;out vec4 oC;uniform float uK;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;
 if(vB>.5){float z=sqrt(1.-r);vec3 n=vec3(p.x,-p.y,z);float l=max(dot(n,normalize(vec3(.4,.7,.6))),0.),rim=pow(1.-z,2.);oC=vec4(vC.rgb*uK*(.55+.45*l+.9*rim)+uK*1.8*pow(l,20.),vC.a*smoothstep(1.,.7,r)*(.72+.28*rim));return;}
 float n=1.-.35*sin(p.x*4.+p.y*3.)*sin(p.y*5.-p.x*2.);oC=vec4(vC.rgb*uK,vC.a*(1.-r)*(1.-r)*n);}`;
const VS_FX=`layout(location=0) in vec3 aP;layout(location=1) in vec4 aC;uniform mat4 uVP;out vec4 vC;void main(){vC=aC;gl_Position=uVP*vec4(aP,1.);}`;
const FS_FX=`precision mediump float;in vec4 vC;out vec4 oC;uniform float uK;void main(){oC=vec4(pow(vC.rgb,vec3(2.2))*uK,vC.a);}`;
const VS_STORM=`layout(location=0) in vec3 aP;uniform mat4 uVP;uniform vec4 uC;out vec3 vW;out float vY;
void main(){vec3 w=vec3(uC.x+aP.x*uC.z,uC.w<0.?aP.y*26.-26.-uC.w:aP.y*uC.w-30.,uC.y+aP.z*uC.z);vW=w;vY=aP.y;gl_Position=uVP*vec4(w,1.);}`;
const FS_STORM=`precision highp float;in vec3 vW;in float vY;out vec4 oC;uniform highp vec4 uC;${COMMON}
void main(){vec3 p=vec3(vW.x*.025,vW.y*.03-uT*.22,vW.z*.025);float n=fb3(p),n2=fb3(p*2.6+vec3(0.,-uT*.3,uT*.05));
 vec3 c=mix(vec3(.10,.012,.28),vec3(1.1,.4,1.6),n2*n*1.4);c+=vec3(1.6,.9,2.4)*pow(max(0.,1.-abs(n2-.5)*14.),3.)*.5;float a=(.30+.45*n)*(1.-smoothstep(.55,1.,vY));float dd=length(vW-uEye);a*=(.35+.65*smoothstep(3.,30.,dd))*(1.-.94*smoothstep(50.,380.,dd));
 if(uC.w<0.){c=vec3(.05,.75,.68)*(.5+n+.9*pow(max(0.,1.-abs(n2-.5)*9.),2.));a*=1.15;}
 oC=vec4(outc(c),a);}`;

function mkProg(vs,fs,head=''){const H='#version 300 es\n'+head;
 const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,H+s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)){const e=gl.getShaderInfoLog(o);console.error(e);throw new Error('shader: '+e)}return o};
 const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,vs));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error('link: '+gl.getProgramInfoLog(p));
 const U={},A={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const a=gl.getActiveUniform(p,i);U[a.name.replace('[0]','')]={l:gl.getUniformLocation(p,a.name),t:a.type}}
 for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_ATTRIBUTES);i<n;i++){const a=gl.getActiveAttrib(p,i);A[a.name]=gl.getAttribLocation(p,a.name)}
 // every shared texture has its own fixed unit; 0 and 1 are free for one-off use
 gl.useProgram(p);for(const k in TEXU)if(U[k])gl.uniform1i(U[k].l,TEXU[k]);curP=null;return{p,U,A}}
const TEXU={uSkT:1,uAlb:2,uNrm:3,uLeaf:4,uShA:5,uSplat:6,uSkyT:7,uHgt:8,uCol:9};
function bindUnit(name,target,tex){gl.activeTexture(gl.TEXTURE0+TEXU[name]);gl.bindTexture(target,tex);gl.activeTexture(gl.TEXTURE0)}
function setU(P,name,v){const u=P.U[name];if(!u)return;switch(u.t){case gl.FLOAT:gl.uniform1f(u.l,v);break;case gl.FLOAT_VEC2:gl.uniform2fv(u.l,v);break;case gl.FLOAT_VEC3:gl.uniform3fv(u.l,v);break;case gl.FLOAT_VEC4:gl.uniform4fv(u.l,v);break;case gl.FLOAT_MAT3:gl.uniformMatrix3fv(u.l,false,v);break;case gl.FLOAT_MAT4:gl.uniformMatrix4fv(u.l,false,v);break;default:gl.uniform1i(u.l,v)}}
let curP=null;function use(P){if(curP===P)return;gl.useProgram(P.p);for(let i=0;i<8;i++)gl.disableVertexAttribArray(i);for(const k in P.A)if(P.A[k]>=0&&k!=='aT')gl.enableVertexAttribArray(P.A[k]);curP=P}
const PM=mkProg(VS_MAIN,FS_MAIN),PL=mkProg(VS_MAIN,FS_LEAF),PG=mkProg(VS_GRASS,FS_GRASS),PS=mkProg(VS_MAIN,FS_SHADOW),PSL=mkProg(VS_MAIN,FS_SHLEAF),PSKY=mkProg(VS_SKY,FS_SKY),PSG=mkProg(VS_FULL,FS_SKYGEN),PW=mkProg(VS_WATER,FS_WATER),PP=mkProg(VS_PART,FS_PART),PFX=mkProg(VS_FX,FS_FX),PST=mkProg(VS_STORM,FS_STORM);
const LIT=[PM,PL,PG,PSKY,PSG,PW,PST];
function drawMesh(P,mesh,m,tint,n){if(!mesh||!mesh.n||n===0)return;gl.bindBuffer(gl.ARRAY_BUFFER,mesh.b);const A=P.A;gl.vertexAttribPointer(A.aP,3,gl.FLOAT,false,24,0);
 if(A.aN>=0)gl.vertexAttribPointer(A.aN,3,gl.BYTE,true,24,12);if(A.aC>=0)gl.vertexAttribPointer(A.aC,4,gl.UNSIGNED_BYTE,true,24,16);if(A.aM>=0)gl.vertexAttribPointer(A.aM,4,gl.UNSIGNED_BYTE,false,24,20);
 setU(P,'uM',m);if(P.U.uNM)setU(P,'uNM',m===ID4?ID3:M4.nm(m));if(P.U.uTint)setU(P,'uTint',tint||WHITE);gl.drawArrays(gl.TRIANGLES,0,n||mesh.n)}
// fixed buffers
const skyBuf=(()=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);return b})();
function fullTri(P){use(P);gl.bindBuffer(gl.ARRAY_BUFFER,skyBuf);gl.vertexAttribPointer(P.A.aP,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,3)}
const waterBuf=(()=>{const b=gl.createBuffer(),S=5000;gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-S,0,-S,-S,0,S,S,0,S,-S,0,-S,S,0,S,S,0,-S]),gl.STATIC_DRAW);return b})();
const stormBuf=(()=>{const k=128,v=[];for(let i=0;i<k;i++){const a=i/k*Math.PI*2,b=(i+1)/k*Math.PI*2,A=[Math.cos(a),0,Math.sin(a)],B=[Math.cos(b),0,Math.sin(b)];v.push(A[0],0,A[2],B[0],0,B[2],B[0],1,B[2],A[0],0,A[2],B[0],1,B[2],A[0],1,A[2])}const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.STATIC_DRAW);return{b,n:v.length/3}})();
const dynBuf=gl.createBuffer();
// three depth layers for the shadow cascades
let SHR=2048;const shTex=gl.createTexture(),shFB=[0,1,2].map(()=>gl.createFramebuffer());
function makeShadow(res){SHR=res;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,shTex);gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.DEPTH_COMPONENT24,res,res,3,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
 for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]])gl.texParameteri(gl.TEXTURE_2D_ARRAY,k,v);
 shFB.forEach((f,i)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,shTex,0,i);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)});gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D_ARRAY,null);bindUnit('uShA',gl.TEXTURE_2D_ARRAY,shTex)}
makeShadow(2048);
const SUN=V3.norm([.55,.62,.32]),SUNC=[2.5,2.3,2.0],LIGHT={fog:1,exp:1,cloud:.5,dirty:true};
// sky and ambient colours live in every program that shades; SUN/SUNC are updated in place and sent each frame
function setLight(L){const s=V3.norm(L.sun);for(let i=0;i<3;i++){SUN[i]=s[i];SUNC[i]=L.sunC[i]}LIGHT.fog=L.fog;LIGHT.exp=L.exp;LIGHT.cloud=L.cloud||.5;LIGHT.lamp=L.lamp||0;LIGHT.dirty=true;
 for(const P of LIT){use(P);setU(P,'uAmb',L.amb);setU(P,'uGnd',L.gnd);setU(P,'uSkyH',L.skyH);setU(P,'uSkyZ',L.skyZ)}}
