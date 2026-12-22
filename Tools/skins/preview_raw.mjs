// node Tools/skins/preview_raw.mjs model.glb out.png [skinIndex] : the model as it comes, front / side / back
import {readGLB,triangles} from './glb.mjs';import {render,FRONT,SIDE,BACK} from './raster.mjs';
const[f,out,sk]=process.argv.slice(2);const G=readGLB(f);const tris=[];
for(const t of triangles(G,sk!==undefined?(n)=>String(n.skin)===sk:null)){const P=t.P,N=t.N,I=t.I;for(let i=0;i<I.length;i+=3){const v=[I[i],I[i+1],I[i+2]].map(k=>[P[k*3],P[k*3+1],P[k*3+2]]);const n=[N[I[i]*3],N[I[i]*3+1],N[I[i]*3+2]];tris.push({a:v[0],b:v[1],c:v[2],n,col:[.8,.78,.72]})}}
render(out,tris,[FRONT,SIDE,BACK]);console.log(out,tris.length)
