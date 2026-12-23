'use strict';
/* Characters (one mesh baked per outfit), loot, crates, airship, glider, build pieces. All original designs. */
const OUTFITS=[
 {id:'coast',name:'Coastguard',shirt:[.93,.4,.12],shirtM:11,pants:[.14,.17,.24],pantsM:11,sleeves:true,gloves:null,vest:null,pack:[.92,.92,.9],boots:[.15,.12,.1],hat:'beanie',hatC:[.93,.4,.12],acc:[.95,.95,.95],collar:true},
 {id:'ranger',name:'Ridge Ranger',shirt:[.42,.47,.3],shirtM:24,pants:[.36,.38,.26],pantsM:24,sleeves:true,gloves:[.18,.16,.13],vest:[.25,.27,.19],pack:[.36,.33,.24],boots:[.28,.2,.13],hat:'cap',hatC:[.32,.36,.24],acc:[.95,.62,.2]},
 {id:'urban',name:'Urban Shadow',shirt:[.24,.25,.27],shirtM:11,pants:[.12,.12,.13],pantsM:11,sleeves:true,gloves:[.08,.08,.09],vest:[.11,.11,.12],pack:[.12,.12,.13],boots:[.08,.08,.08],hat:'helmet',hatC:[.16,.17,.18],acc:[.2,.85,.8],hood:true,goggles:true},
 {id:'timber',name:'Timberline',shirt:[.7,.12,.1],shirtM:23,pants:[.2,.27,.45],pantsM:11,sleeves:true,gloves:[.42,.28,.16],vest:null,pack:[.4,.3,.2],boots:[.35,.22,.12],hat:'beanie',hatC:[.25,.25,.27],acc:[.85,.75,.4],beard:true,collar:true},
 {id:'medic',name:'Field Medic',shirt:[.92,.92,.9],shirtM:11,pants:[.26,.32,.38],pantsM:11,sleeves:false,gloves:[.3,.55,.85],vest:[.8,.16,.14],pack:[.9,.9,.88],boots:[.2,.2,.22],hat:'none',acc:[.95,.95,.95],cross:true},
 {id:'dune',name:'Dune Strider',shirt:[.78,.68,.5],shirtM:24,pants:[.7,.6,.44],pantsM:11,sleeves:true,gloves:[.5,.4,.28],vest:[.55,.46,.32],pack:[.62,.52,.36],boots:[.45,.35,.24],hat:'bandana',hatC:[.62,.2,.14],acc:[.2,.5,.65],shades:true},
 {id:'night',name:'Nightglass',shirt:[.07,.08,.09],shirtM:11,pants:[.07,.07,.08],pantsM:11,sleeves:true,gloves:[.05,.05,.06],vest:[.05,.055,.06],pack:[.06,.06,.07],boots:[.05,.05,.05],hat:'helmet',hatC:[.06,.06,.07],acc:[.1,.95,.85],glow:true,goggles:true},
 {id:'racer',name:'Turbo Racer',shirt:[.12,.32,.85],shirtM:11,pants:[.12,.32,.85],pantsM:11,sleeves:true,gloves:[.95,.95,.95],vest:null,pack:[.95,.95,.95],boots:[.95,.95,.95],hat:'none',acc:[.98,.82,.1],stripes:true}];
const SKIN=[[.96,.8,.68],[.88,.68,.52],[.72,.52,.38],[.55,.38,.26],[.4,.27,.19],[.98,.86,.76]];
const HAIRC=[[.08,.06,.05],[.25,.15,.08],[.55,.38,.2],[.85,.7,.42],[.6,.18,.1],[.4,.4,.42]];
const EYEC=[[.28,.16,.08],[.2,.38,.6],[.25,.42,.22],[.1,.07,.05]];
const dim=(c,k)=>c.map(v=>v*k);
function bk(m){return{m,lo(R,c,mt,M=ID4,k=14,caps=[1,1]){m.add(pLoft(R,k,caps),M,c,mt)},
 rb(cx,cy,cz,sx,sy,sz,r,c,mt,rx=0,ry=0,rz=0,M=ID4){m.add(pRBox(sx,sy,sz,r),M4.mul(M,M4.trs(cx,cy,cz,ry,rx,rz,1,1,1)),c,mt)},
 el(cx,cy,cz,sx,sy,sz,c,mt,sub=2,M=ID4){m.add(pIco(sub),M4.mul(M,M4.trs(cx,cy,cz,0,0,0,sx,sy,sz)),c,mt)}}}
