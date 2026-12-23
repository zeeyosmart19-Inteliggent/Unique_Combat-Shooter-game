'use strict';
/* Data for settings, lighting, modes, quests and achievements. Edit values here, not in the code.
   validateConfig() runs at load and in Tools/test_play.mjs. */
// sun colour is in linear light; cloud is the density threshold (lower = more cloud)
const LIGHTING={
 day:{name:'Day',sun:[.55,.62,.32],sunC:[3.9,3.4,2.65],amb:[.47,.67,.93],gnd:[.42,.43,.26],skyH:[.50,.80,1.04],skyZ:[.030,.245,.72],fog:1,exp:1,cloud:.52,lamp:0},
 overcast:{name:'Overcast',sun:[.25,.85,.2],sunC:[.75,.78,.82],amb:[.85,.9,.98],gnd:[.45,.44,.42],skyH:[.66,.69,.74],skyZ:[.42,.46,.54],fog:1.7,exp:1,cloud:.34,lamp:.12},
 dusk:{name:'Dusk',sun:[.85,.2,.35],sunC:[2.9,1.55,.75],amb:[.4,.38,.62],gnd:[.34,.22,.18],skyH:[.95,.55,.34],skyZ:[.16,.18,.45],fog:1.25,exp:1,cloud:.52,lamp:.6},
 night:{name:'Night',sun:[-.3,.7,-.45],sunC:[.22,.3,.58],amb:[.1,.14,.3],gnd:[.06,.06,.09],skyH:[.06,.09,.19],skyZ:[.01,.017,.06],fog:1.1,exp:1.5,cloud:.6,lamp:1}};
const MODES={
 solo:{name:'Solo',desc:'You against 39 practice bots. One life.',team:1,bots:39,storm:true,down:false,rewards:true},
 duos:{name:'Duos',desc:'You and one bot teammate. Teammates can be revived.',team:2,bots:39,storm:true,down:true,rewards:true},
 squads:{name:'Squads',desc:'Four to a team, with revives. Last team standing wins.',team:4,bots:39,storm:true,down:true,rewards:true},
 beacon:{name:'Beacon Control',desc:'Two matched teams of eight hold the beacon. You respawn in waves, sooner if your team is behind. First to 75 points.',team:8,bots:15,storm:false,down:false,rewards:true,score:75,limit:360,overtime:60,respawn:6},
 range:{name:'Practice Range',desc:'Still targets, endless ammo, movement space. No XP or credits.',team:1,bots:8,storm:false,down:false,rewards:false}};
// the closing storm. Off: matches have no shrinking circle and no storm damage, so players explore and fight anywhere on the island.
// Battle royale modes keep the airship drop and supply drops. Set to true to bring the storm back (offline and online).
const STORM_ON=false;
// how hard bots are on people. These only change what bots do to human players, so bot-against-bot fights are the same on every level.
// aim: bigger = less accurate · fire: how often they pull the trigger · react: bigger = slower to open fire · damage: share of damage you take · build: how often they build cover
const BOT_LEVELS={
 easy:{name:'Easy',aim:2.1,fire:.55,react:2.4,damage:.55,build:.35},
 normal:{name:'Normal',aim:1.4,fire:.8,react:1.5,damage:.8,build:.7},
 hard:{name:'Hard',aim:1,fire:1,react:1,damage:1,build:1}};
const DOWNED={bleed:45,revive:4,reviveHp:30,speed:1.4,reach:2.2};
const DEFAULTS={mode:'solo',light:'day',botLevel:'easy',sens:1,invertX:false,invertY:false,fov:1.02,uiScale:1,toggleAim:false,toggleSprint:false,holdCrouch:false,
 colorblind:false,reducedMotion:false,captions:true,damageNumbers:true,flash:1,master:.8,sfx:1,music:.5,ambience:.8,quality:'ultra',qv:2,bots:39,
 keys:{forward:'w',back:'s',left:'a',right:'d',jump:' ',crouch:'control',use:'e',reload:'r',heal:'h',build:'q',pickaxe:'f',map:'tab',
  wall:'z',floor:'x',ramp:'c',roof:'v',cover:'b',box:'n',rush:'m',remove:'t',emote:'y'}};
