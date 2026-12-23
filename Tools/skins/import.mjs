// node Tools/skins/import.mjs [id ...]
// Converts the CC BY 4.0 characters and masks listed in models.json into the game's own format (Play/skins/models/).
//
// Characters: each vertex is bound to the game's 10 bones (0 hips, 1 chest+head, 2/3 upper arms, 4/5 forearms, 6/7 thighs, 8/9 shins; even = +x side).
// The whole model gets one scale (models.json height, default SKIN_H), so it keeps its own build and proportions; its arms and legs are only turned,
// about their own joints, into the rest pose the animation starts from (A-pose arms, straight legs). Its joint positions and bone lengths go into
// the catalogue as its rig, and skins/human.js animates it on those measurements instead of the game's own.
// Hands are cut off at the wrist: the game draws its own hands there so they can grip weapons. Textures are baked into vertex colours,
// with large triangles split first so the colours keep their detail. Three detail levels: close, mid, far.
// Output per character: <id>.bin, the game's vertex layout (24 bytes: xyz float, normal int8, rgb, -, palette slot, bone0, bone1, weight).
// Masks: placed on the game's head (head space of skins/human.js), unskinned, same vertex layout.
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {execFileSync} from 'node:child_process';
import {readGLB,triangles} from './glb.mjs';import {png} from './raster.mjs';
const HERE=path.dirname(new URL(import.meta.url).pathname),ROOT=path.resolve(HERE,'../..'),OUT=path.join(ROOT,'Play/skins/models');
const CFG=JSON.parse(fs.readFileSync(path.join(HERE,'models.json'),'utf8')),SRC=CFG.dir.replace(/^~/,os.homedir());
const TMP=fs.mkdtempSync(path.join(os.tmpdir(),'uc-skin-'));
// ---- the game's rest skeleton (skins/human.js: BD, SH, EL, WR, leg rest joints)
const BD={hip:.98,sx:.204,sy:1.475,ua:.29,fa:.262,dir:[.643,-.766,0]};
const SKIN_H=1.8; // metres, top of the head (helmet, hair) to the soles, when models.json gives no height
let G_SH,G_EL,G_WR,G_HIP,G_KN,G_AN; // the rest-pose joints of the character being converted (+x side), in game metres: its own measurements
const LOD={hi:{max:34000,cell:.006,uvq:400},lo:{cell:.028,uvq:110},far:{cell:.06}};
function add(a,b){return[a[0]+b[0],a[1]+b[1],a[2]+b[2]]}function sub(a,b){return[a[0]-b[0],a[1]-b[1],a[2]-b[2]]}function mul(a,s){return[a[0]*s,a[1]*s,a[2]*s]}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}function len(a){return Math.hypot(a[0],a[1],a[2])}function norm(a){const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]}
function cross(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
const sm=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)},lerp=(a,b,t)=>a+(b-a)*t;
// rotation taking unit a onto unit b (shortest arc), as a function on vectors
function arc(a,b){const c=dot(a,b),ax=cross(a,b),s=len(ax);if(s<1e-8)return c>0?(v=>v):(v=>mul(v,-1));const k=norm(ax),th=Math.atan2(s,c),C=Math.cos(th),S=Math.sin(th);
 return v=>add(add(mul(v,C),mul(cross(k,v),S)),mul(k,dot(k,v)*(1-C)))}
// ---- textures: sips (part of macOS) turns any embedded image into a BMP we can read
const texCache=new WeakMap();let texN=0;
function texture(G,texIndex){let C=texCache.get(G);if(!C)texCache.set(G,C=new Map());if(C.has(texIndex))return C.get(texIndex);const img=G.J.textures[texIndex].source,{bytes,mime}=G.image(img),nm='t'+(texN++);
 const src=path.join(TMP,nm+(mime==='image/jpeg'?'.jpg':'.png')),dst=path.join(TMP,nm+'.bmp');fs.writeFileSync(src,bytes);
 execFileSync('/usr/bin/sips',['-s','format','bmp','-Z','1024',src,'--out',dst],{stdio:'ignore'});let b=fs.readFileSync(dst);
 // sips writes a broken BMP for palette PNGs: go through JPEG instead
 if(![12,40,52,56,108,124].includes(b.readUInt32LE(14))){const j=path.join(TMP,nm+'_.jpg');execFileSync('/usr/bin/sips',['-s','format','jpeg',src,'--out',j],{stdio:'ignore'});execFileSync('/usr/bin/sips',['-s','format','bmp','-Z','1024',j,'--out',dst],{stdio:'ignore'});b=fs.readFileSync(dst)}
 // BMP: full (40+ byte) or core (12 byte) header; 8-bit palette, 24 or 32-bit colour
 const off=b.readUInt32LE(10),hs=b.readUInt32LE(14),core=hs===12,w=core?b.readUInt16LE(18):b.readInt32LE(18),h0=core?b.readInt16LE(20):b.readInt32LE(22),bpp=b.readUInt16LE(core?24:28),h=Math.abs(h0),row=Math.ceil(w*bpp/32)*4,px=new Float32Array(w*h*4);
 if(!(w>0&&h>0&&w<=8192&&h<=8192)||![8,24,32].includes(bpp))throw new Error('unreadable texture (bmp header '+hs+', '+w+'x'+h+', '+bpp+' bit)');const pal=14+hs,ps=core?3:4;
 for(let y=0;y<h;y++){const sy=h0>0?h-1-y:y;for(let x=0;x<w;x++){let o=off+sy*row+x*bpp/8,a=1;if(bpp===8)o=pal+b[o]*ps;else if(bpp===32)a=b[o+3]/255;px.set([b[o+2]/255,b[o+1]/255,b[o]/255,a],(y*w+x)*4)}}
 const t={w,h,px};C.set(texIndex,t);return t}
