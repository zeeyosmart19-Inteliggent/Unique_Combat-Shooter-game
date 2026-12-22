'use strict';
/* Puts the original skins into matches. Three detail levels:
   0 = sculpted body and sculpted skin (the player and anyone within 14 m)
   1 = simple body, hands drawn (to 45 m)      2 = simple body, no hands, low-detail weapon (further, and shadows)
   Skin meshes are built once per skin and shared by everyone wearing it. */
const SKIN_LO={},SKIN_HI={};let hiBudget=1;
const skinBase=def=>({...def.base,skin:def.skin,hairC:def.hair,eye:def.eye,hairS:def.hairS,glider:def.base.acc||[.9,.9,.9]});
// gear that hangs below the hips (long coats) goes into its own mesh so it can follow the legs
function bakeGear(bake,o,def){let coat=null;const torso=bake(o,K=>{if(bake===bakeTorso2)bodyAnatomy(K,o);K.coat=new Mesh(2048);def.torso(K,o);coat=K.coat});
 return{torso,coat:coat&&coat.n?coat.upload():null}}
function skinLo(def){if(!SKIN_LO[def.id]){const o=skinBase(def),g=bakeGear(bakeTorso,o,def);SKIN_LO[def.id]={torso:g.torso,coat:g.coat,head:bakeHead(o,K=>def.head(K,o))}}return SKIN_LO[def.id]}
function skinHi(def){let h=SKIN_HI[def.id];if(h!==undefined)return h;if(hiBudget<=0)return null;hiBudget--;
 try{const o=skinBase(def),g=bakeGear(bakeTorso2,o,def);h={torso:g.torso,coat:g.coat,head:bakeHead2(o,K=>def.head(K,o))}}catch(e){console.error('skin '+def.id,e);h=null}return SKIN_HI[def.id]=h}
// call once, after initActors(): keeps the simple body parts for distance and adds the sculpted ones
function installSkins(){const L=MB.limb;MB.lo={limb:{uarm:{...L.uarm},farm:{...L.farm},thigh:{...L.thigh},shin:{...L.shin},sleeve:L.sleeve},hand:MB.hand,glove:MB.glove,boot:MB.boot};
 installRealBody();MB.hi={limb:MB.limb,hand:MB.hand,glove:MB.glove,boot:MB.boot};
 for(const d of SKINS)if(!OUTFITS.some(o=>o.id===d.id))OUTFITS.push({...d.base,id:d.id,name:d.name,rarity:d.rarity,tag:d.tag,def:d})}
