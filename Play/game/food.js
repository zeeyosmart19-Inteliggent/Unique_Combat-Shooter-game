'use strict';
/* Food you pick up to heal (the amounts are in FOOD, game/game.js, which the online server runs too). This file only draws it:
   the potions are "stylized fantasy potion" by sv1nks (CC BY 4.0, see skins/models/CREDITS.md), converted by Tools/skins/potion.mjs
   and drawn in three sizes; the fruit is modelled here. On the ground potions stand and turn slowly, fruit lies still; while someone
   drinks or eats, it is drawn in their hand (skins/human.js). Until the potion files load, a plain glass bottle is drawn instead. */
const FOODVIEW={far:70,spin:.6,bottle:[.62,.2,.85]}; // drawn this close (m); potion turn speed; colour of the stand-in bottle
const POTM={mesh:null,tex:null,failed:false,loading:false,B:new Float32Array(160),pal:new Float32Array(32)};
[39,13].forEach((m,i)=>POTM.pal.set([1,1,1,m],i*4));
function potionLoad(){if(POTM.mesh||POTM.failed||POTM.loading||typeof gl==='undefined'||!gl)return;POTM.loading=true;const base='skins/models/';
 Promise.all([fetch(base+'potion.json').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}),fetch(base+'potion.bin').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.arrayBuffer()})]).then(([J,ab])=>{
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(ab,0,J.n*24),gl.STATIC_DRAW);
  const t=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,t);gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(ab,J.uvOffset,J.n*4),gl.STATIC_DRAW);
  const img=new Image();img.onload=()=>{const tx=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,tx);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);gl.generateMipmap(gl.TEXTURE_2D);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.activeTexture(gl.TEXTURE0);POTM.tex=tx;POTM.mesh={b,t,n:J.n,skin:true}};
  img.onerror=()=>{POTM.failed=true;console.warn('potion texture did not load')};img.src=base+'potion.jpg'})
  .catch(e=>{POTM.failed=true;console.warn('potion did not load:',e.message)})}
