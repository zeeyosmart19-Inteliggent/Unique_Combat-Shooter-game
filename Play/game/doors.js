'use strict';
/* House doors that open and shut with E.
   world.js records every door when it builds a house (DOORS: hinge point, shut and open turn, width, height). Front doors start shut,
   inside doors start open. A shut door blocks people and bullets; an open one blocks nothing. Bots open a shut door they walk up to.
   Online the server decides: the client swings the door at once, asks the server ('door' action), and snapshots carry door changes.
   Loaded after game.js, in the browser and on the server (net/sim.mjs). Drawing only happens in the browser. */
const DOOR={reach:2.2,botReach:1.4,botEvery:.25,swing:5,draw:90};

// open or shut a door; returns true if it changed
function setDoor(d,open){if(!d||d.open===open)return false;d.open=open;doorSolid(d,!open);if(typeof AU!=='undefined'&&AU.door)AU.door([d.cx,d.y0+1,d.cz],open);return true}
function doorSolid(d,on){if(d.solidOn===on)return;d.solidOn=on;if(on){d.sol.dead=false;sAdd(d.sol)}else sDel(d.sol)}
// back to how the houses were built (every new match)
function resetDoors(){for(const d of DOORS){d.open=d.def;d.a=d.def?1:0;d.sent=d.def;doorSolid(d,!d.def)}}
// the closest door within reach of someone, on their floor
function nearestDoor(u,r=DOOR.reach){let best=null,bd=r;for(const d of DOORS){if(Math.abs(d.y0-u.y)>1.6)continue;const dd=Math.hypot(d.cx-u.x,d.cz-u.z);if(dd<bd){bd=dd;best=d}}return best}

// bots open shut doors they walk up to (only where the match is simulated: offline, or on the server)
let doorBotT=0;
function doorTick(dt){if(S.net||(doorBotT-=dt)>0)return;doorBotT=DOOR.botEvery;
 for(const b of S.units){if(!b.bot||b.dead||b.state!=='ground'||b.veh)continue;const d=nearestDoor(b,DOOR.botReach);if(d&&!d.open)setDoor(d,true)}}
const _stepDoors=step;step=function(dt){_stepDoors(dt);doorTick(dt)};
const _startDoors=start;start=function(...a){resetDoors();doorBotT=0;return _startDoors.apply(this,a)};

// ---------- drawing (browser only)
const DOORMESH=new Map();
function doorMesh(d){const key=d.kind+':'+d.w.toFixed(2);let g=DOORMESH.get(key);if(g)return g;
 const I=M4.trs(0,0,0,0,0,0,1,1,1),w=d.w,h=d.h;
 g=meshOf(m=>{
  if(d.kind){// front door: painted panels, glass in the top row, brass knob both sides, hinges
   const dc=[[.55,.12,.1],[.12,.27,.36],[.16,.32,.2],[.35,.2,.12],[.75,.55,.15]][d.kind-1];
   rb3(m,I,0,.02,-.03,w,h,.03,.01,dc,18);
   for(const s of[-1,1]){for(const[x0,x1]of[[.12,.56],[.66,1.1]]){rb3(m,I,x0,.2,s*.03-.012,x1,.95,s*.03+.012,.01,dim3(dc,1.25),18);rb3(m,I,x0,1.12,s*.03-.012,x1,1.62,s*.03+.012,.01,dim3(dc,1.25),18);rb3(m,I,x0,1.74,s*.03-.012,x1,2.14,s*.03+.012,.006,[.3,.4,.5],8)}
    m.add(pIco(2),M4.trs(w-.1,1.04,s*.08,0,0,0,.035,.035,.03),[.85,.68,.3],17);box3(m,I,w-.13,1.0,Math.min(s*.03,s*.05),w-.07,1.08,Math.max(s*.03,s*.05),[.85,.68,.3],17)}
   for(const y of[.3,1.15,2.0])box3(m,I,-.015,y,-.035,.02,y+.12,.035,[.2,.2,.2],9)}
  else{// inside door: white panelled leaf, a lever on each side, two hinges
   const c=[.93,.93,.91],ch=[.78,.78,.8];box3(m,I,0,0,-.02,w,h,.02,c,27);
   for(const s of[-1,1]){const z0=Math.min(s*.02,s*.027),z1=Math.max(s*.02,s*.027);for(const[a,b]of[[.13,.93],[1.08,1.93]])box3(m,I,.1,a,z0,w-.1,b,z1,dim3(c,.96),27);
    const r0=Math.min(s*.02,s*.032),r1=Math.max(s*.02,s*.032),l0=Math.min(s*.05,s*.065),l1=Math.max(s*.05,s*.065);
    box3(m,I,w-.1,.96,r0,w-.05,1.06,r1,ch,17);box3(m,I,w-.2,.995,l0,w-.07,1.025,l1,ch,17);box3(m,I,w-.085,.995,Math.min(r1,l0)-.0,w-.065,1.025,Math.max(r0,l1),ch,17)}
   for(const y of[.22,1.72])box3(m,I,-.012,y,-.025,.012,y+.1,.025,ch,17)}},512);
 DOORMESH.set(key,g);return g}
let doorLast=0;
// shut doors swing smoothly to where they should be; all doors near the camera are drawn (and cast shadows)
function drawDoors(P,shadow,ctr,SR,e){if(!DOORS.length)return;
 if(!shadow){const now=performance.now(),dt=Math.min(.1,(now-doorLast)/1000);doorLast=now;const k=Math.min(1,dt*DOOR.swing);for(const d of DOORS){const t=d.open?1:0;if(d.a!==t)d.a=Math.abs(t-d.a)<.002?t:d.a+(t-d.a)*k}}
 const f=CAM.fwd;
 for(const d of DOORS){const dx=d.cx-e[0],dz=d.cz-e[2];if(shadow){if(Math.hypot(d.cx-ctr[0],d.cz-ctr[2])>SR+3)continue}else if(dx*dx+dz*dz>DOOR.draw*DOOR.draw||dx*f[0]+(d.y0+1-e[1])*f[1]+dz*f[2]<-3)continue;
  const s=d.a*d.a*(3-2*d.a);drawMesh(P,doorMesh(d),M4.trs(d.x,d.y0,d.z,d.ac+d.da*s,0,0,1,1,1))}}
