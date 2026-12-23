'use strict';
/* Turns the world into a picture. One frame:
   shadow cascades -> a strip of the sky dome -> the scene in linear HDR with 4x edge smoothing -> crevice shading, bloom,
   sun shafts -> exposure, film curve, grading and sharpening -> the screen.
   Graphics cards without float targets fall back to drawing straight to the screen (POST.on=false). */
const Q={scale:Math.min(devicePixelRatio||1,1.5),grass:true,shadow:true,sens:1,hi:true,res:1};
const POST={on:false,w:0,h:0,ms:4,ao:true,rays:true,bloom:5};
const GLSL_POST='precision highp float;in vec2 vU;out vec4 oC;';
// true when the camera is inside a house: screen-space AO and sun shafts both draw stripes across the big flat walls and ceilings there, so rooms go without them
function camIndoors(){const e=CAM.eye;for(const h of HOUSES){const ax=h.face%2?h.D/2:h.W/2,az=h.face%2?h.W/2:h.D/2;if(Math.abs(e[0]-h.x)<ax&&Math.abs(e[2]-h.z)<az&&e[1]>h.y-1&&e[1]<h.y+.35+3.1*h.st+(h.kind==='barn'?2:0))return true}return false}
const PAO=mkProg(VS_FULL,GLSL_POST+`uniform highp sampler2D uDepth;uniform vec4 uPr;uniform vec2 uPx;uniform float uRad;uniform float uInd;
float lin(float z){return uPr.z/(uPr.w-(z*2.-1.));} // eye distance
vec3 pos(vec2 u){float d=lin(texture(uDepth,u).r);return vec3((u*2.-1.)*uPr.xy*d,-d);}
void main(){float z=texture(uDepth,vU).r;if(z>.99999){oC=vec4(1.);return;}vec3 p=pos(vU);float D=-p.z;if(D>160.){oC=vec4(1.,0.,0.,1.);return;}
 vec3 a=pos(vU+vec2(uPx.x,0.))-p,b=p-pos(vU-vec2(uPx.x,0.)),c=pos(vU+vec2(0.,uPx.y))-p,d=p-pos(vU-vec2(0.,uPx.y));vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
 float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,o=0.;const int K=14;
 for(int i=0;i<K;i++){float f=(float(i)+.5)/float(K),r=mix(.05,1.,f*f)*uRad*(i%2==0?1.:.42),t=n+float(i)*2.39996;vec2 q=vU+vec2(cos(t),sin(t))*r/(D*uPr.xy*2.);if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)continue;
  vec3 v=pos(q)-p;float l=dot(v,v),sl=sqrt(l);o+=max(0.,dot(v,N)-.012*D*.06-.008-uInd*.2*sl)/(l+.012)*sl*(1.+uInd*.25)*(1.-smoothstep(uRad*.6,uRad*1.7,sl));}
 float ao=max(0.,1.-1.9*o/float(K));oC=vec4(mix(ao*ao*(3.-2.*ao)*.35+ao*.65,1.,smoothstep(60.,160.,D)),D/400.,0.,1.);}`);
const PAB=mkProg(VS_FULL,GLSL_POST+`uniform sampler2D uSrc;uniform highp sampler2D uDepth;uniform vec4 uPr;uniform vec2 uPx;
float lin(float z){return uPr.z/(uPr.w-(z*2.-1.));}
void main(){float d=lin(texture(uDepth,vU).r),s=0.,w=0.;for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){vec2 u=vU+(vec2(x,y)+.5)*uPx;float k=exp(-abs(lin(texture(uDepth,u).r)-d)/(d*.02+.02));s+=texture(uSrc,u).r*k;w+=k;}oC=vec4(vec3(w>0.?s/w:1.),1.);}`);
const PDN=mkProg(VS_FULL,GLSL_POST+`uniform sampler2D uSrc;uniform vec2 uPx;uniform float uFirst;
vec3 S(vec2 o){vec3 c=min(texture(uSrc,vU+o*uPx).rgb,vec3(30.));return uFirst>.5?c/(1.+max(c.r,max(c.g,c.b))*.25):c;}
void main(){vec3 c=S(vec2(0))*.125+(S(vec2(-1,-1))+S(vec2(1,-1))+S(vec2(-1,1))+S(vec2(1,1)))*.125+(S(vec2(-2,-2))+S(vec2(2,-2))+S(vec2(-2,2))+S(vec2(2,2)))*.03125+(S(vec2(-2,0))+S(vec2(2,0))+S(vec2(0,-2))+S(vec2(0,2)))*.0625;
 if(uFirst>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.55,1.9,l)*.92+.08;}oC=vec4(max(c,0.),1.);}`);
