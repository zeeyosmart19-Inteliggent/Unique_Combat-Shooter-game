// node Tools/skins/preview_skin.mjs <id> out.png [lod] [bones] : renders a converted character as the game will hold it in its rest pose
import fs from 'node:fs';import path from 'node:path';import {render,FRONT,SIDE,BACK} from './raster.mjs';
const[id,out,lodS,mode]=process.argv.slice(2),D=path.resolve(path.dirname(new URL(import.meta.url).pathname),'../../Play/skins/models');
const cat=JSON.parse(fs.readFileSync(path.join(D,'catalog.json'),'utf8'));const s=cat.skins.find(x=>x.id===id),buf=fs.readFileSync(path.join(D,s.file)),[off,n]=s.lods[+(lodS||0)];
const f=new Float32Array(buf.buffer,buf.byteOffset+off,n*6),i8=new Int8Array(buf.buffer,buf.byteOffset+off,n*24),u8=new Uint8Array(buf.buffer,buf.byteOffset+off,n*24);
const BC=[[.9,.9,.9],[.6,.6,.6],[1,.3,.3],[.3,1,.3],[1,.6,.2],[.2,.9,.9],[.3,.3,1],[1,1,.3],[.8,.3,1],[1,.4,.7]],tris=[];
for(let k=0;k<n;k+=3){const v=[0,1,2].map(j=>[f[(k+j)*6],f[(k+j)*6+1],f[(k+j)*6+2]]),b=(k)*24,col=mode==='bones'?BC[u8[b+21]]:[u8[b+16]/255,u8[b+17]/255,u8[b+18]/255];tris.push({a:v[0],b:v[1],c:v[2],n:[i8[b+12]/127,i8[b+13]/127,i8[b+14]/127],col})}
render(out,tris,[FRONT,SIDE,BACK],480);console.log(id,n/3,'tris')
