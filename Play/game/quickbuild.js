'use strict';
/* Build mode pieces from the keyboard. Z X C V U pick wall, floor, ramp, roof, cover; N and M pick two combos made of those pieces:
   N "Box" walls you in (four walls round the spot you stand on and a roof) and M "Ramp rush" is a ramp with a wall at its top end,
   to run up behind. Click or hold to place; 1-6 go straight back to your guns. Building is free (BUILD.cost in config.js).
   Online, each piece still goes to the server one by one through netBuild, which checks reach, the grid and the build rate. */
const quickOnline=()=>typeof NET!=='undefined'&&NET.live;
const cellOf=v=>Math.floor(v/4)*4+2;
// facing side 0-3 (0 = +z), as buildTarget uses it
const faceSide=p=>{const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw);return((Math.abs(fx)>Math.abs(fz)?(fx>0?1:3):(fz>0?0:2))+(p.buildRot||0))%4};
// the pieces one press would place: [kind 1-5, cell [x, z, side, floor height]]
function buildPlan(p,kind){if(kind>=1&&kind<=5)return[[kind,buildTarget(p,kind).cell]];
 const gb=p.gb==null?p.y:p.gb,lvl=gb+Math.floor((p.y-gb+.6)/3)*3,ax=faceSide(p);
 if(kind===6){const cx=cellOf(p.x),cz=cellOf(p.z);return[0,1,2,3].map(s=>[1,[cx,cz,s,lvl]]).concat([[4,[cx,cz,ax,lvl+3]]])}
 if(kind===7){const c=buildTarget(p,3).cell;return[[3,c.slice()],[1,c.slice()]]}return[]}
function quickPlace(p,kind,at){return quickOnline()?!!netBuild(kind,at):place(p,kind,at)}
// place what the current build piece stands for; true if anything went up
function buildPick(p,kind){if(!p||p.dead||p.veh||p.state!=='ground')return false;p.chan=null;let n=0;for(const[k,at]of buildPlan(p,kind))if(quickPlace(p,k,at.slice()))n++;return n>0}
