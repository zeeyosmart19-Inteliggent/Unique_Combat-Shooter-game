'use strict';
/* UNIQUE COMBAT · realistic body kit (design set, not wired into the game yet).
   installRealBody() swaps the game's simple limb/hand/glove/boot meshes for sculpted ones with the SAME attachment
   conventions, so drawUnit() animates them unchanged. bakeHead2() is a detailed head; bodyAnatomy() adds muscle/clothing form to the torso. */
function installRealBody(){
 const loft=(R,mt,k=18)=>meshOf(m=>m.add(pLoft(R,k),ID4,WHITE,mt));
 for(const mt of[11,12,22,23,24]){
  const w=mt===12?0:mt===22?.7:1,g=(y,c,r)=>Math.exp(-(((y-c)/r)**2)),
   // creases: short diagonal folds bunched at the joints, long soft drape lines elsewhere
   fold=(j,amp,ph)=>(y,a)=>{const q=j.reduce((t,[c,r,v])=>t+v*g(y,c,r),0),d=Math.sin(y*68+3.1*Math.sin(a+ph)+ph),e=Math.sin(y*41-2.6*Math.sin(a*2-ph)+ph*3);
    return w*(amp*q*(d*Math.abs(d)*(.55+.45*Math.sin(a*2+ph))+.6*e)+.0016*Math.sin(a*3+y*9+ph)*Math.sin(y*13+ph))},
   L=(R,B,fn,n=48)=>meshOf(m=>sculpt(m,R,B,WHITE,mt,32,n,fn));
  MB.limb.uarm[mt]=L([[-.325,.03,.032],[-.312,.045,.047],[-.29,.0485,.0505],[-.255,.05,.0525],[-.2,.054,.058,0,.004],[-.13,.06,.065,0,.008],[-.07,.066,.068,0,.006],[-.02,.069,.069],[.02,.06,.06],[.045,.03,.03]],[],fold([[-.28,.05,1],[-.02,.05,.5]],.006,.4));
  MB.limb.farm[mt]=L(mt===12?[[-.275,.026,.021],[-.235,.03,.025],[-.17,.04,.036,0,.002],[-.1,.049,.045,0,.004],[-.045,.052,.049,0,.002],[-.005,.049,.049],[.025,.034,.034]]:[[-.268,.036,.033],[-.25,.039,.036],[-.17,.045,.043,0,.002],[-.1,.051,.048,0,.004],[-.045,.053,.051,0,.002],[-.005,.05,.05],[.025,.034,.034]],[],fold([[-.02,.05,1],[-.24,.04,.7]],.0055,1.3));
  MB.limb.thigh[mt]=L([[-.505,.03,.034],[-.49,.054,.06,0,.002],[-.46,.0605,.067,0,.003],[-.42,.064,.07,0,.005],[-.36,.07,.077,0,.006],[-.25,.08,.088,0,.008],[-.12,.089,.097,0,.006],[-.02,.091,.099],[.035,.082,.088],[.07,.045,.05]],[[0,-.44,.07,.035,.035,.05,0,0,.007]],fold([[-.44,.06,1.1],[-.03,.06,.7]],.0075,.9),72);
  MB.limb.shin[mt]=L([[-.44,.046,.05],[-.4,.047,.053],[-.34,.05,.058,0,-.004],[-.24,.056,.068,0,-.01],[-.14,.061,.073,0,-.01],[-.05,.061,.068,0,-.002],[-.005,.058,.064,0,.002],[.03,.034,.038]],[[0,-.06,.07,.03,.035,.05,0,0,.004]],fold([[-.03,.05,.9],[-.26,.06,1]],.0075,2.1),64);
  MB.limb.sleeve[mt]=loft([[-.17,.07,.071],[-.15,.074,.074],[-.05,.074,.072],[0,.072,.07],[.035,.05,.05]],mt)}
 // hand: local -y points to the fingertips, thumb on +x, fingers curl toward +z
 const hand=(mt,cuff)=>meshOf(m=>{const K=bk(m);
  const t=cuff?.0012:0;
  sculpt(m,[[-.103,.03,.006,0,.004],[-.097,.039+t,.012+t,0,.004],[-.08,.042+t,.0155+t,0,.002],[-.055,.0405+t,.0165+t],[-.03,.036+t,.0175+t],[-.005,.03+t,.0185+t],[.02,.027+t,.021+t]],
   [[.028,-.035,.012,.016,.024,.02,.003,0,.007],[-.028,-.045,.012,.012,.03,.02,0,0,.004],...[-.03,-.01,.01,.03].map(x=>[x,-.09,-.012,.007,.01,.02,0,0,-.004])],WHITE,mt,36,24);
  const L=[.062,.072,.076,.069],X0=[-.031,-.0105,.0105,.031];
  for(let i=0;i<4;i++){const l=L[i],x=X0[i],P=[[x*.95,-.08,.002]];let y=-.095,z=.003,a=.3;P.push([x,y,z]);for(const f of[.42,.32,.26]){y-=Math.cos(a)*l*f;z+=Math.sin(a)*l*f;P.push([x*(1-.04),y,z]);a+=.52}
   const r=.0095-(i===0?.001:0)+t;sweep(m,P,[r,r,r*.98,r*.92,r*.8],WHITE,mt,10,4);}
  sweep(m,[[.022,-.022,.006],[.04,-.042,.014],[.052,-.064,.024],[.053,-.086,.034]],[.014+t,.0135+t,.0105+t,.0088+t],WHITE,mt,12,4);
  if(cuff)K.lo([[.03,.05,.045],[.02,.056,.05],[-.012,.056,.05],[-.02,.05,.045]],mt,22,ID4,16)});
 MB.hand=hand(12,false);MB.glove=hand(22,true);
 MB.boot=meshOf(m=>{const K=bk(m),dk=[.22,.22,.22];
  sculpt(m,[[-.088,.05,.138,0,.05],[-.065,.052,.136,0,.05],[-.045,.05,.122,0,.042],[-.022,.049,.096,0,.026],[.005,.052,.074,0,.01],[.05,.059,.07,0,-.002],[.11,.064,.072,0,-.006],[.165,.069,.075,0,-.006]],
   [[0,-.055,.15,.05,.025,.05,0,.004,.004],[0,.01,.07,.03,.02,.03,0,0,-.004]],WHITE,22,44,36,(y,a)=>.0022*Math.sin(y*110+2*Math.sin(a))*Math.exp(-(((y-.02)/.04)**2)));
  K.lo([[.15,.071,.077,0,-.006],[.16,.073,.079,0,-.006],[.172,.071,.077,0,-.006]],[.75,.75,.75],22,ID4,32,[0,0]);
  sculpt(m,[[-.106,.05,.138,0,.05],[-.1,.055,.144,0,.05],[-.086,.055,.144,0,.05],[-.082,.05,.139,0,.05]],[],dk,28,44,8);K.rb(0,-.108,-.05,.088,.016,.07,.006,dk,28);
  for(let i=0;i<4;i++)K.rb(0,-.026+i*.02,.112-i*.0165,.05,.006,.008,.002,[1.5,1.5,1.5],11,.8)})}
