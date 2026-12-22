'use strict';
/* UNIQUE COMBAT · helmets, masks and shoulder armour, sculpted with the same clay as the people (human.js). Every shell follows the skull and
   jaw and is cut into plates; nothing here is a plain ball. A shape sets REG to say which part a surface belongs to, HELM lists the colours. */
let HELM_HI=true;const HELMC={};
// a shell round the skull and jaw, t metres thick
const shell=(x,y,z,t)=>sminK(ell(x,y-.045,z+.012,.083+t,.0945+t,.1035+t),ell(x,y+.05,z-.026,.058+t,.078+t,.071+t),.045);
const plane=(ax,y,z,a,b,c,d)=>{const l=Math.hypot(a,b,c);return(ax*a+y*b+z*c)/l-d};
const slab=(v,c,h)=>Math.abs(v-c)-h;
// d = body so far, v = new part: keep whichever is outermost and remember its region
const part=(st,v,r)=>{if(v<st.d){st.d=v;st.r=r}};
const st0={d:1,r:0};
function openShell(d,t,cut,k=.004){return smaxK(Math.max(d,-d-t),-cut,k)} // hollow shell with an opening
const SHAPES={
 // dark war helm: faceted plates meeting in a ridge, burning V-shaped slit, breathing cuts, blade crest
 knight(x,y,z){const ax=Math.abs(x),s=st0;let d=shell(x,y,z,.024);d=smaxK(d,plane(ax,y,z,.56,-.06,.83,.1165),.004);d=smaxK(d,plane(ax,y,z,.86,-.42,.1,.103),.006);d=smaxK(d,plane(ax,y,z,.62,.78,.0,.128),.006);d=smaxK(d,plane(ax,y,z,.0,-.8,.6,.131),.005);d=smaxK(d,-.162-y+.05*smooth(.0,-.06,z),.006);
  const sl=y-.014-ax*.24,slit=Math.max(Math.abs(sl)-.0075+ax*.04,ax-.078,.03-z);s.d=smaxK(d,-slit,.002);s.r=slit<.004&&d<-.004?1:0;
  let br=1;for(const u of[.022,.038,.054])br=Math.min(br,Math.max(Math.abs(ax-u)-.0032,Math.abs(y+.066+u*.35)-.021,.02-z));s.d=smaxK(s.d,-Math.max(br,-d-.012),.0015);
  s.d+=.0022*gau(y-.052-ax*.3,0,.0022)*(z>-.02?1:0)+.0022*gau(z+.022+y*.15,0,.0022);                      // plate seams
  part(s,smaxK(d-.006,Math.max(slab(y-.04-ax*.3,0,.0085),.0-z),.003),2);                                       // brow band
  part(s,rbox(x,y-.128+Math.max(0,-z)*.55,z+.015,.0055,.052-.18*Math.max(0,z),.12,.004),2);part(s,ell(ax-.093,y-.0,z+.012,.012,.021,.021),2);REG=s.r;return s.d},
 // beast mask: long wedge muzzle, slanted burning eyes, cheek blades, tall ears
 fox(x,y,z){const ax=Math.abs(x),s=st0;let d=shell(x,y,z,.02);d=smaxK(d,plane(ax,y,z,.62,.0,.78,.112),.006);d=smaxK(d,plane(ax,y,z,.86,-.48,.0,.1),.008);d=smaxK(d,plane(ax,y,z,.6,.8,0,.127),.008);
  let mz=Math.max(Math.abs(y+.045+(z-.1)*.22)-.034+(z-.1)*.16,ax-.043+(z-.1)*.24,.02-z,z-.203);d=sminK(d,smaxK(mz,plane(ax,y,z,.55,.75,.35,.02),.008),.018);d=smaxK(d,-.15-y,.006);
  const ey=y-.014-(ax-.04)*.52,e=Math.max(Math.abs(ey)-.0085+Math.abs(ax-.04)*.16,Math.abs(ax-.041)-.03,.03-z);s.d=d-.0025*gau(e,.0012,.0016);s.r=e<0?1:0;
  s.d=smaxK(s.d,-Math.max(slab(y,-.062-(z-.1)*.24,.0022),.085-z),.0015);s.d+=.0022*gau(y-.052+ax*.3,0,.0022);
  part(s,ell(x,y+.052,z-.199,.0125,.0095,.0095),2);
  {const q=(ax-.062)*.95+(y-.1)*-.3,u=(y-.1)*.95+(ax-.062)*.3,w=.041*(1-u/.19);let e2=smaxK(Math.max(Math.abs(q)-w,Math.abs(z+.02+u*.1)-.018*(1-u/.21)-.002,-u-.02),u-.186,.004);const inn=Math.max(Math.abs(q)-w+.012,-.0-z,u-.15,.01-u);part(s,smaxK(e2,-Math.max(inn,.006-(z+.02+u*.1)),.002),inn<.002&&z>-.02?1:0)}
  part(s,rbox(ax-.09-(.03-y)*.05,y+.06,z-.03,.004,.03,.045,.003),2);REG=s.r;return s.d},
 // bronze war helm with an open T face, cheek guards, brow relief and a horsehair crest
 corinth(x,y,z){const ax=Math.abs(x),s=st0;let d=shell(x,y,z,.017);d=smaxK(d,-.155-y+.35*Math.max(0,-z-.02),.004);d=sminK(d,smaxK(shell(x,y,z,.03),slab(y+.125,0,.02)+Math.max(0,z)*2,.006),.02);
  const eye=ell(ax-.034,(y-.01-(ax-.034)*.3),z-.12,.027,.0155,.08),slot=Math.max(ax-.011-.14*Math.max(0,-.05-y),y+.026,.04-z);const cut=sminK(eye,slot,.01);s.d=smaxK(d,-cut,.004);s.r=0;
  if(z>.03)part(s,smaxK(d-.0035,Math.abs(cut-.007)-.0045,.003),2);part(s,smaxK(d-.004,Math.max(Math.abs(y-.054-.025*Math.cos(ax*30))-.0055,.01-z),.003),2);
  part(s,smaxK(d-.003,Math.max(Math.abs(x)-.0065,y-.035,-.02-y+.0),.002),2);
  const R=Math.hypot(y-.03,z+.02),an=Math.atan2(z+.02,y-.03);part(s,Math.max(Math.abs(x)-.0135-.0025*Math.sin(an*70+x*200),.098-R,R-.172-.007*Math.sin(an*46),-an-2.35,an-1.15),1);part(s,Math.max(Math.abs(x)-.009,.09-R,R-.106,-an-2.3,an-1.1),2);REG=s.r;return s.d},
 // closed racing helmet: chin bar, wide visor, vents, rear spoiler
 race(x,y,z){const ax=Math.abs(x),s=st0;let d=sminK(ell(x,y-.036,z+.012,.115,.118,.137),ell(x,y+.052,z-.036,.092,.074,.1),.04);d=smaxK(d,-.142-y-.0*z,.012);d=smaxK(d,plane(ax,y,z,.75,-.62,.0,.118),.02);
  const v=Math.max(Math.abs(y-.02+ax*.06)-.0335+ax*.08,.0-z);s.d=d-.0022*gau(v,.0012,.0016);s.r=v<0?1:0;s.d=smaxK(s.d,-Math.max(slab(y,-.077+ax*.12,.0065),ax-.034,.1-z),.002);s.d=smaxK(s.d,-Math.max(Math.abs(ax-.032)-.013,Math.abs(y-.115-z*.2)-.0045,.02-z),.002);
  part(s,ell(ax-.112,y-.014,z-.008,.01,.021,.021),2);part(s,rbox(x,y-.105+(z+.12)*.5,z+.125,.055,.0055,.034,.004),2);part(s,smaxK(Math.abs(d-.0005)-.003,Math.abs(y+.132)-.007,.002),2);REG=s.r;return s.d},
 // vacuum helmet: hard shell cut to the skull, gold wrap visor, lamps, jaw module
 space(x,y,z){const ax=Math.abs(x),s=st0;let d=shell(x,y,z,.045);d=smaxK(d,plane(ax,y,z,.93,-.3,-.1,.128),.01);d=smaxK(d,-.15-y,.008);
  const v=Math.max(Math.abs(y-.008+ax*.12)-.054+ax*.14,.01-z,ax-.114);s.d=smaxK(d,plane(ax,y,z,.42,-.1,.9,.143)+.006*smooth(.004,-.004,v),.014);s.r=v<0?1:0;s.d-=.0022*gau(v,.0015,.0016);
  part(s,rbox(ax-.122,y-.055,z-.03,.0145,.019,.034,.005),2);part(s,ell(ax-.122,y-.055,z-.066,.0105,.013,.006),3);part(s,smaxK(d-.004,Math.max(Math.abs(y+.1)-.026,.03-z,ax-.07),.006),2);s.d+=.002*gau(x,0,.0018)*(z<.02||y>.08?1:0)+.002*gau(z+.03,0,.0018);REG=s.r;return s.d},
 // deep sea helm: riveted brass plates, eight-sided port with a cage, side ports, top valve
 deep(x,y,z){const ax=Math.abs(x),s=st0;let d=shell(x,y,z,.05);d=smaxK(d,plane(ax,y,z,.0,.0,1,.128),.012);d=smaxK(d,plane(ax,y,z,.75,0,.66,.14),.012);d=smaxK(d,ax-.128,.012);d=smaxK(d,plane(ax,y,z,.62,.78,0,.15),.012);d=smaxK(d,-.158-y,.008);
  const oc=(a,b)=>Math.max(Math.abs(a),Math.abs(b),(Math.abs(a)+Math.abs(b))*.7071),o=oc(x,y-.006);s.d=smaxK(d,-Math.max(o-.062,.09-z),.003);s.r=0;part(s,Math.max(o-.064,Math.abs(z-.117)-.006),1);
  part(s,smaxK(Math.max(Math.abs(o-.0715)-.0105),Math.abs(z-.133)-.011,.004),2);for(const u of[-.024,.024])part(s,Math.max(Math.hypot(x-u,z-.147)-.0042,Math.abs(y-.006)-.071),2);part(s,Math.max(Math.hypot(y-.006,z-.147)-.0042,ax-.071),2);
  const o2=oc(z+.01,y-.01);part(s,smaxK(Math.abs(o2-.04)-.0085,Math.abs(ax-.129)-.011,.003),2);if(o2<.036)part(s,Math.abs(ax-.126)-.004,1);
  const a=Math.atan2(x,y-.006);{const w=Math.PI/6,q=((a/w)%1+1)%1-.5,rr=Math.hypot(x,y-.006);part(s,Math.hypot(q*w*rr,rr-.074,z-.145)-.0052,3)}
  part(s,Math.max(Math.hypot(x,z+.01)-.024,Math.abs(y-.165)-.014),2);s.d+=.002*gau(y-.088,0,.002)+.002*gau(ax-.075,0,.002)*(z<.09&&y>-.1?1:0);part(s,smaxK(Math.abs(d-.004)-.006,Math.abs(y+.142)-.011,.003),2);REG=s.r;return s.d},
 // ribbed samurai bowl, flared lamellar neck guard and an iron half mask with a moustache
 kabuto(x,y,z){const ax=Math.abs(x),a=Math.atan2(x,z+.012),s=st0;let d=ell(x,y-.05,z+.012,.107,.104,.128)-.0022*Math.pow(Math.abs(Math.sin(a*8)),6);d=smaxK(d,.05-y+.0*z,.004);s.d=d;s.r=0;part(s,Math.max(Math.hypot(x,z+.012)-.0145,Math.abs(y-.153)-.006),2);
  part(s,smaxK(Math.max(Math.abs(y-.052+(z-.1)*.35+x*x*2.5)-.0032,Math.hypot(ax*.95,z-.05)-.118,.06-z),.0-z,.003),1);
  {const R=Math.hypot(x,z+.012),yy=y-.05;if(yy<.006&&yy>-.112&&Math.abs(a)>.85){const row=Math.min(3,Math.floor(-yy/.028)),fr=(-yy/.028)-row,r0=.114+.017*row+.011*fr;part(s,Math.max(R-r0,yy-.004,-.11-yy,(.9-Math.abs(a))*.2),row%2?1:0);s.d-=.0025*smooth(.9,1,fr)*(R<r0+.003?1:0)}}
  {const h=headF(false)(x,y,z);let m=smaxK(h-.0085,Math.max(y+.014-.03*smooth(.02,.07,ax),-.128-y,.02-z),.004);m=smaxK(m,-ell(x,y+.068,z-.1,.02,.007,.05),.002);part(s,m,3);part(s,Math.max(h-.0125,Math.abs(y+.054+ax*.35)-.0045,.06-z,ax-.046),4)}REG=s.r;return s.d},
 // banded iron helm: four plates, rivets, spectacle guard, chain curtain
 spangen(x,y,z){const ax=Math.abs(x),s=st0,a=Math.atan2(x,z+.012);let d=ell(x,y-.045,z+.012,.102,.122-.0*ax,.124);d=smaxK(d,.034-y,.004);s.d=d+.0;s.r=0;part(s,smaxK(d-.0035,Math.min(ax-.0125,Math.abs(z+.012)-.0125),.002),1);part(s,smaxK(d-.0045,Math.abs(y-.045)-.0135,.003),1);
  {const w=Math.PI/9,q=((a/w)%1+1)%1-.5,R=Math.hypot(x,z+.012);part(s,Math.hypot(q*w*R,y-.045,d-.005)-.0042,2)}
  {const h=shell(x,y,z,.0125),r=Math.hypot((ax-.036)*.95,(y-.008)*1.25);part(s,smaxK(Math.abs(h)-.0032,Math.max(Math.abs(r-.029)-.0058,.02-z),.002),1);part(s,smaxK(rbox(x,y+.012,z-.108,.0095,.04,.007,.004),-1,.002),1)}
  {const R=shell(x,y,z,.02),b=.003*Math.sin(x*420+Math.floor(y*230)*3.1)*Math.sin(y*722);part(s,Math.max(Math.abs(R-b)-.0032,y-.04,-.15-y,(1.15-Math.abs(a))*.1),3)}REG=s.r;return s.d},
 // half helmet with a rolled rim, and a pair of moulded goggles on it
 half(x,y,z){const ax=Math.abs(x),s=st0;let d=ell(x,y-.042,z+.012,.1035,.113,.124);d=smaxK(d,.022-y+.3*Math.max(0,z-.05)-.35*Math.max(0,-.03-z)*0,.004);s.d=d;s.r=0;const lo=.026+.3*Math.max(0,z-.05);part(s,Math.max(Math.abs(d)-.0042,Math.abs(y-lo)-.0045),1);part(s,smaxK(d-.0022,ax-.016+.04*z,.002),2);
  part(s,smaxK(Math.abs(headF(false)(x,y,z)-.004)-.0022,Math.max(Math.abs(z-.012-(y+.1)*.12)-.0075,y-.04,-.13-y),.002),1);REG=s.r;return s.d},
 // miner's hard hat: three ribs, brim, lamp bracket, chin strap
 hard(x,y,z){const ax=Math.abs(x),s=st0;let d=ell(x,y-.042,z+.012,.1075,.113,.13);d=sminK(d,ell(ax-.028,y-.05,z+.012,.012,.112,.127),.01);d=sminK(d,ell(x,y-.05,z+.012,.012,.114,.13),.008);d=smaxK(d,.036-y,.004);s.d=d;s.r=0;part(s,Math.max(Math.abs(y-.037+Math.max(0,z)*.12)-.0035,Math.hypot(x*1.05,z+(z>0?-.012:.012))-.127),0);
  part(s,rbox(x,y-.092,z-.118,.024,.022,.016,.005),1);part(s,Math.max(Math.hypot(x,y-.092)-.018,Math.abs(z-.137)-.004),3);part(s,smaxK(Math.abs(headF(false)(x,y,z)-.004)-.0022,Math.max(Math.abs(z-.012-(y+.1)*.12)-.0075,y-.04,-.13-y),.002),1);REG=s.r;return s.d},
 // close fitting gas mask and hood: moulded rubber, framed lenses, twin filters
 gas(x,y,z){const ax=Math.abs(x),s=st0,h=headF(false)(x,y,z);let hd=shell(x,y,z,.0165)-.0035*(noi(x*30,y*18,z*30)-.5);hd=smaxK(hd,-.185-y,.01);s.d=hd;s.r=4;let m=sminK(h-.009,ell(x,y+.055,z-.085,.043,.042,.042),.02);m=smaxK(m,Math.max(ax-.074,y-.05,-.13-y,.02-z),.008);part(s,m,0);
  const ex=ax-.036,ey=y-.012,r=Math.hypot(ex,ey*1.08),fz=z-.104+ax*.38;part(s,smaxK(Math.abs(r-.0275)-.0052,Math.abs(fz-.004)-.013,.003),2);part(s,Math.max(r-.0265,Math.abs(fz-.003)-.0035),1);
  {const p=[ax-.05,y+.076,z-.098],c=Math.cos(.7),q=Math.sin(.7),u=p[2]*c+p[0]*q,v=p[0]*c-p[2]*q,R=Math.hypot(v,p[1]);part(s,smaxK(R-.0265-.0012*Math.sin(Math.atan2(p[1],v)*22),Math.abs(u-.02)-.017,.003),2);part(s,Math.max(R-.019,Math.abs(u-.038)-.002),3)}
  part(s,smaxK(Math.hypot(x,y+.06)-.019,Math.abs(z-.124)-.012,.004),2);part(s,Math.max(hd-.004,Math.abs(y-.05-ax*.1)-.0065),3);REG=s.r;return s.d},
 // carved skull mask worn over the face
 skull(x,y,z){const ax=Math.abs(x),s=st0;let d=headF(false)(x,y,z)-.0095;d=smaxK(d,Math.max(-.135-y,-.02-z),.004);d=smaxK(d,-.004+ell(x,y+.02,z-.1,.02,.03,.04)*0+.0,.001);d=smaxK(d,.1135-z+.0*y,.006);d=smaxK(d,-ell(ax-.033,y-.011,z-.1,.024,.022,.045),.005);d=smaxK(d,-ell(ax-.0055,y+.032,z-.106,.0075,.0145,.03),.003);d=smaxK(d,-ell(ax-.052,y+.052,z-.07,.016,.034,.03),.014);
  if(Math.abs(y+.0665)<.022&&z>.055&&ax<.036){d+=.0032*Math.pow(Math.abs(Math.cos(ax*330)),10)+.004*gau(y,-.0665,.0016)}d+=.0025*gau(x*.8+.012*Math.sin(y*90)-.022,0,.0011)*(y>.045?1:0);s.d=d;s.r=ell(ax-.033,y-.011,z-.1,.026,.024,.047)<.002||ell(ax-.0055,y+.032,z-.106,.0095,.0165,.032)<.002?2:0;part(s,ell(ax-.033,y-.011,z-.084,.021,.019,.015),2);part(s,ell(ax-.033,y-.011,z-.096,.0062,.0062,.006),1);part(s,ell(ax-.0055,y+.032,z-.093,.008,.014,.012),2);REG=s.r;return s.d}};