function sample(t,u,v){u=(u%1+1)%1;v=(v%1+1)%1;const x=u*t.w-.5,y=v*t.h-.5,x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0,o=[0,0,0,0];
 for(const[dx,dy,w]of[[0,0,(1-fx)*(1-fy)],[1,0,fx*(1-fy)],[0,1,(1-fx)*fy],[1,1,fx*fy]]){const xi=((x0+dx)%t.w+t.w)%t.w,yi=((y0+dy)%t.h+t.h)%t.h,k=(yi*t.w+xi)*4;for(let c=0;c<4;c++)o[c]+=t.px[k+c]*w}return o}
// colour of a material at a uv: base colour texture x factor; models with a black base and an emissive map (baked, unlit) use that instead
function shader(G,mi){const m=mi!==undefined?G.J.materials[mi]:{},pb=m.pbrMetallicRoughness||{},f=pb.baseColorFactor||[1,1,1,1];let tex=null,tc=0,fac=f;
 if(pb.baseColorTexture){tex=texture(G,pb.baseColorTexture.index);tc=pb.baseColorTexture.texCoord||0}
 else if(m.emissiveTexture&&f[0]+f[1]+f[2]<.01){tex=texture(G,m.emissiveTexture.index);tc=m.emissiveTexture.texCoord||0;fac=[...(m.emissiveFactor||[1,1,1]),1]}
 const name=(m.name||'').toLowerCase(),hard=/helm|glass|visor|metal|plate|goggle|magazine|blade|bullet|lock|headphone|headset/.test(name),blend=m.alphaMode==='BLEND';
 return{mi,tex,flat:fac,tc,hard,blend,col:(uv)=>{const c=tex&&uv?sample(tex,uv[0],uv[1]):[1,1,1,1];return[c[0]*fac[0],c[1]*fac[1],c[2]*fac[2],c[3]*(fac[3]??1)]}}}
const skinLike=c=>{const[r,g,b]=c,mx=Math.max(r,g,b),mn=Math.min(r,g,b);return r>=g&&g>=b*.92&&mx>.28&&mx-mn>.06&&(mx-mn)/mx<.62&&r-b>.06};
// ---- load a model's triangles as flat vertex lists in its own units
function load(G,filter,skipMats=[]){const V=[];for(const t of triangles(G,filter)){if(t.mat!==undefined&&skipMats.includes(G.J.materials[t.mat].name))continue;const sh=shader(G,t.mat),prim=t.prim,mesh=G.J.meshes[G.J.nodes[t.node].mesh].name||'';
  const UV=prim&&prim.attributes['TEXCOORD_'+sh.tc]!==undefined?G.acc(prim.attributes['TEXCOORD_'+sh.tc]).d:null;
  const JO=prim&&prim.attributes.JOINTS_0!==undefined?G.acc(prim.attributes.JOINTS_0).d:null,WE=prim&&prim.attributes.WEIGHTS_0!==undefined?G.acc(prim.attributes.WEIGHTS_0).d:null,sk=t.skin!==undefined?G.J.skins[t.skin]:null;
  for(let i=0;i<t.I.length;i++){const k=t.I[i];const uv=UV?[UV[k*2],UV[k*2+1]]:null;let jw=null;if(JO&&sk){jw=[];for(let q=0;q<4;q++)if(WE[k*4+q]>0)jw.push([sk.joints[JO[k*4+q]],WE[k*4+q]])}
   V.push({p:[t.P[k*3],t.P[k*3+1],t.P[k*3+2]],n:[t.N[k*3],t.N[k*3+1],t.N[k*3+2]],uv,sh,jw,mesh})}}return V}
