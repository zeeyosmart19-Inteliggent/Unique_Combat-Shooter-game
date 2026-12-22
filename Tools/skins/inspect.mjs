// node Tools/skins/inspect.mjs model.glb : rest-pose size and pose of each part, to set up an import
import {readGLB,triangles} from './glb.mjs';
for(const f of process.argv.slice(2)){const G=readGLB(f),T=triangles(G);console.log('==',f.split('/').pop(),'ext',G.J.extensionsUsed||[]);
 const groups={};for(const t of T){const k=t.skin!==undefined?'skin'+t.skin:'all';(groups[k]=groups[k]||[]).push(t)}
 for(const[k,ts]of Object.entries(groups)){const a=[1e9,1e9,1e9],b=[-1e9,-1e9,-1e9];let tri=0;for(const t of ts){tri+=t.I.length/3;for(let i=0;i<t.P.length;i+=3)for(let c=0;c<3;c++){a[c]=Math.min(a[c],t.P[i+c]);b[c]=Math.max(b[c],t.P[i+c])}}
  console.log(' ',k,'tris',tri,'min',a.map(v=>v.toFixed(2)).join(','),'max',b.map(v=>v.toFixed(2)).join(','),'parts',ts.length,[...new Set(ts.map(t=>t.name))].slice(0,10).join('|'))}}