const PUP=mkProg(VS_FULL,GLSL_POST+`uniform sampler2D uSrc;uniform vec2 uPx;uniform float uK;
void main(){vec3 c=texture(uSrc,vU).rgb*4.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){if(i==0&&j==0)continue;c+=texture(uSrc,vU+vec2(i,j)*uPx).rgb*(i==0||j==0?2.:1.);}oC=vec4(c/16.*uK,1.);}`);
const PRAY=mkProg(VS_FULL,GLSL_POST+`uniform highp sampler2D uDepth;uniform sampler2D uSrc;uniform vec2 uSp;uniform float uK;
void main(){vec2 d=(uSp-vU)/26.,u=vU+d*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 c=vec3(0.);float w=1.;for(int i=0;i<26;i++){if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.&&texture(uDepth,u).r>.99999)c+=min(texture(uSrc,u).rgb,vec3(5.))*w*smoothstep(.75,.0,length((u-uSp)*vec2(1.6,1.)));w*=.95;u+=d;}oC=vec4(c/26.*uK,1.);}`);
const PFIN=mkProg(VS_FULL,GLSL_POST+`uniform sampler2D uSrc,uAO,uBl,uRay;uniform highp sampler2D uDepth;uniform vec2 uPx;uniform float uExp,uAOn,uRays,uT,uSat;uniform vec4 uPr;
float lin(float z){return uPr.z/(uPr.w-(z*2.-1.));}
// film curve with a straight middle: colours stay clean, shadows open, only the brightest parts roll off. Very bright colours drift to white like on film
vec3 curve(vec3 x){const float m=.2,l0=.34,c=1.16,S0=m+l0,C2=1./(1.-S0);vec3 w0=1.-smoothstep(0.,m,x),w2=step(vec3(S0),x);return m*pow(max(x,1e-5)/m,vec3(c))*w0+x*(1.-w0-w2)+(1.-(1.-S0)*exp(-C2*(x-S0)))*w2;}
vec3 film(vec3 x){float p=max(x.r,max(x.g,x.b));x=mix(x,vec3(dot(x,vec3(.3,.5,.2))),smoothstep(1.2,9.,p)*.7);return clamp(curve(x),0.,1.);}
vec3 look(vec2 u){vec3 c=texture(uSrc,u).rgb;return c;}
void main(){vec3 c=look(vU);
 // sharpen on tone-compressed neighbours, so bright edges do not ring
 vec3 a=look(vU+vec2(uPx.x,0.)),b=look(vU-vec2(uPx.x,0.)),d=look(vU+vec2(0.,uPx.y)),e=look(vU-vec2(0.,uPx.y));vec3 k=c/(1.+c),mn=min(min(a/(1.+a),b/(1.+b)),min(d/(1.+d),e/(1.+e))),mx=max(max(a/(1.+a),b/(1.+b)),max(d/(1.+d),e/(1.+e)));vec3 av=(a/(1.+a)+b/(1.+b)+d/(1.+d)+e/(1.+e))*.25;vec3 q=clamp(k+(k-av)*.42,min(mn,k)*.97,min(max(mx,k)*1.03,vec3(.985)));c=q/(1.-q);
 float ao=mix(1.,texture(uAO,vU).r,uAOn);c*=mix(vec3(ao),vec3(1.),clamp(c*.12,0.,.35));
 c+=texture(uBl,vU).rgb*.42+texture(uRay,vU).rgb*uRays;c*=uExp*.62;c=film(c);
 float l=dot(c,vec3(.2126,.7152,.0722));c=max(mix(vec3(l),c,uSat),0.);c=pow(c,vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.1);c+=(1.-smoothstep(0.,.4,l))*vec3(-.003,.001,.008)+smoothstep(.45,1.,l)*vec3(.008,.004,-.008);
 vec2 v=vU-.5;c*=1.-dot(v,v)*.13;c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy+uT,vec2(.06711056,.00583715))))-.5)/255.;oC=vec4(c,1.);}`);
// ---------- render targets
const tex2=(f,w,h,filt=gl.LINEAR)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,f,w,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filt);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filt);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t};
const fbOf=t=>{const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);return f};
function postSize(w,h){if(POST.w===w&&POST.h===h&&POST.msNow===POST.ms)return;for(const o of POST.trash||[])o();const T=POST.trash=[];POST.w=w;POST.h=h;POST.msNow=POST.ms;gl.activeTexture(gl.TEXTURE0);
 const mk=(f,W,H,fl)=>{const t=tex2(f,W,H,fl),b=fbOf(t);T.push(()=>{gl.deleteTexture(t);gl.deleteFramebuffer(b)});return{t,b,w:W,h:H}};
 const ms=Math.min(POST.ms,gl.getParameter(gl.MAX_SAMPLES)),rc=gl.createRenderbuffer(),rd=gl.createRenderbuffer();POST.fb=gl.createFramebuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rc);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,ms,gl.RGBA16F,w,h);gl.bindRenderbuffer(gl.RENDERBUFFER,rd);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,ms,gl.DEPTH_COMPONENT24,w,h);
 gl.bindFramebuffer(gl.FRAMEBUFFER,POST.fb);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,rc);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rd);const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
 const fb=POST.fb;T.push(()=>{gl.deleteRenderbuffer(rc);gl.deleteRenderbuffer(rd);gl.deleteFramebuffer(fb)});
 POST.hdr=mk(gl.RGBA16F,w,h);POST.dep=tex2(gl.DEPTH_COMPONENT24,w,h,gl.NEAREST);gl.bindFramebuffer(gl.FRAMEBUFFER,POST.hdr.b);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,POST.dep,0);const dt=POST.dep;T.push(()=>gl.deleteTexture(dt));
 const hw=w>>1,hh=h>>1;POST.a0=mk(gl.RGBA8,hw,hh);POST.a1=mk(gl.RGBA8,hw,hh);POST.ray=mk(gl.RGBA16F,Math.max(1,w>>2),Math.max(1,h>>2));POST.bl=[];let bw=hw,bh=hh;for(let i=0;i<POST.bloom+1;i++){POST.bl.push(mk(gl.RGBA16F,Math.max(1,bw),Math.max(1,bh)));bw>>=1;bh>>=1}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null);if(!ok){console.warn('no HDR target; drawing directly');POST.on=false}}
