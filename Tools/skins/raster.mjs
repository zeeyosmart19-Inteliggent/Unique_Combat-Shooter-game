// Tiny software renderer for checking imports: draws triangles with a depth buffer into a PNG (front and side views side by side).
import fs from 'node:fs';import zlib from 'node:zlib';
export function png(file,w,h,rgb){const raw=Buffer.alloc((w*3+1)*h);for(let y=0;y<h;y++){raw[y*(w*3+1)]=0;rgb.copy(raw,y*(w*3+1)+1,y*w*3,(y+1)*w*3)}
 const crcT=new Int32Array(256).map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c});const crc=b=>{let c=-1;for(const x of b)c=crcT[(c^x)&255]^(c>>>8);return(c^-1)>>>0};
 const chunk=(t,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([l,td,c])};
 const ih=Buffer.alloc(13);ih.writeUInt32BE(w,0);ih.writeUInt32BE(h,4);ih[8]=8;ih[9]=2;fs.writeFileSync(file,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]))}
// tris: array of {a,b,c (xyz), col:[r,g,b] 0-1}; views: list of functions mapping xyz -> [u,v,depth]
export function render(file,tris,views,size=420){const W=size*views.length,H=size,img=Buffer.alloc(W*H*3,40),Z=new Float32Array(W*H).fill(-1e9);
 let a=[1e9,1e9],b=[-1e9,-1e9];for(const t of tris)for(const p of[t.a,t.b,t.c])for(const V of views){const q=V(p);a=[Math.min(a[0],q[0]),Math.min(a[1],q[1])];b=[Math.max(b[0],q[0]),Math.max(b[1],q[1])]}
 const sc=(size-20)/Math.max(b[0]-a[0],b[1]-a[1]);const L=[.4,.7,.6],ll=Math.hypot(...L);
 views.forEach((V,vi)=>{const ox=vi*size;for(const t of tris){const P=[t.a,t.b,t.c].map(p=>{const q=V(p);return[ox+10+(q[0]-a[0])*sc+(size-20-(b[0]-a[0])*sc)/2,H-10-(q[1]-a[1])*sc,q[2]]});
  const n=t.n||[0,0,1],sh=.45+.55*Math.max(0,Math.abs(V([n[0],n[1],n[2]],1)[2])),c=t.col.map(x=>Math.min(255,x*sh*255));
  const x0=Math.max(ox,Math.floor(Math.min(P[0][0],P[1][0],P[2][0]))),x1=Math.min(ox+size-1,Math.ceil(Math.max(P[0][0],P[1][0],P[2][0]))),y0=Math.max(0,Math.floor(Math.min(P[0][1],P[1][1],P[2][1]))),y1=Math.min(H-1,Math.ceil(Math.max(P[0][1],P[1][1],P[2][1])));
  const d=(P[1][0]-P[0][0])*(P[2][1]-P[0][1])-(P[2][0]-P[0][0])*(P[1][1]-P[0][1]);if(Math.abs(d)<1e-9)continue;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const w1=((x-P[0][0])*(P[2][1]-P[0][1])-(P[2][0]-P[0][0])*(y-P[0][1]))/d,w2=((P[1][0]-P[0][0])*(y-P[0][1])-(x-P[0][0])*(P[1][1]-P[0][1]))/d,w0=1-w1-w2;if(w0<0||w1<0||w2<0)continue;
   const z=w0*P[0][2]+w1*P[1][2]+w2*P[2][2],k=y*W+x;if(z<=Z[k])continue;Z[k]=z;img[k*3]=c[0];img[k*3+1]=c[1];img[k*3+2]=c[2]}}});png(file,W,H,img)}
// front (looking along -z, so +z faces the viewer), side (from +x) and top
export const FRONT=(p,isN)=>isN?[0,0,p[2]]:[p[0],p[1],p[2]],SIDE=(p,isN)=>isN?[0,0,p[0]]:[-p[2],p[1],p[0]],BACK=(p,isN)=>isN?[0,0,-p[2]]:[-p[0],p[1],-p[2]];
