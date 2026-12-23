'use strict';
/* The player's own character in the menu: stands on the island wearing what is chosen in the locker, and now and then does something.
   Browser only. The rest of the menu is ordinary page elements on top of the picture. */
const LOBBY={spot:[0,-30,2.2],dist:3.9,eye:1.32,look:1.0,fov:.62,side:.56,sway:.05, // where [x, z, direction the camera looks]; camera distance, height and what it looks at (m); side: how far right of the middle (1 = edge)
 gap:[7,13],acts:['wave','salute','flex','clap','groove','shrug','stomp'],u:null,key:'',next:0,t:0};
const inLobby=()=>WORLD_READY&&(!S||S.over&&$('hud').hidden);
function lobbyUnit(t){const L=LOBBY,key=LK.outfit+'|'+(LK.mask||'');if(!L.u){const[x,z]=L.spot;L.u={quiet:true,look:null,anim:{ph:0,swing:0,kick:0},state:'ground',vx:0,vz:0,x,z,y:ground(x,z),yaw:0,pitch:0,crouch:false,air:false,dead:false,slots:[{n:'pickaxe'}],cur:0,ads:false,chan:null,hp:100,sh:0,lastHit:-9}}
 if(key!==L.key){const first=!L.key;L.key=key;if(L.u.look)freeLook(L.u.look);L.u.look=makeLook(LK.outfit,true);L.u.look.mask=LK.mask||null;if(!first&&t-L.t<1)L.next=Math.min(L.next,t+.6)}
 const u=L.u;if(!u.emo||t-L.t>2){u.emo={id:'ease',yaw:u.yaw};L.next=t+rnd(1.2,2.5)}else if(t>L.next){const calm=u.emo.id==='ease'||u.emo.id==='hips';if(calm){const id=pick(L.acts);u.emo={id,yaw:u.yaw};L.next=t+(EMOTES[emoteAt(id)].dur||7)}else{u.emo={id:Math.random()<.5?'ease':'hips',yaw:u.yaw};L.next=t+rnd(...L.gap)}}
 L.t=t;return u}
// the camera: the person stands to the right of the menu; narrow windows move them towards the middle
function lobbyCam(t){const L=LOBBY,u=lobbyUnit(t),a=L.spot[2]+(SET.reducedMotion?0:Math.sin(t*.17)*L.sway),f=[Math.sin(a),0,Math.cos(a)],r=[-f[2],0,f[0]],asp=cv.clientWidth/Math.max(1,cv.clientHeight),off=L.side*Math.tan(L.fov/2)*asp*L.dist;
 const eye=[u.x-f[0]*L.dist-r[0]*off,0,u.z-f[2]*L.dist-r[2]*off];eye[1]=Math.max(u.y+L.eye,ground(eye[0],eye[2])+.5);u.yaw=u.emo.yaw=L.spot[2]+Math.PI+.12;const to=V3.norm([f[0]*L.dist,u.y+L.look-eye[1],f[2]*L.dist]);return{eye,fwd:to,fov:L.fov}}