const on2=(u,t)=>{gl.activeTexture(gl.TEXTURE0+u);gl.bindTexture(gl.TEXTURE_2D,t)};
function pass(P,dst,W,H,tx){gl.bindFramebuffer(gl.FRAMEBUFFER,dst);gl.viewport(0,0,W,H);use(P);let i=10;for(const k in tx){on2(i,tx[k]);setU(P,k,i);i++}gl.activeTexture(gl.TEXTURE0);fullTri(P)}
function postRun(W,H,t,sunS,sunK,sat,OW,OH){gl.bindFramebuffer(gl.READ_FRAMEBUFFER,POST.fb);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,POST.hdr.b);gl.blitFramebuffer(0,0,W,H,0,0,W,H,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST);
 gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.depthMask(false);const ty=Math.tan(CAM.fov/2),n=NEAR,f=FARZ,Pr=[ty*W/H,ty,2*f*n/(f-n),(f+n)/(f-n)];
 // indoors the occlusion only counts what rises clearly off a surface (uInd): depth noise on big flat walls used to draw stripes
 const ind=camIndoors(),aoOn=POST.ao;if(aoOn){use(PAO);setU(PAO,'uInd',ind?1:0);setU(PAO,'uPr',Pr);setU(PAO,'uPx',[1/W,1/H]);setU(PAO,'uRad',.85);pass(PAO,POST.a0.b,POST.a0.w,POST.a0.h,{uDepth:POST.dep});use(PAB);setU(PAB,'uPr',Pr);setU(PAB,'uPx',[1/POST.a0.w,1/POST.a0.h]);pass(PAB,POST.a1.b,POST.a1.w,POST.a1.h,{uSrc:POST.a0.t,uDepth:POST.dep})}
 const B=POST.bl;let src=POST.hdr.t,sw=W,sh=H;for(let i=0;i<B.length;i++){use(PDN);setU(PDN,'uPx',[1/sw,1/sh]);setU(PDN,'uFirst',i?0:1);pass(PDN,B[i].b,B[i].w,B[i].h,{uSrc:src});src=B[i].t;sw=B[i].w;sh=B[i].h}
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);for(let i=B.length-1;i>0;i--){use(PUP);setU(PUP,'uPx',[1/B[i].w,1/B[i].h]);setU(PUP,'uK',.62);pass(PUP,B[i-1].b,B[i-1].w,B[i-1].h,{uSrc:B[i].t})}gl.disable(gl.BLEND);
 const ry=POST.rays&&sunK>.01&&!ind;if(ry){use(PRAY);setU(PRAY,'uSp',sunS);setU(PRAY,'uK',sunK);pass(PRAY,POST.ray.b,POST.ray.w,POST.ray.h,{uDepth:POST.dep,uSrc:B[1].t})}
 use(PFIN);setU(PFIN,'uPx',[1/W,1/H]);setU(PFIN,'uExp',LIGHT.exp);setU(PFIN,'uAOn',aoOn?1:0);setU(PFIN,'uRays',ry?1:0);setU(PFIN,'uT',(t*60)%64);setU(PFIN,'uSat',sat);setU(PFIN,'uPr',Pr);pass(PFIN,null,OW,OH,{uSrc:POST.hdr.t,uAO:POST.a1.t,uBl:B[0].t,uRay:POST.ray.t,uDepth:POST.dep});
 for(let i=10;i<15;i++)on2(i,null);gl.activeTexture(gl.TEXTURE0);gl.depthMask(true);gl.enable(gl.DEPTH_TEST)}
// ---------- sky dome: repainted in 128 thin strips, about two seconds for the whole sky, while FS_SKY moves the picture with the wind in between
const SKYM={r:2048,n:128,i:0,t:0,old:0};
function skyInit(){SKYM.r=Q.ultra?3072:2048;const L=Math.floor(Math.log2(SKYM.r))+1;SKYM.tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,SKYM.tex);gl.texStorage2D(gl.TEXTURE_2D,L,POST.on?gl.RGBA16F:gl.RGBA8,SKYM.r,SKYM.r);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);SKYM.fb=fbOf(SKYM.tex);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null);bindUnit('uSkyT',gl.TEXTURE_2D,SKYM.tex)}
function skyStep(t){if(!(Math.abs(t-SKYM.t)<9))LIGHT.dirty=true; /* back after a long pause: paint the whole sky at once */const all=LIGHT.dirty,n=SKYM.n,r=SKYM.r;if(all){LIGHT.dirty=false;SKYM.i=0;SKYM.old=SKYM.t=t}else if(SKYM.i===0){SKYM.old=SKYM.t;SKYM.t=t}if(!N3.tex)makeNoise3();use(PSG);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_3D,N3.tex);gl.activeTexture(gl.TEXTURE0);setU(PSG,'uN3',1);setU(PSG,'uSun',SUN);setU(PSG,'uSunC',SUNC);setU(PSG,'uT',SKYM.t);setU(PSG,'uCloud',LIGHT.cloud);gl.bindFramebuffer(gl.FRAMEBUFFER,SKYM.fb);gl.viewport(0,0,r,r);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
 if(!all){gl.enable(gl.SCISSOR_TEST);gl.scissor(0,SKYM.i*r/n,r,r/n)}fullTri(PSG);gl.disable(gl.SCISSOR_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,null);SKYM.i=all?0:(SKYM.i+1)%n;SKYM.age=[t-SKYM.t,t-SKYM.old,SKYM.i?SKYM.i/n:1];if(SKYM.i===0){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,SKYM.tex);gl.generateMipmap(gl.TEXTURE_2D);gl.bindTexture(gl.TEXTURE_2D,null)}}
// ---------- the island as textures: heights, ground colour + grass mask, ground type
function islandTextures(){gl.activeTexture(gl.TEXTURE0);const h=new Float32Array(CN*CN),c=new Uint8Array(CN*CN*4);for(let j=0;j<CN;j++)for(let i=0;i<CN;i++){const k=j*CN+i;h[k]=HG[j*2*HN+i*2];for(let q=0;q<3;q++)c[k*4+q]=clamp(CG[k*3+q],0,1)*255;c[k*4+3]=GRS[k]*255}
 const mk=(f,fmt,ty,d,fl)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texImage2D(gl.TEXTURE_2D,0,f,CN,CN,0,fmt,ty,d);for(const p of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,fl);for(const p of[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);gl.bindTexture(gl.TEXTURE_2D,null);return t};
 bindUnit('uHgt',gl.TEXTURE_2D,mk(gl.R32F,gl.RED,gl.FLOAT,h,gl.NEAREST));bindUnit('uCol',gl.TEXTURE_2D,mk(gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,c,gl.LINEAR));bindUnit('uSplat',gl.TEXTURE_2D,mk(gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,SPL,gl.LINEAR));
 for(const P of[PM,PG]){use(P);setU(P,'uHalfW',HALF);setU(P,'uCell',CR)}use(PM);setU(PM,'uHalfW',HALF+CR/2)}