/* one continuous surface: loft rows R, pushed around by soft gaussian "clay" bumps [cx,cy,cz, rx,ry,rz, dx,dy,dz], smooth normals */
const rowAt=R=>y=>{let i=0;while(i<R.length-2&&y>R[i+1][0])i++;const a=R[i],b=R[i+1],t=clamp((y-a[0])/(b[0]-a[0]),0,1),p=R[i-1]||a,q=R[i+2]||b;
  return[1,2,3,4].map(c=>{const g=(r)=>r[c]||0,h=b[0]-a[0],m0=i?(g(b)-g(p))/(b[0]-p[0])*h:g(b)-g(a),m1=R[i+2]?(g(q)-g(a))/(q[0]-a[0])*h:g(b)-g(a),t2=t*t,t3=t2*t;return(2*t3-3*t2+1)*g(a)+(t3-2*t2+t)*m0+(3*t2-2*t3)*g(b)+(t3-t2)*m1})};
function sculpt(m,R,B,col,mat,k=72,n=64,fn){const y0=R[0][0],y1=R[R.length-1][0],P=[];
 const row=rowAt(R);
 for(let j=0;j<=n;j++){const y=y0+(y1-y0)*j/n,[rx,rz,ox,oz]=row(y),L=[];for(let i=0;i<k;i++){const t=i/k*Math.PI*2,a=t-.55*Math.sin(t),p=[ox+Math.sin(a)*Math.max(rx,.001),y,oz+Math.cos(a)*Math.max(rz,.001)],q=p.slice();
   for(const s of B){const e=((p[0]-s[0])/s[3])**2+((p[1]-s[1])/s[4])**2+((p[2]-s[2])/s[5])**2;if(e<9){const w=Math.exp(-e);q[0]+=s[6]*w;q[1]+=s[7]*w;q[2]+=s[8]*w}}if(fn){const w=fn(p[1],a);q[0]+=Math.sin(a)*w;q[2]+=Math.cos(a)*w}L.push(q)}P.push(L)}
 const at=(j,i)=>P[clamp(j,0,n)][(i+k)%k],N=P.map((L,j)=>L.map((_,i)=>V3.norm(V3.cross(V3.sub(at(j,i+1),at(j,i-1)),V3.sub(at(j+1,i),at(j-1,i))))));
 const put=(j,i)=>{i%=k;const p=P[j][i];m.v(p,N[j][i],typeof col==='function'?col(p):col,mat,0)};
 for(let j=0;j<n;j++)for(let i=0;i<k;i++){put(j,i);put(j,i+1);put(j+1,i+1);put(j,i);put(j+1,i+1);put(j+1,i)}}