// ---- joints of a mixamo rig, found in the mesh itself: each joint is the centre of the ring of vertices where its two bones' weights blend.
// (The skeleton's own node positions cannot be trusted: some exports have bind matrices that do not match their skeleton.)
function meshJoints(G,V){const nm=j=>(G.J.nodes[j].name||'').replace(/^mixamorig\d*:/,'').replace(/_\d+$/,'');const pairs={};
 const want=s=>({sh:[s+'Arm',s+'Shoulder'],el:[s+'Arm',s+'ForeArm'],wr:[s+'ForeArm',s+'Hand'],hip:[s+'UpLeg','Hips'],kn:[s+'UpLeg',s+'Leg'],an:[s+'Leg',s+'Foot']});
 const W={Left:want('Left'),Right:want('Right'),neck:['Neck','Spine2']},acc={};const add3=(k,p,w)=>{(acc[k]=acc[k]||[]).push([p,w])};
 const cent={};for(const v of V){if(!v.jw)continue;const m={};for(const[j,w]of v.jw){const n=nm(j);m[n]=(m[n]||0)+w;const c=cent[n]||(cent[n]=[0,0,0,0]);c[0]+=v.p[0]*w;c[1]+=v.p[1]*w;c[2]+=v.p[2]*w;c[3]+=w}
  for(const s of['Left','Right']){for(const[k,[A,B]]of Object.entries(W[s]))if(m[A]>.15&&m[B]>.15)add3(s+k,v.p,Math.min(m[A],m[B]));if(m[s+'ForeArm']>.6)add3(s+'fa',v.p,1)}if(m.Neck>.15&&(m.Spine2||0)>.15)add3('neck',v.p,Math.min(m.Neck,m.Spine2))}
 // weighted centre, then again with only the nearer half, so stray parts with bad weights cannot drag it away
 const centre=L=>{let c=[0,0,0],sw=0;for(const[p,w]of L){c[0]+=p[0]*w;c[1]+=p[1]*w;c[2]+=p[2]*w;sw+=w}c=c.map(x=>x/sw);for(let it=0;it<2;it++){const d=L.map(([p])=>Math.hypot(p[0]-c[0],p[1]-c[1],p[2]-c[2])),md=[...d].sort((a,b)=>a-b)[Math.floor(d.length*.5)];let n=[0,0,0],nw=0;L.forEach(([p,w],i)=>{if(d[i]<=md*1.2){n[0]+=p[0]*w;n[1]+=p[1]*w;n[2]+=p[2]*w;nw+=w}});if(nw>0)c=n.map(x=>x/nw)}return c};
 const get=(k,A,B)=>{const a=acc[k];if(a&&a.length>=6)return centre(a);const ca=cent[A],cb=cent[B];if(!ca||!cb)throw new Error('cannot find joint '+k);return[(ca[0]/ca[3]+cb[0]/cb[3])/2,(ca[1]/ca[3]+cb[1]/cb[3])/2,(ca[2]/ca[3]+cb[2]/cb[3])/2]};
 const J={};for(const s of['Left','Right']){J[s]={};for(const[k,[A,B]]of Object.entries(W[s]))J[s][k]=get(s+k,A,B);
  // the wrist: along the forearm's own direction, as long as the game's forearm is next to its upper arm (hand weights are often broken in exports)
  if(acc[s+'fa']&&acc[s+'fa'].length>20){const c=centre(acc[s+'fa']),e=J[s].el,d=norm(sub(c,e)),L=len(sub(e,J[s].sh))*BD.fa/BD.ua;J[s].wr=add(e,mul(d,L))}}J.neck=get('neck','Neck','Spine2');return J}
function mixamoJoints(G){const J={},find=re=>{const i=G.J.nodes.findIndex(n=>re.test((n.name||'').replace(/^mixamorig\d*:/,'').replace(/_\d+$/,'')));if(i<0)throw new Error('no joint '+re);return[G.W[i][12],G.W[i][13],G.W[i][14]]};
 for(const s of['Left','Right']){J[s]={sh:find(new RegExp('^'+s+'Arm$')),el:find(new RegExp('^'+s+'ForeArm$')),wr:find(new RegExp('^'+s+'Hand$')),hip:find(new RegExp('^'+s+'UpLeg$')),kn:find(new RegExp('^'+s+'Leg$')),an:find(new RegExp('^'+s+'Foot$'))}}
 J.neck=find(/^Neck$/);J.hips=find(/^Hips$/);return J}
function mixamoBone(name,leftSign){const n=name.replace(/^mixamorig\d*:/,'').replace(/_\d+$/,'');const side=/^Left/.test(n)?leftSign:/^Right/.test(n)?-leftSign:0,L=side>0?0:1;
 if(n==='Hips')return[[0,1]];if(n==='Spine')return[[0,.45],[1,.55]];if(/Arm$/.test(n)&&!/Fore/.test(n))return[[2+L,1]];if(/ForeArm$/.test(n))return[[4+L,1]];
 if(/Hand/.test(n))return[[4+L,1,'hand']];if(/UpLeg$/.test(n))return[[6+L,1]];if(/(Leg|Foot|Toe)/.test(n))return[[8+L,1]];return[[1,1]]}
// a bone with a name of its own (kneepads, holsters, pouches) moves with the nearest standard mixamo bone above it in the skeleton
const STD_BONE=/^(Hips|Spine\d?|Neck|Head|HeadTop_End|(Left|Right)(Shoulder|Arm|ForeArm|Hand.*|UpLeg|Leg|Foot|ToeBase|Toe_End))$/;
function boneMap(G,leftSign){const parent={},memo={},bare=i=>(G.J.nodes[i].name||'').replace(/^mixamorig\d*:/,'').replace(/_\d+$/,'');
 G.J.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>parent[c]=i));
 const of=i=>{if(i in memo)return memo[i];let k=i,guard=0;while(k!==undefined&&!STD_BONE.test(bare(k))&&guard++<64)k=parent[k];return memo[i]=mixamoBone(k===undefined?bare(i):bare(k),leftSign)};return of}
