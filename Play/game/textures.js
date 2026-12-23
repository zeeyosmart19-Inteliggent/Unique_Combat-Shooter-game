'use strict';
/* Every surface texture in the game, painted by code when the page loads (original art, nothing downloaded).
   Two texture arrays share the same layer numbers: uAlb = colour + height, uNrm = surface slope + roughness + crevice shade.
   All patterns repeat seamlessly. Materials choose a layer in FS_MAIN (gl.js); add a layer by adding a case to texGen(). */
const TEX_LAYERS=24;
const FS_TEXGEN=`precision highp float;precision highp int;in vec2 vU;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;uniform int uL;
float H(vec2 p){uvec2 q=uvec2(ivec2(p)+ivec2(4096));uint h=q.x*1597334677u^q.y*3812015801u^uint(uL)*2654435769u;h^=h>>15;h*=2246822519u;h^=h>>13;h*=3266489917u;h^=h>>16;return float(h&0xffffffu)/16777215.;}
vec2 H2(vec2 p){return vec2(H(p),H(p+vec2(511.,257.)));}
vec2 W(vec2 i,vec2 P){return mod(i,P);}
float vn(vec2 p,vec2 P){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(H(W(i,P)),H(W(i+vec2(1,0),P)),f.x),mix(H(W(i+vec2(0,1),P)),H(W(i+vec2(1,1),P)),f.x),f.y);}
float fb(vec2 u,vec2 F,int o){float s=0.,a=.5,n=0.;for(int i=0;i<o;i++){s+=a*vn(u*F+float(i)*F*0.,F);n+=a;F*=2.;a*=.55;}return s/n;}
float fb(vec2 u,float F,int o){return fb(u,vec2(F),o);}
// cells: x nearest distance, y second nearest, z random id
vec3 vor(vec2 u,vec2 F,float j){vec2 p=u*F,i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=W(i+g,F),o=.5+(H2(c)-.5)*j,r=g+o-f;float d=dot(r,r);if(d<a){b=a;a=d;id=H(c+77.);}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b),id);}
// scattered blades/leaves: returns height, random id, distance along the blade
vec3 blades(vec2 u,float F,float len,float wid,float seed){vec2 p=u*F,i=floor(p);vec3 best=vec3(0.);for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 c=W(i+vec2(x,y),vec2(F))+seed*131.;vec2 r=H2(c),r2=H2(c+37.);vec2 q=p-(i+vec2(x,y)+r);float a=r2.x*6.2832;vec2 d=vec2(cos(a),sin(a));float t=dot(q,d)/len;if(t<0.||t>1.)continue;float w=dot(q,vec2(-d.y,d.x))+sin(t*3.)*.12*(r.x-.5);float e=1.-abs(w)/(wid*(1.-t*t)+.001);if(e<=0.)continue;float h=(.35+.65*r2.y)*(.6+.4*t)*(.7+.3*sqrt(e));if(h>best.x)best=vec3(h,H(c+91.),t);}return best;}
float ln(float f,float e){return smoothstep(0.,e,f)*(1.-smoothstep(1.-e,1.,f));}
vec3 C3(float r,float g,float b){return pow(vec3(r,g,b),vec3(2.2));}
void main(){vec2 u=vU;vec3 c=vec3(.8);float h=.5,r=.8,ao=1.;
 if(uL==0){ // grass seen from above
  float d=fb(u,6.,5);vec3 b=vec3(0.);float lay=0.;c=vec3(.16,.17,.1);for(int k=0;k<4;k++){vec3 q=blades(u,26.+float(k)*9.,2.1,.13,float(k));if(q.x>0.&&q.x+float(k)*.12>lay){lay=q.x+float(k)*.12;b=q;c=mix(vec3(.38,.44,.28),vec3(1.05,1.05,.72),q.z*.7+q.y*.35)*(.55+.55*q.y);}}
  c*=.75+.5*d;h=lay*.75+d*.2;ao=clamp(.35+lay*.9,0.,1.);r=.85;}
 else if(uL==1){ // packed earth with stones
  float f=fb(u,5.,6),g=fb(u,24.,4);vec3 v=vor(u,vec2(22.),.9),w=vor(u+.13,vec2(61.),1.);float st=smoothstep(.34,.2,v.x)*step(.86,v.z),pb=smoothstep(.36,.2,w.x)*step(.74,w.z);
  c=mix(C3(.36,.28,.2),C3(.55,.44,.32),f)*(.8+.4*g);c=mix(c,C3(.45,.4,.34)*(.6+.6*fract(v.z*17.)),st);c=mix(c,C3(.47,.4,.32)*(.5+.8*fract(w.z*13.)),pb*.8);float ck=smoothstep(.05,.0,abs(fb(u,9.,4)-.5))*.5;c*=1.-ck*.5;h=f*.45+g*.15+st*.35*(1.-v.x)+pb*.14-ck*.2;r=.93-.15*st;ao=1.-ck*.5;}
 else if(uL==2){ // beach sand with wind ripples
  float wq=fb(u,4.,4),rp=sin((u.y*14.+wq*3.2)*6.2832)*.5+.5,g=H(floor(u*1024.)),g2=fb(u,90.,3);vec3 s=vor(u,vec2(40.),1.);float sh=smoothstep(.16,.08,s.x)*step(.9,s.z);
  c=mix(C3(.78,.68,.5),C3(.9,.81,.62),rp*.6+wq*.4)*(.86+.2*g+.14*g2);c=mix(c,C3(.93,.9,.85),sh);h=rp*.34+g2*.16+g*.05+wq*.3+sh*.2;r=.92;ao=.82+.18*rp;}
 else if(uL==3){ // weathered rock with layers and cracks
  float q=fb(u,4.,5);vec2 z=u+vec2(q-.5,fb(u+.3,4.,4)-.5)*.13;float a=0.,am=.5;vec2 F=vec2(3.);for(int k=0;k<6;k++){a+=am*(1.-abs(vn(fract(z)*F,F)*2.-1.));F*=2.;am*=.52;}vec3 v=vor(fract(z),vec2(5.,7.),.95),v2=vor(fract(z+.4),vec2(14.,17.),1.);float ck=smoothstep(.0,.07,v.y-v.x),c2=smoothstep(.0,.09,v2.y-v2.x);
  h=a*.55+.2*v.z+.1*v2.z+.12*ck+.05*c2;float st=fb(u,vec2(3.,26.),4);c=mix(C3(.38,.36,.33),C3(.66,.63,.58),a*.8+.25*(v.z-.5))*(.75+.4*st);c=mix(c,C3(.62,.55,.42),smoothstep(.55,.8,q)*.35);c*=(.45+.55*ck)*(.7+.3*c2);r=.82+.1*st;ao=(.45+.55*ck)*(.7+.3*c2);}
 else if(uL==4){ // stone pavers
  float ro=8.,y=u.y*ro,ry=floor(y),fy=fract(y);float nx=5.,x=u.x*nx+mod(ry,2.)*.5+(H(vec2(3.,ry))-.5)*.3;float cx=mod(floor(x),nx),fx=fract(x);float sp=.5+(H(vec2(cx,ry))-.5)*.3,id,lx,wd;if(H(vec2(cx+40.,ry))>.45){if(fx<sp){lx=fx/sp;wd=sp;id=H(vec2(cx,ry+20.));}else{lx=(fx-sp)/(1.-sp);wd=1.-sp;id=H(vec2(cx,ry+50.));}}else{lx=fx;wd=1.;id=H(vec2(cx,ry+80.));}
  float n=fb(u,20.,5),e=min(min(lx,1.-lx)*wd/nx,min(fy,1.-fy)/ro)+ (n-.5)*.006;float s=smoothstep(.004,.013,e),s2=smoothstep(.004,.032,e);float pit=smoothstep(.62,.75,fb(u,70.,3));
  c=mix(vec3(.62),vec3(1.02),id)*(.78+.42*n);c*=mix(vec3(1.),vec3(1.06,.97,.86),step(.7,id));c*=1.-.25*pit;c=mix(C3(.34,.33,.26)*(.7+.6*n),c,s);h=s*(.45+.12*s2+.14*id+.2*n-.12*pit)+(1.-s)*.12*n;r=mix(.95,.72+.15*n,s);ao=mix(.4,1.,smoothstep(.003,.018,e));}
 else if(uL==5){ // painted clapboard
  float ro=8.,y=u.y*ro,ry=floor(y),fy=fract(y),g=fb(u+vec2(0.,ry*.137),vec2(5.,150.),4),gg=fb(u,vec2(3.,14.),4);float jx=fract(u.x*1.+H(vec2(1.,ry))),j=smoothstep(0.,.0025,min(jx,1.-jx));float lip=smoothstep(0.,.05,fy),fall=1.-fy;
  c=vec3(.95+.07*H(vec2(2.,ry)))*(.93+.09*g)*(.95+.08*gg);float ch=smoothstep(.775,.82,fb(u,vec2(12.,40.),5));c=mix(c,C3(.66,.6,.52),ch*.4);c*=.52+.48*lip;c*=.78+.22*j;h=.15+fall*.62*lip+.05*g-.06*ch;h*=.7+.3*j;r=.6+.2*g+.15*ch;ao=(.4+.6*smoothstep(0.,.1,fy))*(.85+.15*(1.-smoothstep(.86,1.,fy)))*(.7+.3*j);}
 else if(uL==6){ // bare wooden boards
  float ro=10.,y=u.y*ro,ry=floor(y),fy=fract(y),sh=H(vec2(9.,ry));vec2 q=vec2(u.x+sh,u.y);float kn=9.;for(int k=0;k<2;k++){vec2 kc=vec2(fract(H(vec2(20.+float(k),ry))),.5+(H(vec2(30.+float(k),ry))-.5)*.5);vec2 d=vec2((fract(u.x-kc.x+.5)-.5)*ro,(fy-kc.y))*vec2(.55,1.);kn=min(kn,length(d)+step(H(vec2(60.+float(k),ry)),.45)*9.);}
  float wv=fb(q,vec2(3.,30.),4),rg=sin((fy*7.+wv*7.+2.2/(kn*6.+.35)+sh*9.)*6.2832)*.5+.5,fi=fb(q,vec2(9.,340.),3);float gap=smoothstep(0.,.045,min(fy,1.-fy));float jx=fract(u.x+sh*3.1);float jn=smoothstep(0.,.003,min(jx,1.-jx));
  c=mix(vec3(.62,.58,.54),vec3(1.05,1.,.93),rg*.5+fi*.5)*(.72+.45*sh);c*=mix(.42,1.,smoothstep(.06,.17,kn));c*=(.25+.75*gap)*(.4+.6*jn);h=(gap*jn)*(.55+.16*rg+.2*fi+.12*sh);r=.72+.2*fi;ao=.35+.65*gap*jn;}
 else if(uL==7){ // roof shingles
  float ro=10.,y=u.y*ro,ry=floor(y),fy=fract(y),nx=9.,x=u.x*nx+mod(ry,2.)*.5+(H(vec2(1.,ry))-.5)*.4,cx=mod(floor(x),nx),fx=fract(x),id=H(vec2(cx,ry)),id2=H(vec2(cx+30.,ry));float n=fb(u,60.,4),g=H(floor(u*512.));
  float low=.02+id2*.12,edge=smoothstep(low,low+.05,fy),sd=smoothstep(0.,.035,min(fx,1.-fx)*.9);float up=(1.-fy);
  c=mix(vec3(.55),vec3(1.12),id)*(.75+.3*n+.22*g);c*=mix(vec3(1.),vec3(1.1,.95,.85),step(.6,id2)*.7);c*=(.4+.6*edge)*(.5+.5*sd);h=edge*sd*(.3+.5*up+.1*id)+.06*n+.03*g;r=.86+.1*g;ao=(.38+.62*smoothstep(low,low+.16,fy))*(.5+.5*sd);}
 else if(uL==8){ // red brick
  float ro=20.,y=u.y*ro,ry=floor(y),fy=fract(y),nx=7.,x=u.x*nx+mod(ry,2.)*.5,cx=mod(floor(x),nx),fx=fract(x),id=H(vec2(cx,ry)),n=fb(u,34.,5),n2=fb(u,8.,4);float e=min(min(fx,1.-fx)/nx,min(fy,1.-fy)/ro)+(n-.5)*.004,s=smoothstep(.0028,.006,e);
  c=mix(vec3(.55,.5,.5),vec3(1.12,1.05,1.),id)*(.72+.5*n);c=mix(c,vec3(.32,.33,.36),step(.93,id)*.6);c=mix(vec3(.95,1.35,1.6)*(.6+.5*n),c,s);h=s*(.55+.2*n+.12*id)+.12*n;r=.88;ao=mix(.5,1.,s);c*=.85+.3*n2;}
 else if(uL==9){ // coursed stone: rows of different heights, stones of different lengths and tones, recessed light mortar
  float n=fb(u,12.,6),n2=fb(u,46.,3),ro=8.,y=u.y*ro+(vn(u*vec2(8.),vec2(8.))-.5)*.12,ry=mod(floor(y),ro),fy=fract(y),nx=5.+floor(H(vec2(3.,ry))*3.),x=u.x*nx+H(vec2(5.,ry)),cx=mod(floor(x),nx),fx=fract(x),id=H(vec2(cx,ry)),id2=H(vec2(cx+17.,ry));
  float e=min(min(fx,1.-fx)/nx,min(fy,1.-fy)/ro)+(n-.5)*.012,s=smoothstep(.003,.012,e),dome=smoothstep(.0,.04,e);
  vec3 tone=mix(vec3(.78,.76,.74),vec3(1.06,1.,.9),id)*mix(vec3(1.),vec3(1.05,.97,.88),id2);c=tone*(.72+.42*n)*(.9+.16*n2);c=mix(vec3(.8,.77,.72)*(.75+.4*n2),c,s);h=s*(.32+.14*dome+.3*n+.08*id)+.1*n2;r=.88;ao=mix(.66,1.,smoothstep(.0,.016,e));}
 else if(uL==10){ // trowelled plaster
  float n=fb(u,5.,6),t=fb(u+vec2(n*.05),vec2(9.,22.),5),sp=fb(u,60.,3);c=vec3(.95+.05*t-.03*n);h=t*.32+n*.2+sp*.12;r=.88;ao=1.;}
 else if(uL==11){ // furrowed bark: long interlocking plates split by deep vertical fissures, fine fibres, moss low in the cracks
  float wq=fb(u,vec2(4.,2.),4);vec2 z=fract(u+vec2((wq-.5)*.1,0.));vec3 v=vor(z,vec2(13.,3.),1.),v2=vor(z,vec2(31.,7.),1.);float pl=smoothstep(.0,.22,v.y-v.x),p2=smoothstep(.0,.2,v2.y-v2.x),f=fb(u,vec2(70.,9.),4),f2=fb(u,vec2(20.,4.),3);
  float rd=pl*(.55+.45*p2);h=rd*(.6+.2*f2)+f*.18;c=mix(vec3(.3,.27,.25),vec3(1.,.95,.88),rd*.55+f*.45)*(.8+.3*v.z);c=mix(c,vec3(.5,.62,.36),smoothstep(.6,.8,fb(u,7.,4))*.3*(1.-rd*.6));r=.94;ao=.3+.7*rd;}
 else if(uL==12){ // concrete
  float n=fb(u,4.,6),g=fb(u,60.,3),p=smoothstep(.2,.1,vor(u,vec2(38.),1.).x)*step(.8,vor(u,vec2(38.),1.).z);float ck=smoothstep(.009,.0,abs(fb(u,5.,6)-.5))*smoothstep(.5,.65,fb(u+.7,2.,3));c=vec3(.84,.83,.8)*(.72+.4*n)*(.9+.18*g);c*=1.-.5*p-.45*ck;h=.5+.2*n+.12*g-.35*p-.3*ck;r=.88-.08*n;ao=1.-.5*p-.4*ck;}
 else if(uL==13){ // woven cloth
  vec2 q=u*96.;vec2 i=floor(q),f=fract(q);float o=mod(i.x+i.y*1.,3.);bool wp=o<1.5;float a=wp?f.x:f.y,b=wp?f.y:f.x;float th=sqrt(max(0.,1.-pow(abs(a*2.-1.),2.)))*(.7+.3*sin(b*3.1416));float n=fb(u,18.,4),fz=H(floor(u*1024.));float v=H(W(vec2(wp?i.x:i.y+200.,wp?3.:7.),vec2(400.)));
  c=vec3(.86+.16*th)*(.92+.1*v)*(.9+.14*n)*(.93+.1*fz);h=th*.6+n*.3;r=.9;ao=.6+.4*th;}
 else if(uL==14){ // worn metal
  float n=fb(u,5.,5),s1=fb(u,vec2(3.,260.),3),s2=0.;for(int k=0;k<14;k++){vec2 p0=H2(vec2(k,3.)),d=H2(vec2(k,9.))-.5;vec2 q=fract(u-p0+.5)-.5;d=normalize(d+.001);float al=dot(q,d),ac=abs(dot(q,vec2(-d.y,d.x)));s2=max(s2,smoothstep(.0016,.0004,ac)*smoothstep(.22*H(vec2(k,5.))+.03,.0,abs(al)));}
  c=vec3(.82+.16*s1+.1*n+.25*s2);h=.5+.08*s1+.1*n-.12*s2;r=.35+.5*n+.2*s1;ao=1.;}
 else if(uL==15){ // grained leather / rubber
  vec3 v=vor(u,vec2(46.),1.);float e=smoothstep(.0,.28,v.y-v.x),n=fb(u,7.,5),cr=smoothstep(.03,.0,abs(fb(u,8.,4)-.5));c=vec3(.75+.28*e)*(.82+.3*n)*(1.-.18*cr);h=e*.5+n*.35-cr*.15;r=.45+.4*n;ao=.65+.35*e;}
 else if(uL==16){ // skin pores
  vec3 v=vor(u,vec2(70.),1.),v2=vor(u,vec2(30.,38.),1.);float p=smoothstep(.0,.2,v.x),l=smoothstep(.0,.16,v2.y-v2.x),n=fb(u,8.,4);c=vec3(.9+.1*p)*(.95+.08*n);h=p*.4+l*.35+n*.2;r=.4+.4*n;ao=1.;}
 else if(uL==17){ // forest floor: fallen leaves and twigs
  float d=fb(u,7.,5);c=C3(.24,.18,.11)*(.6+.8*d);float l=0.;for(int k=0;k<3;k++){vec3 q=blades(u,15.+float(k)*6.,1.05,.34,float(k)+5.);if(q.x>0.&&q.x+float(k)*.15>l){l=q.x+float(k)*.15;c=mix(mix(C3(.42,.26,.11),C3(.62,.45,.2),q.y),mix(C3(.3,.33,.14),C3(.36,.2,.1),q.y),step(.6,fract(q.y*7.)))*(.7+.5*q.z);}}vec3 t=blades(u,9.,1.9,.05,3.);if(t.x>.3){c=C3(.3,.22,.15)*(.8+.5*t.y);l=1.2;}h=l*.65+d*.2;r=.88;ao=clamp(.35+l*.7,0.,1.);}
 else if(uL==18){ // furniture wood grain
  float w=fb(u,vec2(2.,9.),4),g=sin((u.y*14.+w*2.4)*6.2832)*.5+.5,f=fb(u,vec2(8.,230.),4),p=smoothstep(.66,.74,fb(u,vec2(14.,300.),2));c=mix(vec3(.8,.74,.68),vec3(1.03,1.,.96),g*.45+f*.55);c*=1.-.22*p;h=.5+.1*g+.16*f-.2*p;r=.45+.2*f+.2*p;ao=1.-.2*p;}
 else if(uL==19){ // birch bark
  float n=fb(u,vec2(6.,12.),5),m=0.;for(int k=0;k<26;k++){vec2 p=H2(vec2(k,1.)),z=H2(vec2(k,2.));vec2 q=(fract(u-p+.5)-.5)/vec2(.03+.12*z.x,.004+.014*z.y*z.y);m=max(m,smoothstep(1.2,.6,length(q)+(fb(u,40.,3)-.5)*.9));}float pe=smoothstep(.02,.0,abs(fb(u,vec2(3.,9.),4)-.52));c=mix(C3(.93,.91,.86)*(.75+.35*n),C3(.13,.11,.1),m);c=mix(c,C3(.75,.6,.45),pe*.6);h=.55+.15*n-.3*m+.15*pe;r=.75;ao=1.-.45*m;}
 else if(uL==20){ // asphalt
  float n=fb(u,3.,5),g=H(floor(u*1024.));vec3 v=vor(u,vec2(120.),1.),v2=vor(u+.3,vec2(70.),1.);float s=smoothstep(.45,.15,v.x),s2=smoothstep(.4,.2,v2.x)*step(.55,v2.z);float z=fb(u,6.,6),ck=smoothstep(.007,.0,abs(z-.5))*smoothstep(.5,.62,fb(u+.2,2.,4));
  c=C3(.27,.275,.285)*(.8+.4*n);c=mix(c,C3(.5,.49,.47)*(.5+.8*v.z),s*.55);c=mix(c,C3(.58,.56,.52)*(.5+.7*v2.z),s2*.45);c*=.9+.2*g;c*=1.-.75*ck;h=.4+.22*s+.16*s2+.15*n-.5*ck;r=.9-.12*n;ao=1.-.6*ck;}
 else if(uL==21){ // grime: r broad, g patchy, b streaks
  float a=fb(u,3.,5),b=fb(u,9.,6),d=fb(u,vec2(30.,2.),4);c=vec3(clamp((a-.5)*1.9+.5,0.,1.),clamp((b-.5)*2.2+.5,0.,1.),clamp((d-.5)*2.+.5,0.,1.));h=b;}
 else if(uL==22){ // straw
  float l=0.;c=vec3(.25,.2,.12);for(int k=0;k<4;k++){vec3 q=blades(u,20.+float(k)*5.,2.3,.09,float(k)+11.);if(q.x>0.&&q.x+float(k)*.12>l){l=q.x+float(k)*.12;c=mix(vec3(.62,.52,.33),vec3(1.1,1.05,.85),q.y)*(.6+.5*q.x);}}h=l*.8;r=.9;ao=clamp(.3+l*.8,0.,1.);}
 else if(uL==23){ // glazed tiles
  vec2 q=u*4.,f=fract(q);float id=H(W(floor(q),vec2(4.))),e=min(min(f.x,1.-f.x),min(f.y,1.-f.y)),s=smoothstep(.02,.045,e),n=fb(u,6.,5);c=mix(vec3(.45,.44,.42),vec3(.92+.1*id)*(.92+.12*n),s);h=s*.5+.03*id;r=mix(.9,.16+.12*n,s);ao=mix(.55,1.,s);}
 o0=vec4(clamp(c,0.,1.),clamp(h,0.,1.));o1=vec4(clamp(h,0.,1.),clamp(r,.04,1.),clamp(ao,0.,1.),1.);}`;
