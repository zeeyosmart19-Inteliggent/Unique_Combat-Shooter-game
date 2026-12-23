// Browser-game checks that need no browser: scripts parse, data is valid, settings are sanitised, progression rules hold.
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import assert from 'node:assert/strict';
const play = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'Play');
const html = fs.readFileSync(path.join(play, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)">/g)].map(m => m[1]);
assert.ok(scripts.length > 10, 'page loads its scripts');
for (const s of scripts) new vm.Script(fs.readFileSync(path.join(play, s), 'utf8'), { filename: s });
// classic scripts share one global scope, so a name declared twice stops the second file from loading
new vm.Script(scripts.map(s => fs.readFileSync(path.join(play, s), 'utf8').replace(/^'use strict';/, '')).join('\n;\n'), { filename: 'all-scripts' });
// two functions with one name load without an error, and the later one silently replaces the other (this once muted footsteps)
{ const seen = new Map(), twice = [];
  for (const s of scripts) for (const [, f] of fs.readFileSync(path.join(play, s), 'utf8').matchAll(/^(?:async )?function (\w+)/gm)) { if (seen.has(f) && s !== 'game/gunmodels.js' /* swaps in the detailed guns on purpose */) twice.push(`${f} in ${seen.get(f)} and ${s}`); seen.set(f, s); }
  assert.deepEqual(twice, []); }
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(play, 'game/config.js'), 'utf8') +
  ';this.api={validateConfig,cleanSettings,canonKey,applyMatch,dailyQuests,DEFAULTS,MODES,LIGHTING}', ctx);
