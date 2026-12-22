'use strict';
/* Sound design: gunshots, explosions, impacts, footsteps, reloads and the music, all synthesised in code (no recorded or downloaded audio).
   Each gunshot is built from layers a real shot has: the supersonic crack, the muzzle blast, a low punch, the action cycling,
   and the echo off the surroundings. Sounds are rendered once into buffers when audio starts (a few variants each), then played
   with small random changes so no two shots are identical. Far shots arrive late (sound travels about 343 m/s), lose their
   high end and carry more echo. A limiter on the master keeps loud fights from clipping.
   Loaded after main.js (which defines AU and MUSIC) and before modes.js (which wraps AU.shot for captions). */
const SFX={rate:0,buf:{},
 // per gun sound slot (weapons.js snd): crack, blast body (centre Hz, decay s), boom (lowpass Hz, decay s), punch (start/end Hz, decay s),
 // action (mechanism click delay s, level), echo send, overall level. Values tuned by ear.
 GUNS:[
  {crack:.85,body:[1800,.035,1],boom:[520,.06,.5],punch:[160,55,.045,.6],act:[.012,.25],rev:.35,vol:.85},  // 0 pistol
  {crack:.9,body:[1400,.05,1],boom:[420,.09,.7],punch:[130,45,.06,.8],act:[.01,.15],rev:.45,vol:.9},      // 1 rifle
  {crack:.7,body:[2200,.028,.9],boom:[600,.045,.4],punch:[190,70,.03,.45],act:[.008,.2],rev:.3,vol:.75},  // 2 smg / machine pistol
  {crack:.8,body:[900,.11,1.1],boom:[350,.18,1],punch:[95,35,.12,1],act:[0,0],rev:.55,vol:1},            // 3 shotgun
  {crack:1,body:[1100,.12,1.2],boom:[300,.25,1.1],punch:[90,30,.16,1.1],act:[0,0],rev:.75,vol:1.05},     // 4 sniper
  {crack:.9,body:[1200,.07,1.1],boom:[380,.12,.8],punch:[110,40,.08,.9],act:[0,0],rev:.55,vol:.95},      // 5 revolver
  {crack:.85,body:[1150,.06,1.05],boom:[380,.1,.8],punch:[115,40,.07,.85],act:[.01,.22],rev:.5,vol:.92}, // 6 lmg
  {rocket:1,rev:.4,vol:1},                                                                               // 7 rocket
  {crack:1,body:[1250,.08,1.1],boom:[350,.15,.9],punch:[105,36,.1,.95],act:[.012,.12],rev:.6,vol:1},     // 8 marksman / battle / lever rifle
  {crack:.85,body:[800,.14,1.2],boom:[300,.22,1.2],punch:[85,30,.15,1.2],act:[0,0],rev:.65,vol:1.05},    // 9 double barrel
  {crack:.6,body:[2000,.018,.8],boom:[650,.03,.35],punch:[200,80,.02,.4],act:[0,0],rev:.25,vol:.6},      // 10 minigun
  {crack:.15,body:[500,.08,.6],boom:[260,.12,.7],punch:[150,50,.12,1],act:[.05,.3],rev:.3,vol:.9}],      // 11 grenade launcher
 // bolt or pump worked after the shot, heard on your own gun only
 AFTER:{4:[.55,.8],3:null,9:null},
 rng:1,
 r(){this.rng=(this.rng*16807)%2147483647;return this.rng/2147483647},
 n(){return this.r()*2-1},
 // RBJ biquad over an array, in place
 bq(x,type,f,q){const w=2*Math.PI*f/this.rate,cw=Math.cos(w),a=Math.sin(w)/(2*q);let b0,b1,b2,a0=1+a,a1=-2*cw,a2=1-a;
  if(type==='lp'){b0=(1-cw)/2;b1=1-cw;b2=b0}else if(type==='hp'){b0=(1+cw)/2;b1=-(1+cw);b2=b0}else{b0=a;b1=0;b2=-a}
  let x1=0,x2=0,y1=0,y2=0;for(let i=0;i<x.length;i++){const y=(b0*x[i]+b1*x1+b2*x2-a1*y1-a2*y2)/a0;x2=x1;x1=x[i];y2=y1;y1=y;x[i]=y}return x},
 noiseEnv(len,att,tau,delay=0){const x=new Float32Array(len),R=this.rate,d0=Math.floor(delay*R);for(let i=d0;i<len;i++){const t=(i-d0)/R;x[i]=this.n()*(t<att?t/att:Math.exp(-(t-att)/tau))}return x},
 add(dst,src,k){for(let i=0;i<dst.length;i++)dst[i]+=src[i]*k},
 ring(len,freqs,tau,delay,amp){const x=new Float32Array(len),R=this.rate,d0=Math.floor(delay*R);for(let i=d0;i<len;i++){const t=(i-d0)/R,e=Math.exp(-t/tau);if(e<1e-4)break;let v=0;for(const f of freqs)v+=Math.sin(2*Math.PI*f*t);x[i]=v*e*amp/freqs.length}return x},
 finish(x,gain=1){let pk=0;for(const v of x)pk=Math.max(pk,Math.abs(v));const k=pk>0?gain/pk:0;for(let i=0;i<x.length;i++)x[i]=Math.tanh(x[i]*k*1.4)/Math.tanh(1.4);const b=AU.c.createBuffer(1,x.length,this.rate);b.getChannelData(0).set(x);return b},
 gun(G,seed){this.rng=seed;const R=this.rate,v=()=>1+this.n()*.08;
  if(G.rocket){const len=Math.floor(R*1.1),x=new Float32Array(len);let ph=0;
   for(let i=0;i<len;i++){const t=i/R,e=Math.min(1,t/.03)*Math.exp(-t/.45);ph+=2*Math.PI*(70+40*Math.exp(-t*6))/R;x[i]=this.n()*e*.8+Math.sin(ph)*Math.exp(-t/.12)*.9}
   this.bq(x,'bp',900*v(),.5);const thump=this.ring(len,[60,95],.09,0,1.2);this.add(x,thump,1);return this.finish(x,.95)}
  const len=Math.floor(R*.7),x=new Float32Array(len);
  const cr=this.noiseEnv(len,.0002,.0025*v());this.bq(cr,'hp',2600*v(),.7);this.add(x,cr,G.crack*1.6);
  const bd=this.noiseEnv(len,.0005,G.body[1]*v());this.bq(bd,'bp',G.body[0]*v(),.8);this.bq(bd,'bp',G.body[0]*.7*v(),.6);this.add(x,bd,G.body[2]*1.4);
  const bm=this.noiseEnv(len,.001,G.boom[1]*v());this.bq(bm,'lp',G.boom[0]*v(),.7);this.bq(bm,'lp',G.boom[0]*v(),.7);this.add(x,bm,G.boom[2]*2.2);
  {const[f0,f1,tau,a]=G.punch;let ph=0;for(let i=0;i<len;i++){const t=i/R,e=Math.exp(-t/(tau*v()));if(e<1e-4)break;ph+=2*Math.PI*(f1+(f0-f1)*Math.exp(-t/(tau*.6)))/R;x[i]+=Math.tanh(Math.sin(ph)*2)*e*a*1.1}}
  if(G.act[1]>0)this.add(x,this.ring(len,[2300*v(),3700*v(),5200*v()],.012,G.act[0],G.act[1]),1);
  return this.finish(x,.98)},
 // explosion: crack, a deep boom, rolling rumble and debris
 boomBuf(seed){this.rng=seed;const R=this.rate,len=Math.floor(R*2.6),x=new Float32Array(len);
  const cr=this.noiseEnv(len,.0003,.006);this.bq(cr,'hp',1500,.7);this.add(x,cr,1.2);
  const bm=this.noiseEnv(len,.004,.35);this.bq(bm,'lp',180,.7);this.bq(bm,'lp',180,.7);this.add(x,bm,6);
  const ru=this.noiseEnv(len,.08,.9);this.bq(ru,'lp',110,.6);this.add(x,ru,5);
  let ph=0;for(let i=0;i<len;i++){const t=i/R,e=Math.exp(-t/.25);if(e<1e-4)break;ph+=2*Math.PI*(28+60*Math.exp(-t*8))/R;x[i]+=Math.sin(ph)*e*1.4}
  for(let k=0;k<40;k++){const d=.05+this.r()*1.4,s=Math.floor(d*R),n=Math.floor(R*.004),a=.25*Math.exp(-d*1.4)*this.r();for(let i=0;i<n&&s+i<len;i++)x[s+i]+=this.n()*a*(1-i/n)}
  return this.finish(x,1)},
 impactBuf(kind,seed){this.rng=seed;const R=this.rate,len=Math.floor(R*.35),x=new Float32Array(len),v=()=>1+this.n()*.1;
  if(kind==='wood'){this.add(x,this.ring(len,[170*v(),410*v(),930*v()],.055,0,1.4),1);const nz=this.noiseEnv(len,.0005,.025);this.bq(nz,'lp',1600,.7);this.add(x,nz,1.2)}
  else if(kind==='metal'){this.add(x,this.ring(len,[880*v(),1730*v(),3110*v(),4400*v()],.09,0,1.2),1);const nz=this.noiseEnv(len,.0003,.01);this.bq(nz,'hp',2500,.7);this.add(x,nz,.9)}
  else if(kind==='dirt'){const th=this.noiseEnv(len,.001,.035);this.bq(th,'lp',700*v(),.7);this.add(x,th,2);for(let k=0;k<10;k++){const s=Math.floor((.01+this.r()*.12)*R),n=Math.floor(R*.003),a=.3*this.r();for(let i=0;i<n&&s+i<len;i++)x[s+i]+=this.n()*a*(1-i/n)}}
  else{this.add(x,this.ring(len,[620*v(),1450*v()],.025,0,.8),1);const nz=this.noiseEnv(len,.0004,.03);this.bq(nz,'bp',1800*v(),.6);this.add(x,nz,1.6)}
  return this.finish(x,.9)},
 // footsteps: heel and toe a few ms apart, on soft ground (grass, dirt), hard floors, or water
 stepBuf(kind,seed){this.rng=seed;const R=this.rate,len=Math.floor(R*.22),x=new Float32Array(len),v=()=>1+this.n()*.12,toe=.018+this.r()*.02;
  if(kind==='water'){const nz=this.noiseEnv(len,.01,.07);for(let i=0;i<len;i++)nz[i]*=.6+.4*Math.sin(i/R*90+this.r());this.bq(nz,'bp',1300*v(),.7);this.add(x,nz,1)}
  else if(kind==='hard'){for(const[d,a]of[[0,1],[toe,.6]]){this.add(x,this.ring(len,[105*v(),240*v()],.018,d,1.3*a),1);const c=this.noiseEnv(len,.0003,.006,d);this.bq(c,'bp',2200*v(),.9);this.add(x,c,a*.9)}}
  else{for(const[d,a]of[[0,1],[toe,.7]]){const th=this.noiseEnv(len,.002,.03,d);this.bq(th,'lp',380*v(),.7);this.add(x,th,a*2.2)}
   for(let k=0;k<14;k++){const s=Math.floor((this.r()*.07)*R),n=Math.floor(R*.0025),a=.25*this.r();for(let i=0;i<n&&s+i<len;i++)x[s+i]+=this.n()*a}
   this.bq(x,'hp',60,.7)}
  return this.finish(x,.8)},
 clickBuf(freqs,tau,thud,seed){this.rng=seed;const R=this.rate,len=Math.floor(R*.15),x=this.ring(Math.floor(R*.15),freqs,tau,0,1);const nz=this.noiseEnv(len,.0002,.004);this.bq(nz,'hp',3000,.7);this.add(x,nz,.8);
  if(thud){const t=this.noiseEnv(len,.001,.02);this.bq(t,'lp',500,.7);this.add(x,t,1.5)}return this.finish(x,.8)},
 swishBuf(){this.rng=7;const R=this.rate,len=Math.floor(R*.26),x=new Float32Array(len);for(let i=0;i<len;i++){const t=i/len;x[i]=this.n()*Math.sin(Math.PI*t)**2}this.bq(x,'bp',800,.9);this.bq(x,'bp',1100,.9);return this.finish(x,.7)},
 // doors: the latch, then a short creak of the hinges (opening) or the thud of the leaf meeting the frame (shutting)
 doorBuf(open,seed){this.rng=seed;const R=this.rate,len=Math.floor(R*(open?.7:.45)),x=new Float32Array(len);
  this.add(x,this.ring(len,[1900,3100,4300],.01,open?0:.06,.7),1);const n=this.noiseEnv(len,.0002,.004,open?0:.06);this.bq(n,'hp',2500,.7);this.add(x,n,.5);
  if(open){let ph=0;for(let i=Math.floor(R*.08);i<len;i++){const t=i/R-.08,e=Math.sin(Math.PI*Math.min(1,t/.5))*.35;ph+=2*Math.PI*(70+25*Math.sin(t*7)+15*this.r())/R;const pulse=Math.pow(Math.max(0,Math.sin(ph)),18);x[i]+=pulse*e}
   const c=x.slice();this.bq(c,'bp',1300,1.5);for(let i=0;i<len;i++)x[i]=x[i]*.3+c[i]*2}
  else{const th=this.noiseEnv(len,.001,.05);this.bq(th,'lp',260,.7);this.add(x,th,3);this.add(x,this.ring(len,[95,180],.07,0,1.2),1)}
  return this.finish(x,.8)},
 // spent brass landing: two or three bright pings as the case bounces and rolls
 brassBuf(seed){this.rng=seed;const R=this.rate,len=Math.floor(R*.5),x=new Float32Array(len);let t=0,a=1;for(let b=0;b<3;b++){const f=3900+this.r()*900;this.add(x,this.ring(len,[f,f*1.48,f*2.1],.02+.015*this.r(),t,a),1);t+=.07+this.r()*.06-b*.015;a*=.45}return this.finish(x,.7)},
 // engine: one second of a four-cylinder engine at 900 rpm (30 firings a second, a little uneven like a real one), looped and sped up with the revs
 engineBuf(){this.rng=77;const R=this.rate,len=R,x=new Float32Array(len),n=30,lvl=[1,.86,.95,.8];for(let k=0;k<n;k++){const s=Math.floor(k/n*len+(this.r()-.5)*R*.0015),a=lvl[k%4]*(.9+.2*this.r());
   for(let i=0;i<Math.floor(R*.03)&&s+i<len;i++){const t=i/R,e=Math.exp(-t/.0075);x[s+i]+=a*e*(Math.sin(2*Math.PI*92*t)+.55*Math.sin(2*Math.PI*188*t+1)+.35*this.n())}}
  this.bq(x,'lp',900,.7);const b=AU.c.createBuffer(1,len,R);b.getChannelData(0).set(x);return b},
 // a short outdoor echo: a few early reflections and a soft decaying tail
 irBuf(){const R=this.rate,len=Math.floor(R*1.8),b=AU.c.createBuffer(2,len,R);this.rng=99;
  for(let ch=0;ch<2;ch++){const d=b.getChannelData(ch);let lp=0;for(let i=0;i<len;i++){const t=i/R,w=this.n()*Math.exp(-t/.38)*(t<.012?t/.012:1);lp+=(w-lp)*(.5-.35*Math.min(1,t/1.2));d[i]=lp}
   for(const[t,a]of[[.031+ch*.007,.5],[.067-ch*.005,.35],[.12+ch*.01,.25],[.21,.15]]){const s=Math.floor(t*R);for(let i=0;i<40;i++)d[s+i]+=this.n()*a*(1-i/40)}}
  return b},
 build(){const c=AU.c;this.rate=c.sampleRate;const B=this.buf;
  B.gun=this.GUNS.map((G,k)=>[1,2,3,4,5].map(s=>this.gun(G,1000+k*31+s*7)));B.boom=[this.boomBuf(5),this.boomBuf(9)];
  B.brass=[1,2,3].map(s=>this.brassBuf(s*29));B.imp={};for(const k of['wood','stone','metal','dirt'])B.imp[k]=[1,2,3].map(s=>this.impactBuf(k,s*13+k.length));
  B.step={};for(const k of['soft','hard','water'])B.step[k]=[1,2,3,4].map(s=>this.stepBuf(k,s*17+k.length*3));
  B.click={out:this.clickBuf([2600,4100],.012,false,3),in:this.clickBuf([1250,2300,3300],.02,true,4),rack:this.clickBuf([1800,3000,4700],.016,true,5),shell:this.clickBuf([900,2100],.018,true,6)};
  B.swish=this.swishBuf();B.engine=this.engineBuf();B.door={open:[this.doorBuf(true,21),this.doorBuf(true,22)],shut:[this.doorBuf(false,23),this.doorBuf(false,24)]};
  // routing: dry to the sfx bus, a send into the echo, and a limiter in front of the speakers
  this.rev=c.createConvolver();this.rev.buffer=this.irBuf();this.wet=c.createGain();this.wet.gain.value=.55;this.rev.connect(this.wet);this.wet.connect(AU.bus.sfx);
  try{const lim=c.createDynamicsCompressor();lim.threshold.value=-12;lim.knee.value=6;lim.ratio.value=10;lim.attack.value=.002;lim.release.value=.18;AU.m.disconnect();AU.m.connect(lim);lim.connect(c.destination)}catch(e){}
  this.mrev=c.createConvolver();this.mrev.buffer=this.rev.buffer;const mw=c.createGain();mw.gain.value=.5;this.mrev.connect(mw);mw.connect(AU.bus.music)},
 // play a buffer at a world position: distance level, air absorption, travel delay, stereo side and echo
 play(b,pos,{vol=1,rev=.3,rate=1,delay=0,mine=false,bus,lp=0}={}){const c=AU.c;if(!c||!b)return;let k=1,pan=0,d=0;if(pos){[k,pan,d]=AU.sp(pos);k=1/(1+d*.028)}const v=vol*k;if(v<.004)return;
  const t=c.currentTime+delay+(mine?0:Math.min(1.2,d/343)),s=c.createBufferSource();s.buffer=b;s.playbackRate.value=rate;let node=s;
  if(d>8||lp){const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=Math.min(lp||2e4,Math.max(900,16000/(1+d*.035)));node.connect(f);node=f}
  const g=c.createGain();g.gain.value=v;node.connect(g);
  if(bus){g.connect(bus)}else if(c.createStereoPanner&&pan){const p=c.createStereoPanner();p.pan.value=pan;g.connect(p);p.connect(AU.bus.sfx)}else g.connect(AU.bus.sfx);
  if(rev>0&&this.rev){const sg=c.createGain();sg.gain.value=Math.min(1.2,rev*(1+d*.012))*(mine?.8:1);g.connect(sg);sg.connect(this.rev)}
  s.start(t);return s},
 pickv(a){return a[Math.floor(Math.random()*a.length)]}};