const mir=L=>L.flatMap(s=>[s,[-s[0],s[1],s[2],s[3],s[4],s[5],-s[6],s[7],s[8]]]);
/* torso: one sculpted garment surface with chest, ribcage, stomach, lats and shoulder slope */
function bodyAnatomy(K,o){
 sculpt(K.m,[[.02,.162,.113],[.1,.157,.109],[.2,.168,.117,0,.006],[.3,.192,.131,0,.014],[.4,.206,.132,0,.014],[.47,.212,.122,0,.004],[.53,.178,.104],[.565,.125,.088],[.6,.075,.066]],
  [...mir([[.08,.39,.13,.065,.05,.09,.002,0,.011],[.17,.34,-.04,.05,.09,.08,.008,0,-.004],[.045,.2,.12,.03,.022,.06,0,0,.004],[.045,.145,.12,.03,.02,.06,0,0,.004],[.09,.54,-.02,.05,.03,.07,0,.012,0],[.08,.38,-.12,.06,.08,.06,0,0,-.008]]),
   [0,.37,.13,.012,.07,.06,0,0,-.006],[0,.17,.12,.008,.07,.06,0,0,-.003],[0,.3,-.12,.016,.16,.06,0,0,.008]],p=>o.vest&&p[1]>.11&&p[1]<.462?o.vest:o.shirt,o.shirtM,64,60)}