// ---------- grass: one shuffled tile of blades, repeated around the camera. Near blades bend in two parts, far ones are single triangles, fewer and wider
const GRASS={tile:8,n:9500,far:72,near:15,feet:new Float32Array(24),flowers:110,fnear:22,ffar:52};
function grassInit(){const N=GRASS.n,d=new Float32Array(N*9*8),f=new Float32Array(N*3*8);let o=0,q=0;srand(4242);for(let i=0;i<N;i++){const x=srnd()*GRASS.tile,z=srnd()*GRASS.tile,r=[srnd(),srnd(),srnd(),srnd()],w=srn(.008,.0155);
  for(const[s,t]of[[-w,0],[w,0],[w*.74,.5],[-w,0],[w*.74,.5],[-w*.74,.5],[-w*.74,.5],[w*.74,.5],[0,1]]){d.set([x,z,s,t,...r],o);o+=8}for(const[s,t]of[[-w*1.2,0],[w*1.2,0],[0,1]]){f.set([x,z,s,t,...r],q);q+=8}}
 const up=a=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);return b};GRASS.b=up(d);GRASS.bf=up(f);
 // flowers: 24 vertices close by (stem, five petals, centre), a three-vertex dot of colour further away
 const M=GRASS.flowers,a=new Float32Array(M*24*8),c=new Float32Array(M*3*8);o=q=0;for(let i=0;i<M;i++){const x=srnd()*GRASS.tile,z=srnd()*GRASS.tile,r=[srnd(),srnd(),srnd(),srnd()],pt=(s,t)=>{a.set([x,z,s,t,...r],o);o+=8},a0=r[2]*6.28;pt(-.0035,0);pt(.0035,0);pt(0,1);
  for(let k=0;k<5;k++){const g=a0+k*1.2566;pt(g,2);pt(g-.5,3);pt(g+.5,3)}for(const g of[0,1.57,3.14,0,3.14,4.71])pt(g,4.6);for(const g of[0,2.09,4.19]){c.set([x,z,a0+g,3.3,...r],q);q+=8}}
 GRASS.w=up(a);GRASS.wf=up(c)}
// the six people nearest to the camera press the grass down where they stand
function grassFeet(){const F=GRASS.feet.fill(0),e=CAM.eye,L=[];if(inLobby()){if(LOBBY.u)L.push([0,LOBBY.u])}else if(S)for(const u of S.units){if(u.state==='ship'||u.veh||u.dead&&S.t-u.deathT>RAG.time)continue;const d=Math.hypot(u.x-e[0],u.z-e[2]);if(d<34)L.push([d,u])}L.sort((a,b)=>a[0]-b[0]);for(let i=0;i<Math.min(6,L.length);i++){const u=L[i][1];F.set([u.x,u.y,u.z,u.dead||u.down?1.05:.55],i*4)}return F}
function drawGrass(VP){const T=GRASS.tile,F=GRASS.far*(Q.hi?1:.6),e=CAM.eye,i0=Math.floor((e[0]-F)/T),i1=Math.floor((e[0]+F)/T),j0=Math.floor((e[2]-F)/T),j1=Math.floor((e[2]+F)/T),L=[];
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=(i+.5)*T,z=(j+.5)*T,d=Math.hypot(x-e[0],z-e[2]);if(d>F+T*.7||Math.abs(x)>HALF-T*2||Math.abs(z)>HALF-T*2)continue;const gx=Math.round((x+HALF)/CR),gz=Math.round((z+HALF)/CR);let any=0;for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++)any|=GRS[(gz+b)*CN+gx+a];if(!any)continue;const y=ground(x,z);if(!frustumOK(VP,x-T/2,y-4,z-T/2,x+T/2,y+5,z+T/2))continue;L.push([d,i,j])}
 if(!L.length)return;L.sort((a,b)=>a[0]-b[0]);use(PG);setU(PG,'uMax',F);if(PG.U.uFoot)gl.uniform4fv(PG.U.uFoot.l,grassFeet());gl.disable(gl.CULL_FACE);let cur=null;
 for(const[d,i,j]of L){const nr=d<GRASS.near,b=nr?GRASS.b:GRASS.bf;if(b!==cur){cur=b;gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.vertexAttribPointer(PG.A.aP,4,gl.FLOAT,false,32,0);gl.vertexAttribPointer(PG.A.aD,4,gl.FLOAT,false,32,16)}
  const k=clamp(1.18-Math.pow(d/F,.5)*1.06,.12,1)*(Q.hi?1:.45);setU(PG,'uO',[i*T,j*T]);setU(PG,'uWide',Math.min(4.6,.94/Math.sqrt(k)*(1+d*.016)));gl.drawArrays(gl.TRIANGLES,0,Math.floor(GRASS.n*k)*(nr?9:3))}
 if(Q.hi){setU(PG,'uFlw',1);setU(PG,'uMax',GRASS.ffar);cur=null;for(const[d,i,j]of L){if(d>GRASS.ffar)break;const nr=d<GRASS.fnear,b=nr?GRASS.w:GRASS.wf;if(b!==cur){cur=b;gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.vertexAttribPointer(PG.A.aP,4,gl.FLOAT,false,32,0);gl.vertexAttribPointer(PG.A.aD,4,gl.FLOAT,false,32,16)}setU(PG,'uO',[i*T,j*T]);setU(PG,'uWide',1+d*.022);gl.drawArrays(gl.TRIANGLES,0,GRASS.flowers*(nr?24:3))}setU(PG,'uFlw',0)}
 gl.enable(gl.CULL_FACE)}
