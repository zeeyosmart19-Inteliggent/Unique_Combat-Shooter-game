'use strict';
/* Respawn from the sky: when you are eliminated in a battle mode, you drop back in a few seconds later, high above a quiet part of
   the island with the umbrella (glider) already open, a fresh loadout and starting wood. No airship and no "match over" screen.
   The match still ends when every bot is out. Which modes do this is set by sky and botsBack in MODES (config.js); in Battle Royale you have one life. Online matches always do it.
   Loaded by the browser game and by the online server (net/sim.mjs), which runs the same rule for every player. */
const RESPAWN={delay:3,height:110,shield:50,minFoe:70,radius:440};
// does this unit come back from the sky when it is eliminated?
const skyRespawns=u=>!!u&&!!(S.mode&&S.mode.sky)&&(!u.bot||!!S.mode.botsBack);
// a dry spot, away from anyone still fighting
function skySpot(u){let best=null,bd=-1;for(let k=0;k<40;k++){const a=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*RESPAWN.radius,x=Math.cos(a)*r,z=Math.sin(a)*r;if(ground(x,z)<3)continue;
  let d=1e9;for(const o of S.units)if(o!==u&&!o.dead)d=Math.min(d,Math.hypot(o.x-x,o.z-z));if(d>=RESPAWN.minFoe)return[x,z];if(d>bd){bd=d;best=[x,z]}}return best||[0,0]}
let respawnSky=function(u){const[x,z]=skySpot(u);
 Object.assign(u,{dead:false,hp:100,sh:RESPAWN.shield,down:null,chan:null,veh:null,seat:0,reT:0,place:0,lastBy:null,
  slots:[{n:'pickaxe'},...(u.bot?botLoadout(u.skill):playerLoadout())],cur:1,rl:0,burstQ:0,cd:0,ads:false,mats:BUILD.start,med:0,cell:0,
  x,z,y:ground(x,z)+RESPAWN.height,state:'glide',air:true,dive:false,gb:null,vx:0,vy:-7.5,vz:0});
 if(u.bot)Object.assign(u,{land:[x+rnd(-15,15),z+rnd(-15,15)],tgt:null,vis:false,mode:'go',dest:null,lastSeen:null,heard:null,emo:null,ai:0,stuck:0,detour:null});
 if(u===S.p&&typeof showMsg==='function'){S.nemesis=S.killer||S.nemesis;S.killer=null;S.spect=null;showMsg('Back in the sky · steer with WASD');setTimeout(()=>{if(S&&S.p===u&&u.state!=='glide')showMsg(null)},4000)}}
const _killSky=kill;kill=function(u,by,wn){const was=u.dead;_killSky(u,by,wn);if(!was&&u.dead&&skyRespawns(u))u.reT=S.t+RESPAWN.delay};
const _stepSky=step;step=function(dt){_stepSky(dt);if(!S||S.over||S.net)return;
 for(const u of S.units)if(u.dead&&u.reT){if(S.t>=u.reT)respawnSky(u);else if(u===S.p&&typeof showMsg==='function')showMsg(`${S.arena?'Back in':'Dropping back in from the sky in'} ${Math.ceil(u.reT-S.t)}…`)}};
// the old "you lost" timer from game.js is ignored while you are coming back
const _endSky=end;end=function(win){if(!win&&S&&S.p&&S.p.reT)return;_endSky(win)};
