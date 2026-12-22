'use strict';
/* Browser-only side of extras.js: models, minimap markers, and callouts. */
let padMesh=null,chuteMesh=null;
const _extraDraw=drawDynamic;drawDynamic=function(P,shadow,ctr,SR,t){_extraDraw(P,shadow,ctr,SR,t);if(!S||shadow)return;const e=CAM.eye;
 padMesh=padMesh||meshOf(m=>{m.add(pLoft([[0,1.7,1.7],[.16,1.5,1.5]],24),ID4,[.13,.16,.2],18);m.add(pLoft([[.16,1.15,1.15],[.19,1.05,1.05]],24),ID4,[.15,.9,.82],0);m.add(pLoft([[.19,.5,.5],[.23,.4,.4]],16),ID4,[1,.62,.2],0)});
 chuteMesh=chuteMesh||meshOf(m=>{m.add(pLoft([[0,2.4,2.4],[.6,2.1,2.1],[1.15,1.25,1.25],[1.4,.05,.05]],18,[0,1]),ID4,[.95,.45,.15],11);for(const a of[0,1,2,3]){const x=Math.cos(a*1.57+.78)*1.6,z=Math.sin(a*1.57+.78)*1.6;m.add(pLoft([[-2.3,.02,.02],[0,.02,.02,x,z]],4),ID4,[.2,.2,.22],18)}});
 for(const p of pads()){if(Math.abs(p.x-e[0])>220||Math.abs(p.z-e[2])>220)continue;drawMesh(P,padMesh,M4.trs(p.x,p.y,p.z,0,0,0,1,1,1));if(!S.over&&Math.random()<.12)S.parts.push({p:[p.x+rnd(-1,1),p.y+.2,p.z+rnd(-1,1)],v:[0,rnd(1.5,3),0],life:1,max:1,size:.1,col:[.3,1,.9,1],add:1,g:0,drag:0})}
 for(const d of S.drops||[]){if(!d.landed){drawMesh(P,MB.crate,M4.trs(d.x,d.y,d.z,t*.4,0,0,1.4,1.4,1.4));drawMesh(P,chuteMesh,M4.trs(d.x,d.y+3.4,d.z,t*.4,Math.sin(t)*.07,0,1,1,1))}
  if(!d.open&&!S.over&&Math.random()<.5)S.parts.push({p:[d.x+rnd(-.3,.3),d.y+(d.landed?1:5),d.z+rnd(-.3,.3)],v:[0,rnd(5,9),0],life:2,max:2,size:.35,col:[1,.82,.25,.9],add:1,g:0,drag:0})}};
const _extraMap=drawMap;drawMap=function(cvs,p,span){_extraMap(cvs,p,span);const c=cvs.getContext('2d'),W=cvs.width,k=span?W/span:W/(HALF*2),ox=span?p.x-span/2:-HALF,oz=span?p.z-span/2:-HALF,dot=(x,z,col,r)=>{c.fillStyle=col;c.strokeStyle='#0B1622';c.lineWidth=1;c.beginPath();c.arc((x-ox)*k,(z-oz)*k,r,0,7);c.fill();c.stroke()};
 for(const q of pads())dot(q.x,q.z,'#2FD6C3',2.5);for(const d of S.drops||[])if(!d.open)dot(d.x,d.z,'#ffc93a',5)};
// ---------- several eliminations close together
const STREAK=['','','DOUBLE ELIMINATION','TRIPLE ELIMINATION','QUAD ELIMINATION','UNSTOPPABLE'];
const _streakHud=hud;hud=function(VP){_streakHud(VP);const p=S.p;if(S.seenKills==null)S.seenKills=p.kills;if(p.kills>S.seenKills){S.streak=S.t-(S.lastElim??-99)<9?(S.streak||1)+(p.kills-S.seenKills):p.kills-S.seenKills;S.lastElim=S.t;S.seenKills=p.kills;
  if(S.streak>1){const t=STREAK[Math.min(S.streak,5)];setTimeout(()=>showBig(t),900);[523,784,1046,1318].slice(0,S.streak).forEach((f,i)=>AU.tone(null,{f0:f,dur:.25,vol:.22,type:'square',delay:.9+i*.08}))}}};