// ---- one character
function character(def){const G=readGLB(path.join(SRC,def.file));
 const filt=(node)=>(def.skin===undefined||node.skin===def.skin)&&!(def.skipUnskinned&&node.skin===undefined);
 let V=load(G,filt,def.skipMaterials||[]);
 // drop stretched triangles (stray strands from bad skinning)
 let y0=1e9,y1=-1e9;for(const v of V){y0=Math.min(y0,v.p[1]);y1=Math.max(y1,v.p[1])}const H=y1-y0;
 const ST={long:[],hand:[],blend:[],far:[]},hy=v=>(v.p[1]-y0)/H;
 {const K=[];for(let i=0;i<V.length;i+=3){const a=V[i].p,b=V[i+1].p,c=V[i+2].p;if(Math.max(len(sub(a,b)),len(sub(b,c)),len(sub(c,a)))<H*.22)K.push(V[i],V[i+1],V[i+2]);else ST.long.push(hy(V[i]))}V=K}
 let cx=0,cz=0,cn=0;for(const v of V)if(v.p[1]-y0<H*.4){cx+=v.p[0];cz+=v.p[2];cn++}cx/=cn;cz/=cn;
 const N=p=>[(p[0]-cx)/H,(p[1]-y0)/H,(p[2]-cz)/H];for(const v of V)v.q=N(v.p);
 // a head that floats above its collar in the original file (models.json headDrop, a share of the height, for the meshes in headMeshes) is lowered into it
 if(def.headDrop)for(const v of V)if(def.headMeshes.includes(v.mesh))v.q[1]-=def.headDrop;
 // joints, normalised: per side +1 (+x) and -1
 let J;if(def.rig==='mixamo'){const M=meshJoints(G,V),ls=Math.sign(N(M.Left.sh)[0])||1;J={neck:N(M.neck)[1],leftSign:ls};
   for(const s of['Left','Right']){const k=(s==='Left'?ls:-ls)>0?'p':'m';J[k]={sh:N(M[s].sh),el:N(M[s].el),wr:N(M[s].wr),hip:N(M[s].hip),kn:N(M[s].kn),an:N(M[s].an)}}}
 else{const j=def.joints;J={neck:j.neck};for(const[k,s]of[['p',1],['m',-1]]){const sh=[s*j.shoulder[0],j.shoulder[1],0],wr=[s*j.wrist[0],j.wrist[1],0],el=add(sh,mul(sub(wr,sh),BD.ua/(BD.ua+BD.fa))),hip=[s*j.hip[0],j.hip[1],0];
   J[k]={sh,el,wr,hip,kn:[s*j.hip[0],j.knee,0],an:[s*j.hip[0],j.ankle,0]}}}
 if(process.env.DEBUG)console.log(def.id,JSON.stringify(J,(k,v)=>typeof v==='number'?+v.toFixed(3):v));
 // placement: one scale s for everything (metres per model height), hip joints at z=0. The rig is the model's own measurements, both sides averaged:
 // hy hip joints, hx their half width, th/sh thigh and shin, an ankle height when standing, sx/sy/sz shoulders (sz: ahead of the hips), ua/fa upper arm and forearm
 const hipM=(J.p.hip[1]+J.m.hip[1])/2,shM=(J.p.sh[1]+J.m.sh[1])/2,s=def.height||SKIN_H,zH=(J.p.hip[2]+J.m.hip[2])/2,L2=(a,b)=>(len(sub(J.p[a],J.p[b]))+len(sub(J.m[a],J.m[b])))/2*s;
 const rig={hx:(J.p.hip[0]-J.m.hip[0])/2*s,hy:hipM*s,th:L2('hip','kn'),sh:L2('kn','an'),an:(J.p.an[1]+J.m.an[1])/2*s,sx:(J.p.sh[0]-J.m.sh[0])/2*s,sy:shM*s,sz:((J.p.sh[2]+J.m.sh[2])/2-zH)*s,ua:L2('sh','el'),fa:def.forearm||L2('el','wr')};
 rig.hip=rig.hy+.025; // the pelvis pivot of skins/human.js sits 2.5 cm above the hip joints
 G_SH=[rig.sx,rig.sy,rig.sz];G_EL=add(G_SH,mul(BD.dir,rig.ua));G_WR=add(G_EL,mul(BD.dir,rig.fa));G_HIP=[rig.hx,rig.hy,0];G_KN=[rig.hx,rig.hy-rig.th,0];G_AN=[rig.hx,rig.hy-rig.th-rig.sh,0];
 const torso=q=>[q[0]*s,q[1]*s,(q[2]-zH)*s];
 // limb maps: the model's limb turned about its joint onto the rest pose; along the bone it is fitted to the averaged length (both sides differ by a few mm), across it keeps its size
 const limb=(a,b,ga,gb)=>{const dm=norm(sub(b,a)),Lm=len(sub(b,a)),dg=norm(sub(gb,ga)),Lg=len(sub(gb,ga)),R=arc(dm,dg);
  return{a,b,dm,Lm,R,map:q=>{const v=sub(q,a),t=dot(v,dm),perp=sub(v,mul(dm,t));return add(add(ga,mul(dg,t/Lm*Lg)),mul(R(perp),s))},t:q=>dot(sub(q,a),dm)/Lm,d:q=>{const t=Math.min(1,Math.max(0,dot(sub(q,a),dm)/Lm));return len(sub(q,add(a,mul(dm,t*Lm))))}}};
 const mir=g=>[-g[0],g[1],g[2]],B=new Array(10);B[0]={map:torso,R:v=>v};B[1]={map:torso,R:v=>v};
 for(const[k,L,f]of[['p',0,g=>g],['m',1,mir]]){const j=J[k];B[2+L]=limb(j.sh,j.el,f(G_SH),f(G_EL));B[4+L]=limb(j.el,j.wr,f(G_EL),f(G_WR));B[6+L]=limb(j.hip,j.kn,f(G_HIP),f(G_KN));B[8+L]=limb(j.kn,j.an,f(G_KN),f(G_AN))}
 // ---- binding: [bone0, bone1, weight of bone0], or null for the hands
 const R0={2:.05,3:.05,4:.045,5:.045,6:.075,7:.075,8:.06,9:.06};
 const bindGeo=q=>{const side=q[0]>=0?0:1;let best=null,bd=1e9;
  const torsoD=Math.max(0,Math.abs(q[0])-.075)/.11+Math.max(0,q[1]-(J.neck+.12))*9+Math.max(0,hipM-.06-q[1])*12;
  for(const b of[2,4,6,8].map(x=>x+side)){const d=B[b].d(q)/R0[b];if(d<bd){bd=d;best=b}}
  const tw=sm(-.12,.2,(q[1]-hipM)/(shM-hipM));const torsoBind=tw>.5?[1,0,tw]:[0,1,1-tw];
  // a sleeve is thick: its inner half can be nearer the torso's side than the arm's axis. Outside the shoulder line, or hugging the upper arm, is arm.
  const W=(J.p.sh[0]-J.m.sh[0])/2*.92,ub=2+side,ax=Math.abs(q[0]),armSide=q[1]<J.neck&&(q[1]>hipM+.02&&(ax>W||B[ub].t(q)>-.1&&B[ub].d(q)<.085&&ax>W*.75)||q[1]>hipM-.12&&ax>W*1.6); // the last: hanging fingers, far outside the hips
  if(armSide&&best>=6){bd=1e9;for(const b of[ub,ub+2]){const d=B[b].d(q)/R0[b];if(d<bd){bd=d;best=b}}}
  if(!armSide&&(torsoD<=bd||q[1]>J.neck))return torsoBind;
  const t=B[best].t(q);
  if(best<4){const w=sm(-.15,.22,t);return w>.995?[best,best+2,1]:[best,1,w]}
  if(best<6){if(t>.96)return null;const w=sm(-.12,.12,t);return[best,best-2,w]}
  if(best<8){const w=sm(-.1,.16,t);return[best,0,w]}
  const w=sm(-.1,.1,t);return[best,best-2,w]};
 // body-only binding, for pieces an arm picked up that belong to the body (belts, holsters, jacket sides next to the hanging hands)
 const bindBody=q=>{const side=q[0]>=0?0:1,tw=sm(-.12,.2,(q[1]-hipM)/(shM-hipM)),torsoBind=tw>.5?[1,0,tw]:[0,1,1-tw];if(q[1]>hipM-.03)return torsoBind;
  const th=6+side,sh2=8+side,b=B[th].d(q)/R0[th]<=B[sh2].d(q)/R0[sh2]?th:sh2,t=B[b].t(q);if(b===th){const w=sm(-.1,.16,t);return[b,0,w]}return[b,b-2,sm(-.1,.1,t)]};
 const boneOf=boneMap(G,J.leftSign),bindRig=v=>{if(!v.jw||!v.jw.length)return bindGeo(v.q);const acc=new Array(10).fill(0);let hand=0;
  for(const[j,w]of v.jw)for(const[b,f,h]of boneOf(j)){acc[b]+=w*f;if(h)hand+=w*f}
  if(hand>.5){if(process.env.STAT){const top=v.jw.slice().sort((a,b)=>b[1]-a[1])[0];const k=(G.J.nodes[top[0]].name||'').replace(/^mixamorig\d*:/,'').replace(/_\d+$/,'')+' y'+v.q[1].toFixed(2);(globalThis.HSTAT=globalThis.HSTAT||{})[k]=(globalThis.HSTAT[k]||0)+1}return null}const ord=acc.map((w,i)=>[w,i]).sort((a,b)=>b[0]-a[0]);const w0=ord[0][0],w1=ord[1][0];return[ord[0][1],ord[1][1],w1>0?w0/(w0+w1):1]};
 // ---- place every vertex in the game's rest pose
 const segD=(g,b)=>{const L=b===2||b===3?[G_SH,G_EL]:b===4||b===5?[G_EL,G_WR]:b===6||b===7?[G_HIP,G_KN]:[G_KN,G_AN],a=b%2?[-L[0][0],L[0][1],0]:L[0],c=b%2?[-L[1][0],L[1][1],0]:L[1],d=sub(c,a),t=Math.min(1,Math.max(0,dot(sub(g,a),d)/dot(d,d)));return len(sub(g,add(a,mul(d,t))))};
 const handCol=[0,0,0];let handN=0;
 const P=[];for(let i=0;i<V.length;i+=3){const tri=[V[i],V[i+1],V[i+2]],bs=tri.map(v=>def.rig==='mixamo'?bindRig(v):bindGeo(v.q));
  if(bs.some(b=>!b)){ST.hand.push(tri[0].q[1]);for(const v of tri){const c=v.sh.col(v.uv);handCol[0]+=c[0];handCol[1]+=c[1];handCol[2]+=c[2];handN++}continue}
  if(tri[0].sh.blend){ST.blend.push(tri[0].q[1]+' '+tri[0].sh.mi);continue}
  // a piece that lands away from its limb (bad weights in the export): fit it again to the nearest limb by shape; drop it only if that fails too.
  // Feet are exempt: toes always sit past the ankle, and cutting them left holes in boots.
  {const off=B2=>tri.some((v,k)=>{const[b0,b1,w]=B2[k];if(b0<2||w<=.5)return false;const g=add(mul(B[b0].map(v.q),w),mul(B[b1].map(v.q),1-w));if(b0>=8&&g[1]<G_AN[1]+.12)return false;return segD(g,b0)>.2});
   if(off(bs)){const arm=bs.some(b=>b[0]>=2&&b[0]<=5),alt=tri.map(v=>arm?bindBody(v.q):bindGeo(v.q));
    if(alt.every(Boolean)&&!off(alt)){for(let k=0;k<3;k++)bs[k]=alt[k];ST.far.push(tri[0].q[1]+' refit')}else{ST.far.push(tri[0].q[1]+' dropped');continue}}}
  P.push(tri.map((v,k)=>{const[b0,b1,w]=bs[k],p0=B[b0].map(v.q),p1=B[b1].map(v.q),n=norm(add(mul(B[b0].R(v.n),w),mul(B[b1].R(v.n),1-w)));
   return{g:add(mul(p0,w),mul(p1,1-w)),n,uv:v.uv,sh:v.sh,b:[b0,b1,w]}}))}
 if(process.env.STAT&&globalThis.HSTAT){console.log('hand verts',JSON.stringify(Object.entries(globalThis.HSTAT).sort((a,b)=>b[1]-a[1]).slice(0,25)));globalThis.HSTAT=null}
 if(process.env.STAT){const hist=A=>{const h={};for(const x of A){const k=typeof x==='number'?(Math.floor(x*10)/10).toFixed(1):x.split(' ').map((v,i)=>i?v:(Math.floor(+v*10)/10).toFixed(1)).join(' ');h[k]=(h[k]||0)+1}return JSON.stringify(h)};console.log(def.id,'kept',P.length,'long',ST.long.length,hist(ST.long),'| hand',ST.hand.length,hist(ST.hand),'| blend',ST.blend.length,hist(ST.blend),'| far',ST.far.length,hist(ST.far))}
 if(process.env.DEBUG)for(const bn of[2,3,4,5,6,8]){const L=bn<4?[G_SH,G_EL]:bn<6?[G_EL,G_WR]:bn<8?[G_HIP,G_KN]:[G_KN,G_AN],sg=bn%2?-1:1,a=[sg*L[0][0],L[0][1],0],c=[sg*L[1][0],L[1][1],0],d=sub(c,a),T=[],D=[];
  for(const t of P)for(const v of t)if(v.b[0]===bn&&v.b[2]>.8){T.push(dot(sub(v.g,a),d)/dot(d,d));D.push(segD(v.g,bn))}T.sort((x,y)=>x-y);D.sort((x,y)=>x-y);const q=(A,f)=>A.length?A[Math.floor(A.length*f)].toFixed(2):'-';console.log('  bone',bn,'n',T.length,'t10/50/90',q(T,.1),q(T,.5),q(T,.9),'dist50/90',q(D,.5),q(D,.9))}
 const hand=handN?handCol.map(c=>+(c/handN).toFixed(3)):[.75,.6,.5];
 const atlas=makeAtlas(P,def.id);let F=[];for(const t of P)for(const v of t)F.push({...v,c:colorOf(v),t:atlas.uv(v)});
 // merging is kept inside a few texture pixels (uvq), or the texture smears into stray lines
 let hiF=F,cell=LOD.hi.cell;for(let i=0;i<14&&hiF.length/3>LOD.hi.max;i++){hiF=cluster(F,cell,LOD.hi.uvq);cell*=1.2}const out=[hiF];out.push(cluster(out[0],LOD.lo.cell,LOD.lo.uvq),cluster(out[0],LOD.far.cell,0)); // the far level is drawn with vertex colours, so it may merge across texture seams
 // head: centre and width of everything above the neck, in game rest space (for masks)
 // the head is the top 20 cm of the body (not lower: collars and shoulder straps would widen it)
 let topY=-1e9;for(const tri of P)for(const v of tri)if(v.b[0]===1&&Math.abs(v.g[0])<.16)topY=Math.max(topY,v.g[1]);const headY=Math.max(G_SH[1]+.06,topY-.2);
 let ha=[1e9,1e9,1e9],hb=[-1e9,-1e9,-1e9];for(const tri of P)for(const v of tri)if(v.b[0]===1&&v.g[1]>headY&&Math.abs(v.g[0])<.16){for(let c=0;c<3;c++){ha[c]=Math.min(ha[c],v.g[c]);hb[c]=Math.max(hb[c],v.g[c])}}
 const head={c:[0,(ha[1]+hb[1])/2,(ha[2]+hb[2])/2].map(x=>+x.toFixed(4)),w:+(hb[0]-ha[0]).toFixed(4),top:+hb[1].toFixed(4)};if(def.maskDrop)head.top=+(head.top-def.maskDrop).toFixed(4),head.w=+(head.w*.8).toFixed(4); // tall hair: where a mask's top goes
 return{lods:out,hand,head,gloves:!skinLike(hand),src:G.J.asset.extras||{},atlas:atlas.file,height:s,rig:Object.fromEntries(Object.entries(rig).map(([k,v])=>[k,+v.toFixed(4)]))}}
