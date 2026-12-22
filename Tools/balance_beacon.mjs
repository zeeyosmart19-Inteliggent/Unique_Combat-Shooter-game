// Plays many Beacon Control matches with bots on both sides (your slot is played by a bot too) and prints the scores.
// Usage: node Tools/balance_beacon.mjs [matches]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const game = path.join(path.dirname(fileURLToPath(import.meta.url)), '../Play/game');
const sim = fs.readFileSync(path.join(game, '../net/sim.mjs'), 'utf8');
const prelude = sim.match(/const PRELUDE = `([\s\S]*?)`;/)[1].replace(/const SET=\{[^}]*\{\}[^}]*\},Q=/, 'const Q=');
const stubs = `let SET,paused=false,capList=[];const toastMenu=()=>{},showPass=()=>{},applySettings=()=>{},initPause=()=>{},uiRender=()=>{},drawCaptions=()=>{},caption=()=>{},project=()=>null;let hud=()=>{},drawMap=()=>{};`;
const run = `
SET.mode='beacon';genWorld();toast=showMsg=showBig=lockPointer=unlockPointer=()=>{};playerUpdate=()=>{};
return n=>{const out=[];for(let m=0;m<n;m++){start();const p=S.p;p.bot=true;p.skill=.7;p.slots=[{n:'pickaxe'},...botLoadout(p.skill)];
 let lead=0,flips=0;for(let i=0;i<20*500&&!S.over;i++){step(.05);S.parts.length=0;S.tracers.length=0;const d=Math.sign(S.score[0]-S.score[1]);if(d&&d!==lead){if(lead)flips++;lead=d}}
 out.push({a:S.score[0],b:S.score[1],t:Math.round(S.t),flips})}return out}`;
const files = ['config', 'gl', 'world', 'weapons', 'actors', 'vehicles', 'game', 'modes', 'extras'];
const src = prelude + stubs + files.map(f => fs.readFileSync(path.join(game, f + '.js'), 'utf8').replace(/^'use strict';/, '') + (f === 'config' ? '\nSET=cleanSettings(null);' : '')).join('\n;\n') + run;
const play = new Function(src)(), n = Number(process.argv[2]) || 12, res = play(n);
for (const r of res) console.log(`${String(r.a).padStart(3)} - ${String(r.b).padEnd(3)}  ${r.t}s  lead changes ${r.flips}`);
const share = res.map(r => Math.min(r.a, r.b) / Math.max(r.a, r.b, 1)), win1 = res.filter(r => r.a > r.b).length;
console.log(`loser's score as a share of winner's: average ${(share.reduce((a, b) => a + b, 0) / n * 100).toFixed(0)}%, worst ${(Math.min(...share) * 100).toFixed(0)}%`);
console.log(`your team won ${win1} of ${n}`);
