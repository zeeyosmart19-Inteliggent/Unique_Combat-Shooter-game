// Turns motion-capture FBX files into Play/skins/anim/clips.{bin,json}: only how the joints turn, never the mesh or skin inside the file.
//   node Tools/anim/convert.mjs "<folder with the .fbx files>"
// Per frame (30 a second): 17 joint turns from the rest pose (quaternions, int16) and two places in millimetres (int16): the middle between
// the hip joints, and the base of the neck seen from there. skins/clips.js plays them on any character with that character's own bone lengths.
import fs from 'node:fs'; import path from 'node:path'; import { loadClip, mul, rotOnly, tr3 } from './fbx.mjs';
const dir = process.argv[2]; if (!dir) throw Error('usage: node Tools/anim/convert.mjs <folder>');
const FILES = { run: 'Running', reload: 'Reloading', strafe: 'Strafe', die: 'Dying', flip: 'Front Flip', house: 'House Dancing' }, FPS = 30;
const JOINTS = ['Hips', 'Spine2', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'];
const quat = m => { const [a, b, c] = [m[0], m[5], m[10]], t = a + b + c; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[6] - m[9]) / s, (m[8] - m[2]) / s, (m[1] - m[4]) / s, s / 4]; } else if (a > b && a > c) { const s = Math.sqrt(1 + a - b - c) * 2; q = [s / 4, (m[4] + m[1]) / s, (m[8] + m[2]) / s, (m[6] - m[9]) / s]; } else if (b > c) { const s = Math.sqrt(1 + b - a - c) * 2; q = [(m[4] + m[1]) / s, s / 4, (m[9] + m[6]) / s, (m[8] - m[2]) / s]; } else { const s = Math.sqrt(1 + c - a - b) * 2; q = [(m[8] + m[2]) / s, (m[9] + m[6]) / s, s / 4, (m[1] - m[4]) / s]; } return q; };
const out = [], meta = { fps: FPS, joints: JOINTS.length, stride: JOINTS.length * 4 + 6, clips: {} }; let at = 0;
for (const [id, name] of Object.entries(FILES)) {
  const c = loadClip(path.join(dir, name + '.fbx')), B = c.by, mid = (G, a, b) => [0, 1, 2].map(i => (G[a][12 + i] + G[b][12 + i]) / 2), bind = Object.fromEntries(Object.entries(B).filter(([, j]) => j.bind).map(([n, j]) => [n, j.bind]));
  const h0 = mid(bind, 'LeftUpLeg', 'RightUpLeg'), inv = Object.fromEntries(JOINTS.map(j => [j, tr3(rotOnly(bind[j]))])), n = Math.round(c.end * FPS) + 1; let prev = null, x0 = null, travel = null;
  meta.ref ||= { hip: h0[1] / 100, ankle: bind.LeftFoot[13] / 100, neck: (bind.Neck[13] - h0[1]) / 100 };
  for (let f = 0; f < n; f++) { const G = c.global(Math.min(c.end, f / FPS)), h = mid(G, 'LeftUpLeg', 'RightUpLeg'), k = [0, 1, 2].map(i => G.Neck[12 + i] - h[i]); x0 ||= h; travel = [h[0] - x0[0], h[2] - x0[2]];
    const Q = JOINTS.map((j, i) => { let q = quat(mul(rotOnly(G[j]), inv[j])); if (prev && q.reduce((s, v, e) => s + v * prev[i][e], 0) < 0) q = q.map(v => -v); return q; }); prev = Q;
    for (const q of Q) for (const v of q) out.push(Math.round(v * 32767)); for (const v of [h[0] - x0[0], h[1], h[2] - x0[2], ...k]) out.push(Math.round(v * 10)); }
  meta.clips[id] = { at, n, secs: +((n - 1) / FPS).toFixed(4), travel: travel.map(v => +(v / 100).toFixed(3)) }; at += n * meta.stride; }
const P = path.join(path.dirname(new URL(import.meta.url).pathname), '../../Play/skins/anim'); fs.writeFileSync(path.join(P, 'clips.bin'), Buffer.from(Int16Array.from(out).buffer)); fs.writeFileSync(path.join(P, 'clips.json'), JSON.stringify(meta, null, 1) + '\n'); console.log(meta, out.length * 2, 'bytes');