// ---- one texture per character: every material's image in a cell of a 2048 x 2048 atlas (flat colours share a swatch cell), saved as JPEG
const AT=2048,PAD=8;
function makeAtlas(P,id){const mats=[],flats=[];for(const t of P)for(const v of t){const sh=v.sh;if(sh.tex){if(!mats.includes(sh))mats.push(sh)}else if(!flats.includes(sh))flats.push(sh)}
 const cells=mats.length+(flats.length?1:0),g=Math.max(1,Math.ceil(Math.sqrt(cells))),cs=Math.floor(AT/g),img=Buffer.alloc(AT*AT*3,128);
 const put=(x,y,c)=>{const k=(y*AT+x)*3;img[k]=Math.round(Math.min(1,Math.max(0,c[0]))*255);img[k+1]=Math.round(Math.min(1,Math.max(0,c[1]))*255);img[k+2]=Math.round(Math.min(1,Math.max(0,c[2]))*255)};
 const cellOf=new Map();mats.forEach((sh,i)=>{const cx=(i%g)*cs,cy=Math.floor(i/g)*cs,inner=cs-2*PAD;cellOf.set(sh,[cx,cy]);const t=sh.tex,f=sh.flat;
  for(let y=0;y<cs;y++)for(let x=0;x<cs;x++){const u=Math.min(1,Math.max(0,(x-PAD+.5)/inner)),v=Math.min(1,Math.max(0,(y-PAD+.5)/inner));const c=sample(t,u,v);put(cx+x,cy+y,[c[0]*f[0],c[1]*f[1],c[2]*f[2]])}});
 const fi=mats.length,fx=(fi%g)*cs,fy=Math.floor(fi/g)*cs,sw=Math.floor(cs/8);flats.forEach((sh,i)=>{const c=sh.col(null),x0=fx+(i%8)*sw,y0=fy+Math.floor(i/8)*sw;for(let y=0;y<sw;y++)for(let x=0;x<sw;x++)put(x0+x,y0+y,c)});
 const file=id+'.jpg',tmp=path.join(TMP,id+'.png');png(tmp,AT,AT,img);execFileSync('/usr/bin/sips',['-s','format','jpeg','-s','formatOptions','82',tmp,'--out',path.join(OUT,file)],{stdio:'ignore'});
 const wrapCache=new WeakMap();
 return{file,uv:v=>{const sh=v.sh;if(!sh.tex){const i=flats.indexOf(sh);return[(fx+(i%8)*sw+sw/2)/AT,(fy+Math.floor(i/8)*sw+sw/2)/AT]}
  const[cx,cy]=cellOf.get(sh),inner=cs-2*PAD;let u=v.uv?v.uv[0]:.5,w=v.uv?v.uv[1]:.5;u=u-Math.floor(u);w=w-Math.floor(w);if(v.uv&&(v.uv[0]===1||v.uv[1]===1)){u=v.uv[0]===1?1:u;w=v.uv[1]===1?1:w}
  return[(cx+PAD+u*inner)/AT,(cy+PAD+w*inner)/AT]}}}
