'use strict';
/* The converted characters (Tools/skins/import.mjs; CC BY 4.0 models, credited in skins/models/CREDITS.md and the locker) join the outfit list,
   and the masks become shop items. Loaded by the browser and by the online server, so both agree on the ids.
   Each entry copies the first outfit's colours as a fallback: that look is drawn for the moment before a character's files have loaded. */
const DEFAULT_MODEL='m_sentinel'; // the default character is a soldier; it is listed first
const MODEL_OUTFITS=(typeof SKIN_MODELS!=='undefined'?SKIN_MODELS.skins:[]).slice().sort((a,b)=>(b.id===DEFAULT_MODEL)-(a.id===DEFAULT_MODEL)).map(m=>({...OUTFITS[0],id:m.id,name:m.name,rarity:m.rarity,tag:m.tag,model:m}));
for(const o of MODEL_OUTFITS)if(!OUTFITS.some(x=>x.id===o.id))OUTFITS.push(o);
// skins are bought with match credits (kept in this browser only); the default soldier is free
const SKIN_PRICE={2:1200,3:1800,4:2400};
const skinPrice=o=>o.id===DEFAULT_MODEL?0:SKIN_PRICE[o.rarity]||1500;
const MASKS=typeof SKIN_MODELS!=='undefined'?SKIN_MODELS.masks:[];
const BOT_LOOKS={model:1,mask:.12}; // share of bots in a 3D character (all of them), and share wearing a mask
// every bot wears one of the 3D characters; the old built-in outfits are used only if the character catalogue failed to load
function botOutfit(){const m=MODEL_OUTFITS;if(m.length&&Math.random()<BOT_LOOKS.model)return m[Math.floor(Math.random()*m.length)].id;
 const old=OUTFITS.filter(o=>!o.model&&!o.def);return old.length?old[Math.floor(Math.random()*old.length)].id:OUTFITS[0].id}
function botMask(){return MASKS.length&&Math.random()<BOT_LOOKS.mask?MASKS[Math.floor(Math.random()*MASKS.length)].id:null}
const maskOK=id=>!!id&&MASKS.some(m=>m.id===id);