// ---------- torso, in the upper-body frame (origin at the hip joint, z forward)
function bakeTorso(o,extra){const m=new Mesh(12000),K=bk(m),sh=o.shirt,sm=o.shirtM,pa=o.pants,dk=[.08,.07,.06],am=o.glow?13:0;
 K.lo([[-.17,.11,.085],[-.13,.155,.11],[-.06,.172,.12],[.02,.168,.118],[.06,.158,.112]],pa,o.pantsM);
 K.lo([[.02,.156,.108],[.1,.152,.104],[.2,.163,.112,0,.006],[.3,.186,.126,0,.014],[.4,.2,.127,0,.014],[.47,.207,.118,0,.004],[.53,.18,.1],[.575,.11,.078],[.6,.065,.055]],sh,sm,ID4,16);
 for(const s of[-1,1])K.el(s*.195,.485,0,.078,.07,.075,sh,sm);
 K.lo([[.54,.057,.057,0,.005],[.62,.054,.052,0,.01],[.69,.05,.05,0,.015]],o.skin,12,ID4,12);
 K.lo([[-.005,.174,.123],[.05,.17,.12]],[.1,.08,.06],22,ID4,18,[0,0]);K.rb(0,.022,.124,.05,.036,.014,.004,[.7,.68,.62],9);
 K.rb(-.178,-.07,.015,.045,.15,.08,.012,[.1,.09,.08],22);K.rb(-.178,.0,.015,.05,.03,.085,.008,[.1,.09,.08],22);
 for(const s of[-1,1])K.rb(s*.1,-.005,-.122,.07,.08,.04,.01,o.vest||dim(pa,.8),11);
 if(o.collar)K.lo([[.53,.122,.092,0,-.005],[.6,.116,.086,0,-.01],[.635,.106,.08,0,-.012]],dim(sh,.85),sm,ID4,16,[0,0]);
 if(o.hood)K.el(0,.585,-.1,.14,.07,.085,dim(sh,.9),sm);
 if(o.stripes){K.rb(0,.36,.143,.2,.05,.012,.006,o.acc,am);K.rb(0,.25,.128,.18,.03,.012,.006,o.acc,am)}
 if(o.vest){const v=o.vest;K.lo([[.1,.172,.122],[.2,.18,.128,0,.008],[.31,.2,.139,0,.016],[.41,.21,.137,0,.015],[.47,.198,.124]],v,11,ID4,16,[0,0]);
  for(let i=-1;i<=1;i++){K.rb(i*.075,.22,.15,.065,.1,.04,.01,dim(v,.85),11);K.rb(i*.075,.27,.17,.06,.02,.01,.004,dim(v,.7),11)}
  for(const s of[-1,1])K.rb(s*.11,.505,0,.06,.025,.25,.008,v,11);K.rb(.11,.37,.15,.05,.07,.03,.008,dk,16);K.lo([[.4,.004,.004,.125,.15],[.54,.003,.003,.125,.15]],dk,16,ID4,6);
  K.rb(-.1,.38,.152,.07,.03,.012,.004,o.acc,am)}
 const pk=o.pack;if(!o.noPack){K.rb(0,.33,-.205,.28,.36,.15,.045,pk,11);K.rb(0,.52,-.205,.275,.06,.16,.03,dim(pk,.85),11);
 for(const s of[-1,1]){K.rb(s*.158,.26,-.2,.05,.17,.11,.018,dim(pk,.9),11);K.rb(s*.1,.36,.122,.042,.26,.016,.006,dk,16);K.rb(s*.1,.5,-.04,.042,.016,.24,.006,dk,16)}
 K.rb(0,.22,-.29,.2,.14,.04,.015,dim(pk,.92),11);K.rb(0,.3,-.3125,.16,.022,.006,.002,o.acc,am);
 if(o.cross){K.rb(0,.38,-.282,.12,.035,.008,.002,[.85,.1,.1],0);K.rb(0,.38,-.282,.035,.12,.008,.002,[.85,.1,.1],0)}
 m.add(pCyl(14),M4.trs(-.16,.6,-.2,0,0,-Math.PI/2,.12,.32,.12),[.35,.28,.2],11);
 m.add(pLoft([[.0,.03,.03],[.15,.03,.03],[.17,.015,.015]],10),M4.trs(.2,.22,-.17,0,0,0,1,1,1),[.25,.35,.4],16);
 }
 if(extra)extra(K);
 return m.upload()}
