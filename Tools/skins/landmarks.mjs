// node Tools/skins/landmarks.mjs model.glb out.png [skin] : front and side views scaled to height 1 on a grid (lines every 0.05, bright every 0.1),
// used to read off joint positions for models without a usable rig (see models.json "joints").
import {readGLB,triangles} from './glb.mjs';import {png} from './raster.mjs';
const[f,out,sk]=process.argv.slice(2);const G=readGLB(f);let T=triangles(G,sk!==undefined&&sk!==''?(n)=>String(n.skin)===sk:null);
const V=[];for(const t of T)for(let i=0;i<t.I.length;i++){const k=t.I[i];V.push([t.P[k*3],t.P[k*3+1],t.P[k*3+2],t.N[k*3],t.N[k*3+1],t.N[k*3+2]])}
let y0=1e9,y1=-1e9;for(const v of V){y0=Math.min(y0,v[1]);y1=Math.max(y1,v[1])}const H=y1-y0;let lx=0,lz=0,ln=0;for(const v of V)if(v[1]-y0<H*.4){lx+=v[0];lz+=v[2];ln++}lx/=ln;lz/=ln;
console.log(JSON.stringify({height:H,y0,cx:lx,cz:lz}));
const S=640,W=S*2,img=Buffer.alloc(W*S*3,30),Z=new Float32Array(W*S).fill(-1e9),m=20,sc=(S-2*m);
const views=[v=>[(v[0]-lx)/H,(v[1]-y0)/H,v[2],v[5]],v=>[-(v[2]-lz)/H,(v[1]-y0)/H,v[0],v[3]]];
views.forEach((F,vi)=>{const ox=vi*S;for(let i=0;i<V.length;i+=3){const P=[V[i],V[i+1],V[i+2]].map(F).map(q=>[ox+S/2+q[0]*sc,S-m-q[1]*sc,q[2],q[3]]);const sh=Math.round(90+150*Math.abs(P[0][3]));
 const x0=Math.max(ox,Math.floor(Math.min(P[0][0],P[1][0],P[2][0]))),x1=Math.min(ox+S-1,Math.ceil(Math.max(P[0][0],P[1][0],P[2][0]))),ya=Math.max(0,Math.floor(Math.min(P[0][1],P[1][1],P[2][1]))),yb=Math.min(S-1,Math.ceil(Math.max(P[0][1],P[1][1],P[2][1])));
 const d=(P[1][0]-P[0][0])*(P[2][1]-P[0][1])-(P[2][0]-P[0][0])*(P[1][1]-P[0][1]);if(Math.abs(d)<1e-9)continue;
 for(let y=ya;y<=yb;y++)for(let x=x0;x<=x1;x++){const a=((x-P[0][0])*(P[2][1]-P[0][1])-(P[2][0]-P[0][0])*(y-P[0][1]))/d,b=((P[1][0]-P[0][0])*(y-P[0][1])-(x-P[0][0])*(P[1][1]-P[0][1]))/d,c=1-a-b;if(a<0||b<0||c<0)continue;const z=c*P[0][2]+a*P[1][2]+b*P[2][2],k=y*W+x;if(z<=Z[k])continue;Z[k]=z;img[k*3]=img[k*3+1]=img[k*3+2]=sh}}
 for(let g=-10;g<=20;g++){const big=g%2===0,col=big?[255,80,60]:[60,140,255],px=S/2+ox+g*.05*sc,py=S-m-g*.05*sc;for(let t=0;t<S;t++){if(px>=ox&&px<ox+S){const k=(t*W+Math.round(px))*3;if(!(t%(big?1:3)))img.set(col,k)}if(py>=0&&py<S){const k=(Math.round(py)*W+ox+t)*3;if(!(t%(big?1:3)))img.set(col,k)}}}});
png(out,W,S,img);
