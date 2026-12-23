'use strict';
/* Draws the converted characters on the game's own skeleton (the bones set in skins/motion.js), with their own textures,
   and masks on any head. Files load the first time someone wears them; until then the fallback outfit is drawn.
   Levels: 0 and 1 textured (close, mid), 2 vertex colours (far and shadows). */
const MDL={mesh:{},tex:{},masks:undefined};
function mdlLoad(def){if(MDL.mesh[def.id]!==undefined)return;MDL.mesh[def.id]=null;const base='skins/models/';
 fetch(base+def.file).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.arrayBuffer()}).then(ab=>{
  rigModel(def,ab,BD.dir);delete def._rig; // smooth joints, and bones for the head, feet and toes (skins/rig.js)
  MDL.mesh[def.id]=def.lods.map(([off,n,uo])=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(ab,off,n*24),gl.STATIC_DRAW);
   const t=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,t);gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(ab,uo,n*4),gl.STATIC_DRAW);return{b,t,n,skin:true}})})
  .catch(e=>{console.warn('character '+def.id+' did not load:',e.message);MDL.mesh[def.id]=false});
 const img=new Image();img.onload=()=>{const t=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,4); // atlas cells have 8 px of padding: deeper mips would bleed between them
  const an=gl.getExtension('EXT_texture_filter_anisotropic');if(an)gl.texParameterf(gl.TEXTURE_2D,an.TEXTURE_MAX_ANISOTROPY_EXT,8);gl.activeTexture(gl.TEXTURE0);MDL.tex[def.id]=t};
 img.onerror=()=>{console.warn('character texture '+def.tex+' did not load');MDL.mesh[def.id]=false};img.src=base+def.tex}
function modelReady(o){const d=o.model;if(!d)return false;if(MDL.mesh[d.id]===undefined)mdlLoad(d);return !!(MDL.mesh[d.id]&&MDL.tex[d.id])}
const modelFailed=d=>MDL.mesh[d.id]===false;
// palette slots of a converted character: cloth, skin, hard gear (gl.js materials 37-39); its texture gives the colour
const MPAL=new Float32Array(32);[37,38,39,37].forEach((m,i)=>MPAL.set([1,1,1,m],i*4));
function drawModelBody(P,o,lod,BM){const L=MDL.mesh[o.model.id][Math.min(2,lod)],loc=P.A.aT,tex=lod<2&&loc!==undefined&&loc>=0&&!!P.U.uSkT;
 if(P.U.uB)gl.uniformMatrix4fv(P.U.uB.l,false,BM);if(P.U.uPal)gl.uniform4fv(P.U.uPal.l,MPAL);
 if(tex){gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,MDL.tex[o.model.id]);gl.activeTexture(gl.TEXTURE0);gl.bindBuffer(gl.ARRAY_BUFFER,L.t);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.UNSIGNED_SHORT,true,4,0)}
 // double-sided: simplified meshes have some triangles wound the other way, and thin parts (straps, cloth) are single sheets
 gl.uniform1f(P.U.uSk.l,tex?2:3);const cull=gl.isEnabled(gl.CULL_FACE);if(cull)gl.disable(gl.CULL_FACE);drawMesh(P,L,ID4);if(cull)gl.enable(gl.CULL_FACE);gl.uniform1f(P.U.uSk.l,0);if(tex)gl.disableVertexAttribArray(loc)}
// A triangle whose corners have different material numbers is drawn with every number in between, which are other materials (glowing lines, wood).
// So a mask is cloth all over, except triangles that are mostly hard parts.
function maskMaterials(u,n){for(let i=0;i+2<n;i+=3){let hard=0;for(let k=0;k<3;k++)if(u[(i+k)*24+20]===32)hard++;for(let k=0;k<3;k++)u[(i+k)*24+20]=hard>1?32:27}}
// masks: one file for all of them, made in the head space of skins/human.js
function maskMeshes(){if(MDL.masks!==undefined)return MDL.masks;MDL.masks=null;
 fetch('skins/models/masks.bin').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.arrayBuffer()}).then(ab=>{const M={};for(const m of MASKS){const[off,n]=m.lod;maskMaterials(new Uint8Array(ab,off,n*24),n);const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(ab,off,n*24),gl.STATIC_DRAW);M[m.id]={b,n}}MDL.masks=M})
  .catch(e=>{console.warn('masks did not load:',e.message);MDL.masks=false});return null}