// split triangles until no edge is longer than o.edge (or the budget is spent), sampling colour at each new corner
function subdivide(P,o){let T=P.map(t=>t.map(v=>({...v,c:colorOf(v)})));const budget=o.max;let changed=true,guard=0;
 while(changed&&guard++<6){changed=false;const N=[];for(const t of T){const e=[0,1,2].map(i=>len(sub(t[i].g,t[(i+1)%3].g))),m=Math.max(...e);
   if(m>o.edge&&T.length+N.length<budget){changed=true;const i=e.indexOf(m),a=t[i],b=t[(i+1)%3],c=t[(i+2)%3],mid=midV(a,b);N.push([a,mid,c],[mid,b,c])}else N.push(t)}T=N}
 const flat=[];for(const t of T)flat.push(...t);return flat}
function midV(a,b){const uv=a.uv&&b.uv&&a.sh===b.sh?[(a.uv[0]+b.uv[0])/2,(a.uv[1]+b.uv[1])/2]:null,same=a.b[0]===b.b[0]&&a.b[1]===b.b[1];
 const v={g:mul(add(a.g,b.g),.5),n:norm(add(a.n,b.n)),uv,sh:a.sh,b:same?[a.b[0],a.b[1],(a.b[2]+b.b[2])/2]:a.b};v.c=uv?colorOf(v):mul(add(a.c,b.c),.5);return v}