// height -> slope. The strength per layer is in texels, so relief looks the same at any texture size
const FS_TEXNRM=`precision highp float;in vec2 vU;out vec4 o;uniform sampler2D uSrc;uniform float uK;
float h(vec2 d){return texture(uSrc,fract(vU+d/vec2(textureSize(uSrc,0)))).r;}
void main(){float x=(h(vec2(-1,0))-h(vec2(1,0)))*.5+(h(vec2(-1,1))+h(vec2(-1,-1))-h(vec2(1,1))-h(vec2(1,-1)))*.25,y=(h(vec2(0,-1))-h(vec2(0,1)))*.5+(h(vec2(-1,-1))+h(vec2(1,-1))-h(vec2(-1,1))-h(vec2(1,1)))*.25;
 vec2 n=vec2(x,y)*uK*float(textureSize(uSrc,0).x)/1024.;n/=sqrt(1.+dot(n,n));vec4 s=texture(uSrc,vU);o=vec4(n*.5+.5,s.g,s.b);}`;
const TEX_BUMP=[7,8,6,14,11,16,9,12,11,10,6,15,8,3.2,2.5,5,2.2,8,4,9,8,1,7,8];
let ALB=null,NRM=null,TEXRES=0;
function aniso(target){const e=gl.getExtension('EXT_texture_filter_anisotropic');if(e)gl.texParameterf(target,e.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(e.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))}
function makeTextures(res){if(TEXRES===res)return;TEXRES=res;const lv=Math.log2(res)+1,A=gl.TEXTURE_2D_ARRAY;gl.activeTexture(gl.TEXTURE0);
 if(ALB){gl.deleteTexture(ALB);gl.deleteTexture(NRM)}ALB=gl.createTexture();NRM=gl.createTexture();
 for(const[t,f]of[[ALB,gl.SRGB8_ALPHA8],[NRM,gl.RGBA8]]){gl.bindTexture(A,t);gl.texStorage3D(A,lv,f,res,res,TEX_LAYERS);gl.texParameteri(A,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(A,gl.TEXTURE_MAG_FILTER,gl.LINEAR);aniso(A)}
 gl.bindTexture(A,null);const PT=mkProg(VS_FULL,FS_TEXGEN),PN=mkProg(VS_FULL,FS_TEXNRM),tmp=gl.createTexture(),fb=gl.createFramebuffer(),fb2=gl.createFramebuffer(),hf=!!gl.getExtension('EXT_color_buffer_float');
 gl.bindTexture(gl.TEXTURE_2D,tmp);gl.texStorage2D(gl.TEXTURE_2D,1,hf?gl.RGBA16F:gl.RGBA8,res,res);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
 gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.viewport(0,0,res,res);
 for(let L=0;L<TEX_LAYERS;L++){gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,ALB,0,L);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,gl.TEXTURE_2D,tmp,0);gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
  use(PT);setU(PT,'uL',L);fullTri(PT);gl.bindFramebuffer(gl.FRAMEBUFFER,fb2);gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,NRM,0,L);gl.bindTexture(gl.TEXTURE_2D,tmp);use(PN);setU(PN,'uSrc',0);setU(PN,'uK',TEX_BUMP[L]);fullTri(PN)}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null);for(const t of[ALB,NRM]){gl.bindTexture(A,t);gl.generateMipmap(A)}gl.bindTexture(A,null);
 gl.deleteTexture(tmp);gl.deleteFramebuffer(fb);gl.deleteFramebuffer(fb2);gl.deleteProgram(PT.p);gl.deleteProgram(PN.p);curP=null;gl.enable(gl.DEPTH_TEST);bindUnit('uAlb',A,ALB);bindUnit('uNrm',A,NRM)}