/* detailed head: skull, jaw, cheekbones, brow, nose, lips, ears, lidded eyes, brows, hair styles */
function bakeHead2(o,extra){const m=new Mesh(16000),K=bk(m),sk=o.skin,hc=o.hairC,am=o.glow?13:0,dk=c=>c.map(v=>v*.72),lipC=o.masked?sk:[sk[0]*.82+.1,sk[1]*.55+.03,sk[2]*.55+.03];
 const lip=p=>{const e=(p[0]/.024)**2+((p[1]+.0725)/.0105)**2;if(p[2]>.07&&e<1)return lipC;const w=o.stubble?.3*smooth(-.035,-.075,p[1])*smooth(-.03,.03,p[2]):0;return sk.map((v,i)=>v*(1-w*(i?1.05:.9)))};
 sculpt(m,[[-.146,.006,.006,0,.058],[-.138,.034,.032,0,.055],[-.125,.054,.056,0,.045],[-.095,.076,.085,0,.022],[-.055,.088,.1,0,.008],[-.015,.096,.108,0,0],[.03,.101,.112,0,-.004],[.07,.099,.111,0,-.01],[.1,.088,.1,0,-.012],[.125,.064,.076,0,-.012],[.14,.032,.04,0,-.01],[.146,.004,.004,0,-.01]],
  [[0,.008,.11,.011,.03,.04,0,0,.015],[0,-.033,.11,.013,.014,.04,0,-.002,.024],[0,-.066,.1,.02,.005,.04,0,0,.006],[0,-.0795,.1,.018,.0055,.04,0,0,.007],[0,-.0725,.1,.023,.0028,.04,0,0,-.004],[0,-.096,.1,.02,.007,.04,0,0,-.004],[0,-.12,.09,.022,.014,.04,0,0,.007],
   ...mir([[.014,-.038,.108,.007,.007,.04,.002,0,.008],[.037,.016,.1,.019,.013,.04,0,0,-.013],[.034,.044,.1,.028,.01,.04,0,0,.006],[.062,-.014,.08,.024,.018,.04,.004,0,.006],[.06,-.058,.07,.022,.024,.04,-.005,0,-.004],[.076,-.088,.03,.022,.024,.04,.005,0,0],[.092,.05,.05,.02,.03,.04,-.004,0,0]])],lip,12);
 K.lo([[-.2,.056,.053],[-.14,.052,.05],[-.06,.054,.054]],sk,12,M4.trs(0,0,-.012,0,0,0,1,1,1),20,[0,0]);
 for(const s of[-1,1]){const ex=s*.037,arc=(w,h,y,z,r,c,mt)=>{const P=[];for(let i=0;i<=6;i++){const t=i/3-1;P.push([ex+t*w,y+h*(1-t*t),z-Math.abs(ex+t*w)**2*4])}for(let i=0;i<6;i++)m.add(pCyl(6),(()=>{const Y=V3.sub(P[i+1],P[i]),X=V3.mul(V3.norm(V3.cross(Y,[0,0,1])),r*2);return M4.basis(P[i],X,Y,V3.mul(V3.norm(V3.cross(X,Y)),r*2))})(),c,mt)};
  K.el(ex,.016,.0855,.0165,.0088,.0125,[.9,.88,.86],12,2);K.el(ex,.016,.0965,.0072,.0074,.0022,o.eye,0,2);K.el(ex,.016,.0982,.0034,.0034,.001,[.02,.02,.02],0,1);K.el(ex+.002,.0188,.0988,.0012,.0012,.0006,WHITE,0,1);
  arc(.0165,.0085,.0165,.1,.0022,dk(sk),12);arc(.0165,.0065,.0165,.1025,.0011,[.05,.04,.04],15);arc(.015,-.0075,.0155,.1,.0014,dk(sk),12);
  arc(.021,.006,.0405,.1125,.0036,hc,15);
  m.add(pIco(2),M4.trs(s*.1,-.006,-.008,s*.35,0,s*.1,.009,.032,.02),sk,12);m.add(pIco(2),M4.trs(s*.106,-.002,-.004,s*.35,0,s*.1,.005,.02,.011),dk(sk),12);
  K.el(s*.0075,-.043,.126,.0035,.0022,.004,[sk[0]*.35,sk[1]*.25,sk[2]*.22],12,1)}
 const top=ex=>K.lo([[-.06,.094+ex,.08+ex,0,-.045],[-.02,.104+ex,.1+ex,0,-.03],[.03,.109+ex,.114+ex,0,-.016],[.075,.106+ex,.108+ex,0,-.01],[.105,.095+ex,.108+ex,0,-.012],[.13,.072+ex,.085+ex,0,-.012],[.15,.04+ex,.05+ex,0,-.01],[.158+ex,.004,.004,0,-.01]],hc,15,ID4,22,[1,0]);
 const hs=o.hairS||'short';
 if(hs==='short')top(.001);else if(hs==='buzz')top(-.003);
 else if(hs==='slick'){top(.003);K.rb(0,.145,-.02,.17,.02,.16,.01,hc,15,.1)}
 else if(hs==='long'){top(.003);K.lo([[-.28,.07,.04,0,-.085],[-.2,.095,.055,0,-.09],[-.12,.108,.066,0,-.078],[-.05,.112,.07,0,-.066],[-.0,.108,.072,0,-.06]],hc,15,ID4,20);for(const s of[-1,1])K.rb(s*.1,-.03,.02,.02,.12,.07,.008,hc,15)}
 else if(hs==='pony'){top(.001);K.lo([[-.2,.012,.012,0,-.14],[-.12,.024,.022,0,-.15],[-.05,.026,.024,0,-.135],[0,.02,.02,0,-.12]],hc,15,ID4,10);K.el(0,.0,-.118,.026,.026,.026,o.acc||[.8,.2,.2],11,1)}
 else if(hs==='mohawk'){for(let i=0;i<9;i++){const t=i/8,z=.09-t*.2;K.rb(0,.15+.04*Math.sin(t*Math.PI)+.0,z,.014,.05+.05*Math.sin(t*Math.PI),.03,.005,hc,15,-.12+t*.25)}}
 else if(hs==='afro')K.el(0,.065,-.01,.155,.14,.15,hc,15,3);
 else if(hs==='bun'){top(.001);K.el(0,.17,-.05,.05,.05,.05,hc,15,2)}
 else if(hs==='braids'){top(.002);for(const s of[-1,1])for(let j=0;j<3;j++){K.lo([[-.2,.011,.011,0,-.06+j*.04],[-.12,.016,.016,0,-.06+j*.04],[-.04,.02,.02,0,-.04+j*.04]],hc,15,M4.trs(s*(.07+j*.012),0,0,0,0,0,1,1,1),8)}}
 else if(hs==='curly'){top(.012);for(let i=0;i<14;i++){const a=i/14*Math.PI*2;K.el(Math.sin(a)*.1,.1+.01*(i%3),Math.cos(a)*.09-.02,.034,.034,.034,hc,15,1)}}
 if(o.beard){K.lo([[-.152,.035,.03,0,.062],[-.13,.062,.064,0,.05],[-.1,.087,.09,0,.026],[-.06,.098,.104,0,.012],[-.035,.101,.108,0,.004]],hc,15,ID4,20,[1,0]);K.rb(0,-.064,.114,.05,.012,.014,.006,hc,15)}

 if(o.stache)K.rb(0,-.058,.118,.06,.012,.014,.006,hc,15,0,0,0);
 if(o.scar){K.rb(.04,.01,.114,.006,.07,.004,.002,[sk[0]*.8,sk[1]*.55,sk[2]*.5],12,0,0,.5)}
 if(extra)extra(bkS(m));
 return m.upload()}