// the twelve lamps nearest to the camera; the furthest of them fades out, so none ever pops on or off
const LAMPD=new Float32Array(48);
function lampPick(){LAMPD.fill(0);if(!(LIGHT.lamp>.02))return LAMPD;const e=CAM.eye,L=[];for(const q of LAMPS.values()){const d=Math.hypot(q[0]-e[0],q[1]-e[1],q[2]-e[2]);if(d<130)L.push([d,q])}L.sort((a,b)=>a[0]-b[0]);const R=Math.min(130,L.length>12?L[12][0]:130);
 for(let i=0;i<Math.min(12,L.length);i++){const[d,q]=L[i],k=smooth(R,R*.72,d);LAMPD.set([q[0],q[1],q[2],q[3]*(k>.01?Math.max(k,q[3]<.5?.01:.5):0)],i*4)}return LAMPD}
// ---------- shadow cascades
// CSM.min: the smallest part, in metres, that still gets a shadow in each map
const NEAR=.1,FARZ=2400,CSM={m:[ID4,ID4,ID4],r:[13,48,185],min:[.11,.41,.81],on:false,n:0};
// LOD.px: parts of the map smaller than this many pixels are not drawn; LOD.room: furniture is drawn up to this distance from the house
const LOD={px:2.4,room:55};
function drawShadows(ctrs,rad,t){CSM.n++;gl.disable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.2,2);
 for(let k=0;k<3;k++){if(k===2&&CSM.on&&CSM.n%3&&CSM.r[2]===rad[2])continue;const SR=CSM.r[k]=rad[k],ctr=ctrs[k];let lv=M4.look(V3.add(ctr,V3.mul(SUN,420)),ctr);const tx=2*SR/SHR;lv[12]=Math.round(lv[12]/tx)*tx;lv[13]=Math.round(lv[13]/tx)*tx;const VP=CSM.m[k]=M4.mul(M4.ortho(-SR,SR,-SR,SR,1,1000),lv);
  gl.bindFramebuffer(gl.FRAMEBUFFER,shFB[k]);gl.viewport(0,0,SHR,SHR);gl.clear(gl.DEPTH_BUFFER_BIT);const near=[];for(const c of chunks.values()){if(!c.mesh)continue;if(Math.abs(c.cx-ctr[0])>SR*1.9+CH*.6||Math.abs(c.cz-ctr[2])>SR*1.9+CH*.6)continue;if(shadowOK(VP,c.cx-CH/2,c.ymin,c.cz-CH/2,c.cx+CH/2,c.ymax+8,c.cz+CH/2))near.push(c)}
  for(const P of[PS,PSL]){use(P);setU(P,'uVP',VP);setU(P,'uT',t);setU(P,'uWind',1);setU(P,'uEye',CAM.eye)}
  use(PS);for(const c of near){drawMesh(PS,c.mesh,ID4,null,partN(c.mesh,CSM.min[k]));if(k===0&&Q.ultra&&!PACE.cut&&Q.res>.8)for(const r of c.rooms)if(boxDist(CAM.eye,r.b)<4)drawMesh(PS,r.mesh,ID4,null,partN(r.mesh,CSM.min[1]))}drawDynamic(PS,true,ctr,SR,t);use(PSL);for(const c of near)drawMesh(PSL,c.leaf,ID4)}
 gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindFramebuffer(gl.FRAMEBUFFER,null);CSM.on=true}
// like frustumOK, but anything between the box and the sun still counts
function shadowOK(VP,x0,y0,z0,x1,y1,z1){let a=1e9,b=-1e9,c=1e9,d=-1e9;for(let i=0;i<8;i++){const x=i&1?x1:x0,y=i&2?y1:y0,z=i&4?z1:z0,X=VP[0]*x+VP[4]*y+VP[8]*z+VP[12],Y=VP[1]*x+VP[5]*y+VP[9]*z+VP[13];if(X<a)a=X;if(X>b)b=X;if(Y<c)c=Y;if(Y>d)d=Y}return a<1&&b>-1&&c<1&&d>-1}
const fxData=new Float32Array(7*6*400),ptData=new Float32Array(8*2000);
function frustumOK(VP,x0,y0,z0,x1,y1,z1){let o=[0,0,0,0,0,0];for(let i=0;i<8;i++){const x=i&1?x1:x0,y=i&2?y1:y0,z=i&4?z1:z0,cx=VP[0]*x+VP[4]*y+VP[8]*z+VP[12],cy=VP[1]*x+VP[5]*y+VP[9]*z+VP[13],cz=VP[2]*x+VP[6]*y+VP[10]*z+VP[14],w=VP[3]*x+VP[7]*y+VP[11]*z+VP[15];
 if(cx<-w)o[0]++;if(cx>w)o[1]++;if(cy<-w)o[2]++;if(cy>w)o[3]++;if(cz<-w)o[4]++;if(cz>w)o[5]++}return o.every(v=>v<8)}
