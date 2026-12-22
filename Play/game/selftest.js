'use strict';
/* Call UC_selftest() in the browser console after the island is built.
   Plays every mode on fast-forward with the real game code and reports problems. It uses a separate save so yours is untouched. */
window.UC_selftest=function(seconds=240){const keep={...localStorage},mode=SET.mode,errors=[],out={},note=(c,m)=>{if(!c)errors.push(m)};
 const run=(n,each)=>{for(let i=0;i<n*20&&!S.over;i++){step(.05);if(each)each(i)}};
 try{for(const id of Object.keys(MODES)){SET.mode=id;start();const M=MODES[id];note(S.units.length===(id==='solo'?SET.bots:M.bots)+1,id+': unit count '+S.units.length);
   if(S.ship)jumpShip(S.p);run(seconds,()=>{if(id!=='solo')S.p.hp=100;if(S.p.down)revive(S.p,null)});
   for(const u of S.units)note([u.x,u.y,u.z,u.hp,u.sh].every(Number.isFinite),id+': bad numbers on '+u.name);
   out[id]={t:Math.round(S.t),alive:S.units.filter(u=>!u.dead).length,over:S.over,elims:S.units.reduce((t,u)=>t+u.kills,0),score:M.score?S.score:undefined,pieces:S.pieces.length};
   // rules
   if(M.team>1){const a=S.units.find(u=>!u.dead&&mates(u).some(m=>!m.dead&&!m.down));if(a){const m=mates(a).find(x=>!x.dead&&!x.down),h=m.hp+m.sh;hurt(m,50,a,false,'ar');note(m.hp+m.sh===h,id+': friendly fire')
      if(M.down){a.down=null;kill(a,null,'storm');note(a.down&&!a.dead,id+': should go down first');revive(a,m);note(!a.down&&a.hp===DOWNED.reviveHp,id+': revive')}}}
   if(id==='range'){const d=S.units[1];hurt(d,500,S.p,false,'ar');note(d.dead,'range: target should fall');run(5);note(!d.dead,'range: target should return');const h=S.p.hp;hurt(S.p,50,null,false,'fall');note(S.p.hp===h,'range: player is safe');note(!S.over,'range: never ends')}
   S.over=true}
  // slide, jump pad and supply drop
  SET.mode='solo';start();S.ship=null;S.ring.next=1e9;for(const u of S.units)if(u!==S.p){u.dead=true;u.deathT=-9}
  // one still target stays so the match does not end
  Object.assign(S.units[1],{dead:false,dummy:true});placeOnGround(S.units[1],-600,0);
  const p=S.p,pd=pads();note(pd.length>=5,'jump pads: only '+pd.length);
  const q=pd[0];placeOnGround(p,q.x,q.z);step(.05);note(p.state==='glide'&&p.vy>15,'jump pad did not launch');
  let top=p.y;for(let i=0;i<300&&p.state!=='ground';i++){step(.05);top=Math.max(top,p.y)}note(top-q.y>10&&p.state==='ground','jump pad flight: rose '+Math.round(top-q.y));out.pad={rose:Math.round(top-q.y)};
  const[fx,fz]=flatSpot();placeOnGround(p,fx,fz);p.vz=8.2;p.vx=0;p.crouch=true;const z0=p.z;for(let i=0;i<16;i++){step(.05)}note(p.z-z0>4,'slide too short: '+(p.z-z0).toFixed(1));out.slide=+(p.z-z0).toFixed(1);
  S.ring.x=fx;S.ring.z=fz;S.t=DROP.first;const n=S.crates.length;step(.05);note(S.drops.length===1,'no supply drop');for(let i=0;i<400&&!S.drops[0].landed;i++)step(.05);note(S.drops[0].landed&&S.crates.length===n+1,'drop did not land');
  const loot=S.loot.length;openCrate(S.crates[n],p);step(.05);note(S.loot.length>=loot+5&&S.drops[0].open,'drop loot missing');S.over=true}
 catch(e){errors.push(e.stack)}
 localStorage.clear();for(const k in keep)localStorage.setItem(k,keep[k]);SET.mode=mode;document.body.classList.remove('playing');$('menu').hidden=false;$('hud').hidden=true;S=null;
 return{ok:!errors.length,errors:errors.slice(0,8),modes:out}};