/* smooth version of the kit: lofts with 5+ rows are resampled so silhouettes are round, not faceted */
function bkS(m){const K=bk(m),lo=K.lo;K.lo=(R,c,mt,M=ID4,k=14,caps=[1,1])=>{if(R.length<5)return lo(R,c,mt,M,Math.max(k,k>12?32:k),caps);
 const f=rowAt(R),Q=[];for(let i=0;i<R.length-1;i++)for(let t=0;t<4;t++){const y=R[i][0]+(R[i+1][0]-R[i][0])*t/4;Q.push([y,...f(y)])}Q.push(R[R.length-1]);if(R[0][0]>R[R.length-1][0])return lo(R,c,mt,M,32,caps);lo(Q,c,mt,M,k>16?40:k,caps)};return K}

/* torso kit parts (belt, vest, pack, straps), adapted from the game's bakeTorso */
function bakeTorso2(o,extra){const m=new Mesh(12000),K=bk(m),sh=o.shirt,sm=o.shirtM,pa=o.pants,dk=[.08,.07,.06],am=o.glow?13:0;
 K.lo([[-.085,.02,.05],[-.07,.06,.082],[-.04,.125,.1,0,-.002],[0,.16,.111,0,-.003],[.05,.162,.114]],pa,o.pantsM,ID4,32);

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
 if(!o.noPack){const pk=o.pack;K.rb(0,.33,-.205,.28,.36,.15,.045,pk,11);K.rb(0,.52,-.205,.275,.06,.16,.03,dim(pk,.85),11);
 for(const s of[-1,1]){K.rb(s*.158,.26,-.2,.05,.17,.11,.018,dim(pk,.9),11);K.rb(s*.1,.36,.122,.042,.26,.016,.006,dk,16);K.rb(s*.1,.5,-.04,.042,.016,.24,.006,dk,16)}
 K.rb(0,.22,-.29,.2,.14,.04,.015,dim(pk,.92),11);K.rb(0,.3,-.3125,.16,.022,.006,.002,o.acc,am);
 if(o.cross){K.rb(0,.38,-.282,.12,.035,.008,.002,[.85,.1,.1],0);K.rb(0,.38,-.282,.035,.12,.008,.002,[.85,.1,.1],0)}
 if(o.roll){m.add(pCyl(14),M4.trs(-.16,.6,-.2,0,0,-Math.PI/2,.12,.32,.12),[.35,.28,.2],11);}}
 if(extra)extra(bkS(m));
 return m.upload()}

