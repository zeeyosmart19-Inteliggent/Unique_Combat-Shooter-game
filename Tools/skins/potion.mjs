// node Tools/skins/potion.mjs [path/to/stylized_fantasy_potion.glb]
// Converts the healing potion ("stylized fantasy potion" by sv1nks, CC BY 4.0, see Play/skins/models/CREDITS.md) for the game.
// Output in Play/skins/models: potion.bin (24-byte game vertices, then 16-bit UVs), potion.jpg (its colour texture) and potion.json.
// The model is centred on its base, scaled to POTION.height and simplified by vertex clustering (corners that share a small grid cell,
// facing and texture spot are merged) so dozens can lie around the map. Its shape and texture are otherwise unchanged.
// Every vertex is on bone 0, so the game draws it with the character shader as one rigid part (game/food.js).
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { readGLB, triangles } from './glb.mjs';
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..'), OUT = path.join(ROOT, 'Play/skins/models');
const SRC = process.argv[2] || path.join(os.homedir(), 'Downloads/stylized_fantasy_potion.glb'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'potion-'));
const POTION = { height: .32, max: 3000, cell: .004, uvq: 24, tex: 512 }; // metres tall (the large potion; smaller ones are drawn scaled); most triangles; first merge grid (it grows until the potion fits in max); texture spots per side; texture size

const G = readGLB(SRC), mat = G.J.materials[0], pb = mat.pbrMetallicRoughness || {};
if (!pb.baseColorTexture) throw new Error('the potion has no colour texture');
const T = triangles(G), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
for (const t of T) for (let i = 0; i < t.P.length; i++) { mn[i % 3] = Math.min(mn[i % 3], t.P[i]); mx[i % 3] = Math.max(mx[i % 3], t.P[i]) }
// stand it on its base: lowest point at y=0, centred in x and z
const k = POTION.height / (mx[1] - mn[1]), c = [(mn[0] + mx[0]) / 2, mn[1], (mn[2] + mx[2]) / 2], F = [];
for (const t of T) for (let i = 0; i < t.I.length; i++) { const q = t.I[i];
  F.push({ g: [0, 1, 2].map(a => (t.P[q * 3 + a] - c[a]) * k), n: [t.N[q * 3], t.N[q * 3 + 1], t.N[q * 3 + 2]], t: t.UV ? [t.UV[q * 2], t.UV[q * 2 + 1]] : [0, 0] }) }
// vertex clustering: merge corners in the same cell with the same main facing and texture spot; drop triangles that collapse
function cluster(F, cell, uvq) {
  const key = v => { const n = v.n, ax = Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : (Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2);
    return Math.floor(v.g[0] / cell) + ',' + Math.floor(v.g[1] / cell) + ',' + Math.floor(v.g[2] / cell) + '|' + ax + (n[ax] > 0 ? 1 : 0) + '|' + Math.floor(v.t[0] * uvq) + ',' + Math.floor(v.t[1] * uvq) };
  const C = new Map();
  for (const v of F) { const kk = key(v); let s = C.get(kk); if (!s) C.set(kk, s = { g: [0, 0, 0], n: [0, 0, 0], t: [0, 0], c: 0 }); for (let a = 0; a < 3; a++) { s.g[a] += v.g[a]; s.n[a] += v.n[a] } s.t[0] += v.t[0]; s.t[1] += v.t[1]; s.c++ }
  for (const s of C.values()) { const l = Math.hypot(...s.n) || 1; s.out = { g: s.g.map(x => x / s.c), n: s.n.map(x => x / l), t: [s.t[0] / s.c, s.t[1] / s.c] } }
  const out = [], seen = new Set();
  for (let i = 0; i < F.length; i += 3) { const ks = [key(F[i]), key(F[i + 1]), key(F[i + 2])]; if (ks[0] === ks[1] || ks[1] === ks[2] || ks[0] === ks[2]) continue;
    const id = [...ks].sort().join('#'); if (seen.has(id)) continue; seen.add(id); for (const kk of ks) out.push(C.get(kk).out) }
  return out }
let V = F, cell = POTION.cell; for (let i = 0; i < 16 && V.length / 3 > POTION.max; i++) { V = cluster(F, cell, POTION.uvq); cell *= 1.25 }
const n = V.length;
const uvOut = F.filter(v => v.t[0] < -.001 || v.t[0] > 1.001 || v.t[1] < -.001 || v.t[1] > 1.001).length; if (uvOut) console.warn(uvOut + ' corners have texture coordinates outside 0..1 (clamped)');
const ab = new ArrayBuffer(n * 24 + n * 4), f = new Float32Array(ab, 0, n * 6), i8 = new Int8Array(ab, 0, n * 24), u8 = new Uint8Array(ab, 0, n * 24), uv = new Uint16Array(ab, n * 24, n * 2);
V.forEach((v, j) => { const o = j * 6, b = j * 24; f[o] = v.g[0]; f[o + 1] = v.g[1]; f[o + 2] = v.g[2];
  for (let a = 0; a < 3; a++) { i8[b + 12 + a] = Math.round(v.n[a] * 127); u8[b + 16 + a] = 255 } u8[b + 20] = 0; u8[b + 21] = 0; u8[b + 22] = 0; u8[b + 23] = 255;
  uv[j * 2] = Math.round(Math.min(1, Math.max(0, v.t[0])) * 65535); uv[j * 2 + 1] = Math.round(Math.min(1, Math.max(0, v.t[1])) * 65535) });
fs.writeFileSync(path.join(OUT, 'potion.bin'), Buffer.from(ab));
// colour texture → jpg (sips is part of macOS)
const { bytes, mime } = G.image(G.J.textures[pb.baseColorTexture.index].source), src = path.join(TMP, 'c' + (mime === 'image/png' ? '.png' : '.jpg'));
fs.writeFileSync(src, bytes);
execFileSync('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '85', '-Z', String(POTION.tex), src, '--out', path.join(OUT, 'potion.jpg')], { stdio: 'ignore' });
const size = [0, 1, 2].map(a => +((mx[a] - mn[a]) * k).toFixed(3));
fs.writeFileSync(path.join(OUT, 'potion.json'), JSON.stringify({ n, uvOffset: n * 24, size, sourceTriangles: F.length / 3, source: G.J.asset.extras || null }, null, 1) + '\n');
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`potion: ${F.length / 3} → ${n / 3} triangles, ${size.join(' x ')} m, ${(ab.byteLength / 1024).toFixed(0)} KB + texture`);