// fruit, at real size (radius in metres in FOOD[..].r): apple with stem and leaf, orange with its dimpled peel, coconut with its three eyes
const FRUITM={};
function fruitMesh(n){if(FRUITM[n])return FRUITM[n];const r=(FOOD[n]&&FOOD[n].r)||.04;let m;
 if(n==='apple')m=meshOf(m=>{m.add(pLathe([[0,0],[.02,.55],[.18,.88],[.45,1],[.75,.92],[.92,.6],[.97,.25],[.94,0]].map(([y,q])=>[y*r*2-r,q*r]),18),ID4,[.74,.09,.07],0);
  m.add(pCyl(6),M4.trs(.003,r*.95,0,0,0,.25,.0035,r*.5,.0035),[.33,.22,.1],0);m.add(pIco(1),M4.trs(r*.3,r*1.1,0,0,.4,.5,r*.45,.004,r*.22),[.25,.55,.15],0)},900);
 else if(n==='orange')m=meshOf(m=>{m.add(pIco(3),M4.trs(0,0,0,0,0,0,r,r*.94,r),[.96,.52,.08],32);m.add(pCyl(6),M4.trs(0,r*.93,0,0,0,0,r*.18,.005,r*.18),[.3,.42,.12],0)},2600);
 else if(n==='strawberry')m=meshOf(m=>{m.add(pLathe([[0,0],[.1,.28],[.35,.62],[.65,.86],[.88,.8],[1,.35],[1.02,0]].map(([y,q])=>[y*r*2.3-r,q*r]),14),ID4,[.82,.06,.08],32);for(let i=0;i<6;i++)m.add(pIco(1),M4.trs(Math.cos(i*1.05)*r*.35,r*1.32,Math.sin(i*1.05)*r*.35,-i*1.05,0,-.35,r*.4,r*.06,r*.16),[.2,.5,.12],0)},1200);
 else if(n==='banana')m=meshOf(m=>{for(let i=0;i<9;i++){const p=t=>{const a=(t-.5)*1.9;return[Math.sin(a)*r,(1-Math.cos(a))*r*1.1-r*.25,0]},A=p(i/9),B=p((i+1)/9),w=r*(.21-.12*Math.pow(Math.abs(i-4)/4,3));m.add(pCyl(7),segM(A,B,w),i===0||i===8?[.35,.26,.1]:[.93,.76,.13],0);m.add(pIco(1),M4.trs(B[0],B[1],0,0,0,0,w,w,w),i>=7?[.35,.26,.1]:[.93,.76,.13],0)}},1600);
 else if(n==='pear')m=meshOf(m=>{m.add(pLathe([[0,0],[.03,.5],[.2,.95],[.42,1],[.62,.75],[.8,.45],[.95,.34],[1,0]].map(([y,q])=>[y*r*2.7-r,q*r]),16),ID4,[.68,.74,.2],0);m.add(pCyl(5),M4.trs(0,r*1.85,0,0,0,.25,.003,r*.5,.003),[.33,.22,.1],0)},900);
 else if(n==='grapes')m=meshOf(m=>{for(let l=0;l<5;l++){const k=[6,6,5,3,1][l];for(let i=0;i<k;i++){const a=i/k*6.28+l,q=r*[.42,.5,.38,.22,0][l];m.add(pIco(1),M4.trs(Math.cos(a)*q,r*(.7-l*.4),Math.sin(a)*q,0,0,0,r*.27,r*.29,r*.27),[.3,.09,.36],0)}}m.add(pCyl(5),M4.trs(0,r*1.05,0,0,0,.2,.004,r*.6,.004),[.35,.25,.12],0)},2600);
 else if(n==='mango')m=meshOf(m=>{m.add(pIco(2),M4.trs(0,0,0,0,0,.3,r,r*.8,r*.75),[.93,.55,.12],0);m.add(pIco(2),M4.trs(r*.16,r*.1,r*.02,0,0,.3,r*.86,r*.74,r*.74),[.8,.26,.12],0)},1400);
 else if(n==='pineapple')m=meshOf(m=>{for(let l=0;l<7;l++){const y=(l-3)*r*.36,q=r*Math.sqrt(Math.max(.2,1-(y/(r*1.55))**2))*.86;for(let i=0;i<9;i++){const a=(i+l%2*.5)/9*6.28;m.add(pIco(0),M4.trs(Math.cos(a)*q,y,Math.sin(a)*q,-a,0,0,r*.26,r*.26,r*.34),(i+l)%2?[.8,.52,.13]:[.7,.44,.12],0)}}m.add(pIco(1),M4.trs(0,0,0,0,0,0,r*.85,r*1.3,r*.85),[.55,.36,.1],0);for(let i=0;i<14;i++){const a=i*2.4,k=i/14;m.add(pIco(0),M4.trs(Math.cos(a)*r*.3*(1-k*.6),r*(1.5+k*.8),Math.sin(a)*r*.3*(1-k*.6),-a,0,-.7*(1-k),r*.09,r*.75,r*.16),[.2,.45,.16],0)}},4000);
 else if(n==='watermelon')m=meshOf(m=>{m.add(pIco(3),M4.trs(0,0,0,0,0,0,r*.94,r*.94,r*1.12),[.36,.58,.2],0);for(let i=0;i<6;i++)m.add(pLathe([[-1,0],[-.92,.4],[-.7,.72],[-.35,.94],[0,1],[.35,.94],[.7,.72],[.92,.4],[1,0]].map(([y,q])=>[y,q]),20),M4.mul(M4.trs(0,0,0,0,0,i*Math.PI/6+.2,1,1,1),M4.trs(0,0,0,0,Math.PI/2,0,r*.985,r*1.17,r*.1)),[.09,.27,.1],0)},6000);
 else m=meshOf(m=>{m.add(pIco(2),M4.trs(0,0,0,0,0,0,r*.95,r,r*.95),[.36,.23,.13],18);for(let i=0;i<3;i++){const a=i*2.09;m.add(pIco(1),M4.trs(Math.cos(a)*r*.18,r*.93,Math.sin(a)*r*.18,0,0,0,r*.09,r*.05,r*.09),[.1,.07,.05],0)}},900);
 return FRUITM[n]=m}
