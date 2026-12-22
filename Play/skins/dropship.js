'use strict';
/* The drop ship that carries everyone over the island: "Spaceship" by Darren McNerney 3D (CC BY 4.0, see skins/models/CREDITS.md),
   converted by Tools/skins/ship.mjs. Drawn with the character shader as one rigid part, with its own texture; its glowing panels use
   the emissive material. Adds engine flames that flicker, a slow bank and bob, and the drop bay under the belly that jumpers fall from.
   Until the files load (or if they fail) the old airship mesh is drawn instead. */
const DROPSHIP={y:10,bay:[0,-6.8,-2],flames:[[0,-3,28,4.2,9],[15.85,-1.7,30,2,6],[-15.85,-1.7,30,2,6]],bank:.035,bob:.6,pal:[39,13]};
// bay: where jumpers leave, in ship metres (below the belly, a little ahead of centre); flames: x, y, z, radius, length
const SHIPM={mesh:null,tex:null,failed:false,B:new Float32Array(160),pal:new Float32Array(32)};
DROPSHIP.pal.forEach((m,i)=>SHIPM.pal.set([1,1,1,m],i*4));
function shipLoad(){if(SHIPM.mesh||SHIPM.failed||SHIPM.loading)return;SHIPM.loading=true;const base='skins/models/';
 Promise.all([fetch(base+'ship.json').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}),fetch(base+'ship.bin').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.arrayBuffer()})]).then(([J,ab])=>{
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(ab,0,J.n*24),gl.STATIC_DRAW);
  const t=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,t);gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(ab,J.uvOffset,J.n*4),gl.STATIC_DRAW);
  const img=new Image();img.onload=()=>{const tx=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,tx);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);gl.generateMipmap(gl.TEXTURE_2D);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.activeTexture(gl.TEXTURE0);SHIPM.tex=tx;SHIPM.mesh={b,t,n:J.n,skin:true}};
  img.onerror=()=>{SHIPM.failed=true;console.warn('drop ship texture did not load')};img.src=base+'ship.jpg'})
  .catch(e=>{SHIPM.failed=true;console.warn('drop ship did not load:',e.message)})}
// the ship's matrix: travelling along (dx, dz); the model's nose points along -z, so it is turned round; slow bank and bob
function shipMatrix(sh,t){const yaw=Math.atan2(sh.dx,sh.dz)+Math.PI;return M4.trs(sh.x,sh.y+DROPSHIP.y+Math.sin(t*.7)*DROPSHIP.bob,sh.z,yaw,Math.sin(t*.31)*.012,Math.sin(t*.43)*DROPSHIP.bank,1,1,1)}
// where a jumper leaves the ship, in world space
function shipBay(sh){const M=shipMatrix(sh,S?S.t:0);return M4.pt(M,DROPSHIP.bay)}
function drawDropShip(P,t){const sh=S.ship;if(!sh)return false;shipLoad();if(!SHIPM.mesh)return false;const M=shipMatrix(sh,t),loc=P.A.aT;if(loc===undefined||loc<0||!P.U.uSkT)return false;
 SHIPM.B.set(M,0);if(P.U.uB)gl.uniformMatrix4fv(P.U.uB.l,false,SHIPM.B);if(P.U.uPal)gl.uniform4fv(P.U.uPal.l,SHIPM.pal);
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,SHIPM.tex);gl.activeTexture(gl.TEXTURE0);gl.bindBuffer(gl.ARRAY_BUFFER,SHIPM.mesh.t);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.UNSIGNED_SHORT,true,4,0);
 gl.uniform1f(P.U.uSk.l,2);const cull=gl.isEnabled(gl.CULL_FACE);if(cull)gl.disable(gl.CULL_FACE);drawMesh(P,SHIPM.mesh,ID4);if(cull)gl.enable(gl.CULL_FACE);gl.uniform1f(P.U.uSk.l,0);gl.disableVertexAttribArray(loc);
 // engine flames: hot cores that flicker, pointing back out of the nozzles
 const fl=MB.shipFlame||(MB.shipFlame=meshOf(m=>m.add(pCyl(16,0),M4.trs(0,.5,0,0,0,0,1,1,1),[1,1,1],13),512));
 for(const[x,y,z,r,L]of DROPSHIP.flames){const k=1+.12*Math.sin(t*31+x)+.08*Math.sin(t*17.3+z);drawMesh(P,fl,M4.mul(M,M4.trs(x,y,z,0,Math.PI/2,0,r*.8,L*k,r*.8)),[2.6,1.5,.7]);drawMesh(P,fl,M4.mul(M,M4.trs(x,y,z,0,Math.PI/2,0,r*.45,L*.6*k,r*.45)),[3.2,3,2.6])}
 return true}
