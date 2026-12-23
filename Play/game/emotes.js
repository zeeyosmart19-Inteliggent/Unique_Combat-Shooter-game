'use strict';
/* Emotes: greetings, celebrations and dances people can do while standing. These are the rules, shared by the browser and the server;
   how each one looks is in skins/emoteposes.js, the wheel to pick one in game/emotewheel.js. All of them were made for this game.
   A person keeps facing the way they stood when it began (u.emo.yaw), so the camera can go round them.
   Walking, jumping, shooting, aiming, building, using something or being hit ends it. */
const EMOTES=[ // dur: seconds; 0 goes on until something ends it. bot: practice bots may do it after winning a fight
 {id:'wave',name:'Hello',icon:'👋',dur:3},
 {id:'salute',name:'Salute',icon:'🎖️',dur:2.9,bot:1},
 {id:'clap',name:'Applause',icon:'👏',dur:5,bot:1},
 {id:'cheer',name:'Victory',icon:'🙌',dur:5.2,bot:1},
 {id:'flex',name:'Strong',icon:'💪',dur:4.5,bot:1},
 {id:'shrug',name:'No Idea',icon:'🤷',dur:2.5},
 {id:'bow',name:'Take a Bow',icon:'🎩',dur:2.9,bot:1},
 {id:'groove',name:'Aurelia Groove',icon:'💃',dur:0,bot:1},
 {id:'stomp',name:'Storm Stomp',icon:'⚡',dur:0,bot:1},
 {id:'robot',name:'Old Radio',icon:'🤖',dur:0},
 {id:'sit',name:'Rest',icon:'🏕️',dur:0},
 {id:'drill',name:'Drill',icon:'🏋️',dur:0},
 // bought in the shop and played with B; clip: motion-captured, in skins/clips.js
 {id:'house',name:'House Dance',icon:'🕺',dur:0,clip:'house',price:1200,about:'26 seconds of real footwork, then again'},
 {id:'flip',name:'Front Flip',icon:'🤸',dur:1.62,clip:'flip',price:600,about:'A full turn in the air'}];
const EMOTE={every:.3,grace:.4,speed:.7,   // every: seconds between two online; grace: seconds before walking ends it; speed: how fast that walk must be (m/s)
 botChance:.4,botWait:[.9,2],botTime:[2.4,3.8],botClear:55, // after a bot wins a fight: how often, how soon, how long, and only with no enemy this near (m)
 join:12,joinWait:[.5,1.3]};     // bot teammates this near join in when a player starts one
const emoteAt=id=>EMOTES.findIndex(e=>e.id===id);
const canEmote=u=>u.state==='ground'&&!u.dead&&!u.down&&!u.veh&&!u.air&&!u.swim&&!u.chan;
function emote(u,id){const e=EMOTES[emoteAt(id)];if(!e||!canEmote(u))return false;u.emo={id,t:S.t,yaw:u.yaw,hp:u.hp+u.sh,dur:e.dur};u.emoN=((u.emoN||0)+1)%8;u.crouch=false;u.ads=false;if(u===S.p)S.build=0;
 if(!u.bot&&u.team)for(const b of S.units)if(b.bot&&b!==u&&b.team===u.team&&!b.emo&&Math.hypot(b.x-u.x,b.z-u.z)<EMOTE.join){b.emoAt=S.t+rnd(...EMOTE.joinWait);b.emoId=id}
 return true}
// called every step for everybody whose emotes are decided here (offline: all; on the server: all; online in the browser: only the player's own)
function emoteTick(list){for(const u of list){
  if(u.bot&&u.emoAt&&S.t>=u.emoAt){const id=u.emoId||pick(EMOTES.filter(e=>e.bot)).id;u.emoAt=0;u.emoId=null;if(!u.tgt&&canEmote(u)&&!S.units.some(o=>o!==u&&!o.dead&&o.state!=='ship'&&!(u.team&&o.team===u.team)&&Math.hypot(o.x-u.x,o.z-u.z)<EMOTE.botClear)&&emote(u,id))u.emo.dur=Math.min(u.emo.dur||9,rnd(...EMOTE.botTime))}
  const e=u.emo;if(!e)continue;const age=S.t-e.t,own=u===S.p;
  if(!canEmote(u)||e.dur&&age>e.dur||u.ads||u.rl>0||u.hp+u.sh<e.hp-.5||u.anim.kick>.6||u.anim.swing>.85||(own?S.build:u.ctl&&u.ctl.build)||age>EMOTE.grace&&Math.hypot(u.mvx||u.vx||0,u.mvz||u.vz||0)>EMOTE.speed)u.emo=null}}
// what goes over the network for one person: 0 for none, else the emote and a counter that tells a repeat from the same one still going on
const emoteCode=u=>u.emo?emoteAt(u.emo.id)+1+u.emoN*32:0;
function emoteFromCode(u,c){c=c|0;if(c===(u.emoC||0))return;u.emoC=c;const e=EMOTES[(c&31)-1];u.emo=e?{id:e.id,t:S.t,yaw:u.yaw,hp:0,dur:0}:null}
// bots: a small celebration after a fight they won, standing still while it lasts
const _killEmo=kill;kill=function(u,by,wn){_killEmo(u,by,wn);if(by&&by.bot&&by!==u&&!by.dead&&Math.random()<EMOTE.botChance)by.emoAt=S.t+rnd(...EMOTE.botWait)};
const _botEmo=botUpdate;botUpdate=function(b,dt){if(b.emo){if(b.tgt&&b.vis||S.t-b.lastHit<.6)b.emo=null;else{b.mvx=b.mvz=0;b.ai=Math.min(b.ai||0,.2);b.ai-=dt;if(b.ai<=0){b.ai=.25;botThink(b)}groundMove(b,0,0,0,dt);return}}_botEmo(b,dt)};
// the winner and living teammates cheer
const _endEmo=end;end=function(win){const was=S&&S.over;_endEmo(win);if(win&&S&&S.over&&!was&&S.p)for(const u of S.units)if(u===S.p||S.p.team&&u.team===S.p.team)emote(u,'cheer')};
const _stepEmo=step;step=function(dt){_stepEmo(dt);if(S&&!S.over)emoteTick(S.units)};