function drawDynamic(P,shadow,ctr,SR,t){if(typeof drawParked==='function')drawParked(P,shadow,ctr,SR,CAM.eye);drawDoors(P,shadow,ctr,SR,CAM.eye);if(inLobby()){const u=LOBBY.u;if(u&&u.look&&(!u.look.model||modelReady(u.look)))drawUnit(P,u,LOBBY.t,shadow?2:0);return}if(!S)return;const p=S.p,e=CAM.eye;
 for(const u of S.units){if(u.state==='ship')continue;if(u.dead&&S.t-u.deathT>RAG.time)continue;const d=Math.hypot(u.x-e[0],u.z-e[2]);if(shadow?Math.hypot(u.x-ctr[0],u.z-ctr[2])>SR:d>380||(u.x-e[0])*CAM.fwd[0]+(u.y+1-e[1])*CAM.fwd[1]+(u.z-e[2])*CAM.fwd[2]<-3)continue;
  if(u===p&&!p.dead&&p.ads&&curGun(p)&&GUN[curGun(p).n].scope&&!p.air)continue;drawUnit(P,u,S.t,shadow?2:u===p||d<14?0:d<45?1:2)}
 for(const b of S.pieces){const far=Math.hypot(b.x0-e[0],b.z0-e[2]);if(shadow?far>120||Math.hypot(b.x0-ctr[0],b.z0-ctr[2])>SR+5:far>420||(b.x0-e[0])*CAM.fwd[0]+(b.y0-e[1])*CAM.fwd[1]+(b.z0-e[2])*CAM.fwd[2]<-7)continue;const age=S.t-b.born,sc=clamp(age/.35,.05,1);
  const f=b.flash&&S.t-b.flash<.08?1.12:1,hp=b.hp/b.max,tint=[f*(.75+.25*hp),f*(.75+.25*hp),f*(.78+.22*hp)];drawMesh(P,pieceMesh(b.kind,b.ed,far>(shadow?16:38)),pieceM(b,sc),tint)}
 drawVehicles(P,shadow,ctr,SR,e);if(typeof drawBuildFx==='function')drawBuildFx(P,shadow);
 for(const c of S.crates){if(Math.abs(c.x-e[0])>150||Math.abs(c.z-e[2])>150)continue;if(shadow&&Math.hypot(c.x-ctr[0],c.z-ctr[2])>SR)continue;drawMesh(P,c.open?MB.crateOpen:MB.crate,M4.trs(c.x,c.y,c.z,c.yaw,0,0,1,1,1))}
 if(!shadow)for(const l of S.loot){if(Math.abs(l.x-e[0])>110||Math.abs(l.z-e[2])>110)continue;const it=l.it,y=l.y+(l.settled?.45+Math.sin(t*2+l.x)*.08:.2),M=M4.trs(l.x,y,l.z,t*1.2+l.z,0,0,1,1,1);
  if(it.k==='gun'){const far=Math.hypot(l.x-e[0],l.z-e[2])>25,M2=M4.mul(M,M4.trs(0,0,-.15,0,0,0,1.25,1.25,1.25));drawMesh(P,(far?MB.wl:MB.w)[it.n],M2);const ac=(far?MB.accl:MB.acc)[it.n];if(ac)drawMesh(P,ac,M2,RAR[it.r].c)}
  else if(it.k==='food'){if(typeof drawFood==='function')drawFood(P,l,t,e)}
  else drawMesh(P,it.k==='med'?MB.med:it.k==='cell'?MB.cell:MB.wood,M)}
 if(!shadow)for(const r of S.rockets){if(r.grenade){drawMesh(P,MB.grenP,M4.trs(r.p[0],r.p[1],r.p[2],r.rot,r.rot*.7,0,1,1,1));continue}const d=V3.norm(r.v),yaw=Math.atan2(d[0],d[2]),pit=-Math.asin(clamp(d[1],-1,1));drawMesh(P,MB.rocketP,M4.trs(r.p[0],r.p[1],r.p[2],yaw,pit,0,1,1,1))}
 if(S.ship&&!(typeof drawDropShip==='function'&&(shadow?!!SHIPM.mesh:drawDropShip(P,t)))){const sh=S.ship,yaw=Math.atan2(sh.dx,sh.dz),M=M4.trs(sh.x,sh.y+10,sh.z,yaw,0,0,1,1,1);drawMesh(P,MB.ship,M);for(const s of[-1,1])drawMesh(P,MB.prop,M4.mul(M,M4.trs(s*11,-4,-2.2,0,0,t*20*s,1,1,1)))}}
function initRender(){const hf=gl.getExtension('EXT_color_buffer_float');gl.getExtension('OES_texture_float_linear');POST.on=!!hf;makeTextures(Q.hi?1024:512);makeLeaves(512);skyInit();grassInit()}
/* Keeps the frame rate up by drawing fewer pixels when the graphics card falls behind (the final pass scales back up).
   Changing level costs a hitch and can be seen, so it settles: down when most frames are slow, up only after a long good stretch, and
   each time a better level turns out too much it waits longer before trying again. The level is remembered for the next visit.
   levels: share of the full resolution, edge smoothing samples, and whether soft shading and light rays are drawn */
const PACE={levels:[[1,4,1],[.85,4,1],[.7,2,1],[.6,2,1],[.5,2,0]],i:0,frames:30,slow:.0205,good:.0178,wait:8,waitMax:240,again:20,hold:60,n:0,bad:0,acc:0,ok:0,upAt:-1e9,now:0,holdTo:0,top:0,cut:0};
function paceSet(i,save=true){const L=PACE.levels[i];PACE.i=i;PACE.n=PACE.bad=PACE.acc=PACE.ok=0;Q.res=L[0];PACE.cut=L[2]?0:1;if(Q.hi){POST.ms=L[1];POST.ao=POST.rays=!!L[2]}if(save)try{localStorage.setItem('uc_pace',i)}catch(_){}}
function paceLoad(){let i=0;try{i=+localStorage.getItem('uc_pace')}catch(_){}return Number.isInteger(i)&&i>=0&&i<PACE.levels.length?i:0}
function pace(dt){if(!POST.on||document.hidden||dt>.5)return;const P=PACE,last=P.levels.length-1;P.now+=dt;P.acc+=dt;if(dt>P.slow)P.bad++;if(++P.n<P.frames)return;
 const avg=P.acc/P.n,bad=P.bad/P.n,span=P.acc;P.n=P.bad=P.acc=0;if(P.now<P.holdTo)return;
 if(bad>.5){P.ok=0;if(P.i===0)P.top=avg;
  // fewer pixels did not help at all (a 30 Hz screen, power saving, or other programs hogging the computer): keep the better picture
  if(P.i===last){if(P.top&&avg>P.top*.9){paceSet(2);P.holdTo=P.now+P.hold}return}
  if(P.now-P.upAt<P.again)P.wait=Math.min(P.waitMax,P.wait*4);paceSet(Math.min(last,P.i+(avg>.03?2:1)));return}
 if(bad<.1&&avg<P.good){P.ok+=span;if(P.i>0&&P.ok>=P.wait){P.upAt=P.now;paceSet(P.i-1)}}else P.ok=0}
