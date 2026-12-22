// node Tools/skins/ship.mjs [path/to/spaceship.glb]
// Converts the drop ship ("Spaceship" by Darren McNerney 3D, CC BY 4.0, see Play/skins/models/CREDITS.md) for the game.
// Output in Play/skins/models: ship.bin (24-byte game vertices, then 16-bit UVs), ship.jpg (its colour texture) and ship.json.
// Every vertex is on bone 0, so the game draws it with the character shader as one rigid part; parts that glow in the
// source's emissive map get palette slot 1 (the game's emissive material). Nothing else is changed: same shape, same texture.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { readGLB, triangles } from './glb.mjs';
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..'), OUT = path.join(ROOT, 'Play/skins/models');
const SRC = process.argv[2] || path.join(os.homedir(), 'Downloads/spaceship.glb'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ship-'));
const SHIP = { length: 60, glow: .35, tex: 1024 }; // metres nose to tail; emissive brightness that counts as a light; texture size

const G = readGLB(SRC), mat = G.J.materials[0], pb = mat.pbrMetallicRoughness;
// an embedded image → file on disk; sips (part of macOS) converts it
function imageFile(texIndex, ext) { const { bytes, mime } = G.image(G.J.textures[texIndex].source), src = path.join(TMP, 't' + texIndex + (mime === 'image/png' ? '.png' : '.jpg')); fs.writeFileSync(src, bytes); const dst = path.join(TMP, 't' + texIndex + '.' + ext); return { src, dst } }
// the emissive map, read as a small BMP so each vertex can look up whether it glows
function readBMP(texIndex) { const { src, dst } = imageFile(texIndex, 'bmp'), j = path.join(TMP, 'e.jpg');
  execFileSync('/usr/bin/sips', ['-s', 'format', 'jpeg', src, '--out', j], { stdio: 'ignore' }); execFileSync('/usr/bin/sips', ['-s', 'format', 'bmp', '-Z', '256', j, '--out', dst], { stdio: 'ignore' });
  const b = fs.readFileSync(dst), off = b.readUInt32LE(10), hs = b.readUInt32LE(14), w = b.readInt32LE(18), h0 = b.readInt32LE(22), bpp = b.readUInt16LE(28), h = Math.abs(h0), row = Math.ceil(w * bpp / 32) * 4;
  if (hs < 40 || ![24, 32].includes(bpp) || !(w > 0 && w <= 4096 && h > 0 && h <= 4096)) throw new Error('unreadable emissive map');
  return (u, v) => { const x = Math.min(w - 1, Math.max(0, Math.floor((u % 1 + 1) % 1 * w))), y = Math.min(h - 1, Math.max(0, Math.floor((v % 1 + 1) % 1 * h))), sy = h0 > 0 ? h - 1 - y : y, o = off + sy * row + x * bpp / 8; return (b[o] + b[o + 1] + b[o + 2]) / 765 } }
const glowAt = mat.emissiveTexture ? readBMP(mat.emissiveTexture.index) : () => 0;

// geometry: centre it, scale to SHIP.length along z
const T = triangles(G), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
for (const t of T) for (let i = 0; i < t.P.length; i++) { mn[i % 3] = Math.min(mn[i % 3], t.P[i]); mx[i % 3] = Math.max(mx[i % 3], t.P[i]) }
const c = mn.map((m, i) => (m + mx[i]) / 2), k = SHIP.length / (mx[2] - mn[2]), V = [];
for (const t of T) for (let i = 0; i < t.I.length; i++) { const q = t.I[i], uv = t.UV ? [t.UV[q * 2], t.UV[q * 2 + 1]] : [0, 0];
  V.push({ p: [0, 1, 2].map(a => (t.P[q * 3 + a] - c[a]) * k), n: [t.N[q * 3], t.N[q * 3 + 1], t.N[q * 3 + 2]], uv }) }
const n = V.length, ab = new ArrayBuffer(n * 24 + n * 4), f = new Float32Array(ab, 0, n * 6), i8 = new Int8Array(ab, 0, n * 24), u8 = new Uint8Array(ab, 0, n * 24), uv = new Uint16Array(ab, n * 24, n * 2);
let lit = 0;
for (let tri = 0; tri < n; tri += 3) { // a triangle glows if the emissive map is bright at its centre
  const cu = (V[tri].uv[0] + V[tri + 1].uv[0] + V[tri + 2].uv[0]) / 3, cv = (V[tri].uv[1] + V[tri + 1].uv[1] + V[tri + 2].uv[1]) / 3, g = glowAt(cu, cv) > SHIP.glow ? 1 : 0; lit += g;
  for (let j = tri; j < tri + 3; j++) { const v = V[j], o = j * 6, b = j * 24; f[o] = v.p[0]; f[o + 1] = v.p[1]; f[o + 2] = v.p[2];
    for (let a = 0; a < 3; a++) { i8[b + 12 + a] = Math.round(v.n[a] * 127); u8[b + 16 + a] = 255 } u8[b + 20] = g; u8[b + 21] = 0; u8[b + 22] = 0; u8[b + 23] = 255;
    uv[j * 2] = Math.round(Math.min(1, Math.max(0, v.uv[0])) * 65535); uv[j * 2 + 1] = Math.round(Math.min(1, Math.max(0, v.uv[1])) * 65535) } }
fs.writeFileSync(path.join(OUT, 'ship.bin'), Buffer.from(ab));
// colour texture → jpg
const { src } = imageFile(pb.baseColorTexture.index, 'jpg');
execFileSync('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', '-Z', String(SHIP.tex), src, '--out', path.join(OUT, 'ship.jpg')], { stdio: 'ignore' });
const size = [0, 1, 2].map(a => +((mx[a] - mn[a]) * k).toFixed(2));
fs.writeFileSync(path.join(OUT, 'ship.json'), JSON.stringify({ n, uvOffset: n * 24, size, glowTris: lit, source: G.J.asset.extras || null }, null, 1) + '\n');
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`ship: ${n / 3} triangles (${lit} glowing), ${size.join(' x ')} m, ${(ab.byteLength / 1024).toFixed(0)} KB + texture`);