const MASK_FIT={eyes:.125,skull:[0,.045,-.012],bare:.2,face:[.9,1.1],head:[.9,1.14],inside:{monkey:.5,shemagh:.36}}; // inside: under a mask that covers the whole head, the head (with its helmet) is drawn this much smaller, so nothing sticks out; // bare: the width of the game's own head; a converted head (hair, helmet) wider than it scales the mask, within these limits // a converted head: eyes this far below the top of the head; the mask's skull centre goes there
function drawMask(P,o,headM,BM){const M=maskMeshes();if(!M)return;const m=M[o.mask];if(!m)return;let W=headM;
 if(!W){if(!o.model)return;const h=o.model.head,B=Array.from(BM.subarray(BONE.head*16,BONE.head*16+16)),s=MASK_FIT.skull;const fit=(MASKS.find(x=>x.id===o.mask)||{}).fit==='head'?MASK_FIT.head:MASK_FIT.face,k=Math.min(fit[1],Math.max(fit[0],h.w/MASK_FIT.bare));
  W=M4.mul(B,M4.mul(M4.trs(0,h.top-MASK_FIT.eyes-s[1]+.045,h.c[2]-s[2],0,0,0,1,1,1),M4.mul(M4.trs(s[0],s[1],s[2],0,0,0,k,k,k),M4.trs(-s[0],-s[1],-s[2],0,0,0,1,1,1))))}
 drawMesh(P,m,W)}
// looks: a converted character keeps the fallback outfit's fields, and adds its model, hands and mask
const _makeLookM=makeLook;makeLook=function(oid,player){const base=OUTFITS.find(o=>o.id===oid);const o=_makeLookM(oid,player);
 if(base&&base.model){const d=base.model;o.model=d;o.id=d.id;o.skin=d.hand;o.gloves=d.gloves?d.hand:null;if(!modelFailed(d))mdlLoad(d)}
 o.mask=player?(typeof LK!=='undefined'&&maskOK(LK.mask)?LK.mask:null):botMask();return o};
// warm up: load every character and the masks while the menu is up, so portraits and the first match have them
function warmModels(){for(const o of MODEL_OUTFITS)mdlLoad(o.model);maskMeshes()}
if(typeof gl!=='undefined'&&gl)warmModels();
// shop icons: each mask on its own, three-quarter front view, rendered once its file has loaded
const MASK_ICONS={};
function maskIcons(){const M=maskMeshes();if(!M||Object.keys(MASK_ICONS).length)return !!M&&Object.keys(MASK_ICONS).length>0;const W=200,H=170;
 const tex=gl.createTexture(),rb=gl.createRenderbuffer(),fb=gl.createFramebuffer();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 gl.bindRenderbuffer(gl.RENDERBUFFER,rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,W,H);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);
 const s=MASK_FIT.skull,eye=[s[0]-.55,s[1]+.12,s[2]+1.1],VP=M4.mul(M4.ortho(-.2,.2,-.17,.17,.1,5),M4.look(eye,s)),px=new Uint8Array(W*H*4);
 try{gl.viewport(0,0,W,H);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);use(PM);setU(PM,'uHDR',0);
  for(const[n,v]of[['uVP',VP],['uSun',V3.norm([-.5,.6,.7])],['uSunC',[2.6,2.45,2.2]],['uAmb',LIGHTING.day.amb],['uGnd',LIGHTING.day.gnd],['uSkyH',LIGHTING.day.skyH],['uSkyZ',LIGHTING.day.skyZ],['uEye',eye],['uT',0],['uFog',0],['uExp',1],['uStorm',[0,0,1e6]],['uShOn',0],['uAlpha',1],['uWind',0],['uFlash',[0,0,0,0]]])setU(PM,n,v);
  for(const m of MASKS){const mm=M[m.id];if(!mm)continue;gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);drawMesh(PM,mm,ID4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,px);
   const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),img=g.createImageData(W,H);for(let y=0;y<H;y++)img.data.set(px.subarray((H-1-y)*W*4,(H-y)*W*4),y*W*4);g.putImageData(img,0,0);MASK_ICONS[m.id]=c.toDataURL()}}
 catch(e){console.error('mask icons',e)}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fb);gl.deleteRenderbuffer(rb);gl.deleteTexture(tex);gl.enable(gl.CULL_FACE);setLight(LIGHTING[SET.light]);return true}