// one potion at matrix M (its base at M's origin), scaled by its size
function drawPotion(P,M,s){potionLoad();const loc=P.A.aT;const W=M4.mul(M,M4.trs(0,0,0,0,0,0,s,s,s));
 if(!POTM.mesh||loc===undefined||loc<0||!P.U.uSkT){const b=MB.foodBottle||(MB.foodBottle=meshOf(m=>{m.add(pLathe([[0,0],[.0,.55],[.5,.6],[.62,.25],[.8,.22],[.84,.3],[.9,.3]].map(([y,q])=>[y*.32,q*.16]),14),ID4,FOODVIEW.bottle,32)},900));drawMesh(P,b,W);return}
 POTM.B.set(W,0);if(P.U.uB)gl.uniformMatrix4fv(P.U.uB.l,false,POTM.B);if(P.U.uPal)gl.uniform4fv(P.U.uPal.l,POTM.pal);
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,POTM.tex);gl.activeTexture(gl.TEXTURE0);gl.bindBuffer(gl.ARRAY_BUFFER,POTM.mesh.t);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.UNSIGNED_SHORT,true,4,0);
 gl.uniform1f(P.U.uSk.l,2);const cull=gl.isEnabled(gl.CULL_FACE);if(cull)gl.disable(gl.CULL_FACE);drawMesh(P,POTM.mesh,ID4);if(cull)gl.enable(gl.CULL_FACE);gl.uniform1f(P.U.uSk.l,0);gl.disableVertexAttribArray(loc)}
// food lying on the ground (render.js, for loot of kind 'food'); e is the camera
function drawFood(P,l,t,e){const f=FOOD[l.it.n];if(!f||Math.hypot(l.x-e[0],l.z-e[2])>FOODVIEW.far)return;
 if(f.potion)drawPotion(P,M4.trs(l.x,l.y,l.z,t*FOODVIEW.spin+l.x,0,0,1,1,1),f.s);
 else drawMesh(P,fruitMesh(l.it.n),M4.trs(l.x,l.y+f.r*.95,l.z,l.x*7.1+l.z,l.it.n==='coconut'?.3:.15,0,1,1,1))}
// food in a hand: M is the grip (its y axis the food's up), a potion is held a little below its middle
function drawFoodHeld(P,n,M){const f=FOOD[n];if(!f)return;
 if(f.potion)drawPotion(P,M4.mul(M,M4.trs(0,-.13*f.s,0,0,0,0,1,1,1)),f.s);else drawMesh(P,fruitMesh(n),M)}
// ---- drinking and eating: the right hand holds the food the way it holds a pistol grip, lifts it to the mouth and tips it
const FOODPOSE={grip:{f:[.12,-.3,1],p:[1,0,.12],g:[0,-.05,-.012]},low:[-.15,.3,.3],mouth:[-.02,.64,.13],fruitAt:[-.02,.6,.17],neck:.19,fist:.05,up:.3,down:.15,tip:{potion:1.9,fruit:.35}};
// in the body frame (metres from the hips, +z forward): low, where the hand starts; mouth, where a potion's top ends up; fruitAt, where a fruit's centre does.
// neck: a potion's top above the fist, x its size; fist: the fist below the frame's origin; up / down: share of the pose spent lifting / lowering;
// tip: how far the food tilts at the mouth, its top towards the face (radians; a potion past level, so it pours)
function foodFrame(U,c,f){const p=clamp(c.t/c.dur,0,1),e=x=>x*x*(3-2*x),k=e(Math.min(1,p/FOODPOSE.up))*e(Math.min(1,(1-p)/FOODPOSE.down)),a=f.potion?FOODPOSE.tip.potion:FOODPOSE.tip.fruit,
  d=[0,Math.cos(a),-Math.sin(a)],end=f.potion?FOODPOSE.mouth.map((v,i)=>v-d[i]*(FOODPOSE.neck*f.s-FOODPOSE.fist)):FOODPOSE.fruitAt.map((v,i)=>v+d[i]*FOODPOSE.fist),q=FOODPOSE.low.map((v,i)=>v+(end[i]-v)*k);
 return M4.mul(U,M4.trs(q[0],q[1],q[2],Math.PI,k*a,0,1,1,1))}
// the hand's matrix for that frame (skins/human.js draws the hand there and the food with foodInHand)
function foodPose(U,c,f){const G=FOODPOSE.grip;return handAt(foodFrame(U,c,f),G.f,G.p,G.g)}
// the food's matrix seen from the hand: the inverse of the grip (a rotation and a move), then down to where the fist closes
let FOODK=null;
function foodInHand(){if(FOODK)return FOODK;const G=FOODPOSE.grip,H=handAt(ID4,G.f,G.p,G.g),R=new Float32Array(16);
 for(let i=0;i<3;i++)for(let j=0;j<3;j++)R[i*4+j]=H[j*4+i];R[15]=1;for(let i=0;i<3;i++)R[12+i]=-(H[12]*R[i]+H[13]*R[4+i]+H[14]*R[8+i]);
 return FOODK=M4.mul(R,M4.trs(0,-FOODPOSE.fist,0,0,0,0,1,1,1))}