// ---------- head (origin at the head centre)
function bakeHead(o,extra){const m=new Mesh(12000),K=bk(m),sk=o.skin,hc=o.hairC,am=o.glow?13:0;
 K.lo([[-.138,.03,.028,0,.055],[-.125,.056,.058,0,.045],[-.095,.08,.085,0,.022],[-.055,.092,.1,0,.008],[-.015,.1,.11,0,0],[.03,.104,.114,0,-.004],[.07,.1,.112,0,-.01],[.1,.088,.1,0,-.012],[.125,.064,.076,0,-.012],[.14,.032,.04,0,-.01],[.146,.004,.004,0,-.01]],sk,12,ID4,18,[1,0]);
 K.rb(0,-.012,.11,.026,.05,.03,.012,sk,12,-.28);K.el(0,-.036,.121,.016,.013,.014,sk,12,1);
 for(const s of[-1,1]){const x=s*.037;K.el(x,.017,.098,.0165,.012,.011,[.95,.94,.92],0,1);K.el(x,.017,.1085,.0085,.0085,.002,o.eye,0,1);K.el(x,.017,.1105,.0045,.0045,.0012,[.02,.02,.02],0,1);
  K.rb(x,.029,.104,.034,.009,.02,.004,sk,12);K.rb(x,.046,.103,.038,.009,.012,.004,hc,15,0,0,-s*.12);K.el(s*.104,-.008,-.006,.017,.032,.026,sk,12,1)}
 K.rb(0,-.066,o.beard?.113:.104,.042,.012,.014,.006,[sk[0]*.78,sk[1]*.5,sk[2]*.48],12);
 const top=ex=>K.lo([[-.06,.094+ex,.08+ex,0,-.045],[-.02,.104+ex,.1+ex,0,-.03],[.03,.109+ex,.114+ex,0,-.016],[.075,.106+ex,.108+ex,0,-.01],[.105,.095+ex,.108+ex,0,-.012],[.13,.072+ex,.085+ex,0,-.012],[.15,.04+ex,.05+ex,0,-.01],[.158+ex,.004,.004,0,-.01]],hc,15,ID4,18,[1,0]);
 const hs=o.hairS;if(hs==='short')top(0);else if(hs==='buzz')top(-.004);else if(hs==='long'){top(.002);K.lo([[-.24,.07,.035,0,-.08],[-.16,.09,.05,0,-.085],[-.08,.1,.065,0,-.07],[-.02,.104,.07,0,-.06]],hc,15)}
 else if(hs==='pony'){top(0);K.lo([[-.2,.012,.012,0,-.14],[-.12,.024,.022,0,-.15],[-.05,.026,.024,0,-.135],[0,.02,.02,0,-.12]],hc,15,ID4,10);K.lo([[-.01,.022,.022,0,-.122],[.01,.022,.022,0,-.12]],o.acc,am,ID4,10,[0,0])}
 if(o.beard)K.lo([[-.152,.035,.03,0,.062],[-.13,.062,.064,0,.05],[-.1,.087,.09,0,.026],[-.06,.098,.104,0,.012],[-.035,.101,.108,0,.004]],hc,15,ID4,18,[1,0]);
 const tilt=M4.trs(0,0,0,0,-.28,0,1,1,1),hat=o.hat,hcol=o.hatC||hc;
 if(hat==='cap'){const T=M4.trs(0,0,0,0,-.15,0,1,1,1);K.lo([[.04,.113,.123,0,-.008],[.08,.111,.123,0,-.01],[.12,.095,.107,0,-.012],[.15,.06,.07,0,-.012],[.166,.004,.004,0,-.012]],hcol,11,T,18,[1,0]);K.rb(0,.058,.15,.19,.012,.12,.006,hcol,11,-.12);K.el(0,.166,-.012,.011,.006,.011,hcol,11,1);K.rb(0,.098,.114,.04,.025,.008,.003,o.acc,am,-.15)}
 else if(hat==='beanie'){K.lo([[.0,.114,.124,0,-.012],[.06,.116,.126,0,-.012],[.11,.102,.112,0,-.014],[.15,.068,.077,0,-.014],[.172,.004,.004,0,-.014]],hcol,11,tilt,18,[1,0]);K.lo([[-.004,.118,.128,0,-.012],[.035,.119,.129,0,-.012]],dim(hcol,.85),11,tilt,18,[0,0]);K.el(0,.185,-.06,.028,.028,.028,dim(hcol,1.1),11,1)}
 else if(hat==='helmet'){K.lo([[-.005,.126,.136,0,-.008],[.05,.13,.14,0,-.01],[.1,.118,.128,0,-.012],[.14,.087,.096,0,-.012],[.165,.046,.052,0,-.012],[.178,.004,.004,0,-.012]],hcol,16,tilt,20,[1,0]);K.lo([[-.012,.13,.14,0,-.008],[.002,.13,.14,0,-.008]],dim(hcol,.7),16,tilt,20,[0,0]);
  for(const s of[-1,1])K.rb(s*.128,.06,-.01,.012,.03,.1,.004,dim(hcol,.7),16,0,0,0,tilt);K.rb(0,.1,.135,.04,.03,.02,.005,dim(hcol,.7),16,0,0,0,tilt)}
 else if(hat==='bandana'){K.lo([[.062,.108,.12,0,-.008],[.1,.097,.112,0,-.011]],hcol,11,ID4,18,[0,0]);K.el(0,.06,-.13,.03,.022,.025,hcol,11,1);if(!hs||hs==='bald')top(0)}
 if(o.goggles){K.rb(0,.115,.124,.11,.04,.03,.012,[.06,.06,.07],16,-.2);for(const s of[-1,1])K.el(s*.03,.116,.139,.025,.018,.008,o.glow?[.15,.9,.85]:[.2,.5,.55],o.glow?13:8,1)}
 if(o.shades){K.rb(0,.024,.115,.1,.01,.008,.003,[.05,.05,.05],16);for(const s of[-1,1])K.rb(s*.035,.016,.118,.036,.026,.006,.004,[.06,.07,.08],8)}
 if(extra)extra(K);
 return m.upload()}