// building: every piece costs wood; Z X C V B pick a piece and start building at once (piece number = position in names)
// repeat: seconds between pieces while the button is held · refund: wood back when you take down your own piece · start: wood you spawn with
// cost 0 = free, unlimited building (no need to chop trees). maxOwn caps how many pieces one player can have standing; rate and burst
// limit how fast the online server accepts pieces (per second, and in one go: a box is five pieces at once). swap: weapon swap delay.
const BUILD={names:['','Wall','Floor','Ramp','Roof','Cover','Box','Ramp rush'],acts:['','wall','floor','ramp','roof','cover','box','rush'],keys:'zxcvbnm',cost:0,infinite:true,refund:0,start:120,repeat:.12,reach:7,maxOwn:600,rate:12,burst:14,swap:.12};
const RANGES={sens:[.2,3],fov:[.8,1.3],uiScale:[.8,1.4],flash:[0,1],master:[0,1],sfx:[0,1],music:[0,1],ambience:[0,1],bots:[1,39]};
// daily quests: three are picked from this pool by date
const QUESTS=[
 {id:'elim3',text:'Eliminate 3 opponents',stat:'kills',goal:3,xp:400},{id:'dmg500',text:'Deal 500 damage',stat:'dmg',goal:500,xp:400},
 {id:'live5',text:'Survive 5 minutes in total',stat:'secs',goal:300,xp:350},{id:'play2',text:'Finish 2 matches',stat:'matches',goal:2,xp:300},
 {id:'top10',text:'Finish in the top 10',stat:'top10',goal:1,xp:500},{id:'crate3',text:'Open 3 supply crates',stat:'crates',goal:3,xp:350},
 {id:'build10',text:'Place 10 build pieces',stat:'built',goal:10,xp:300},{id:'head3',text:'Land 3 headshots',stat:'heads',goal:3,xp:350}];
const ACHIEVEMENTS=[
 {id:'first',name:'First Out-Play',text:'Eliminate an opponent',stat:'kills',goal:1,xp:200},{id:'hunter',name:'Circuit Hunter',text:'50 eliminations',stat:'kills',goal:50,xp:1000},
 {id:'winner',name:'Last Light Standing',text:'Win a match',stat:'wins',goal:1,xp:1000},{id:'veteran',name:'Regular',text:'Finish 25 matches',stat:'matches',goal:25,xp:800},
 {id:'builder',name:'Scaffolder',text:'Place 100 pieces',stat:'built',goal:100,xp:500},{id:'medic',name:'Nobody Left Behind',text:'Revive 5 teammates',stat:'revives',goal:5,xp:500}];
function validateConfig(){const e=[],col=v=>Array.isArray(v)&&v.length===3&&v.every(n=>typeof n==='number');
 for(const[id,l]of Object.entries(LIGHTING))for(const k of['sun','sunC','amb','gnd','skyH','skyZ'])if(!col(l[k]))e.push(`lighting ${id}.${k}`);
 for(const[id,m]of Object.entries(MODES)){if(!(m.team>=1&&m.bots>=1&&m.bots<=39))e.push(`mode ${id}: team/bots`);if(m.score&&!(m.limit>0&&m.respawn>0))e.push(`mode ${id}: score needs limit and respawn`)}
 for(const[k,[a,b]]of Object.entries(RANGES))if(!(DEFAULTS[k]>=a&&DEFAULTS[k]<=b))e.push(`default ${k} out of range`);
 const keys=Object.values(DEFAULTS.keys);if(new Set(keys).size!==keys.length)e.push('default keys clash');
 for(const[name,list]of[['quest',QUESTS],['achievement',ACHIEVEMENTS]]){const ids=list.map(q=>q.id);if(new Set(ids).size!==ids.length)e.push(`${name} ids repeat`);for(const q of list)if(!(q.goal>0&&q.xp>0&&q.stat))e.push(`${name} ${q.id}`)}
 for(const[id,l]of Object.entries(BOT_LEVELS))if(!(l.aim>=1&&l.fire>0&&l.react>=1&&l.damage>0&&l.damage<=1&&l.build>=0))e.push(`bot level ${id}`)
 return e}
