// node Tools/skins/preview_tex.mjs <id> out.png [lod] : renders a converted character with its atlas texture (rest pose, front / side / back)
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';import os from 'node:os';import {render,FRONT,SIDE,BACK} from './raster.mjs';
const[id,out,lodS]=process.argv.slice(2),D=path.resolve(path.dirname(new URL(import.meta.url).pathname),'../../Play/skins/models');
const cat=JSON.parse(fs.readFileSync(path.join(D,'catalog.json'),'utf8'));const s=cat.skins.find(x=>x.id===id),buf=fs.readFileSync(path.join(D,s.file)),[off,n,uo]=s.lods[+(lodS||0)];
const bmp=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'uc-pv-')),'a.bmp');execFileSync('/usr/bin/sips',['-s','format','bmp','-Z','1024',path.join(D,s.tex),'--out',bmp],{stdio:'ignore'});
const b=fs.readFileSync(bmp),bo=b.readUInt32LE(10),w=b.readInt32LE(18),h0=b.readInt32LE(22),bpp=b.readUInt16LE(28),h=Math.abs(h0),row=Math.ceil(w*bpp/32)*4;
const tex=(u,v)=>{const x=Math.min(w-1,Math.max(0,Math.floor(u*w))),y=Math.min(h-1,Math.max(0,Math.floor(v*h))),sy=h0>0?h-1-y:y,o=bo+sy*row+x*bpp/8;return[b[o+2]/255,b[o+1]/255,b[o]/255]};
const f=new Float32Array(buf.buffer,buf.byteOffset+off,n*6),i8=new Int8Array(buf.buffer,buf.byteOffset+off,n*24),uv=new Uint16Array(buf.buffer.slice(buf.byteOffset+uo,buf.byteOffset+uo+n*4)),tris=[];
for(let k=0;k<n;k+=3){const v=[0,1,2].map(j=>[f[(k+j)*6],f[(k+j)*6+1],f[(k+j)*6+2]]),bb=k*24;const cu=(uv[k*2]+uv[k*2+2]+uv[k*2+4])/3/65535,cv=(uv[k*2+1]+uv[k*2+3]+uv[k*2+5])/3/65535;
 tris.push({a:v[0],b:v[1],c:v[2],n:[i8[bb+12]/127,i8[bb+13]/127,i8[bb+14]/127],col:tex(cu,cv).map(x=>Math.min(1,x*1.25))})}
render(out,tris,[FRONT,SIDE,BACK],480);console.log(id,n/3,'tris')