function makeLook(oid,player){const base=OUTFITS.find(o=>o.id===oid)||OUTFITS[0];
 if(base.def){const o={...skinBase(base.def),id:base.id,def:base.def,shared:true};o.mesh=skinLo(base.def);return o}
 const j=c=>c&&(player?c:c.map(v=>clamp(v*rnd(.82,1.15),0,1)));
 const o={...base,shirt:j(base.shirt),pants:j(base.pants),vest:j(base.vest),pack:j(base.pack),hatC:j(base.hatC)};
 o.skin=player?SKIN[1]:pick(SKIN);o.hairC=player?HAIRC[1]:pick(HAIRC);o.eye=player?EYEC[1]:pick(EYEC);o.hairS=player?'short':pick(['short','short','buzz','long','pony','bald']);
 if(!player&&Math.random()<.2)o.beard=true;if(!player&&o.hat!=='helmet'&&Math.random()<.35)o.hat=pick(['none','cap','beanie']);
 o.glider=o.acc;o.mesh={torso:bakeTorso(o),head:bakeHead(o)};return o}
function freeLook(o){if(o&&o.mesh&&!o.shared){gl.deleteBuffer(o.mesh.torso.b);gl.deleteBuffer(o.mesh.head.b);o.mesh=null}}
// ---------- shared meshes
function initActors(){buildGuns();if(typeof buildVehicles==='function')buildVehicles();
 const loft=(R,mt,k=12)=>meshOf(m=>m.add(pLoft(R,k),ID4,WHITE,mt));MB.limb={uarm:{},farm:{},thigh:{},shin:{},sleeve:{}};
 for(const mt of[11,12,22,23,24]){MB.limb.uarm[mt]=loft([[-.29,.045,.045],[-.24,.05,.05],[-.15,.06,.058],[-.08,.066,.064],[0,.064,.062],[.03,.04,.04]],mt);
  MB.limb.farm[mt]=loft([[-.27,.036,.034],[-.24,.04,.038],[-.15,.05,.046],[-.06,.056,.052],[0,.052,.05],[.02,.035,.035]],mt);
  MB.limb.thigh[mt]=loft([[-.44,.058,.058],[-.4,.064,.064],[-.3,.078,.076],[-.18,.09,.088],[-.06,.1,.098],[0,.098,.096],[.03,.06,.06]],mt);
  MB.limb.shin[mt]=loft([[-.44,.042,.042],[-.38,.045,.045],[-.25,.056,.058],[-.13,.068,.072],[-.05,.066,.068],[0,.062,.062],[.02,.04,.04]],mt);
  MB.limb.sleeve[mt]=loft([[-.17,.07,.07],[-.15,.073,.072],[-.05,.072,.07],[0,.07,.068],[.035,.05,.05]],mt)}
 MB.hand=meshOf(m=>{const K=bk(m);K.rb(0,-.045,0,.082,.088,.034,.014,WHITE,12);K.rb(0,-.1,.006,.078,.045,.03,.012,WHITE,12,.5);K.rb(.044,-.045,.02,.024,.055,.024,.01,WHITE,12,0,0,-.5)});
 MB.glove=meshOf(m=>{const K=bk(m);K.rb(0,-.045,0,.086,.09,.038,.015,WHITE,22);K.rb(0,-.1,.006,.08,.046,.032,.012,WHITE,22,.5);K.rb(.046,-.045,.02,.026,.056,.026,.01,WHITE,22,0,0,-.5);K.lo([[-.005,.045,.03],[.025,.045,.03]],dim(WHITE,.8),22,ID4,12,[0,0])});
 MB.boot=meshOf(m=>{const K=bk(m);K.rb(0,0,-.005,.105,.13,.12,.04,WHITE,22);K.rb(0,-.055,.055,.1,.07,.23,.034,WHITE,22);K.rb(0,-.088,.055,.11,.024,.25,.01,[.25,.25,.25],28);for(let i=0;i<3;i++)K.rb(0,-.017+i*.004,.08-i*.03,.05,.006,.012,.002,[1.3,1.3,1.3],11)});
 MB.cube=meshOf(m=>m.add(pCube(),ID4,WHITE,0));
 // loot
 MB.med=meshOf(m=>{m.rb(-.22,0,-.15,.22,.22,.15,.03,[.94,.94,.92],0);m.box(-.03,.221,-.1,.03,.224,.1,[.2,.75,.35],13,0);m.box(-.1,.221,-.03,.1,.224,.03,[.2,.75,.35],13,0);m.rb(-.07,.22,-.025,.07,.27,.025,.012,[.3,.3,.32],9);m.box(-.225,.08,-.155,.225,.11,.155,[.2,.75,.35],0,0)});
 MB.cell=meshOf(m=>{m.add(pLoft([[0,.1,.1],[.02,.11,.11],[.32,.11,.11],[.34,.1,.1]],16),ID4,[.6,.85,1],8);m.add(pCyl(14),M4.trs(0,.04,0,0,0,0,.14,.26,.14),[.3,.6,1],13);m.add(pLoft([[.33,.1,.1],[.37,.1,.1],[.39,.06,.06],[.4,.06,.06]],14),ID4,[.2,.2,.22],9);m.add(pLoft([[-.02,.105,.105],[.03,.105,.105]],14),ID4,[.2,.2,.22],9)});
 MB.wood=meshOf(m=>{for(const[x,y]of[[-.13,.1],[.13,.1],[0,.3]]){m.add(pCyl(10),M4.trs(x,y,-.3,0,Math.PI/2,0,.24,.6,.24),[.5,.37,.24],5);m.add(pCyl(10),M4.trs(x,y,.3,0,Math.PI/2,0,.2,.006,.2),[.78,.62,.42],18)}});
 MB.crate=meshOf(m=>{m.rb(-.55,0,-.38,.55,.62,.38,.03,[.62,.46,.28],2);for(const x of[-.57,.51])m.rb(x,0,-.4,x+.06,.66,.4,.015,[.2,.62,.6],27);m.rb(-.57,.6,-.4,.57,.7,.4,.02,[.2,.62,.6],27);m.box(-.4,.3,.38,.4,.36,.395,[.4,1,.95],13,0);m.rb(-.12,.5,.38,.12,.6,.42,.01,[.75,.76,.78],9)});
 MB.crateOpen=meshOf(m=>{m.rb(-.55,0,-.38,.55,.62,.38,.03,[.5,.37,.22],2);for(const x of[-.57,.51])m.rb(x,0,-.4,x+.06,.66,.4,.015,[.2,.45,.44],27);m.add(pRBox(1.14,.08,.8,.02),M4.trs(0,.95,-.55,0,-1.2,0,1,1,1),[.2,.45,.44],27)});
 // airship: smooth envelope, fins, gondola, engines
 MB.ship=meshOf(m=>{const R=[];for(let i=0;i<=16;i++){const t=i/16,z=-32+t*64,r=10*Math.sqrt(Math.max(.0004,1-Math.pow(2*t-1,2)))*(1-.15*t);R.push([z,r,r])}m.add(pLoft(R,28),M4.trs(0,0,0,0,Math.PI/2,0,1,1,1),[.95,.94,.9],27);
  for(const z of[-6,6])m.add(pLoft([[z-.8,10.05,10.05],[z+.8,10.05,10.05]],28,[0,0]),M4.trs(0,0,0,0,Math.PI/2,0,1,1,1),[1,.48,.24],27);
  for(let i=0;i<4;i++){const a=i*Math.PI/2;m.add(pRBox(.5,7.5,8,.2),M4.mul(M4.trs(0,0,-26,0,0,a,1,1,1),M4.trs(0,5.5,0,0,0,0,1,1,1)),[1,.48,.24],27)}
  m.rb(-3,-11.5,-7,3,-8.5,7,.6,[.92,.92,.9],27);m.rb(-3.05,-10.6,-6,3.05,-9.4,6,.3,[.15,.2,.26],8);m.rb(-3.2,-11.8,-7.2,3.2,-11.4,7.2,.15,[.3,.3,.32],9);
  for(const s of[-1,1]){m.add(pLoft([[-3,.6,.6],[-2.6,1.6,1.6],[1.6,1.6,1.6],[2.4,1,1]],16),M4.trs(s*11,-4,-2,0,Math.PI/2,0,1,1,1),[.3,.3,.32],9);m.rb(Math.min(s*3,s*10.5),-6,-2.3,Math.max(s*3,s*10.5),-5.4,-1.7,.2,[.3,.3,.32],9)}},60000);
 MB.prop=meshOf(m=>{m.rb(-3,-.25,-.1,3,.25,.1,.1,[.15,.15,.16],9);m.rb(-.25,-3,-.1,.25,3,.1,.1,[.15,.15,.16],9)});
 MB.glider=meshOf(m=>{const n=12,span=3.8,ch=1.7,R=span/2.2;for(let i=0;i<n;i++){const a0=(i/n-.5)*2.2,a1=((i+1)/n-.5)*2.2;const p=(a,z)=>[Math.sin(a)*R,Math.cos(a)*R*.55,z];const c=i%2?[1,1,1]:[.85,.85,.85];
   m.quad(p(a0,-ch/2),p(a1,-ch/2),p(a1,ch/2),p(a0,ch/2),c,11);m.quad(p(a0,-ch/2),p(a0,ch/2),p(a1,ch/2),p(a1,-ch/2),c,11)}
  for(let i=0;i<=n;i+=3){const a=(i/n-.5)*2.2;m.add(pCyl(6),segM([Math.sin(a)*R,Math.cos(a)*R*.55+.02,-ch/2],[Math.sin(a)*R,Math.cos(a)*R*.55+.02,ch/2],.02),[.2,.2,.22],9)}
  for(const s of[-1,1])for(const z of[-.6,.6])m.add(pCyl(4),segM([s*.3,-1.45,0],[s*1.4,.75,z],.008),[.1,.1,.1],0);m.add(pCyl(8),segM([-.4,-1.45,0],[.4,-1.45,0],.02),[.2,.2,.22],9)});
 const BW=[.5,.37,.23],BF=[.36,.26,.17];
 MB.wall=meshOf(m=>{m.box(-1.95,.1,-.08,1.95,2.9,.08,BW,2,0);m.box(-2,0,-.12,-1.8,3,.12,BF,5,0);m.box(1.8,0,-.12,2,3,.12,BF,5,0);m.box(-2,0,-.12,2,.18,.12,BF,5,0);m.box(-2,2.82,-.12,2,3,.12,BF,5,0);m.add(pCube(),M4.trs(0,1.5,0,0,0,Math.atan2(2.8,3.7),.14,4.6,.2),BF,5)});
 MB.floor=meshOf(m=>{m.box(-1.95,-.16,-1.95,1.95,0,1.95,BW,2,0);for(const s of[-1,1]){m.box(-2,-.2,s*1.95-.06,2,.02,s*1.95+.06,BF,5,0);m.box(s*1.95-.06,-.2,-2,s*1.95+.06,.02,2,BF,5,0)}});
 MB.ramp=meshOf(m=>{const a=Math.atan2(3,4);m.add(pCube(),M4.trs(0,1.5-.08,0,0,-a,0,3.9,.16,5),BW,2);for(const s of[-1,1])m.add(pCube(),M4.trs(s*1.95,1.5-.1,0,0,-a,0,.14,.22,5),BF,5);
  for(let i=1;i<6;i++){const t=i/6;m.box(-1.9,-.02+3*t,-2+4*t-.04,1.9,.04+3*t,-2+4*t+.04,BF,5,0)}});
 // roof: two boarded slopes from the 1.5 m ridge down to the cell edges, shingle strips, a ridge beam and stepped gable ends
 MB.roof=meshOf(m=>{const a=Math.atan2(1.5,2),L=Math.hypot(2,1.5)+.18;for(const s of[-1,1]){const cz=s*(1-.09*Math.cos(a)),cy=.75+.09*Math.sin(a)-.02;
   m.add(pCube(),M4.trs(0,cy,cz,0,s*a,0,4.2,.14,L),BW,2);
   for(let i=1;i<6;i++){const t=i/6;m.add(pCube(),M4.trs(0,1.5*(1-t)+.1,s*2*t,0,s*a,0,4.24,.05,.1),BF,5)}}
  m.box(-2.15,1.42,-.1,2.15,1.62,.1,BF,5,0);
  for(const x of[-1,1])for(let i=0;i<6;i++){const w=2*(1-(i+1)/6)+.05;m.box(x*1.96-.05,i*.25,-w,x*1.96+.05,(i+1)*.25,w,BF,5,0)}});
 // cover: a chest-high wall to crouch behind
 MB.cover=meshOf(m=>{m.box(-1.95,.1,-.08,1.95,1.18,.08,BW,2,0);m.box(-2,0,-.12,-1.8,1.3,.12,BF,5,0);m.box(1.8,0,-.12,2,1.3,.12,BF,5,0);m.box(-2,0,-.12,2,.16,.12,BF,5,0);m.box(-2.02,1.14,-.14,2.02,1.3,.14,BF,5,0);
  m.add(pCube(),M4.trs(0,.65,0,0,0,Math.atan2(.95,3.6),3.75,.14,.2),BF,5)})}