const { api } = ctx, plain = v => JSON.parse(JSON.stringify(v)); let n = 0;
const t = (name, fn) => { fn(); n++; };
t('data is valid', () => assert.deepEqual(plain(api.validateConfig()), []));
t('bad saves are clamped', () => {
  const s = api.cleanSettings({ sens: 99, fov: 'wide', mode: 'nope', light: 'x', flash: -3, bots: NaN, keys: { forward: 's' } });
  assert.equal(s.sens, 3); assert.equal(s.fov, api.DEFAULTS.fov); assert.equal(s.mode, 'solo'); assert.equal(s.light, 'day');
  assert.equal(s.flash, 0); assert.equal(s.bots, api.DEFAULTS.bots); assert.equal(s.keys.forward, 'w', 'clashing keys rejected');
  assert.deepEqual(plain(api.cleanSettings(null)), plain(api.DEFAULTS));
});
t('rebinding maps the new key and releases the old', () => {
  const keys = { ...plain(api.DEFAULTS.keys), forward: 'z' };
  assert.equal(api.canonKey('z', keys), 'w'); assert.equal(api.canonKey('w', keys), 'unbound:w'); assert.equal(api.canonKey('1', keys), '1');
});
const match = { mode: 'solo', win: true, place: 1, kills: 4, dmg: 600, secs: 400, crates: 3, built: 12, heads: 3, revives: 0, weapons: { ar: { shots: 10, hits: 5, dmg: 200, elims: 2 } } };
t('daily quests are stable for a day', () => {
  assert.deepEqual(plain(api.dailyQuests('Mon')), plain(api.dailyQuests('Mon')));
  assert.equal(new Set(api.dailyQuests('Mon').map(q => q.id)).size, 3);
});
t('rewards are paid once', () => {
  const blank = { totals: { matches: 0, wins: 0, top10: 0, kills: 0, dmg: 0, secs: 0, crates: 0, built: 0, heads: 0, revives: 0 }, weapons: {}, day: '', quests: {}, done: [], unlocked: [], history: [] };
  const a = api.applyMatch(blank, match, 'Mon'); assert.ok(a.xp > 0); assert.equal(blank.totals.matches, 0, 'input untouched');
  const b = api.applyMatch(a.career, match, 'Mon'), c = api.applyMatch(b.career, match, 'Mon');
  assert.equal(c.xp, 0, 'finished quests and achievements do not pay again'); assert.equal(c.career.weapons.ar.shots, 30);
});
// converted characters and masks: every file the catalogue names exists, every detail level fits its file, credits are complete
t('character and mask files match the catalogue', () => {
  const dir = path.join(play, 'skins/models'), cat = JSON.parse(fs.readFileSync(path.join(dir, 'catalog.json'), 'utf8'));
  assert.ok(cat.skins.length >= 7 && cat.masks.length >= 6, 'all characters and masks converted');
  for (const s of cat.skins) {
    const size = fs.statSync(path.join(dir, s.file)).size; assert.ok(fs.statSync(path.join(dir, s.tex)).size > 10000, s.id + ' texture');
    for (const [off, cnt, uv] of s.lods) { assert.ok(cnt % 3 === 0 && cnt > 0, s.id + ' whole triangles'); assert.ok(off + cnt * 24 <= size && uv + cnt * 4 <= size, s.id + ' level inside its file') }
    assert.ok(s.lods[0][1] / 3 <= 90000 && s.lods[2][1] / 3 <= 12000, s.id + ' triangle budget');
    for (const k of ['title', 'author', 'url', 'license']) assert.ok(s.credit[k], s.id + ' credit ' + k);
  }
  const mb = fs.statSync(path.join(dir, 'masks.bin')).size; for (const m of cat.masks) { assert.ok(m.price > 0); assert.ok(m.lod[0] + m.lod[1] * 24 <= mb, m.id + ' inside masks.bin') }
  assert.ok(cat.maskCredit && cat.maskCredit.license, 'mask credit');
  assert.ok(fs.existsSync(path.join(dir, 'CREDITS.md')), 'credits file');
});
// the outfit list and shop prices: the default is a soldier and free, everything else costs credits, bots pick valid looks
t('skins, default soldier and shop prices', () => {
  const c = vm.createContext({ Math }); vm.runInContext('const OUTFITS=[{id:"coast",shirt:[1,1,1]},{id:"dune"}];' + fs.readFileSync(path.join(dir2(), 'catalog.js'), 'utf8') + ';' + fs.readFileSync(path.join(play, 'game/modeloutfits.js'), 'utf8') +
    ';this.r={ids:MODEL_OUTFITS.map(o=>o.id),def:DEFAULT_MODEL,prices:MODEL_OUTFITS.map(skinPrice),bots:Array.from({length:200},botOutfit),masks:Array.from({length:200},botMask),ok:maskOK("gasmask")&&!maskOK("nope")}', c);
  const r = c.r; assert.equal(r.ids[0], 'm_sentinel', 'a soldier is first'); assert.equal(r.def, 'm_sentinel'); assert.equal(r.prices[0], 0, 'default is free');
  assert.ok(r.prices.slice(1).every(p => p >= 1200), 'other skins cost credits');
  const known = new Set([...r.ids, 'coast', 'dune']); assert.ok(r.bots.every(id => known.has(id)), 'bots wear real outfits'); assert.ok(r.bots.every(id => r.ids.includes(id)), 'every bot wears a 3D character'); assert.ok(new Set(r.bots).size === r.ids.length, 'all characters are used');
  assert.ok(r.masks.every(m => m === null || typeof m === 'string')); assert.ok(r.ok, 'mask ids are checked');
});
function dir2() { return path.join(play, 'skins/models') }
// accuracy rule (shared with the server): the first shot is tighter than a long burst
t('first shot is the most accurate', () => {
  const src = fs.readFileSync(path.join(play, 'game/game.js'), 'utf8'), m = src.match(/const BLOOM=(\{[^}]+\})/); assert.ok(m, 'BLOOM settings');
  const B = vm.runInNewContext('(' + m[1] + ')'), mult = heat => B.first + (1 - B.first + B.max) * Math.min(1, heat);
  assert.ok(mult(0) < 1 && mult(1) > 1.4, 'first shot tighter, a hot gun looser'); assert.ok(B.cool > 1, 'heat cools within a second or so');
});
// the drop ship: converted files exist and agree, and its credit is listed
t('drop ship files and credit', () => {
  const dir = path.join(play, 'skins/models'), J = JSON.parse(fs.readFileSync(path.join(dir, 'ship.json'), 'utf8'));
  assert.equal(fs.statSync(path.join(dir, 'ship.bin')).size, J.n * 28, 'vertices and UVs fill ship.bin'); assert.ok(J.n % 3 === 0 && J.uvOffset === J.n * 24);
  assert.ok(fs.statSync(path.join(dir, 'ship.jpg')).size > 1000, 'texture'); assert.ok(/CC-BY-4\.0/.test(J.source.license), 'licence recorded');
  assert.ok(/Darren McNerney/.test(fs.readFileSync(path.join(dir, 'CREDITS.md'), 'utf8')), 'credited'); assert.ok(html.includes('skins/dropship.js'), 'loaded by the page');
});
// food: the potion files agree and are credited; bigger food heals more; every skin carries its own body measurements
t('potions and fruit heal by size, potion credited, every skin has its rig', () => {
  const dir = dir2(), J = JSON.parse(fs.readFileSync(path.join(dir, 'potion.json'), 'utf8'));
  assert.equal(fs.statSync(path.join(dir, 'potion.bin')).size, J.n * 28, 'vertices and UVs fill potion.bin'); assert.ok(J.n % 3 === 0 && J.n / 3 <= 3000, 'small enough to place many');
  assert.ok(fs.statSync(path.join(dir, 'potion.jpg')).size > 1000, 'texture'); assert.ok(/CC-BY-4\.0/.test(J.source.license), 'licence recorded');
  assert.ok(/sv1nks/.test(fs.readFileSync(path.join(dir, 'CREDITS.md'), 'utf8')), 'credited'); assert.ok(html.includes('game/food.js'), 'loaded by the page');
  const src = fs.readFileSync(path.join(play, 'game/game.js'), 'utf8'), F = vm.runInNewContext('(' + src.match(/const FOOD=(\{[\s\S]*?\}\});/)[1] + ')');
  const pot = ['potS', 'potM', 'potL'].map(n => F[n]); assert.ok(pot.every((p, i) => !i || (p.s > pot[i - 1].s && p.hp > pot[i - 1].hp)), 'a bigger potion heals more');
  const fr = ['apple', 'orange', 'coconut'].map(n => F[n]); assert.ok(fr.every((f, i) => !i || (f.r > fr[i - 1].r && f.hp > fr[i - 1].hp)), 'a bigger fruit heals more');
  assert.ok(Object.values(F).every(f => f.hp > 0 && f.hp <= 50), 'none heals more than a medkit');
  const cat = JSON.parse(fs.readFileSync(path.join(dir, 'catalog.json'), 'utf8')), skins = cat.skins || cat.models || Object.values(cat).find(Array.isArray) || [];
  assert.ok(skins.length >= 6, 'skins listed'); for (const s of skins) assert.ok(s.rig && s.rig.ua > 0 && s.rig.th > 0 && s.rig.hip > 0, (s.id || s.name) + ' has its own rig');
});
// hidden admin panel: the code is stored only as a fingerprint, the wrong code does nothing, and cheats never apply online
t('admin panel unlocks only with the right code', () => {
  const src = fs.readFileSync(path.join(play, 'game/admin.js'), 'utf8'), code = process.env.UC_ADMIN_CODE; // the real code is never written in the repository: set UC_ADMIN_CODE to test it too
  assert.ok(/hash:'[0-9a-f]{64}'/.test(src), 'only a fingerprint is stored'); if (code) assert.ok(!src.includes(code), 'the code itself is not in the file');
  const toasts = [], c = vm.createContext({ TextEncoder, console, addEventListener() {}, document: { getElementById: () => null, createElement: () => ({ querySelector: () => ({ addEventListener() {}, focus() {} }), querySelectorAll: () => [] }), body: { appendChild() {} } },
    S: { net: false, p: { hp: 100, sh: 0 }, units: [], over: false }, toast: m => toasts.push(m), toastMenu: m => toasts.push(m), LK: { credits: 10, owned: {}, skins: {}, masks: {} }, lkSave() {}, $: () => null,
    hurt(u, d) { u.hp -= d }, fire: () => true, walkSpeed: () => 6, step() {}, GUN: {}, GUNS: [] });
  vm.runInContext(src + ';this.api={sha256hex,adminCmd,ADMIN,ADMIN_ACTIONS}', c); const { api } = c;
  assert.equal(api.sha256hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'SHA-256 test vector');
  api.adminCmd('/admin login wrong'); assert.equal(api.ADMIN.on, false, 'wrong code stays hidden');
  if (code) assert.equal(api.sha256hex(code), api.ADMIN.hash, 'UC_ADMIN_CODE matches the stored fingerprint'); else api.ADMIN.hash = api.sha256hex('test-only-code'); // without it, a stand-in code checks the same unlock path
  api.adminCmd('/admin login ' + (code || 'test-only-code')); assert.equal(api.ADMIN.on, true, 'right code opens the panel');
  api.ADMIN_ACTIONS.credits('2500'); assert.equal(c.LK.credits, 2510, 'typed amount is added'); api.ADMIN_ACTIONS.credits('-5'); api.ADMIN_ACTIONS.credits('abc'); assert.equal(c.LK.credits, 2510, 'bad amounts are refused');
  api.ADMIN.cheats.god = true; vm.runInContext('hurt(S.p,30)', c); assert.equal(c.S.p.hp, 100, 'god mode offline');
  c.S.net = true; vm.runInContext('hurt(S.p,30)', c); assert.equal(c.S.p.hp, 70, 'cheats do nothing online');
  c.S.net = false; api.adminCmd('/admin logout'); assert.equal(api.ADMIN.on, false); vm.runInContext('hurt(S.p,30)', c); assert.equal(c.S.p.hp, 40, 'logout turns cheats off');
});
// animation: the recoil spring kicks back and settles quickly, with only a small forward overshoot
t('recoil spring settles', () => {
  const src = fs.readFileSync(path.join(play, 'skins/motion.js'), 'utf8'), m = src.match(/const ANIM2=(\{[^}]+\})/); assert.ok(m, 'ANIM2 settings');
  const A = vm.runInNewContext('(' + m[1] + ')'); let x = 0, v = A.kick, peak = 0, low = 0, t2 = 0; for (; t2 < 1; t2 += .002) { v += (-A.stiff * x - A.damp * v) * .002; x += v * .002; peak = Math.max(peak, x); low = Math.min(low, x) }
  assert.ok(peak > .3 && peak < 1.8, 'visible kick'); assert.ok(-low < peak * .3, 'small overshoot'); assert.ok(Math.abs(x) < .01, 'settled within a second');
});
t('build pieces replace the old boxes', () => {
  const src = fs.readFileSync(path.join(play, 'game/buildpieces.js'), 'utf8'); assert.ok(html.indexOf('game/buildpieces.js') > html.indexOf('game/actors.js'), 'loaded after actors.js');
  for (const k of ['wall', 'cover', 'floor', 'ramp', 'roof']) assert.ok(new RegExp('MB\\.' + k + '\\s*=').test(src), k);
});
// vehicle handling: tight turns when slow, grip-limited (about 1 g) when fast; the body bob of walking stays at human size
t('vehicle grip and walking bounce are realistic', () => {
  const vs = fs.readFileSync(path.join(play, 'game/vehicles.js'), 'utf8'), V = vm.runInNewContext('(' + vs.match(/const VREAL=(\{[^}]+\})/)[1] + ')'), J = vm.runInNewContext('(' + vs.slice(vs.indexOf('const VT=') + 9, vs.indexOf('const VEHSPOTS')).trim().replace(/;$/, '') + ')');
  for (const k of ['jeep', 'sedan', 'quad']) { const T = J[k], yaw = vf => Math.min(vf * Math.tan(T.turn * V.lock / (1 + vf / V.lockFall)) / T.wb, T.grip * V.latG / vf);
    assert.ok(4 / yaw(4) < 9, k + ' turns tightly at walking pace'); const g = yaw(25) * 25 / 9.8; assert.ok(g > .7 && g < 1.25, k + ' corners at about 1 g at speed'); }
  const hs = fs.readFileSync(path.join(play, 'skins/motion.js'), 'utf8'), G = vm.runInNewContext('(' + hs.match(/const MOVE=(\{[^}]+\})/)[1] + ')'), n = G.v.length;
  for (const k in G) assert.equal(G[k].length, n, 'MOVE.' + k + ' has one value for every speed');
  assert.ok(G.bounce.every(b => b >= 0 && b * 2 <= .05), 'hips rise at most 5 cm per step');
  assert.ok(G.down[1] > .5 && G.down[n - 1] < .5, 'walking always has a foot on the ground, sprinting has both in the air');
  const gs = fs.readFileSync(path.join(play, 'game/game.js'), 'utf8'), B = vm.runInNewContext('(' + gs.match(/const BOTREAL=(\{[^}]+\})/)[1] + ')');
  assert.ok(B.burst[0] >= 2 && B.burst[1] <= 10 && B.pause[0] > .1, 'bots fire automatic weapons in bursts'); assert.ok(B.jumpHit <= .4, 'bots do not bunny-hop');
});
// the skeleton: every vertex of every character follows real bones with weights that add up, and pieces that touch move together (no gaps at the joints)
t('characters are bound to the 25-bone skeleton without gaps', () => {
  const dir = path.join(play, 'skins/models'), cat = JSON.parse(fs.readFileSync(path.join(dir, 'catalog.json'), 'utf8')), r = vm.createContext({ Math, Float32Array, Uint8Array, Array, Map });
  vm.runInContext(fs.readFileSync(path.join(play, 'skins/rig.js'), 'utf8') + ';this.api={rigModel,BONE,NBONE}', r); const { rigModel, BONE, NBONE } = r.api;
  assert.ok(new RegExp('uniform mat4 uB\\[' + NBONE + '\\]').test(fs.readFileSync(path.join(play, 'game/gl.js'), 'utf8')), 'the shader has a slot for every bone');
  for (const def of cat.skins) {
    const buf = fs.readFileSync(path.join(dir, def.file)), ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), skel = rigModel(def, ab, [.643, -.766]), used = new Set(), [off, cnt] = def.lods[2], f = new Float32Array(ab, off, cnt * 6), u = new Uint8Array(ab, off, cnt * 24), at = new Map();
    assert.ok(skel.neck[1] > def.rig.sy && skel.neck[1] < 1.72, def.id + ' neck height'); for (const F of skel.foot) assert.ok(F.toe - F.heel > .15 && F.toe - F.heel < .42 && F.ball > 0, def.id + ' foot length');
    let gap = 0; for (let i = 0; i < cnt; i++) {
      const a = u[i * 24 + 21], b = u[i * 24 + 22], w = u[i * 24 + 23] / 255; assert.ok(a < NBONE && b < NBONE, def.id + ' bone numbers'); used.add(w >= .5 ? a : b);
      // the same point in space, on both sides of a texture seam, must have the same weights
      const key = [0, 1, 2].map(k => Math.round(f[i * 6 + k] * 1e4)).join(), W = {}; W[a] = w; W[b] = (W[b] || 0) + 1 - w; const o = at.get(key); if (!o) at.set(key, W); else for (const k in { ...o, ...W }) gap = Math.max(gap, Math.abs((o[k] || 0) - (W[k] || 0)));
    }
    assert.ok(gap < .6, `${def.id}: touching points follow different bones (${gap.toFixed(2)})`);
    for (const k of ['pelvis', 'chest', 'head', 'waist', 'thigh', 'shin', 'foot', 'toe', 'arm', 'fore', 'knee', 'elbow']) assert.ok(used.has(BONE[k]), def.id + ' uses the ' + k);
  }
});
// emotes: every one has a pose, all numbers stay finite and hands within arm's reach; the rules start and stop them
t('emotes have valid poses and stop when they should', () => {
  const read = f => fs.readFileSync(path.join(play, f), 'utf8').replace(/^'use strict';/, ''), c = vm.createContext({ Math, console });
  vm.runInContext(`const TURN=Math.PI*2,angWrap=a=>{a=(a+Math.PI)%TURN;return a<0?a+Math.PI:a-Math.PI},clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)},rnd=(a,b)=>(a+b)/2,pick=a=>a[0];
    const kfv=(p,K)=>{let i=0;while(i<K.length-2&&p>K[i+1][0])i++;const k=clamp((p-K[i][0])/(K[i+1][0]-K[i][0]),0,1);return K[i].slice(1).map((v,j)=>v+(K[i+1][j+1]-v)*k)};
    let S=null,kill=()=>{},botUpdate=()=>{},step=()=>{},end=()=>{};` + read('game/emotes.js') + read('skins/emoteposes.js') + ';this.api={EMOTES,EPOSE,emFull,emote,emoteTick,emoteCode,emoteFromCode,set:s=>S=s}', c);
  const { EMOTES, EPOSE, emFull, emote, emoteTick, emoteCode, emoteFromCode, set } = c.api, rg = { stand: .93, legK: 1, hx: .1, hip: .95, sy: 1.43, th: .43, sh: .42, ua: .28, fa: .26, an: .08 };
  assert.equal(new Set(EMOTES.map(e => e.id)).size, EMOTES.length); assert.ok(EMOTES.filter(e => !e.price).length <= 12, 'one key each on the wheel'); assert.ok(EMOTES.length < 32, 'fits the network code'); assert.ok(EMOTES.slice(EMOTES.findIndex(e => e.price)).every(e => e.price > 0 && e.clip), 'dances from the shop come last');
  for (const e of EMOTES) { assert.ok(EPOSE[e.id], e.id + ' has a pose'); for (let s = 0; s < 12; s += .05) { const q = emFull(EPOSE[e.id](s, rg), rg);
    assert.ok(JSON.stringify(q).indexOf('null') < 0, e.id + ' numbers at ' + s.toFixed(2)); if (!q.ground) for (const [h, x] of [[q.R, -.2], [q.L, .2]]) assert.ok(Math.hypot(h[0] - x, h[1] - .5, h[2]) < .7, `${e.id}: hand out of reach at ${s.toFixed(2)}`); } }
  const u = { state: 'ground', yaw: 1, hp: 100, sh: 0, vx: 0, vz: 0, anim: { kick: 0, swing: 0 } }, S = { t: 10, units: [u], p: u, build: 0 }; set(S);
  const stops = (why, change, undo) => { assert.ok(emote(u, 'groove')); S.t += 1; emoteTick([u]); assert.ok(u.emo, 'goes on'); change(); emoteTick([u]); assert.equal(u.emo, null, why + ' ends it'); undo(); };
  stops('walking', () => u.vx = 3, () => u.vx = 0); stops('a hit', () => u.hp = 90, () => u.hp = 100); stops('shooting', () => u.anim.kick = 1, () => u.anim.kick = 0); stops('jumping', () => u.air = true, () => u.air = false);
  emote(u, 'wave'); S.t += 9; emoteTick([u]); assert.equal(u.emo, null, 'a greeting ends by itself'); u.air = true; assert.equal(emote(u, 'wave'), false, 'not in the air'); u.air = false;
  emote(u, 'bow'); const o = { yaw: 0 }; emoteFromCode(o, emoteCode(u)); assert.equal(o.emo.id, 'bow'); const first = o.emo; emoteFromCode(o, emoteCode(u)); assert.equal(o.emo, first, 'the same one goes on'); emote(u, 'bow'); emoteFromCode(o, emoteCode(u)); assert.notEqual(o.emo, first, 'a repeat starts again'); emoteFromCode(o, undefined); assert.equal(o.emo, null, 'an older server sends nothing');
});
t('a new key does not undo key choices from an older save', () => {
  const old = { ...plain(api.DEFAULTS.keys), jump: 'y' }; delete old.emote; const k = plain(api.cleanSettings({ keys: old })).keys; assert.equal(k.jump, 'y'); assert.notEqual(k.emote, 'y'); assert.equal(new Set(Object.values(k)).size, Object.keys(k).length);
});
t('new default keys: B dances, G edits, and an old save that had cover on B moves it', () => {
  const D = plain(api.DEFAULTS.keys); assert.equal(D.dance, 'b'); assert.equal(D.edit, 'g');
  const old = { ...D, cover: 'b' }; delete old.dance; delete old.edit; const k = plain(api.cleanSettings({ keys: old })).keys; assert.equal(k.dance, 'b'); assert.equal(k.edit, 'g'); assert.notEqual(k.cover, 'b'); assert.equal(new Set(Object.values(k)).size, Object.keys(k).length);
  assert.equal(api.cleanSettings({ bots: 39 }).bots, 139, 'saves from the 39-bot island move up'); assert.equal(api.cleanSettings({ bots: 39, bv: 2 }).bots, 39);
});
t('the modes people asked for are there, and battle royale is one life', () => {
  const M = api.MODES; assert.ok(M.solo.bots >= 139 && !M.solo.sky); assert.ok(M.ffa.sky && M.ffa.botsBack && M.ffa.goal); assert.equal(M.build.bots, 0); assert.equal(M.duel.team, 2); assert.equal(M.duel.bots, 3); assert.ok(Math.abs(560 / M.duel.arena - 10) < .01, 'ten times smaller across');
});
t('no fruit heals more than 40, and all of it can be found', () => {
  const s = fs.readFileSync(path.join(play, 'game/game.js'), 'utf8'), a = s.indexOf('const FOOD='), c = vm.runInNewContext(s.slice(a, s.indexOf('function rollPotion')) + ';({FOOD,FRUITS,FRUITMAX})');
  for (const [k, f] of Object.entries(c.FOOD)) if (!f.potion) { assert.ok(f.hp > 0 && f.hp <= 40, k); assert.ok(Object.values(c.FRUITS).flat().includes(k), k + ' grows somewhere'); }
});
t('build pieces: every edited shape is made of boxes inside the piece, with a real opening', () => {
  const c = vm.createContext({ Math, clamp: (x, a, b) => Math.min(b, Math.max(a, x)) }), solids = new Set(); c.sAdd = b => solids.add(b); c.sDel = b => { if (b.parts) b.parts.forEach(q => solids.delete(q)); solids.delete(b); b.dead = true };
  vm.runInContext(fs.readFileSync(path.join(play, 'game/editpieces.js'), 'utf8').replace(/^'use strict';/, '') + ';this.api={setPiece,pieceStates,pieceState,pieceParts}', c); const E = c.api;
  for (const along of [true, false]) for (const [kind, h] of [[1, 3], [5, 1.3], [2, .2]]) { const b = kind === 2 ? { x0: 0, x1: 4, z0: 0, z1: 4, y0: 2.8, y1: 3 } : along ? { x0: 0, x1: 4, z0: -.12, z1: .12, y0: 5, y1: 5 + h } : { z0: 0, z1: 4, x0: -.12, x1: .12, y0: 5, y1: 5 + h }; b.kind = kind; c.sAdd(b);
    for (let s = 1; s <= E.pieceStates(b); s++) { const n = s % E.pieceStates(b); assert.ok(E.setPiece(b, n)); assert.equal(E.pieceState(b), n); assert.ok(!b.dead && solids.size >= 1); const vol = q => (q.x1 - q.x0) * (q.y1 - q.y0) * (q.z1 - q.z0), full = 4 * h * (kind === 2 ? 4 : .24); let v = 0;
      for (const q of solids) { v += vol(q); for (const a of 'xyz') assert.ok(q[a + 0] >= b[a + 0] - 1e-9 && q[a + 1] <= b[a + 1] + 1e-9, 'inside'); } if (n) assert.ok(v < full - .01, 'something is open'); else assert.ok(Math.abs(v - full) < 1e-6, 'whole again'); }
    assert.equal(E.setPiece(b, 99), false); assert.equal(E.setPiece(b, 1.5), false); c.sDel(b); assert.equal(solids.size, 0, 'nothing invisible left behind'); }
});
t('the picture level settles instead of going up and down', () => {
  const src = fs.readFileSync(path.join(play, 'game/render.js'), 'utf8'), a = src.indexOf('const PACE={'), b = src.indexOf('function render(t,dt)');
  const sim = (cost, secs = 180) => {
    const c = vm.createContext({ document: { hidden: false }, localStorage: { setItem() {}, getItem: () => null } });
    vm.runInContext('const Q={res:1,hi:true},POST={on:true,ms:4,ao:true,rays:true};' + src.slice(a, b) + ';this.go=(cost,secs)=>{const ch=[];let ms=0,i=0;while(ms<secs*1000){const d=Math.max(1,Math.ceil(cost(Q.res,ms)*60-.02))/60;ms+=d*1000;pace(d);if(PACE.i!==i){i=PACE.i;ch.push(ms/1000)}}return{ch,res:Q.res}}', c);
    return c.go(cost, secs);
  };
  const near = sim(r => .006 + .0125 * r * r); assert.ok(near.ch.length <= 10, near.ch.length + ' changes in 3 minutes'); assert.ok(near.ch.filter(s => s > 60).length <= 3, 'settled after a minute');
  assert.equal(sim(() => .012).ch.length, 0, 'a quick computer keeps the full picture');
  assert.equal(sim(r => .004 + .03 * r * r).res <= .7, true, 'a slow one gets fewer pixels');
  assert.ok(sim(() => .032).res >= .7, 'when fewer pixels do not help, the picture stays sharp');
});
t('every sleeve ends at the hand, and mask triangles have one material', () => {
  const d = path.join(play, 'skins/models'), rd = f => { const b = fs.readFileSync(path.join(d, f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
  const cat = JSON.parse(fs.readFileSync(path.join(d, 'catalog.json'), 'utf8')), ms = fs.readFileSync(path.join(play, 'skins/models.js'), 'utf8'), a = ms.indexOf('function maskMaterials');
  const c = vm.createContext({}); vm.runInContext(fs.readFileSync(path.join(play, 'skins/rig.js'), 'utf8') + ms.slice(a, ms.indexOf('\n', a)) + ';this.X={rigModel,rigFore,maskMaterials}', c);
  const hs = fs.readFileSync(path.join(play, 'skins/human.js'), 'utf8').match(/dir:\[([^\]]+)\]/), dir = vm.runInNewContext('[' + hs[1] + ']');
  for (const def of cat.skins) { const ab = rd(def.file); c.X.rigModel(def, ab, dir);
    const [off, n] = def.lods[0], f = new Float32Array(ab, off, n * 6), u = new Uint8Array(ab, off, n * 24), rig = def.rig;
    for (const s of [0, 1]) { const Q = [], Z = []; for (let i = 0; i < n; i++) { if (u[i * 24 + 21] !== 4 + s || u[i * 24 + 23] < 250) continue; const x = (s ? -f[i * 6] : f[i * 6]) - rig.sx, y = f[i * 6 + 1] - rig.sy, tt = x * dir[0] + y * dir[1] - rig.ua; if (tt < rig.fa - .06) continue; Q.push(x * dir[1] - y * dir[0]); Z.push(f[i * 6 + 2] - rig.sz); }
      const mid = v => { v.sort((p, q) => p - q); return (v[Math.floor(v.length * .1)] + v[Math.floor(v.length * .9)]) / 2; };
      assert.ok(Q.length > 5, def.id + ' has a cuff'); assert.ok(Math.hypot(mid(Q), mid(Z)) < .035, def.id + ' cuff ' + s + ' is ' + Math.hypot(mid(Q), mid(Z)).toFixed(3) + ' m from the hand'); } }
  const mb = rd('masks.bin'); for (const m of cat.masks) { const [off, n] = m.lod, u = new Uint8Array(mb, off, n * 24); c.X.maskMaterials(u, n); for (let i = 0; i + 2 < n; i += 3) assert.ok(u[i * 24 + 20] === u[(i + 1) * 24 + 20] && u[i * 24 + 20] === u[(i + 2) * 24 + 20], m.id); }
});
t('motion clips are complete and healthy', () => {
  const d = path.join(play, 'skins/anim'), M = JSON.parse(fs.readFileSync(path.join(d, 'clips.json'), 'utf8')), b = fs.readFileSync(path.join(d, 'clips.bin')), D = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); let end = 0;
  for (const k of ['run', 'reload', 'strafe', 'die', 'flip', 'house']) { const c = M.clips[k]; assert.equal(c.at, end); end += c.n * M.stride; for (let f = 0; f < c.n; f++) for (let j = 0; j < M.joints; j++) { const o = c.at + f * M.stride + j * 4; assert.ok(Math.abs(Math.hypot(D[o], D[o + 1], D[o + 2], D[o + 3]) / 32767 - 1) < .001, k + ' turns'); } }
  assert.equal(end, D.length);
});
console.log(`${scripts.length} scripts parse, ${n} browser-game tests passed`);