// ---------- hook into the existing audio object
(function(){const init0=AU.init.bind(AU);
 AU.init=function(){const had=!!this.c;init0();if(!had&&this.c){try{SFX.build()}catch(e){console.warn('sound build failed',e)}}};
 AU.shot=function(k,p,mine){if(!this.c||!SFX.buf.gun)return;const G=SFX.GUNS[k]||SFX.GUNS[1];
  SFX.play(SFX.pickv(SFX.buf.gun[k]||SFX.buf.gun[1]),mine?null:p,{vol:G.vol*(mine?.95:1.15),rev:G.rev,rate:1+(Math.random()-.5)*.07,mine});
  // the shot comes back off hills and buildings a moment later, duller and quieter
  if(!G.rocket)SFX.play(SFX.pickv(SFX.buf.gun[k]||SFX.buf.gun[1]),mine?null:p,{vol:G.vol*(mine?.16:.22),rev:1,rate:.96,delay:.14+Math.random()*.3,mine,lp:1800});
  if(mine&&k!==7&&k!==11&&Math.random()<(k===3||k===9?.35:.6))SFX.play(SFX.pickv(SFX.buf.brass),null,{vol:k===3||k===9?.1:.16,delay:.38+Math.random()*.25,rate:k===3||k===9?.55:.9+Math.random()*.2,rev:.05,mine:true});
  const af=SFX.AFTER[k];if(mine&&af){SFX.play(SFX.buf.click.rack,null,{vol:.35,delay:af[0],rate:1.05,rev:.1});SFX.play(SFX.buf.click.in,null,{vol:.35,delay:af[1],rev:.1})}};
 AU.boom=function(p){if(!this.c||!SFX.buf.boom)return;SFX.play(SFX.pickv(SFX.buf.boom),p,{vol:2.2,rev:.8,rate:.95+Math.random()*.1})};
 AU.impact=function(p,kind){if(!this.c||!SFX.buf.imp)return;SFX.play(SFX.pickv(SFX.buf.imp[kind]||SFX.buf.imp.stone),p,{vol:.75,rev:.2,rate:.94+Math.random()*.12})};
 AU.door=function(p,open){if(!this.c||!SFX.buf.door)return;SFX.play(SFX.pickv(SFX.buf.door[open?'open':'shut']),p,{vol:.6,rev:.12,rate:.95+Math.random()*.1})};
 let hitT=0;const _impactS=impact;impact=function(p,what,d){_impactS(p,what,d);const c=AU.c;if(!c||!SFX.buf.imp||c.currentTime-hitT<.035||!S||!S.p)return;
  if(Math.hypot(p[0]-S.p.x,p[1]-S.p.y,p[2]-S.p.z)>45||what&&what.slots)return;hitT=c.currentTime;
  const kind=what==='terrain'?'dirt':what.piece||what.tree||what.door?'wood':what.veh?'metal':'stone';SFX.play(SFX.pickv(SFX.buf.imp[kind]),p,{vol:.4,rev:.15,rate:.9+Math.random()*.25})};
 // driving: revs climb through five gears and drop at each change; tyre and wind noise rise with speed (boats: deeper, with water instead)
 const GEARS=[0,6,12,19,27,38];
 AU.engine=function(on,sp,boost,boat){const c=this.c;if(!c||!SFX.buf.engine)return;let e=this.eng2;
  if(!e){if(!on)return;const s=c.createBufferSource();s.buffer=SFX.buf.engine;s.loop=true;const f=c.createBiquadFilter();f.type='lowpass';f.Q.value=.9;const g=c.createGain();g.gain.value=0;s.connect(f);f.connect(g);g.connect(this.bus.sfx);
   const n=c.createBufferSource();n.buffer=this.nb;n.loop=true;const nf=c.createBiquadFilter();nf.type='bandpass';nf.Q.value=.6;const ng=c.createGain();ng.gain.value=0;n.connect(nf);nf.connect(ng);ng.connect(this.bus.sfx);s.start();n.start();e=this.eng2={s,f,g,nf,ng,gear:0}}
  const t=c.currentTime;if(!on){e.g.gain.setTargetAtTime(0,t,.1);e.ng.gain.setTargetAtTime(0,t,.1);return}
  const v=Math.abs(sp);let gi=1;while(gi<GEARS.length-1&&v>GEARS[gi])gi++;const lo=GEARS[gi-1],hi=GEARS[gi],fr=Math.min(1,(v-lo)/(hi-lo)),rpm=(gi===1?900+2600*fr:1700+2900*fr)+(boost?500:0);
  e.s.playbackRate.setTargetAtTime(rpm/900*(boat?.8:1),t,gi!==e.gear?.03:.08);e.gear=gi;e.f.frequency.setTargetAtTime((boat?500:700)+rpm*.45,t,.1);e.g.gain.setTargetAtTime((boat?.32:.26)+fr*.06+(boost?.05:0),t,.08);
  e.nf.frequency.setTargetAtTime(boat?500:300+v*14,t,.2);e.ng.gain.setTargetAtTime(Math.min(.16,v*.006)*(boat?1.4:1),t,.2)};
 // tyres screeching while sliding: band-passed noise that rises with how hard the car slides (0-1)
 AU.skid=function(level){const c=this.c;if(!c||!this.nb)return;let s=this.sk;if(!s){if(level<=0)return;const n=c.createBufferSource();n.buffer=this.nb;n.loop=true;const f=c.createBiquadFilter();f.type='bandpass';f.frequency.value=1700;f.Q.value=5;const g=c.createGain();g.gain.value=0;n.connect(f);f.connect(g);g.connect(this.bus.sfx);n.start();s=this.sk={n,f,g}}
  const t=c.currentTime;s.g.gain.setTargetAtTime(Math.min(.2,level*.2),t,level>0?.04:.12);s.f.frequency.setTargetAtTime(1450+level*600,t,.1)};
 AU.swing=function(p){if(!this.c||!SFX.buf.swish)return;SFX.play(SFX.buf.swish,p,{vol:.35,rev:.05,rate:.9+Math.random()*.2})};
 AU.step=function(p,kind,vol=.5){if(!this.c||!SFX.buf.step)return;SFX.play(SFX.pickv(SFX.buf.step[kind]||SFX.buf.step.soft),p,{vol,rev:.05,rate:.92+Math.random()*.16,mine:!p})};
 // magazine out, magazine in, then the slide or charging handle, timed across the reload
 AU.reload=function(n,dur){if(!this.c||!SFX.buf.click)return;const C=SFX.buf.click,g=GUN[n]||{},sh=/Shotgun|Double/.test(g.cls||'');
  if(sh){const k=Math.max(2,Math.min(6,g.mag||4));for(let i=0;i<k;i++)SFX.play(C.shell,null,{vol:.3,delay:dur*(.12+.7*i/k),rate:.95+Math.random()*.1,rev:.05});SFX.play(C.rack,null,{vol:.35,delay:dur*.9,rev:.08});return}
  SFX.play(C.out,null,{vol:.3,delay:dur*.12,rev:.05});SFX.play(C.in,null,{vol:.38,delay:dur*.55,rev:.06});SFX.play(C.rack,null,{vol:.33,delay:dur*.85,rev:.08})};
 // hit confirmation: a dull body thud, a brighter tick on a headshot
 AU.hit=function(head){if(!this.c||!SFX.buf.imp)return;SFX.play(SFX.buf.imp.wood[0],null,{vol:.16,rate:1.6,rev:0,mine:true});if(head)SFX.play(SFX.buf.imp.metal[0],null,{vol:.12,rate:1.5,rev:0,mine:true})};
 AU.elim=function(){if(!this.c||!SFX.buf.imp)return;SFX.play(SFX.buf.imp.metal[1],null,{vol:.16,rate:.8,rev:.2,mine:true});SFX.play(SFX.buf.imp.metal[2],null,{vol:.13,rate:1.2,rev:.2,delay:.09,mine:true})};
})();