function colorOf(v){const c=v.sh.col(v.uv);const slot=v.sh.hard?2:skinLike(c)?1:0;return[c[0],c[1],c[2],slot]}
// vertex clustering: merge corners that share a grid cell, bones and facing; drop collapsed triangles
function cluster(F,cell,uvq=48){const key=v=>{const n=v.n,ax=Math.abs(n[0])>Math.abs(n[1])?(Math.abs(n[0])>Math.abs(n[2])?0:2):(Math.abs(n[1])>Math.abs(n[2])?1:2),sg=n[ax]>0?1:0;
  return Math.floor(v.g[0]/cell)+','+Math.floor(v.g[1]/cell)+','+Math.floor(v.g[2]/cell)+'|'+v.b[0]+','+v.b[1]+'|'+ax+sg+(v.t&&uvq?'|'+Math.floor(v.t[0]*uvq)+','+Math.floor(v.t[1]*uvq):'')};
 const C=new Map();for(const v of F){const k=key(v);let c=C.get(k);if(!c){c={g:[0,0,0],n:[0,0,0],c:[0,0,0],t:[0,0],k:0,v};C.set(k,c)}c.g=add(c.g,v.g);c.n=add(c.n,v.n);c.c=add(c.c,v.c.slice(0,3));if(v.t){c.t[0]+=v.t[0];c.t[1]+=v.t[1]}c.k++}
 for(const c of C.values()){c.out={g:mul(c.g,1/c.k),n:norm(c.n),c:[...mul(c.c,1/c.k),c.v.c[3]],b:c.v.b,t:c.v.t?[c.t[0]/c.k,c.t[1]/c.k]:null}}
 const out=[],seen=new Set();for(let i=0;i<F.length;i+=3){const ks=[key(F[i]),key(F[i+1]),key(F[i+2])];if(ks[0]===ks[1]||ks[1]===ks[2]||ks[0]===ks[2])continue;const id=[...ks].sort().join('#');if(seen.has(id))continue;seen.add(id);for(const k of ks)out.push(C.get(k).out)}return out}