// anything saved by an older or edited save is clamped back to something safe
function cleanSettings(raw){const s=JSON.parse(JSON.stringify(DEFAULTS));if(!raw||typeof raw!=='object')return s;
 for(const k in DEFAULTS){if(k==='keys')continue;const v=raw[k],d=DEFAULTS[k];if(typeof v!==typeof d)continue;
  if(typeof d==='number'){if(!Number.isFinite(v))continue;const r=RANGES[k];s[k]=r?Math.min(r[1],Math.max(r[0],v)):v}else s[k]=v}
 if(!BOT_LEVELS[s.botLevel])s.botLevel=DEFAULTS.botLevel;if(!MODES[s.mode])s.mode=DEFAULTS.mode;if(!LIGHTING[s.light])s.light=DEFAULTS.light;if(!['ultra','high','fast'].includes(s.quality))s.quality=DEFAULTS.quality;
 // one-time move to the Ultra setting when it was added, for anyone still on the old default; their later choice is kept
 if(!(raw.qv>=2)&&raw.quality==='high')s.quality='ultra';s.qv=2;
 if(raw.keys&&typeof raw.keys==='object'){const next={...s.keys};for(const a in next)if(typeof raw.keys[a]==='string'&&raw.keys[a].length)next[a]=raw.keys[a];
  // a key added in an update must not clash with one the player chose earlier
  if(!raw.keys.emote){const used=new Set(Object.keys(next).filter(a=>a!=='emote').map(a=>next[a]));if(used.has(next.emote))next.emote=[...'yujkloi'].find(k=>!used.has(k))||next.emote}
  if(new Set(Object.values(next)).size===Object.keys(next).length)s.keys=next}
 return s}
// physical key -> the built-in key the game listens for
function canonKey(k,keys){for(const a in keys)if(keys[a]===k)return DEFAULTS.keys[a];for(const a in keys)if(DEFAULTS.keys[a]===k)return'unbound:'+k;return k}
function dailyQuests(day){let h=0;for(const c of day)h=(h*31+c.charCodeAt(0))>>>0;const pool=QUESTS.slice(),out=[];while(out.length<3){out.push(pool.splice(h%pool.length,1)[0]);h=(h*7+3)>>>0}return out}
// pure: returns the new career and the XP it earned
function applyMatch(car,m,day){const c=JSON.parse(JSON.stringify(car));if(c.day!==day){c.day=day;c.quests={};c.done=[]}
 const inc={matches:1,wins:m.win?1:0,top10:m.place<=10?1:0,kills:m.kills,dmg:Math.round(m.dmg),secs:Math.round(m.secs),crates:m.crates,built:m.built,heads:m.heads,revives:m.revives};
 let xp=0;const got=[];for(const k in inc)c.totals[k]+=inc[k];
 for(const q of dailyQuests(day)){c.quests[q.id]=Math.min(q.goal,(c.quests[q.id]||0)+inc[q.stat]);if(c.quests[q.id]>=q.goal&&!c.done.includes(q.id)){c.done.push(q.id);xp+=q.xp;got.push('Quest: '+q.text)}}
 for(const a of ACHIEVEMENTS)if(!c.unlocked.includes(a.id)&&c.totals[a.stat]>=a.goal){c.unlocked.push(a.id);xp+=a.xp;got.push('Achievement: '+a.name)}
 for(const[n,w]of Object.entries(m.weapons)){const t=c.weapons[n]||(c.weapons[n]={matches:0,shots:0,hits:0,dmg:0,elims:0});t.matches++;for(const k of['shots','hits','dmg','elims'])t[k]+=w[k]}
 c.history.unshift({mode:m.mode,place:m.place,kills:m.kills,secs:Math.round(m.secs)});c.history.length=Math.min(c.history.length,10);return{career:c,xp,got}}
