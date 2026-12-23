'use strict';
/* Editing a build piece after it is up (G): each press gives it the next shape. Shared by the browser and the server.
   Walls get a door, a window or half height; cover a gap or half height; floors a hatch or one of four halves; ramps and roofs turn.
   A shape with a hole stays one piece (one health bar, one owner), but its solid becomes several boxes (b.parts), each pointing back to it. */
const EDITS={
 1:[{n:'Wall'},{n:'Door',hole:[-.7,.7,0,2.35]},{n:'Window',hole:[-.85,.85,1,2.2]},{n:'Half wall',h:1.5}],
 5:[{n:'Cover'},{n:'Cover with a gap',hole:[-.7,.7,0,1.3]},{n:'Low cover',h:.7}],
 2:[{n:'Floor'},{n:'Floor with a hatch',hatch:.85},{n:'Half floor',half:0},{n:'Half floor',half:1},{n:'Half floor',half:2},{n:'Half floor',half:3}]};
const PIECEH={1:3,5:1.3};
const pieceStates=b=>b.kind===3?4:b.kind===4?2:EDITS[b.kind].length;
const pieceState=b=>b.kind===3?b.dir||0:b.kind===4?b.ax||0:b.ed||0;
const pieceShape=b=>b.kind===3?'Ramp turned':b.kind===4?'Roof turned':EDITS[b.kind][b.ed||0].n;
// the boxes that make up a piece of this shape, or null when it is one plain box
function pieceParts(b,E){const cx=(b.x0+b.x1)/2,cz=(b.z0+b.z1)/2,out=[],add=(x0,x1,y0,y1,z0,z1)=>out.push({x0,x1,y0,y1,z0,z1,t:0,piece:true,part:b});
 if(E.hole){const[a,c,lo,hi]=E.hole,H=PIECEH[b.kind],along=b.x1-b.x0>b.z1-b.z0,w=(p,q,y0,y1)=>{if(q-p<.01||y1-y0<.01)return;if(along)add(cx+p,cx+q,b.y0+y0,b.y0+y1,b.z0,b.z1);else add(b.x0,b.x1,b.y0+y0,b.y0+y1,cz+p,cz+q)};w(-2,a,0,H);w(c,2,0,H);w(a,c,0,lo);w(a,c,hi,H);return out}
 if(E.hatch){const h=E.hatch;add(b.x0,b.x1,b.y0,b.y1,b.z0,cz-h);add(b.x0,b.x1,b.y0,b.y1,cz+h,b.z1);add(b.x0,cx-h,b.y0,b.y1,cz-h,cz+h);add(cx+h,b.x1,b.y0,b.y1,cz-h,cz+h);return out}
 if(E.half!=null){const k=E.half;add(k===1?cx:b.x0,k===3?cx:b.x1,b.y0,b.y1,k===0?cz:b.z0,k===2?cz:b.z1);return out}return null}
// give a piece that is standing (or one just received from the server) shape number s
function setPiece(b,s){const n=pieceStates(b);if(!Number.isInteger(s)||s<0||s>=n||b.dead)return false;
 if(b.kind===3){b.dir=s;return true}if(b.kind===4){b.ax=s;b.dir=s;return true}
 sDel(b);b.dead=false;b.parts=null;b.ed=s;const E=EDITS[b.kind][s];if(PIECEH[b.kind])b.y1=b.y0+(E.h||PIECEH[b.kind]);
 const P=pieceParts(b,E);if(P){b.parts=P;for(const q of P)sAdd(q)}else sAdd(b);return true}
const mayEdit=(u,b)=>!!b&&!b.dead&&(b.owner===u||b.mine===true&&u===S.p||typeof ally==='function'&&ally(u,b.owner));
// the piece of yours you are looking at; looking through its door or window counts too
function editTarget(u){const o=S.camEye||eyeOf(u),d=camFwd(u),max=BUILD.reach+(S.camBack||0),r=cast(o,d,max,u);let best=r.what&&r.what.piece?r.what:null,t=r.t+.4;
 for(const b of S.pieces)if(b.parts&&mayEdit(u,b)){const h=rayAABB(o,d,b,max);if(h&&h[0]<t){t=h[0];best=b}}if(mayEdit(u,best))return best;
 // nothing right under the crosshair: the piece most in front of you, close by
 let bd=.6;best=null;for(const b of S.pieces){if(!mayEdit(u,b))continue;const v=[clamp(u.x,b.x0,b.x1)-u.x,(b.y0+b.y1)/2-u.y-1.4,clamp(u.z,b.z0,b.z1)-u.z],l=V3.len(v);if(l>4.5)continue;const c=[(b.x0+b.x1)/2-u.x,v[1],(b.z0+b.z1)/2-u.z],k=V3.dot(V3.norm(c),d)-l*.03;if(k>bd){bd=k;best=b}}return best}
