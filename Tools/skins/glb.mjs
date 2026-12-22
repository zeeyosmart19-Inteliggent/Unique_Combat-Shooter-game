// Minimal glTF 2.0 binary (.glb) reader for the skin importer: scene graph, node world matrices, mesh primitives, skins, images.
// No dependencies. Only what the importer needs; not a general glTF implementation.
import fs from 'node:fs';
const CT={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},NC={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
export function readGLB(file){const buf=fs.readFileSync(file);if(buf.readUInt32LE(0)!==0x46546c67)throw new Error('not a .glb file: '+file);
 let o=12,J=null,BIN=null;while(o<buf.length){const len=buf.readUInt32LE(o),type=buf.readUInt32LE(o+4);const d=buf.subarray(o+8,o+8+len);if(type===0x4e4f534a)J=JSON.parse(d.toString('utf8'));else if(type===0x004e4942)BIN=d;o+=8+len}
 const G={J,BIN};
 G.acc=i=>{const a=J.accessors[i],bv=J.bufferViews[a.bufferView],T=CT[a.componentType],n=NC[a.type],st=bv.byteStride||T.BYTES_PER_ELEMENT*n,base=(bv.byteOffset||0)+(a.byteOffset||0),out=new Float32Array(a.count*n);
  const dv=new DataView(BIN.buffer,BIN.byteOffset);const rd={5120:'getInt8',5121:'getUint8',5122:'getInt16',5123:'getUint16',5125:'getUint32',5126:'getFloat32'}[a.componentType];
  for(let k=0;k<a.count;k++)for(let c=0;c<n;c++){let v=dv[rd](base+k*st+c*T.BYTES_PER_ELEMENT,true);if(a.normalized){v=a.componentType===5121?v/255:a.componentType===5123?v/65535:a.componentType===5120?Math.max(v/127,-1):Math.max(v/32767,-1)}out[k*n+c]=v}
  if(a.sparse)throw new Error('sparse accessors not supported');return{d:out,n,count:a.count}};
 G.image=i=>{const im=J.images[i];if(im.bufferView===undefined)throw new Error('external image not supported');const bv=J.bufferViews[im.bufferView];return{bytes:BIN.subarray(bv.byteOffset||0,(bv.byteOffset||0)+bv.byteLength),mime:im.mimeType}};
 // world matrices (column-major 4x4)
 const W=new Array(J.nodes.length),par=new Array(J.nodes.length).fill(-1);J.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>par[c]=i));
 const local=n=>{if(n.matrix)return Float64Array.from(n.matrix);const t=n.translation||[0,0,0],r=n.rotation||[0,0,0,1],s=n.scale||[1,1,1],[x,y,z,w]=r;
  return Float64Array.from([(1-2*(y*y+z*z))*s[0],2*(x*y+z*w)*s[0],2*(x*z-y*w)*s[0],0,2*(x*y-z*w)*s[1],(1-2*(x*x+z*z))*s[1],2*(y*z+x*w)*s[1],0,2*(x*z+y*w)*s[2],2*(y*z-x*w)*s[2],(1-2*(x*x+y*y))*s[2],0,t[0],t[1],t[2],1])};
 const world=i=>{if(W[i])return W[i];const L=local(J.nodes[i]);return W[i]=par[i]<0?L:mul(world(par[i]),L)};J.nodes.forEach((_,i)=>world(i));G.W=W;G.parent=par;return G}
export function mul(a,b){const o=new Float64Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];o[c*4+r]=s}return o}
export function pt(m,x,y,z){return[m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]]}
export function dir(m,x,y,z){return[m[0]*x+m[4]*y+m[8]*z,m[1]*x+m[5]*y+m[9]*z,m[2]*x+m[6]*y+m[10]*z]}
// every triangle of the model in its rest pose, in world space (skinned meshes are posed by their joints' node transforms)
export function triangles(G,filter){const{J}=G,out=[];
 J.nodes.forEach((node,ni)=>{if(node.mesh===undefined)return;if(filter&&!filter(node,ni))return;const mesh=J.meshes[node.mesh],sk=node.skin!==undefined?J.skins[node.skin]:null;
  let JM=null;if(sk){const ibm=G.acc(sk.inverseBindMatrices).d;JM=sk.joints.map((j,k)=>mul(G.W[j],Float64Array.from(ibm.subarray(k*16,k*16+16))))}
  for(const pr of mesh.primitives){if(pr.mode!==undefined&&pr.mode!==4)continue;const A=pr.attributes,P=G.acc(A.POSITION).d,N=A.NORMAL!==undefined?G.acc(A.NORMAL).d:null,UV=A.TEXCOORD_0!==undefined?G.acc(A.TEXCOORD_0).d:null;
   const JO=sk&&A.JOINTS_0!==undefined?G.acc(A.JOINTS_0).d:null,WE=sk&&A.WEIGHTS_0!==undefined?G.acc(A.WEIGHTS_0).d:null,n=P.length/3;const VP=new Float32Array(n*3),VN=new Float32Array(n*3);
   for(let v=0;v<n;v++){let p,q;const x=P[v*3],y=P[v*3+1],z=P[v*3+2],nx=N?N[v*3]:0,ny=N?N[v*3+1]:1,nz=N?N[v*3+2]:0;
    if(JO){p=[0,0,0];q=[0,0,0];for(let k=0;k<4;k++){const w=WE[v*4+k];if(!w)continue;const M=JM[JO[v*4+k]],a=pt(M,x,y,z),b=dir(M,nx,ny,nz);for(let c=0;c<3;c++){p[c]+=a[c]*w;q[c]+=b[c]*w}}}
    else{p=pt(G.W[ni],x,y,z);q=dir(G.W[ni],nx,ny,nz)}const l=Math.hypot(...q)||1;VP.set(p,v*3);VN.set([q[0]/l,q[1]/l,q[2]/l],v*3)}
   const I=pr.indices!==undefined?G.acc(pr.indices).d:Float32Array.from({length:n},(_,i)=>i);
   out.push({node:ni,name:node.name||'',skin:node.skin,mat:pr.material,prim:pr,P:VP,N:VN,UV,I})}});return out}