/* round tube swept along a smooth curve through pts, radius per point, closed domed ends */
function sweep(m,pts,rad,col,mat,k=10,sub=4){const n=pts.length,C=[],R=[],g=i=>pts[clamp(i,0,n-1)],rr=i=>Array.isArray(rad)?rad[clamp(i,0,rad.length-1)]:rad;
 for(let i=0;i<n-1;i++)for(let s=0;s<sub;s++){const t=s/sub,a=g(i-1),p=g(i),q=g(i+1),d=g(i+2);C.push([0,1,2].map(c=>.5*(2*p[c]+(q[c]-a[c])*t+(2*a[c]-5*p[c]+4*q[c]-d[c])*t*t+(3*p[c]-a[c]-3*q[c]+d[c])*t*t*t)));R.push(lerp(rr(i),rr(i+1),t))}C.push(g(n-1));R.push(rr(n-1));
 const N=C.length,T=C.map((_,i)=>V3.norm(V3.sub(C[Math.min(i+1,N-1)],C[Math.max(i-1,0)])));let X=V3.cross(T[0],[0,0,1]);if(V3.len(X)<.1)X=V3.cross(T[0],[1,0,0]);
 const rings=[],push=(c,r,tn,b)=>{X=V3.norm(V3.sub(X,V3.mul(tn,V3.dot(X,tn))));const Y=V3.cross(tn,X);rings.push([...Array(k)].map((_,j)=>{const a=j/k*Math.PI*2,d=V3.add(V3.mul(X,Math.cos(a)),V3.mul(Y,Math.sin(a)));return[V3.add(c,V3.mul(d,r)),V3.norm(V3.add(V3.mul(d,1-Math.abs(b)),V3.mul(tn,b)))]}))};
 push(V3.sub(C[0],V3.mul(T[0],R[0]*.8)),R[0]*.05,T[0],-.98);push(V3.sub(C[0],V3.mul(T[0],R[0]*.5)),R[0]*.75,T[0],-.5);C.forEach((c,i)=>push(c,R[i],T[i],0));push(V3.add(C[N-1],V3.mul(T[N-1],R[N-1]*.5)),R[N-1]*.75,T[N-1],.5);push(V3.add(C[N-1],V3.mul(T[N-1],R[N-1]*.8)),R[N-1]*.05,T[N-1],.98);
 for(let i=0;i<rings.length-1;i++)for(let j=0;j<k;j++){const j2=(j+1)%k,A=rings[i][j],B=rings[i][j2],Cc=rings[i+1][j2],D=rings[i+1][j];for(const v of[A,B,Cc,A,Cc,D])m.v(v[0],v[1],col,mat,0)}}