function helm(K,name,paint,M,box=[-.2,-.2,-.2,.2,.31,.24]){const k=name+(HELM_HI?1:0),c=HELMC[k]||(HELMC[k]=clay(SHAPES[name],box,HELM_HI?.0043:.0125,HELM_HI?.0012:.003,.014));clayInto(K.m,c,r=>paint[r]||paint[0],M)}
// ---------- shoulder armour: three overlapping plates with rolled edges and rivets
SHAPES.pauldron=(x,y,z)=>{const s=st0;s.d=1;s.r=0;for(let i=0;i<3;i++){const yy=y+i*.047,sc=1-.0*i;let d=ell(x+.012,yy,z,.1*sc,.088,.108*sc)-.001*0;d=Math.max(d,-d-.0055*1.6);d=smaxK(d,Math.max(-.012-yy-(i?0:0),yy-(i?.055:.2),-.05-x),.003);part(s,d,0);const rim=Math.max(Math.abs(ell(x+.012,yy,z,.1,.088,.108)-.001)-.0052,Math.abs(yy+.008)-.0052,-.05-x);part(s,rim,1);if(i<2){const a=Math.atan2(z,x+.012),w=.55,q=((a/w)%1+1)%1-.5;part(s,Math.hypot(q*w*.1,yy-.012,ell(x+.012,yy,z,.1,.088,.108))-.0052,1)}}s.d=smaxK(s.d,-.05-x,.003);REG=s.r;return s.d};
function plates(K,s,x,y,z,size,col,mt){const k='pauld'+(HELM_HI?1:0),c=HELMC[k]||(HELMC[k]=clay(SHAPES.pauldron,[-.08,-.13,-.135,.115,.11,.135],HELM_HI?.0055:.013,.0015,.016)),e=dim(col,.55);clayInto(K.m,c,r=>[r?e.map(v=>v+.1):col,mt===27||mt===17?17:mt],M4.trs(x,y+.015,z,s<0?Math.PI:0,0,s<0?.18:-.18,size,size,size))}
padP=function(K,col,mt,sx,sy,sz,y=.5,out=.225){for(const s of[-1,1])plates(K,s,s*(out-.01),y,0,clamp(Math.max(sx,sz)/.1,.75,1.15),col,mt)};
// ---------- which outfit wears what: [shape, colours per region, extra parts]
{const DK=[.05,.05,.06],GOLDM=[.72,.5,.16],HORN=[.42,.36,.27];
 const horn=(K,s,P,r,c,mt=26)=>sweep(K.m,P.map(p=>[p[0]*s,p[1],p[2]]),r,c,mt,14,5);
 const HELM={
  ember:K=>{helm(K,'knight',[[[.085,.085,.1],17],[[1,.36,.05],13],[[.3,.17,.1],17]]);for(const s of[-1,1])horn(K,s,[[.075,.105,-.01],[.13,.135,-.045],[.17,.2,-.06],[.175,.275,-.03],[.15,.335,.02]],[.026,.023,.018,.011,.002],[.13,.11,.1])},
  jackal:K=>helm(K,'fox',[[[.075,.065,.11],27],[[1,.1,.7],13],[[.1,.75,.8],17]]),
  gladiator:K=>helm(K,'corinth',[[[.55,.36,.14],17],[[.62,.07,.05],15],[[.78,.56,.24],17]]),
  racer:K=>helm(K,'race',[[[.85,.1,.12],27],[[.03,.05,.09],8],[[.08,.08,.09],16]]),
  marshal:K=>helm(K,'space',[[[.78,.8,.84],27],[[.85,.6,.2],17],[[.26,.28,.32],17],[[.85,.95,1],13]]),
  tide:K=>helm(K,'deep',[[[.62,.4,.15],17],[[.05,.22,.26],8],[[.75,.52,.22],17],[[.9,.68,.3],17]]),
  shogun:K=>{helm(K,'kabuto',[[[.1,.085,.09],27],[[.5,.06,.05],27],[[.72,.5,.18],17],[[.16,.07,.06],27],[[.75,.72,.68],15]]);for(const s of[-1,1])horn(K,s,[[.008,.085,.118],[.045,.13,.13],[.085,.2,.12],[.1,.29,.1]],[.007,.0085,.0075,.0015],GOLDM,17);K.el(0,.09,.121,.016,.016,.006,GOLDM,17,2)},
  viking:K=>{helm(K,'spangen',[[[.4,.41,.44],17],[[.5,.37,.18],17],[[.7,.6,.4],17],[[.32,.33,.36],17]]);for(const s of[-1,1])horn(K,s,[[.085,.075,-.012],[.15,.085,-.015],[.2,.13,-.01],[.212,.2,.012],[.19,.265,.04]],[.029,.026,.02,.012,.002],HORN)},
  biker:K=>{helm(K,'half',[[[.045,.045,.05],27],[[.16,.13,.1],22],[[.55,.07,.06],27]]);K.rb(0,.068,.1105,.15,.042,.022,.012,[.05,.045,.045],16,-.18);for(const s of[-1,1])K.m.add(pIco(2),M4.trs(s*.036,.07,.122,s*.22,-.18,0,.029,.018,.006),[.2,.16,.1],8);maskP(K,[.5,.07,.07])},
  rigger:K=>{helm(K,'hard',[[[.9,.48,.08],27],[[.1,.1,.11],16],0,[[1,.93,.75],13]]);const c=HELMC['resp'+(HELM_HI?1:0)]||(HELMC['resp'+(HELM_HI?1:0)]=clay((x,y,z)=>{const ax=Math.abs(x);let d=sminK(ell(x,y+.052,z-.09,.036,.04,.036),ell(x,y+.02,z-.1,.017,.03,.02),.02);REG=0;const p=[ax-.045,y+.07,z-.1],R=Math.hypot(p[1],p[0]*.76-p[2]*.64),u=p[0]*.64+p[2]*.76,f=smaxK(R-.026,Math.abs(u-.012)-.014,.003);if(f<d){d=f;REG=1}const v=Math.max(Math.hypot(x,y+.06)-.014,Math.abs(z-.128)-.006);if(v<d){d=v;REG=1}return d},[-.1,-.12,.03,.1,.03,.16],HELM_HI?.0042:.0105,.0012,.012));clayInto(K.m,c,r=>[r?[.5,.12,.16]:[.13,.13,.14],16])},
  hazmat:K=>{helm(K,'gas',[[[.09,.09,.095],16],[[.18,.42,.38],8],[[.2,.21,.22],17],[[.4,.42,.4],16],[[.62,.52,.07],16]]);tubeP(K,[[.075,-.1,.1],[.135,-.17,.03],[.1,-.25,-.1]],.013,[.07,.07,.07],16)},
  reaper:K=>{hoodP(K,[.07,.05,.1],11);helm(K,'skull',[[[.62,.57,.48],32],[[.6,.15,1],13],[[.04,.03,.035],32]])}};
 const BARE=['gladiator','shogun','viking','biker','rigger'];
 for(const d of SKINS){const h=HELM[d.id];if(h){d.head=h;if(BARE.includes(d.id))d.hairS='buzz';else{d.hairS='bald';d.base.masked=true}}
  // the rounded shoulder balls of the first design become plates
  const t=d.torso;d.torso=(K,o)=>{const Q=Object.create(K),m=K.m,add=m.add;Q.el=(x,y,z,a,b,c,col,mt,q)=>Math.abs(x)>.15&&y>.38&&a>.05&&mt!==13?plates(K,Math.sign(x),x-.01*Math.sign(x),y,z,clamp(Math.max(a,c)/.1,.75,1.15),col,mt):K.el(x,y,z,a,b,c,col,mt,q);
   const hook=function(pr,M,col,mt,op){if(pr===pIco(2)&&Math.abs(M[12])>.15&&M[13]>.38&&Math.hypot(M[0],M[1],M[2])>.06&&mt!==13){m.add=add;plates(K,Math.sign(M[12]),M[12]-.01*Math.sign(M[12]),M[13],M[14],clamp(Math.hypot(M[0],M[1],M[2])/.1,.75,1.15),col,mt);m.add=hook;return}return add.call(this,pr,M,col,mt,op)};m.add=hook;
   try{return t(Q,o)}finally{m.add=add}}}}
// prepared ahead of time with the other people parts, low detail first
function helmWarm(Q){for(const hi of[false,true]){for(const n in SHAPES)if(n!=='pauldron')Q.push([hi?1:0,()=>{HELM_HI=hi;helm({m:new Mesh(1024)},n,[[WHITE,0]])}]);Q.push([hi?1:0,()=>{HELM_HI=hi;plates({m:new Mesh(1024)},1,0,0,0,1,WHITE,17)}])}}