function packUV(F){const a=new Uint16Array(F.length*2);F.forEach((v,k)=>{a[k*2]=Math.round(Math.min(1,Math.max(0,v.t[0]))*65535);a[k*2+1]=Math.round(Math.min(1,Math.max(0,v.t[1]))*65535)});return Buffer.from(a.buffer)}
// the game's vertex layout
function pack(F,skinned){const ab=new ArrayBuffer(F.length*24),f=new Float32Array(ab),i8=new Int8Array(ab),u8=new Uint8Array(ab);
 F.forEach((v,k)=>{const o=k*6,b=k*24;f[o]=v.g[0];f[o+1]=v.g[1];f[o+2]=v.g[2];for(let c=0;c<3;c++){i8[b+12+c]=Math.round(v.n[c]*127);u8[b+16+c]=Math.round(Math.min(1,Math.max(0,v.c[c]))*255)}u8[b+19]=0;
  if(skinned){u8[b+20]=v.c[3];u8[b+21]=v.b[0];u8[b+22]=v.b[1];u8[b+23]=Math.round(v.b[2]*255)}else{u8[b+20]=v.c[3]===2?32:v.c[3]===1?12:27;u8[b+21]=u8[b+22]=u8[b+23]=0}});return Buffer.from(ab)}
// ---- masks: real-scale parts laid out on a 0.34 m grid, each around the same head; move each onto the game's head
function masks(){const M=CFG.masks,G=readGLB(path.join(SRC,M.file)),out=[];
 for(const it of M.items){const V=load(G,(n,ni)=>it.nodes.some(p=>(G.J.nodes[G.parent[ni]].name||'').startsWith(p)||(n.name||'').startsWith(p)));if(!V.length)throw new Error('mask parts not found: '+it.id);
  let a=[1e9,1e9,1e9],b=[-1e9,-1e9,-1e9];for(const v of V)for(let c=0;c<3;c++){a[c]=Math.min(a[c],v.p[c]);b[c]=Math.max(b[c],v.p[c])}
  const gx=Math.round(((a[0]+b[0])/2)/.34)*.34,gy=(a[1]+b[1])/2>0?.175:-.187;
  // head space: the skull centre of skins/human.js sits at (0,.045,-.012); the pack's head centre is its helmet centre less 3 cm
  out.push({...it,F:maskDetail(V.filter(v=>!v.sh.blend),gx,gy)})}return out}
function maskDetail(V,gx,gy){const P=[];for(let i=0;i<V.length;i+=3)P.push([V[i],V[i+1],V[i+2]].map(v=>({g:[v.p[0]-gx,v.p[1]-gy+.045-.03,v.p[2]-.012],n:v.n,uv:v.uv,sh:v.sh,b:[0,0,1]})));return subdivide(P,{edge:.011,max:9000})}
// ---- run
const only=process.argv.slice(2);fs.mkdirSync(OUT,{recursive:true});const cat={skins:[],masks:[]},credits=new Map();
for(const def of CFG.skins){if(only.length&&!only.includes(def.id)&&!only.includes('skins'))continue;const t0=Date.now();const r=character(def);
 const bufs=r.lods.map(F=>pack(F,true)),uvs=r.lods.map(packUV),lods=[];let off=0;for(const b of bufs){lods.push([off,b.length/24]);off+=b.length}uvs.forEach((b,i)=>{lods[i].push(off);off+=b.length});fs.writeFileSync(path.join(OUT,def.id+'.bin'),Buffer.concat([...bufs,...uvs]));
 cat.skins.push({id:def.id,name:def.name,rarity:def.rarity,tag:def.tag,file:def.id+'.bin',tex:r.atlas,lods,hand:r.hand,gloves:r.gloves,head:r.head,height:r.height,rig:r.rig,credit:{title:r.src.title,author:r.src.author,url:r.src.source,license:'CC BY 4.0'}});
 credits.set(def.file,r.src);console.log(def.id,'tris',r.lods.map(F=>F.length/3).join('/'),'hand',r.hand.join(','),'head',JSON.stringify(r.head),'rig',JSON.stringify(r.rig),((Date.now()-t0)/1000).toFixed(1)+'s')}
if(!only.length||only.includes('masks')){const M=masks();const bufs=M.map(m=>pack(m.F,false));let off=0;const G=readGLB(path.join(SRC,CFG.masks.file)),src=G.J.asset.extras||{};
 M.forEach((m,i)=>{cat.masks.push({id:m.id,name:m.name,price:m.price,fit:m.fit,lod:[off,bufs[i].length/24]});off+=bufs[i].length});fs.writeFileSync(path.join(OUT,'masks.bin'),Buffer.concat(bufs));
 cat.maskCredit={title:src.title,author:src.author,url:src.source,license:'CC BY 4.0'};credits.set(CFG.masks.file,src);console.log('masks',M.map(m=>m.id+':'+m.F.length/3).join(' '))}
// merge with an existing catalogue when only some were rebuilt
const catFile=path.join(OUT,'catalog.json');if(only.length&&fs.existsSync(catFile)){const old=JSON.parse(fs.readFileSync(catFile,'utf8'));for(const s of old.skins)if(!cat.skins.some(x=>x.id===s.id))cat.skins.push(s);if(!cat.masks.length){cat.masks=old.masks;cat.maskCredit=old.maskCredit}
 cat.skins.sort((a,b)=>CFG.skins.findIndex(d=>d.id===a.id)-CFG.skins.findIndex(d=>d.id===b.id))}
fs.writeFileSync(catFile,JSON.stringify(cat,null,1));
fs.writeFileSync(path.join(OUT,'catalog.js'),"'use strict';\n// Generated by Tools/skins/import.mjs from Tools/skins/models.json. Do not edit by hand.\nconst SKIN_MODELS="+JSON.stringify(cat)+";\n");
fs.rmSync(TMP,{recursive:true,force:true});
