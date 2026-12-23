// Reads motion-capture FBX files (binary, Mixamo skeleton). Data only: nothing inside a file is ever run, and sizes are capped.
import fs from 'node:fs'; import zlib from 'node:zlib';
export function readFbx(p) {
  const b = fs.readFileSync(p); if (b.toString('latin1', 0, 18) !== 'Kaydara FBX Binary') throw Error(p + ' is not a binary FBX file');
  const big = b.readUInt32LE(23) >= 7500;
  const prop = o => { const t = String.fromCharCode(b[o++]);
    if (t === 'Y') return [b.readInt16LE(o), o + 2]; if (t === 'C' || t === 'B') return [b[o], o + 1]; if (t === 'I') return [b.readInt32LE(o), o + 4];
    if (t === 'F') return [b.readFloatLE(o), o + 4]; if (t === 'D') return [b.readDoubleLE(o), o + 8]; if (t === 'L') return [Number(b.readBigInt64LE(o)), o + 8];
    if (t === 'S' || t === 'R') { const n = b.readUInt32LE(o); return [t === 'S' ? b.toString('utf8', o + 4, o + 4 + n) : null, o + 4 + n]; }
    const n = b.readUInt32LE(o), enc = b.readUInt32LE(o + 4), len = b.readUInt32LE(o + 8), sz = { f: 4, i: 4, b: 1, c: 1, d: 8, l: 8 }[t]; if (!sz || n * sz > 1 << 27) throw Error('bad FBX array');
    let d = b.subarray(o + 12, o + 12 + len); if (enc) d = zlib.inflateSync(d, { maxOutputLength: 1 << 27 }); const a = new Array(n);
    for (let i = 0; i < n; i++) a[i] = t === 'f' ? d.readFloatLE(i * 4) : t === 'd' ? d.readDoubleLE(i * 8) : t === 'i' ? d.readInt32LE(i * 4) : t === 'l' ? Number(d.readBigInt64LE(i * 8)) : d[i];
    return [a, o + 12 + len]; };
  const node = o => { const u = k => big ? Number(b.readBigUInt64LE(o + k * 8)) : b.readUInt32LE(o + k * 4), end = u(0), np = u(1); let q = o + (big ? 24 : 12); if (!end) return [null, q + 1];
    const nl = b[q++], name = b.toString('latin1', q, q + nl); q += nl; const P = [], C = []; for (let i = 0; i < np; i++) { const [v, x] = prop(q); P.push(v); q = x; } while (q < end) { const [c, x] = node(q); q = x; if (!c) break; C.push(c); } return [{ name, P, C }, end]; };
  const R = []; let o = 27; while (o < b.length - 200) { const [n, x] = node(o); if (!n) break; R.push(n); o = x; } return R;
}
// 4x4 column-major helpers
export const mul = (a, b) => { const r = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) r[i * 4 + j] = a[j] * b[i * 4] + a[4 + j] * b[i * 4 + 1] + a[8 + j] * b[i * 4 + 2] + a[12 + j] * b[i * 4 + 3]; return r; };
export const rotOnly = m => { const r = m.slice(); for (let c = 0; c < 3; c++) { const l = Math.hypot(r[c * 4], r[c * 4 + 1], r[c * 4 + 2]); for (let k = 0; k < 3; k++) r[c * 4 + k] /= l; } r[12] = r[13] = r[14] = 0; return r; };
export const tr3 = m => [0, 4, 8, 12, 1, 5, 9, 13, 2, 6, 10, 14, 3, 7, 11, 15].map(i => m[i]);
const euler = ([x, y, z]) => { const d = Math.PI / 180, [cx, sx, cy, sy, cz, sz] = [Math.cos(x * d), Math.sin(x * d), Math.cos(y * d), Math.sin(y * d), Math.cos(z * d), Math.sin(z * d)];
  return [cy * cz, cy * sz, -sy, 0, sx * sy * cz - cx * sz, sx * sy * sz + cx * cz, sx * cy, 0, cx * sy * cz + sx * sz, cx * sy * sz - sx * cz, cx * cy, 0, 0, 0, 0, 1]; }; // Rz*Ry*Rx
// joints by name with their bind matrices, and global(t): every joint's world matrix at time t (centimetres)
export function loadClip(file) {
  const R = readFbx(file), top = k => R.find(n => n.name === k), O = top('Objects').C, CN = top('Connections').C.map(c => c.P), kid = (n, k) => n.C.find(c => c.name === k), byId = new Map(O.map(n => [n.P[0], n]));
  const J = new Map(); for (const n of O) if (n.name === 'Model' && /^mixamorig/.test(n.P[1])) { const props = Object.fromEntries((kid(n, 'Properties70')?.C || []).map(p => [p.P[0], p.P.slice(4)])), v = k => (props[k] || [0, 0, 0]).slice(0, 3);
    J.set(n.P[0], { name: n.P[1].split('\0')[0].replace('mixamorig:', ''), pre: euler(v('PreRotation')), T: v('Lcl Translation'), R: v('Lcl Rotation'), parent: null, cur: {} }); }
  for (const [k, a, b] of CN) if (k === 'OO' && J.has(a) && J.has(b)) J.get(a).parent = J.get(b);
  const nodeOf = new Map(); for (const [k, a, b, p] of CN) if (k === 'OP' && byId.get(a)?.name === 'AnimationCurveNode' && J.has(b)) nodeOf.set(a, [J.get(b), p]);
  let end = 0; for (const [k, a, b, p] of CN) { if (k !== 'OP' || byId.get(a)?.name !== 'AnimationCurve' || !nodeOf.has(b)) continue; const [j, w] = nodeOf.get(b), n = byId.get(a), t = kid(n, 'KeyTime').P[0].map(x => x / 46186158000), v = kid(n, 'KeyValueFloat').P[0]; (j.cur[w] ||= [])['XYZ'.indexOf(p.at(-1))] = [t, v]; end = Math.max(end, t.at(-1)); }
  for (const [k, a, b] of CN) if (k === 'OO' && J.has(a) && byId.get(b)?.name === 'Deformer' && kid(byId.get(b), 'TransformLink')) J.get(a).bind = kid(byId.get(b), 'TransformLink').P[0];
  const at = (c, t, d) => { if (!c) return d; const [T, V] = c; if (t <= T[0]) return V[0]; let i = 1; while (i < T.length - 1 && T[i] < t) i++; const k = Math.min(1, (t - T[i - 1]) / (T[i] - T[i - 1])); let a = V[i - 1], b = V[i]; return a + (b - a) * k; };
  const L = [...J.values()], by = Object.fromEntries(L.map(j => [j.name, j]));
  const global = t => { const G = new Map(), g = j => { if (G.has(j)) return G.get(j); const c = j.cur, T = [0, 1, 2].map(i => at(c['Lcl Translation']?.[i], t, j.T[i])), E = [0, 1, 2].map(i => at(c['Lcl Rotation']?.[i], t, j.R[i])), m = mul(j.pre, euler(E)); m[12] = T[0]; m[13] = T[1]; m[14] = T[2]; const r = j.parent ? mul(g(j.parent), m) : m; G.set(j, r); return r; }; return Object.fromEntries(L.map(j => [j.name, g(j)])); };
  return { by, end, global };
}