/* A small block of repeating 3D noise for the clouds, made on the graphics card at start-up.
   r: billowing shapes (gradient noise pushed out by round cells), g b a: round cells from large to small, used to carve the edges. */
const N3={n:64,tex:null};
const FS_NOISE3=`precision highp float;precision highp int;in vec2 vU;out vec4 o;uniform float uZ;
vec3 HV(vec3 p,float P){uvec3 q=uvec3(ivec3(mod(p,P)))+uvec3(17u);q=q*1664525u+1013904223u;q.x+=q.y*q.z;q.y+=q.z*q.x;q.z+=q.x*q.y;q^=q>>16u;q.x+=q.y*q.z;q.y+=q.z*q.x;q.z+=q.x*q.y;return vec3(q>>8u)/16777215.;}
float cell(vec3 u,float F){vec3 p=u*F,i=floor(p),f=p-i;float d=9.;for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 g=vec3(x,y,z),r=g+HV(i+g,F)-f;d=min(d,dot(r,r));}return clamp(1.-sqrt(d),0.,1.);}
float grad(vec3 u,float F){vec3 p=u*F,i=floor(p),f=p-i,k=f*f*f*(f*(f*6.-15.)+10.);
 #define G(x,y,z) dot(HV(i+vec3(x,y,z),F)*2.-1.,f-vec3(x,y,z))
 return mix(mix(mix(G(0,0,0),G(1,0,0),k.x),mix(G(0,1,0),G(1,1,0),k.x),k.y),mix(mix(G(0,0,1),G(1,0,1),k.x),mix(G(0,1,1),G(1,1,1),k.x),k.y),k.z);}
void main(){vec3 u=vec3(vU,uZ);float w1=cell(u,4.)*.6+cell(u,8.)*.28+cell(u,16.)*.12,w2=cell(u,8.)*.65+cell(u,16.)*.35,w3=cell(u,16.);
 float g=0.,a=.5;for(int k=0;k<4;k++){float F=4.*exp2(float(k));g+=a*grad(u+float(k)*.37,F);a*=.52;}g=clamp(g*.95+.5,0.,1.);
 o=vec4(clamp(g*.55+w1*.62-.08,0.,1.),w1,w2,w3);}`;