// ---------- music: slow chord progressions with a warm pad and a soft pluck when calm, a pulse and drums in a fight.
// Original composition, generated live. Follows the same moods as before (menu, drop, calm, fight, final).
(function(){const ROOT=110,PROG={menu:[[0,3,7,10],[-4,0,3,7],[3,7,10,14],[-2,2,5,9]],drop:[[3,7,10,14],[-2,2,5,9],[0,3,7,10],[-4,0,3,7]],
  calm:[[0,3,7,10],[-4,0,3,7],[-7,-3,0,5],[-2,2,5,9]],fight:[[0,3,7,12],[0,3,7,12],[-4,0,3,8],[-2,2,5,10]],final:[[0,3,7,12],[1,4,8,13],[0,3,7,12],[-1,3,6,11]]};
 const TEMPO={menu:72,drop:96,calm:70,fight:112,final:120},hz=s=>ROOT*Math.pow(2,s/12);
 const M=MUSIC;M.next=0;M.beat=0;M.mood='menu';
 const voice=(f,t,dur,vol,type,cut,att=.6,rel=1.5)=>{const c=AU.c,o=c.createOscillator(),o2=c.createOscillator(),lp=c.createBiquadFilter(),g=c.createGain();o.type=o2.type=type;o.frequency.value=f;o2.frequency.value=f*1.006;lp.type='lowpass';lp.frequency.value=cut;lp.Q.value=.5;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+att);g.gain.setValueAtTime(vol,t+Math.max(att,dur-rel*.3));g.gain.exponentialRampToValueAtTime(.0003,t+dur+rel);o.connect(lp);o2.connect(lp);lp.connect(g);g.connect(AU.bus.music);if(SFX.mrev)g.connect(SFX.mrev);o.start(t);o2.start(t);o.stop(t+dur+rel+.1);o2.stop(t+dur+rel+.1)};
 const pluck=(f,t,vol)=>{const c=AU.c,o=c.createOscillator(),g=c.createGain(),lp=c.createBiquadFilter();o.type='triangle';o.frequency.value=f;lp.type='lowpass';lp.frequency.setValueAtTime(3200,t);lp.frequency.exponentialRampToValueAtTime(500,t+.6);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.005);g.gain.exponentialRampToValueAtTime(.0003,t+1.4);o.connect(lp);lp.connect(g);g.connect(AU.bus.music);if(SFX.mrev)g.connect(SFX.mrev);o.start(t);o.stop(t+1.5)};
 const drum=(kind,t,vol)=>{const c=AU.c;if(kind==='kick'){const o=c.createOscillator(),g=c.createGain();o.frequency.setValueAtTime(120,t);o.frequency.exponentialRampToValueAtTime(42,t+.12);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0003,t+.3);o.connect(g);g.connect(AU.bus.music);o.start(t);o.stop(t+.35);return}
  const s=c.createBufferSource();s.buffer=AU.nb;const f=c.createBiquadFilter(),g=c.createGain();f.type=kind==='hat'?'highpass':'bandpass';f.frequency.value=kind==='hat'?7000:1800;f.Q.value=kind==='hat'?.7:.8;
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0003,t+(kind==='hat'?.05:.18));s.connect(f);f.connect(g);g.connect(AU.bus.music);if(kind==='snare'&&SFX.mrev)g.connect(SFX.mrev);s.start(t,Math.random());s.stop(t+.25)};
 M.tick=function(dt){if(!AU.c||SET.music<=0||paused)return;const c=AU.c;if(this.next<c.currentTime)this.next=c.currentTime+.1;
  while(this.next<c.currentTime+.25){const t=this.next,b=this.beat++;if(b%16===0){this.mood=this.pick()}const mood=this.mood,P=PROG[mood],bar=Math.floor(b/4)%P.length,ch=P[bar],spb=60/TEMPO[mood],busy=mood==='fight'||mood==='final';
   if(b%4===0){for(const s of ch)voice(hz(s-12),t,spb*4,busy?.016:.022,'sawtooth',busy?1100:750);voice(hz(ch[0]-24),t,spb*4,busy?.05:.035,'sine',400,.05,.6)}
   if(!busy){if(mood!=='menu'||b%2===0){const n=ch[[0,2,1,3,2,1,3,2][b%8]]+(b%8>4?12:0);if(Math.random()<(mood==='drop'?.9:.55))pluck(hz(n),t,.05)}}
   else{voice(hz(ch[0]-12),t,spb*.45,.045,'sawtooth',600,.01,.15);voice(hz(ch[0]-12),t+spb/2,spb*.45,.035,'sawtooth',600,.01,.15);
    if(b%2===0)drum('kick',t,.32);if(b%4===2)drum('snare',t,.16);drum('hat',t+spb/2,.05);if(mood==='final'&&b%2===1)drum('kick',t+spb*.75,.18)}
   this.next+=spb}};
})();