// ed: its edited shape (game/editpieces.js); far: the simple version, for pieces a good way off
const PIECEM=['','wall','floor','ramp','roof','cover'];
function pieceMesh(k,ed,far){const n=PIECEM[k]||'cover',v=ed?n+Math.min(ed,k===2?2:9):n;return far&&MB.far&&MB.far[v]||MB[v]||MB[n]}
// ---------- skeleton helpers
function limbM(p0,p1){const Y=V3.norm(V3.sub(p0,p1));let X=V3.cross(Y,[0,0,1]);if(V3.len(X)<.05)X=V3.cross(Y,[1,0,0]);X=V3.norm(X);return M4.basis(p0,X,Y,V3.cross(X,Y))}
function ik(S,T,a,b,pole){const d=V3.sub(T,S),L=clamp(V3.len(d),.05,a+b-.002),dn=V3.norm(d),x=(a*a-b*b+L*L)/(2*L),h=Math.sqrt(Math.max(0,a*a-x*x));let pp=V3.sub(pole,V3.mul(dn,V3.dot(pole,dn)));pp=V3.norm(pp);
 return[V3.add(V3.add(S,V3.mul(dn,x)),V3.mul(pp,h)),V3.add(S,V3.mul(dn,L))]}
// draw one character. lod 0 = full detail, 1 = distant / shadow
function drawUnit(P,u,t,lod){const o=u.look,set=(lod===0?MB.hi:MB.lo)||MB,A=u.anim,st=u.state,speed=Math.hypot(u.vx||0,u.vz||0),dead=u.dead,L=set.limb,sat=!!u.veh&&!dead,uyaw=sat?u.veh.yaw:u.yaw;let rx=0;
 if(st==='fall')rx=1.25+(u.dive?.25:0);if(dead)rx=-1.5*Math.min(1,(t-u.deathT)*2.5);
 const R=sat?M4.mul(u.veh.M,(sp=>M4.trs(sp[0],sp[1]-.62,sp[2],0,0,0,1,1,1))(u.seat?u.veh.T.pseats[u.seat-1]:u.veh.T.seat)):st==='fall'?M4.mul(M4.trs(u.x,u.y+1,u.z,uyaw,rx,0,1,1,1),M4.trs(0,-1,0,0,0,0,1,1,1)):M4.trs(u.x,u.y,u.z,uyaw,rx,0,1,1,1);
 const ground=st==='ground'&&!u.air,cr=u.crouch&&ground?1:0,hipY=sat?.62:.98-cr*.3,amp=ground&&!sat?clamp(speed/6,0,1.25)*.55:0;let sL,sR,kL,kR;
 if(sat){sL=sR=1.42;kL=kR=1.5}else if(cr){sL=sR=.85;kL=kR=1.65;sL+=Math.sin(A.ph)*amp*.4;sR-=Math.sin(A.ph)*amp*.4}
 else if(ground){sL=Math.sin(A.ph)*amp;sR=-sL;kL=(1-Math.cos(A.ph))*.5*amp*1.3+.06;kR=(1+Math.cos(A.ph))*.5*amp*1.3+.06;if(sL<0)kL+=-sL*.3;if(sR<0)kR+=-sR*.3}
 else if(st==='fall'){sL=-.25;sR=-.35;kL=.6;kR=.7}else if(st==='glide'){sL=.2;sR=.05;kL=.4;kR=.3}else{sL=.45;sR=-.1;kL=1;kR=.4}
 const pm=o.pantsM;
 const leg=(side,s,k)=>{const sp=st==='fall'?.35:.04,hip=M4.pt(R,[side*.1,hipY,0]),td=M4.vec(R,V3.norm([side*sp,-Math.cos(s),Math.sin(s)])),knee=V3.add(hip,V3.mul(td,.44)),sd=M4.vec(R,V3.norm([side*sp*.5,-Math.cos(s-k),Math.sin(s-k)])),ank=V3.add(knee,V3.mul(sd,.44));
  drawMesh(P,L.thigh[pm],limbM(hip,knee),o.pants);drawMesh(P,L.shin[pm],limbM(knee,ank),o.pants);drawMesh(P,set.boot,M4.trs(ank[0],ank[1],ank[2],uyaw,rx+(s-k)*.5,0,1,1,1),o.boots)};
 leg(1,sL,kL);leg(-1,sR,kR);
 const aim=dead||sat?0:clamp(u.pitch,-1.1,1.1);let lean=ground&&speed>6.5&&!sat?.18:0;if(sat)lean=u.veh.T.lean;if(st==='glide')lean=-.05;if(cr)lean+=.25;
 const U=M4.mul(R,M4.trs(0,hipY,0,0,lean-aim*.45+Math.sin(A.ph*2)*amp*.03,0,1,1,1));
 const mesh=lod===0&&o.def?skinHi(o.def)||o.mesh:o.mesh;
 drawMesh(P,mesh.torso,U);if(mesh.coat){const fw=sat?1.2:Math.max(sL,sR,0),stride=Math.abs(sL-sR);drawMesh(P,mesh.coat,M4.mul(U,M4.mul(M4.trs(0,.08,0,0,-fw*.62-lean*.6,0,1,1,1+stride*.45),M4.trs(0,-.08,0,0,0,0,1,1,1))))}
 drawMesh(P,mesh.head,M4.mul(U,M4.trs(0,.7,.02,0,-aim*.35,0,1,1,1)));
 const w=u.slots&&u.slots[u.cur],wn=w?w.n:'pickaxe',g=GUN[wn],sR_=M4.pt(U,[-.21,.5,0]),sL_=M4.pt(U,[.21,.5,0]),down=M4.vec(R,[0,-1,0]),side=M4.vec(R,[1,0,0]);let hR,hL,Wm=null;
 if(sat){if(u.seat){hR=M4.pt(U,[-.2,.22,.28]);hL=M4.pt(U,[.2,.22,.28])}else{hR=M4.pt(u.veh.stM,[-u.veh.T.hands,0,0]);hL=M4.pt(u.veh.stM,[u.veh.T.hands,0,0])}
  if(g){let dy=u.yaw-uyaw;while(dy>Math.PI)dy-=Math.PI*2;while(dy<-Math.PI)dy+=Math.PI*2;const kick=A.kick||0;Wm=M4.mul(U,M4.trs(-.16,.42,.3-kick*.06,clamp(dy,-1.9,1.9),-clamp(u.pitch,-.9,.9)*.8-kick*.2,0,1,1,1));hR=M4.pt(Wm,[0,-.05,-.01]);if(!g.hand)hL=M4.pt(Wm,g.hold)}}
 else if(dead){hR=M4.pt(U,[-.3,.05,0]);hL=M4.pt(U,[.3,.05,0])}
 else if(st==='fall'){hR=M4.pt(U,[-.62,.62,.1]);hL=M4.pt(U,[.62,.62,.1])}
 else if(st==='glide'){hR=M4.pt(U,[-.3,1.02,.05]);hL=M4.pt(U,[.3,1.02,.05])}
 else if(!g){const sw=A.swing>0?Math.sin((1-A.swing)*Math.PI):0;Wm=M4.mul(U,M4.trs(-.22,.3+sw*.15,.28-sw*.1,0,-.3-sw*2.4+Math.sin(A.ph)*amp*.3,0,1,1,1));hR=M4.pt(Wm,[0,-.02,0]);hL=M4.pt(U,[.3,.08+Math.sin(A.ph)*amp*.1,.08-Math.sin(A.ph)*amp*.25])}
 else{const ads=u.ads?1:0,kick=A.kick||0;Wm=M4.mul(U,M4.trs(-.09+ads*.06,.4+ads*.07,(g.hand?.36:.24)-kick*.08,0,-aim*.55-kick*.25,0,1,1,1));hR=M4.pt(Wm,[0,-.05,-.01]);hL=M4.pt(Wm,g.hold)}
 if(st==='ground'&&u.chan&&!sat){hL=M4.pt(U,[.12,.25,.3]);hR=M4.pt(U,[-.1,.28,.32]);Wm=null}
 const sm=o.shirtM;
 const arm=(S,T,pole)=>{const[E,H]=ik(S,T,.29,.27,pole),um=limbM(S,E),fm=limbM(E,H);
  if(o.sleeves){drawMesh(P,L.uarm[sm],um,o.shirt);drawMesh(P,L.farm[sm],fm,o.shirt)}else{drawMesh(P,L.uarm[12],um,o.skin);drawMesh(P,L.sleeve[sm],um,o.shirt);drawMesh(P,L.farm[12],fm,o.skin)}
  if(lod<2){fm[12]=H[0];fm[13]=H[1];fm[14]=H[2];drawMesh(P,o.gloves?set.glove:set.hand,fm,o.gloves||o.skin)}};
 arm(sR_,hR,V3.add(down,V3.mul(side,-.7)));arm(sL_,hL,V3.add(down,V3.mul(side,.7)));
 if(Wm&&!dead){drawMesh(P,(lod>1?MB.wl:MB.w)[wn],Wm);const ac=(lod>1?MB.accl:MB.acc)[wn];if(ac)drawMesh(P,ac,Wm,g?RAR[w.r||0].c:[.18,.75,.7])}
 if(st==='glide'&&!dead)drawMesh(P,MB.glider,M4.mul(R,M4.trs(0,3.4,0,0,0,0,1,1,1)),o.glider)}
function pieceM(b,scale=1){const cx=(b.x0+b.x1)/2,cz=(b.z0+b.z1)/2;
 if(b.kind===1||b.kind===5){const along=(b.x1-b.x0)>(b.z1-b.z0);return M4.trs(cx,b.y0,cz,along?0:Math.PI/2,0,0,1,scale,1)}
 if(b.kind===4)return M4.trs(cx,b.y0,cz,b.ax?Math.PI/2:0,0,0,1,scale,1);
 if(b.kind===2)return M4.trs(cx,b.y1,cz,b.ed>2?[0,Math.PI/2,Math.PI,-Math.PI/2][b.ed-2]:0,0,0,scale,1,scale);
 return M4.trs(cx,b.y0,cz,[0,Math.PI/2,Math.PI,-Math.PI/2][b.dir],0,0,1,scale,1)}
