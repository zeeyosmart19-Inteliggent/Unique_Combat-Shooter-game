// Loads the real game scripts into one function scope with graphics, sound and DOM stubbed out,
// so the server runs exactly the same island and match rules as the browser.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const FILES = ['../game/config.js', '../game/gl.js', '../game/world.js', '../game/weapons.js', '../game/actors.js', '../skins/models/catalog.js', '../game/modeloutfits.js', '../game/vehicles.js', '../game/game.js', '../game/editpieces.js', '../game/doors.js', '../game/extras.js', '../game/respawn.js', '../game/emotes.js', '../game/arenas.js', 'host.js'];

const PRELUDE = `
const __any=(()=>{const p=new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>0:k===Symbol.iterator?function*(){}:k==='length'?0:p,apply:()=>p,construct:()=>p,set:()=>true});return p})();
const document={getElementById:()=>__any,createElement:()=>__any,querySelector:()=>null,body:__any,addEventListener(){}},window={},devicePixelRatio=1,addEventListener=()=>{},WebGLRenderingContext=__any;
const localStorage={getItem:()=>null,setItem(){}},setTimeout=()=>0,clearTimeout=()=>{};
const SET={mode:'solo',bots:0,keys:{},invertX:false,invertY:false,toggleSprint:false,reducedMotion:true},Q={sens:1},AU=__any;
let paused=false,keys={},mouse={l:false,r:false},look={dx:0,dy:0};
`;

export function createSim() {
  const source = PRELUDE + FILES.map(f => fs.readFileSync(path.join(here, f), 'utf8').replace(/^'use strict';/, '')).join('\n;\n') + '\nreturn HOST;';
  return new Function(source)();   // our own files only; nothing from the network reaches this
}