function render(t,dt){hiBudget=1;if(S&&typeof waterTick==='function')waterTick(Math.min(dt||.016,.1));if(S&&typeof buildFxTick==='function')buildFxTick(Math.min(dt||.016,.1));if(typeof dressQueue==='function')dressQueue();const OW=Math.max(1,Math.floor(cv.clientWidth*Q.scale)),OH=Math.max(1,Math.floor(cv.clientHeight*Q.scale)),rs=POST.on?Math.round(Q.res*20)/20:1,W=Math.max(1,Math.round(OW*rs)),H=Math.max(1,Math.round(OH*rs));if(cv.width!==OW||cv.height!==OH){cv.width=OW;cv.height=OH}if(POST.on)postSize(W,H);
 let nb=0;for(const c of chunks.values())if(c.dirty&&nb<2){buildChunk(c);nb++}
 const right=V3.norm(V3.cross(CAM.fwd,[0,1,0])),up=V3.cross(right,CAM.fwd),proj=M4.persp(CAM.fov,W/H,NEAR,FARZ),VP=M4.mul(proj,M4.look(CAM.eye,V3.add(CAM.eye,CAM.fwd))),R=S?S.ring:{x:0,z:0,r:1e5},stormV=[R.x,R.z,R.r];
 const playing=S&&!$('hud').hidden,lob=!playing&&inLobby()&&LOBBY.u,low=lob||playing&&S.p.state!=='ship',who=lob||playing&&S.p,p=low?[who.x,who.y+1,who.z]:CAM.eye,fl=V3.norm([CAM.fwd[0],0,CAM.fwd[2]]);
 const shadowOn=!playing||S.p.state!=='ship';
 if(shadowOn){const rad=low?[Q.hi?12:16,46,180]:[70,170,420],off=low?[5,28,110]:[150,220,380];drawShadows(off.map(o=>V3.add(p,V3.mul(fl,o))),rad,t)}
 skyStep(t);gl.bindFramebuffer(gl.FRAMEBUFFER,POST.on?POST.fb:null);gl.viewport(0,0,W,H);gl.clearColor(0,0,0,1);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const outside=playing&&Math.hypot(S.p.x-R.x,S.p.z-R.z)>R.r?1:0,exp=LIGHT.exp,flash=S&&S.boom?[S.boom.p[0],S.boom.p[1],S.boom.p[2],S.boom.t*160]:S&&S.flash?[S.flash.p[0],S.flash.p[1],S.flash.p[2],2.5]:[0,0,0,0];
 const cs=new Float32Array(48);CSM.m.forEach((m,i)=>cs.set(m,i*16));const ct=CSM.r.map(r=>2*r/SHR);
 const lp=lampPick();for(const P of LIT){if(P===PSG)continue;use(P);setU(P,'uNight',LIGHT.lamp||0);if(P.U.uLamp)gl.uniform4fv(P.U.uLamp.l,lp);setU(P,'uSun',SUN);setU(P,'uSunC',SUNC);setU(P,'uEye',CAM.eye);setU(P,'uT',t);setU(P,'uFog',(playing||lob?.00105:.0007)*LIGHT.fog);setU(P,'uExp',exp);setU(P,'uHDR',POST.on?1:0);setU(P,'uVP',VP);setU(P,'uStorm',stormV);setU(P,'uFlash',flash);setU(P,'uWind',1);if(P.U.uCS)gl.uniformMatrix4fv(P.U.uCS.l,false,cs);setU(P,'uCT',ct);setU(P,'uShOn',shadowOn?1:0)}
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.CULL_FACE);
 // solid world, nearest chunks first
 use(PM);setU(PM,'uAlpha',1);drawDynamic(PM,false,p,0,t);const vis=[];for(const c of chunks.values()){if(!c.mesh)continue;const dx=c.cx-CAM.eye[0],dz=c.cz-CAM.eye[2],d=dx*dx+dz*dz;if(d>2300*2300||!frustumOK(VP,c.cx-CH/2,c.ymin,c.cz-CH/2,c.cx+CH/2,c.ymax+30,c.cz+CH/2))continue;c._d=d;vis.push(c)}vis.sort((a,b)=>a._d-b._d);const mpp=LOD.px*2*Math.tan(CAM.fov/2)/H; // metres per metre of distance that make LOD.px pixels
 for(const c of vis)drawMesh(PM,c.mesh,ID4,null,partN(c.mesh,mpp*tileDist(CAM.eye,c)));
 if(PM.U.uIn){setU(PM,'uIn',1);for(const c of vis)for(const r of c.rooms){const d=boxDist(CAM.eye,r.b),b=r.b;if(d<LOD.room&&frustumOK(VP,b[0],b[1],b[2],b[3],b[4],b[5]))drawMesh(PM,r.mesh,ID4,null,partN(r.mesh,mpp*d*(d>0?2.5:1)))}setU(PM,'uIn',0)}
 if(Q.grass&&(playing||lob))drawGrass(VP);
 use(PL);const a2c=POST.on&&POST.ms>1;setU(PL,'uA2C',a2c?1:0);if(a2c)gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);gl.disable(gl.CULL_FACE);for(const c of vis)drawMesh(PL,c.leaf,ID4);gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
 // sky fills whatever is left
 const ty=Math.tan(CAM.fov/2);use(PSKY);gl.depthMask(false);setU(PSKY,'uF',CAM.fwd);setU(PSKY,'uR',V3.mul(right,ty*W/H));setU(PSKY,'uU',V3.mul(up,ty));setU(PSKY,'uStormIn',outside);setU(PSKY,'uAge',SKYM.age);fullTri(PSKY);gl.depthMask(true);
 // water
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);use(PW);if(typeof waterBind==='function')waterBind(PW);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,depthTex);setU(PW,'uDep',0);setU(PW,'uHalf',HALF);gl.bindBuffer(gl.ARRAY_BUFFER,waterBuf);gl.vertexAttribPointer(PW.A.aP,3,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,6);gl.enable(gl.CULL_FACE);
 // window glass, far to near; rooms behind it are already drawn, and the sun shines through it into them
 use(PM);setU(PM,'uGlass',1);gl.depthMask(false);for(let i=vis.length-1;i>=0;i--)if(vis[i].glass&&vis[i]._d<420*420)drawMesh(PM,vis[i].glass,ID4);gl.depthMask(true);setU(PM,'uGlass',0);
 if(S){// build preview
  if(playing&&S.build&&S.p.state==='ground'&&!S.p.dead){use(PM);setU(PM,'uAlpha',.42);gl.depthMask(false);const ok=S.p.mats>=BUILD.cost?[.6,1.6,2.2]:[2.2,.6,.6];for(const[k,at]of(typeof buildPlan==='function'?buildPlan(S.p,S.build):[[S.build,buildTarget(S.p,S.build).cell]])){const b=pieceBox(k,at.slice());if(pieceAt(k,b))continue;b.kind=k;drawMesh(PM,pieceMesh(k),pieceM(b,1),ok)}gl.depthMask(true);setU(PM,'uAlpha',1)}
  if(typeof drawVehGlass==='function'&&S.vehicles){use(PM);setU(PM,'uAlpha',.3);gl.depthMask(false);drawVehGlass(PM,CAM.eye);setU(PM,'uAlpha',1)}
  gl.depthMask(false);
  // particles: soft (alpha) then glowing (additive)
  let n=0;const P=S.parts;for(const add of[0,1]){const st=n;for(const q of P){if(q.add!==add||n>=2000)continue;const a=q.col[3]*Math.min(1,q.life/q.max*2),o=n*8,sz=q.size*(q.grow?1+(1-q.life/q.max)*3:1);ptData.set([q.p[0],q.p[1],q.p[2],q.col[0],q.col[1],q.col[2],a,q.drop?-sz:sz],o);n++}
   if(n>st){use(PP);setU(PP,'uVP',VP);setU(PP,'uK',add?(POST.on?5:1):clamp((SUNC[0]+SUNC[1])*.25+.12,.15,1.3));setU(PP,'uPH',H/(2*Math.tan(CAM.fov/2)));gl.bindBuffer(gl.ARRAY_BUFFER,dynBuf);gl.bufferData(gl.ARRAY_BUFFER,ptData.subarray(st*8,n*8),gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(PP.A.aP,3,gl.FLOAT,false,32,0);gl.vertexAttribPointer(PP.A.aC,4,gl.FLOAT,false,32,12);gl.vertexAttribPointer(PP.A.aS,1,gl.FLOAT,false,32,28);gl.blendFunc(gl.SRC_ALPHA,add?gl.ONE:gl.ONE_MINUS_SRC_ALPHA);gl.drawArrays(gl.POINTS,0,n-st)}}
  // tracers + loot beams (camera-facing quads, additive)
  let q=0;const e=CAM.eye,quad=(a,b,w,ca,cb)=>{if(q>=400)return;const d=V3.sub(b,a),tc=V3.sub(e,a),sd=V3.mul(V3.norm(V3.cross(d,tc)),w),o=q*42,P=[V3.sub(a,sd),V3.add(a,sd),V3.add(b,sd),V3.sub(b,sd)],C=[ca,ca,cb,cb];let k=o;for(const i of[0,1,2,0,2,3]){fxData[k++]=P[i][0];fxData[k++]=P[i][1];fxData[k++]=P[i][2];fxData[k++]=C[i][0];fxData[k++]=C[i][1];fxData[k++]=C[i][2];fxData[k++]=C[i][3]}q++};
  for(const tr of S.tracers){const a=Math.min(1,tr.t*16);quad(tr.a,tr.b,tr.w,[1,.8,.45,.0],[1,.86,.52,.9*a])}
  for(const l of S.loot){if(l.it.k!=='gun'||Math.abs(l.x-e[0])>90||Math.abs(l.z-e[2])>90)continue;const c=RAR[l.it.r].c,h=1.5+l.it.r*.8;quad([l.x,l.y,l.z],[l.x,l.y+h,l.z],.16,[c[0],c[1],c[2],.55],[c[0],c[1],c[2],0])}
  if(q){use(PFX);setU(PFX,'uVP',VP);setU(PFX,'uK',POST.on?4:1);gl.disable(gl.CULL_FACE);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.bindBuffer(gl.ARRAY_BUFFER,dynBuf);gl.bufferData(gl.ARRAY_BUFFER,fxData.subarray(0,q*42),gl.DYNAMIC_DRAW);gl.vertexAttribPointer(PFX.A.aP,3,gl.FLOAT,false,28,0);gl.vertexAttribPointer(PFX.A.aC,4,gl.FLOAT,false,28,12);gl.drawArrays(gl.TRIANGLES,0,q*6)}
  // storm wall
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.disable(gl.CULL_FACE);use(PST);setU(PST,'uC',S.arena?[S.arena.x,S.arena.z,S.arena.r,-Math.max(1,ground(S.arena.x,S.arena.z)+10)]:[R.x,R.z,R.r,360]); /* or the fence round an arena: a height below 0 means a low fence with its top there */gl.bindBuffer(gl.ARRAY_BUFFER,stormBuf.b);gl.vertexAttribPointer(PST.A.aP,3,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,stormBuf.n);
  gl.depthMask(true);gl.enable(gl.CULL_FACE)}
 gl.disable(gl.BLEND);
 if(POST.on){const sd=V3.dot(CAM.fwd,SUN),x=V3.dot(right,SUN)/(sd*ty*W/H),y=V3.dot(up,SUN)/(sd*ty);postRun(W,H,t,[x*.5+.5,y*.5+.5],sd>.05?smooth(.1,.75,sd)*.42:0,1.1,OW,OH);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)}
 return VP}