function makeNoise3(){const n=N3.n,T=gl.TEXTURE_3D,t=N3.tex=gl.createTexture(),fb=gl.createFramebuffer(),P=mkProg(VS_FULL,FS_NOISE3);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(T,t);gl.texStorage3D(T,Math.log2(n)+1,gl.RGBA8,n,n,n);
 gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,gl.LINEAR);for(const w of[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(T,w,gl.REPEAT);gl.bindTexture(T,null);
 gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,n,n);
 for(let z=0;z<n;z++){gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,t,0,z);use(P);setU(P,'uZ',(z+.5)/n);fullTri(P)}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fb);gl.deleteProgram(P.p);curP=null;gl.bindTexture(T,t);gl.generateMipmap(T);gl.bindTexture(T,null);gl.enable(gl.DEPTH_TEST)}
/* Foliage sheets, painted with canvas: 0 broad leaves, 1 birch, 2 pine bough, 3 palm frond, 4 bush, 5 fern and house plants, 6 flowers, 7 ivy.
   Colours stay near white-green because each tree tints them. */
const LEAF_LAYERS=8;let LEAFT=null;
function makeLeaves(R=512){const c=document.createElement('canvas');c.width=c.height=R;const g=c.getContext('2d',{willReadFrequently:true}),A=gl.TEXTURE_2D_ARRAY,lv=Math.log2(R)+1;let sd=7;const r=(a=0,b=1)=>{sd=(sd*1664525+1013904223)>>>0;return a+(b-a)*sd/4294967296};
 const T=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(A,T);gl.texStorage3D(A,lv,gl.SRGB8_ALPHA8,R,R,LEAF_LAYERS);
 const leaf=(x,y,a,L,W,sh,hue,vein=1)=>{g.save();g.translate(x,y);g.rotate(a);const col=k=>`rgb(${Math.round((150+hue[0])*sh*k)},${Math.round((185+hue[1])*sh*k)},${Math.round((105+hue[2])*sh*k)})`;const gr=g.createLinearGradient(0,-W,0,W);gr.addColorStop(0,col(1.18));gr.addColorStop(.49,col(1.02));gr.addColorStop(.51,col(.8));gr.addColorStop(1,col(.92));
  g.fillStyle=gr;g.beginPath();g.moveTo(0,0);g.bezierCurveTo(L*.25,-W*1.25,L*.7,-W*.95,L,0);g.bezierCurveTo(L*.7,W*.95,L*.25,W*1.25,0,0);g.fill();if(vein){g.strokeStyle=col(1.4);g.lineWidth=Math.max(.8,W*.09);g.beginPath();g.moveTo(0,0);g.lineTo(L*.96,0);g.stroke();g.lineWidth*=.55;g.globalAlpha=.5;for(let i=1;i<5;i++){const q=L*i*.18;g.beginPath();g.moveTo(q,0);g.lineTo(q+L*.13,-W*.6*(1-i*.12));g.moveTo(q,0);g.lineTo(q+L*.13,W*.6*(1-i*.12));g.stroke()}g.globalAlpha=1}g.restore()};
 const twig=(x0,y0,x1,y1,w)=>{g.strokeStyle='#5a4632';g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(x0,y0);g.lineTo(x1,y1);g.stroke()},M=R/512;
 const cluster=(n,L,W,rad,jit,hs)=>{const C=R/2;for(let i=0;i<9;i++){const a=i/9*6.283+r(-.3,.3),d=rad*r(.6,.95);twig(C,C,C+Math.cos(a)*d,C+Math.sin(a)*d,3*M)}
  for(let i=0;i<n;i++){const f=i/n,d=rad*Math.sqrt(1-f*.96)*r(.72,1.02),a=i*2.39996+r(-.3,.3),x=C+Math.cos(a)*d,y=C+Math.sin(a)*d,sh=.52+.5*f+r(-.1,.1);leaf(x,y,a+r(-jit,jit),L*r(.75,1.15),W*r(.8,1.15),sh,[r(-hs,hs),r(-8,8),r(-20,15)])}};
 const draw=[
  ()=>cluster(270,47*M,17*M,205*M,1.5,26),
  ()=>cluster(250,34*M,14*M,215*M,1.6,24),
  // conifer bough: a twig with many short side shoots, each packed with thin needles pointing forward; tips paler (new growth)
  ()=>{const nd=(px,py,q,nl,t)=>{const sh=.42+.62*r()*(.5+.5*t),tip=t>.8?1.18:1;g.strokeStyle=`rgb(${(92*sh+14)*tip|0},${(150*sh+22)*tip|0},${(112*sh+18)*tip|0})`;g.lineWidth=1.5*M;g.beginPath();g.moveTo(px,py);g.lineTo(px+Math.cos(q)*nl,py+Math.sin(q)*nl);g.stroke()};
   const b=(x,y,a,len,w,dep)=>{const ex=x+Math.cos(a)*len,ey=y+Math.sin(a)*len;twig(x,y,ex,ey,w);const n=Math.floor(len/(2*M));for(let i=0;i<n;i++){const t=i/n,px=lerp(x,ex,t),py=lerp(y,ey,t);for(const s of[-1,1])for(let k=0;k<2;k++)nd(px,py,a+s*(.42+r(-.15,.3)+k*.28),(dep?22:16)*M*(1.05-t*.45)*r(.7,1.15),t)}
    if(dep)for(let i=1;i<14;i++){const t=i/14.5+r(-.02,.02),px=lerp(x,ex,t),py=lerp(y,ey,t),s=i%2?1:-1;b(px,py,a+s*r(.55,.85),len*.36*(1.15-t)*r(.8,1.1),2.4*M,0)}};
   b(8*M,R/2,0,R*.95,6*M,1);b(8*M,R/2+r(-6,6)*M,r(-.04,.04),R*.9,4*M,0)},
  ()=>{const y=R/2;for(let i=0;i<46;i++){const t=i/46,x=t*R*.97+4*M,L=Math.sin(Math.min(1,t*1.12+.12)*Math.PI)*225*M+14*M;for(const s of[-1,1])leaf(x,y,s*(1.12-t*.62+r(-.05,.05)),L*r(.9,1.04),6.4*M,.7+.4*r()*(1-t*.2),[t*30+r(-10,14),r(-6,8),-15],1)}g.strokeStyle='#b7a35c';g.lineWidth=7*M;g.beginPath();g.moveTo(0,y);g.lineTo(R*.97,y);g.stroke()},
  ()=>cluster(400,29*M,12*M,216*M,1.8,22),
  ()=>{for(let k=0;k<11;k++){const a=-Math.PI/2+(k-5)*.27+r(-.06,.06),L=R*.62*r(.8,1.05);let x=R/2,y=R*.97,q=a;const n=22;for(let i=0;i<n;i++){const t=i/n,st=L/n,nx=x+Math.cos(q)*st,ny=y+Math.sin(q)*st;q+=(k-5)*.0065;twig(x,y,nx,ny,2.4*M);const l=64*M*Math.sin((t*.86+.12)*Math.PI);for(const s of[-1,1])leaf(x,y,q+s*(1.05-t*.3),l*r(.85,1.1),6.5*M,.55+.5*r(),[r(-14,14),r(-8,8),-14],0);x=nx;y=ny}}},
  ()=>{for(let k=0;k<46;k++){const x=R*r(.12,.88),y0=R*.98,x1=x+r(-50,50)*M,y1=R*r(.12,.7);twig(x,y0,x1,y1,2*M);g.strokeStyle='#6f9a4a';g.lineWidth=2.4*M;g.beginPath();g.moveTo(x,y0);g.lineTo(x1,y1);g.stroke();for(let i=0;i<3;i++)leaf(lerp(x,x1,r(.1,.8)),lerp(y0,y1,r(.1,.8)),r(-2.6,-.5),44*M,7*M,.7,[0,0,0],0);const pc=['#ffffff','#fff1a8','#ffd0e4','#e6d8ff'][k%4];for(let i=0;i<7;i++){const a=i/7*6.283;g.fillStyle=pc;g.beginPath();g.ellipse(x1+Math.cos(a)*9*M,y1+Math.sin(a)*9*M,9*M,5*M,a,0,7);g.fill()}g.fillStyle='#d99a1e';g.beginPath();g.arc(x1,y1,5.5*M,0,7);g.fill()}},
  ()=>{for(let i=0;i<420;i++){const x=r(0,R),y=r(0,R);leaf(x,y,r(0,6.3),34*M*r(.7,1.2),17*M,.45+.55*i/420+r(-.08,.08),[r(-14,18),r(-8,8),r(-20,8)])}}];
 for(let L=0;L<LEAF_LAYERS;L++){g.clearRect(0,0,R,R);draw[L]();let id=g.getImageData(0,0,R,R).data,sum=[0,0,0],n=0;for(let i=0;i<id.length;i+=4)if(id[i+3]>200){sum[0]+=id[i];sum[1]+=id[i+1];sum[2]+=id[i+2];n++}const av=sum.map(v=>v/n);
  // clear pixels take the average leaf colour, so distant mip levels never pick up a dark fringe
  let px=new Uint8Array(R*R*4);for(let i=0;i<px.length;i+=4){const a=id[i+3]/255;for(let k=0;k<3;k++)px[i+k]=id[i+k]*Math.min(1,a*1.5)+av[k]*(1-Math.min(1,a*1.5));px[i+3]=id[i+3]}
  let w=R;for(let m=0;m<lv;m++){gl.texSubImage3D(A,m,0,0,L,w,w,1,gl.RGBA,gl.UNSIGNED_BYTE,px);if(w===1)break;const h=w>>1,q=new Uint8Array(h*h*4);for(let y=0;y<h;y++)for(let x=0;x<h;x++)for(let k=0;k<4;k++)q[(y*h+x)*4+k]=(px[(2*y*w+2*x)*4+k]+px[(2*y*w+2*x+1)*4+k]+px[((2*y+1)*w+2*x)*4+k]+px[((2*y+1)*w+2*x+1)*4+k]+2)>>2;px=q;w=h}}
 gl.texParameteri(A,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(A,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(A,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(A,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);aniso(A);gl.bindTexture(A,null);LEAFT=T;bindUnit('uLeaf',A,T)}
