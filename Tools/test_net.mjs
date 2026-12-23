// Online play tests: a real server, real WebSocket clients on this computer, and attempts to cheat.
import assert from 'node:assert/strict';
import http from 'node:http';
import { createServer, siteList } from '../Play/net/server.mjs';

const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, what, ms = 5000) { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(15); } }
function client(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), got = [];
  ws.onmessage = e => got.push(JSON.parse(e.data));
  return { ws, got, send: m => ws.send(typeof m === 'string' ? m : JSON.stringify(m)),
    last: t => got.findLast(m => m.t === t), open: () => until(() => ws.readyState === 1, 'socket') };
}
const request = (port, path, headers = {}) => new Promise((res, rej) => {
  const r = http.request({ host: '127.0.0.1', port, path, headers }, x => { let body = ''; x.on('data', d => body += d); x.on('end', () => res({ status: x.statusCode, body })); });
  r.on('upgrade', (x, sock) => { sock.destroy(); res({ status: 101 }); });
  r.on('error', rej); r.end();
});
let passed = 0;
const t = async (name, fn) => { try { await fn(); passed++; } catch (e) { console.error('FAIL ' + name); throw e; } };

const srv = await createServer({ port: 0, grace: 1 }), { port, sim } = srv;
try {
  await t('serves the game but not server code or other files', async () => {
    assert.equal((await request(port, '/')).status, 200);
    assert.equal((await request(port, '/net/client.js')).status, 200);
    assert.equal((await request(port, '/net/actions-client.js')).status, 200);
    for (const p of ['/net/server.mjs', '/net/host.js', '/../README.md', '/%2e%2e/README.md', '/..%2f..%2fREADME.md', '/README.md', '/%zz'])
      assert.equal((await request(port, p)).status, 404, p);
  });
  await t('refuses WebSockets opened by other web sites', async () => {
    const h = { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==' };
    assert.equal((await request(port, '/ws', { ...h, origin: 'http://evil.example' })).status, 403);
    assert.equal((await request(port, '/ws', { ...h, origin: `http://127.0.0.1:${port}` })).status, 101);
    assert.equal((await request(port, '/ws', { ...h, origin: 'https://uniquecombat.smartmathpro.app' })).status, 101, 'the game\'s own site (game/online.json) may connect');
    assert.equal((await request(port, '/ws', { ...h, origin: 'https://uniquecombat.smartmathpro.app.evil.example' })).status, 403, 'a look-alike may not');
  });
  await t('any page may ask whether the server is up, but gets nothing else', async () => {
    const r = await new Promise(res => http.get({ host: '127.0.0.1', port, path: '/ping', headers: { origin: 'https://uniquecombat.smartmathpro.app' } }, x => { let b = ''; x.on('data', d => b += d); x.on('end', () => res({ b, cors: x.headers['access-control-allow-origin'] })); }));
    assert.equal(r.b, 'unique-combat'); assert.equal(r.cors, '*');
  });

  const a = client(port), b = client(port);
  await a.open(); await b.open();
  await t('lobby: first player hosts, names are cleaned and unique', async () => {
    a.send({ t: 'join', name: '<img src=x>Ann', outfit: 'coast' }); await until(() => a.last('welcome'), 'welcome');
    b.send({ t: 'join', name: a.last('welcome').name, outfit: 'coast' }); await until(() => a.last('lobby')?.players.length === 2, 'two players');
    assert.ok(!/[<>=]/.test(a.last('welcome').name)); assert.notEqual(a.last('welcome').name, b.last('welcome').name);
    assert.equal(a.last('lobby').host, a.last('welcome').id);
  });
  const A = a.last('welcome').id, B = b.last('welcome').id;
  await t('only the host can start', async () => {
    b.send({ t: 'start', bots: 0 }); await wait(150); assert.equal(b.last('start'), undefined);
    a.send({ t: 'start', bots: 0 }); await until(() => a.last('start') && b.last('start'), 'start');
    assert.equal(a.last('start').units.length, 2); assert.equal(a.last('start').you, A);
  });
  const ua = sim.humans.get(A), ub = sim.humans.get(B);
  await t('one player jumping does not move the other', async () => {
    a.send({ t: 'key', k: ' ', down: true }); await until(() => ua.state !== 'ship', 'jump');
    assert.equal(ub.state, 'ship');
    await until(() => a.last('s')?.self.state !== 'ship', 'snapshot');
  });
  // put both on open ground for the movement and combat checks
  const S = sim.state; S.ship = null; S.ring.next = 1e9;
  const put = (u, x, z) => Object.assign(u, { x, z, y: sim.heightAt(x, z, 200), vx: 0, vy: 0, vz: 0, state: 'ground', air: false, hp: 100, sh: 0 });
  let spot = null;
  for (let x = -300; x <= 300 && !spot; x += 23) for (let z = -300; z <= 300 && !spot; z += 23) {
    if (sim.ground(x, z) < 4 || Math.abs(sim.ground(x, z) - sim.ground(x, z + 14)) > .5 || Math.abs(sim.ground(x, z) - sim.ground(x, z + 7)) > .4) continue;
    put(ua, x, z); put(ub, x, z + 14); if (sim.canSee(ua, ub) && sim.canSee(ub, ua)) spot = [x, z];
  }
  assert.ok(spot, 'found open ground');
  await t('the server moves you from your input and ignores positions you claim', async () => {
    const z0 = ua.z, x0 = ua.x, t0 = S.t;
    a.send({ t: 'in', k: 1, yaw: 0, pitch: 0, x: 999, y: 999, hp: 999 }); await until(() => ua.z > z0 + 1.5, 'walked forward'); // however long a busy computer takes
    a.send({ t: 'in', k: 0, yaw: 0, pitch: 0 }); await wait(400);
    assert.ok(ua.z - z0 < 9 * (S.t - t0) + .5, 'no faster than running');
    assert.ok(Math.abs(ua.x - x0) < 3 && ua.hp <= 100);
  });
  await t('the server says which input it is on, so clients can check their prediction', async () => {
    a.send({ t: 'in', n: 41, k: 0, yaw: 0, pitch: 0 }); await until(() => a.last('s')?.self.ack?.[0] === 41, 'ack');
    await wait(200); const [n, age] = a.last('s').self.ack; assert.equal(n, 41); assert.ok(age > .05 && age < 1, 'age ' + age);
    a.send({ t: 'in', n: 'x', k: 0, yaw: 0, pitch: 0 }); await wait(100); assert.equal(a.last('s').self.ack[0], 41);
  });
  await t('bad input is ignored', async () => {
    a.send('not json'); a.send('null'); a.send({ t: 'slot', n: 99 }); a.send({ t: 'slot', n: '1' }); a.send({ t: 'build', n: 8 });   // pieces are 0-7 (6 and 7 are the box and ramp-rush combos)
    a.send({ t: 'in', k: 0, yaw: 'abc', pitch: 50 }); a.send({ t: 'give', n: 'rocket' }); await wait(200);
    assert.ok(ua.cur >= 0 && ua.cur <= 6); assert.ok(Number.isFinite(ua.yaw)); assert.equal(ua.pitch, 1.45); assert.equal(ua.ctl.build, 0, 'piece 8 ignored'); assert.equal(a.ws.readyState, 1);
  });
  await t('damage is decided by the server and fire rate cannot be spammed', async () => {
    put(ua, spot[0], spot[1]); put(ub, spot[0], spot[1] + 14);
    a.send({ t: 'slot', n: 1 }); await until(() => ua.cur === 1, 'slot'); const gun = ua.slots[1];
    let yaw = 0, hit = false;
    for (const off of [0, .02, .035, .05, .065, -.02, -.035, -.05]) {
      put(ub, spot[0], spot[1] + 14); ub.hp = 1e6; gun.ammo = 30; yaw = off;   // enough health that the match cannot end mid-test
      a.send({ t: 'in', k: 0, yaw, pitch: -.02, l: true, r: true }); await wait(450);
      a.send({ t: 'in', k: 0, yaw, pitch: -.02, l: false, r: false }); await wait(60);
      if (ub.hp < 1e6) { hit = true; break; }
    }
    assert.ok(hit, 'B took damage');
    await until(() => b.got.some(m => m.t === 's' && m.ev.some(e => e.e === 'hurt')), 'victim told');
    assert.ok(a.got.some(m => m.t === 's' && m.ev.some(e => e.e === 'hit')), 'shooter told');
    gun.ammo = 30; await wait(700); const t0 = S.t;
    for (let i = 0; i < 60; i++) { a.send({ t: 'in', k: 0, yaw, pitch: .5, l: true }); a.send({ t: 'in', k: 0, yaw, pitch: .5, l: false }); await wait(10); }
    assert.ok(S.t > t0 + .3, 'match still running');
    const shots = 30 - gun.ammo, allowed = Math.floor((S.t - t0) / .09) + 2;   // the fastest starting rifle fires every 0.1 s or slower
    assert.ok(shots >= 1 && shots <= allowed, `${shots} shots, at most ${allowed} allowed`);
  });
  await t('shots are judged at the moment the shooter saw, but never further back than the limit', async () => {
    // B ran 5 m sideways in the last 0.2 s; A aims at where B was
    const gun = ua.slots[1], z = spot[1] + 8, was = spot[0], now = spot[0] + 5;
    const volley = async view => {
      a.send({ t: 'in', k: 0, yaw: 0, pitch: 0, l: false, r: true }); await wait(900); gun.ammo = 30; let hit = false;
      for (const off of [0, .03, .06, .09, -.03, -.06]) {
        put(ua, spot[0], spot[1]); put(ub, now, z); ub.hp = 1e6;
        const t0 = S.t; ub.past = []; for (let i = 16; i > 0; i--) ub.past.push([t0 - i / 30, i > 6 ? was : now, ub.y, z]);
        const past = ub.past; ub.past = Object.assign(past, { push() {} });   // hold this history still while the shot is on its way
        a.send({ t: 'in', k: 0, yaw: off, pitch: -.03, l: true, r: true, v: view(t0) }); await wait(70);
        a.send({ t: 'in', k: 0, yaw: off, pitch: -.03, l: false, r: true }); await wait(280);
        if (ub.hp < 1e6) hit = true;
      }
      ub.past = []; return hit;
    };
    assert.equal(await volley(t0 => t0 - .3), true, 'hit where B was on screen');
    assert.equal(await volley(() => undefined), false, 'without a view time B is where B is now');
    assert.equal(await volley(t0 => t0 + 99), false, 'a view time in the future is ignored');
    assert.ok(Math.abs(ub.x - now) < .5, 'B was put back');
  });
  await t('the server reports your speed, so gliding and driving can be predicted', async () => {
    Object.assign(ua, { state: 'glide', y: ua.y + 60, vx: 5, vy: -7, vz: 0 });
    await until(() => a.last('s').self.state === 'glide' && a.last('s').self.v?.[1] < -5, 'speed in snapshot');
    put(ua, spot[0], spot[1]);
  });
  // actions the client shows at once: the server must answer each one, and only allow what is possible
  let actN = 0; const act = async (c, m) => { const n = ++actN; c.send({ t: 'do', n, ...m }); const find = () => c.got.flatMap(x => x.t === 's' ? x.ev : []).find(e => e.e === 'did' && e.n === n); return until(find, 'answer to ' + m.a); };
  const row = c => c.last('s').self;
  await t('pick-ups: in reach only, once only, and the item is really yours', async () => {
    put(ua, spot[0], spot[1]); put(ub, spot[0], spot[1] + 3); S.loot.length = 0; actN = 0;
    const drop = (nid, dz, it) => { S.loot.push({ nid, x: spot[0], y: ua.y, z: spot[1] + dz, it, settled: true, born: -9 }); };
    drop(9001, 1.5, { k: 'cell' }); drop(9002, 40, { k: 'med' }); drop(9003, 1, { k: 'gun', n: 'rocket', r: 2, ammo: 1 }); ua.cell = 0; ua.med = 0;
    assert.equal((await act(a, { a: 'take', i: 9001 })).ok, true); assert.equal(ua.cell, 1);
    let no = 0; b.send({ t: 'do', n: 1, a: 'take', i: 9001 }); await until(() => b.got.some(m => m.t === 's' && m.ev.some(e => e.e === 'did' && !e.ok && ++no)), 'refusal');
    assert.equal((await act(a, { a: 'take', i: 9002 })).ok, false, 'too far'); assert.equal(ua.med, 0);
    assert.equal((await act(a, { a: 'take', i: 9003, q: 5 })).ok, true);
    assert.equal(ua.slots[ua.cur].n, 'rocket'); assert.equal(row(a).sel, 5);
  });
  await t('food heals on the server by its size, and not at full health', async () => {
    put(ua, spot[0], spot[1]); S.loot.length = 0; ua.chan = null;
    const drop = (nid, it) => S.loot.push({ nid, x: spot[0], y: ua.y, z: spot[1] + 1, it, settled: true, born: -9 });
    ua.hp = 40; drop(9101, { k: 'food', n: 'potL' }); assert.equal((await act(a, { a: 'take', i: 9101 })).ok, true); assert.equal(ua.hp, 90, 'large potion +50');
    await wait(1000); ua.hp = 40; drop(9102, { k: 'food', n: 'apple' }); assert.equal((await act(a, { a: 'take', i: 9102 })).ok, true); assert.equal(ua.hp, 48, 'apple +8');
    await wait(1000); ua.hp = 100; drop(9103, { k: 'food', n: 'potS' }); assert.equal((await act(a, { a: 'take', i: 9103 })).ok, false, 'full health keeps it on the ground');
    assert.ok(S.loot.some(l => l.nid === 9103)); drop(9104, { k: 'food', n: 'nope' }); ua.hp = 50; assert.equal((await act(a, { a: 'take', i: 9104 })).ok, false, 'unknown food refused'); assert.equal(ua.hp, 50);
    S.loot.length = 0; ua.hp = 100;
  });
  await t('rockets carry an id from the shot to the explosion', async () => {
    ua.hp = ub.hp = 1e6; const from = a.got.length; await wait(300); a.send({ t: 'in', k: 0, yaw: 0, pitch: -.3, l: true }); await wait(100); a.send({ t: 'in', k: 0, yaw: 0, pitch: -.3, l: false });
    const ev = k => a.got.slice(from).flatMap(m => m.t === 's' ? m.ev : []).find(e => e.e === k);
    const boom = await until(() => ev('boom'), 'explosion'); assert.ok(boom.rid > 0); assert.equal(ev('shot').rid, boom.rid);
    ua.hp = ub.hp = 100;
  });
  await t('building: near you, on the grid, free, and rate-limited', async () => {
    const c = v => Math.floor(v / 4) * 4 + 2; put(ua, c(spot[0]), c(spot[1])); put(ub, spot[0], spot[1] + 14); ua.gb = ua.y; ua.mats = 25; await wait(80); const at = [c(ua.x), c(ua.z), 1, ua.y], n0 = S.pieces.length;
    const ok = await act(a, { a: 'build', k: 1, c: at }); assert.equal(ok.ok, true); assert.equal(S.pieces.at(-1).nid, ok.nid); assert.equal(ua.mats, 25, 'building is free');
    await until(() => a.got.some(m => m.t === 's' && m.pieces.some(r => r[0] === ok.nid)), 'piece in snapshot');
    for (const bad of [at, [at[0] + 40, at[1], 1, at[3]], [at[0] + .5, at[1], 1, at[3]], [at[0], at[1], 7, at[3]], [at[0], at[1], 3, at[3] + 30], [at[0], at[1], 3, at[3] + 1.5], 'x', [null, 1, 1, 1]])
      assert.equal((await act(a, { a: 'build', k: 1, c: bad })).ok, false, JSON.stringify(bad));
    assert.equal((await act(a, { a: 'build', k: 1, c: [at[0], at[1], 3, at[3]] })).ok, true);
    ua.bTok = -5; assert.equal((await act(a, { a: 'build', k: 1, c: [at[0], at[1], 0, at[3]] })).ok, false, 'too fast');
    await wait(250); assert.equal((await act(a, { a: 'build', k: 1, c: [at[0], at[1], 0, at[3]] })).ok, true, 'allowed again a moment later');
    assert.equal(S.pieces.length, n0 + 3); assert.equal(ua.mats, 25);
  });
  await t('editing: only your own piece, only real shapes, and everybody sees it', async () => {
    const c = v => Math.floor(v / 4) * 4 + 2, y = ua.gb == null ? ua.y : ua.gb; ua.bTok = 50; const w = S.pieces.find(b => b.owner === ua && b.kind === 1); assert.ok(w); void c; void y;
    assert.equal((await act(a, { a: 'edit', i: w.nid, s: 1 })).ok, true); assert.equal(w.ed, 1); assert.equal(w.parts.length, 3, 'a door leaves three boxes');
    await until(() => a.got.some(m => m.t === 's' && m.pieces.some(r => r[0] === w.nid && r[13] === 1)), 'the new shape in a snapshot');
    for (const bad of [-1, 4, 1.5, 'x', null]) assert.equal((await act(a, { a: 'edit', i: w.nid, s: bad })).ok, false); w.owner = ub; assert.equal((await act(a, { a: 'edit', i: w.nid, s: 0 })).ok, false, 'not yours'); w.owner = ua;
    assert.equal((await act(a, { a: 'edit', i: w.nid, s: 0 })).ok, true); assert.equal(w.parts, null);
  });
  await t('building: roof and cover pieces, and taking down only your own', async () => {
    const c = v => Math.floor(v / 4) * 4 + 2; ua.mats = 40; await wait(40); const x = c(ua.x), z = c(ua.z) + 4, y = ua.y;
    const roof = await act(a, { a: 'build', k: 4, c: [x, z, 1, y + 3] }); assert.equal(roof.ok, true);
    const rb = S.pieces.find(b => b.nid === roof.nid); assert.equal(rb.t, 2); assert.equal(rb.ax, 1);
    const cover = await act(a, { a: 'build', k: 5, c: [c(ua.x), c(ua.z), 2, y] }); assert.equal(cover.ok, true);
    assert.equal((await act(a, { a: 'build', k: 6, c: [x, z, 0, y] })).ok, false, 'no piece 6');
    const theirs = S.pieces.find(b => b.nid === cover.nid); theirs.owner = ub;
    assert.equal((await act(a, { a: 'remove', i: cover.nid })).ok, false, 'not yours'); theirs.owner = ua;
    const m0 = ua.mats; assert.equal((await act(a, { a: 'remove', i: cover.nid })).ok, true); assert.equal(ua.mats, m0);   // BUILD.refund is 0 now that building is free
    assert.ok(!S.pieces.some(b => b.nid === cover.nid));
    await until(() => a.got.some(m => m.t === 's' && m.piecesGone.includes(cover.nid)), 'piece gone in snapshot');
  });
  await t('emotes: start while standing, everyone sees them, walking or a wrong number does nothing', async () => {
    put(ua, 0, -30); ua.vx = ua.vz = 0; const from = b.got.length;
    for (const e of [99, -1, 'wave', null]) assert.equal((await act(a, { a: 'emote', e })).ok, false);
    assert.equal((await act(a, { a: 'emote', e: 7 })).ok, true); assert.equal(ua.emo.id, 'groove');
    await until(() => b.got.slice(from).some(m => m.t === 's' && m.units.some(r => r[0] === ua.id && (r[12] & 31) === 8)), 'the emote reaches the other player');
    ua.hp -= 5; await until(() => !ua.emo, 'being hit ends it'); ua.hp += 5;
    await until(() => b.last('s').units.some(r => r[0] === ua.id && r[12] === 0), 'its end reaches the other player');
  });
  await t('doors: open and shut within reach, shut doors block, everyone sees it', async () => {
    const D = sim.doors, d = D.find(d => d.kind > 0); assert.ok(D.length > 50, 'houses have doors'); assert.equal(d.open, false, 'front doors start shut'); assert.equal(d.solidOn, true);
    put(ua, d.cx + 40, d.cz); assert.equal((await act(a, { a: 'door', i: d.i, o: true })).ok, false, 'too far');
    Object.assign(ua, { x: d.cx + (d.cx - d.x) * .1, z: d.cz + (d.cz - d.z) * .1, y: d.y0 }); const from = b.got.length;
    assert.equal((await act(a, { a: 'door', i: 'x', o: true })).ok, false); assert.equal((await act(a, { a: 'door', i: d.i, o: 'yes' })).ok, false);
    assert.equal((await act(a, { a: 'door', i: d.i, o: true })).ok, true); assert.equal(d.open, true); assert.equal(d.solidOn, false);
    await until(() => b.got.slice(from).some(m => m.t === 's' && m.doors && m.doors.some(([i, o]) => i === d.i && o === 1)), 'door change reaches the other player');
    assert.equal((await act(a, { a: 'door', i: d.i, o: false })).ok, true); assert.equal(d.open, false); assert.equal(d.solidOn, true);
  });
  await t('names: a real player out of draw range is still placed for the name label, bots are not', async () => {
    const at = [ub.x, ub.z]; put(ua, -400, 0); put(ub, 300, 0); let n = a.got.length;
    const far = () => a.got.slice(n).find(m => m.t === 's' && m.tags?.some(r => r[0] === B)); await until(far, 'far player in tags');
    const m = far(); assert.ok(!m.units.some(r => r[0] === B), 'not drawn that far away'); assert.ok(m.tags.every(r => sim.humans.has(r[0]) && r[0] !== A), 'only other real players');
    assert.ok(Math.abs(m.tags.find(r => r[0] === B)[1] - 300) < 5);
    put(ub, -380, 0); n = a.got.length; await until(() => a.got.slice(n).some(m => m.t === 's' && m.units.some(r => r[0] === B) && !m.tags.length), 'drawn again when near'); put(ub, ...at);
  });
  await t('vehicles: in reach, one driver, and out again', async () => {
    const v = S.vehicles.find(v => v.type === 'jeep' && !v.driver && !v.dead), i = S.vehicles.indexOf(v);
    put(ua, v.x + 60, v.z); assert.equal((await act(a, { a: 'enter', i })).ok, false, 'too far');
    put(ua, v.x + 2, v.z); assert.equal((await act(a, { a: 'enter', i })).ok, true); assert.equal(v.driver, ua); assert.equal(row(a).veh, i);
    assert.equal((await act(a, { a: 'take', i: 9002 })).ok, false); assert.equal((await act(a, { a: 'exit' })).ok, true); assert.equal(v.driver, null);
    assert.equal((await act(a, { a: 'exit' })).ok, false); assert.equal((await act(a, { a: 'enter', i: 'x' })).ok, false); assert.equal((await act(a, { a: 'constructor' })).ok, false);
  });
  await t('a burst after a connection hiccup is not thrown away, a flood is', async () => {
    const seq = i => ({ t: 'in', n: 1000 + i, k: 0, yaw: 0, pitch: 0 });
    await wait(400); for (let i = 1; i <= 60; i++) a.send(seq(i)); assert.equal((await act(a, { a: 'stop' })).ok, true); await until(() => row(a).ack[0] === 1060, 'last input');
    await wait(400); for (let i = 1; i <= 500; i++) a.send(seq(100 + i)); await wait(300); assert.ok(row(a).ack[0] < 1600, 'flood cut off'); assert.equal(a.ws.readyState, 1); await wait(700);
  });
  await t('crates open only after holding, healing uses up an item', async () => {
    const c = S.crates.find(c => !c.open), i = S.crates.indexOf(c); Object.assign(ua, { x: c.x + 1, z: c.z, y: c.y, vx: 0, vz: 0, vy: 0, air: false });
    assert.equal((await act(a, { a: 'open', i })).ok, true); await act(a, { a: 'stop' }); await wait(1000); assert.equal(c.open, false, 'let go too early');
    assert.equal((await act(a, { a: 'open', i })).ok, true); await until(() => c.open, 'open after holding');
    ua.sh = 0; ua.hp = 100; ua.cell = 1; ua.med = 0; assert.equal((await act(a, { a: 'heal' })).ok, true); await until(() => ua.sh === 50, 'healed', 9000); assert.equal(ua.cell, 0);
    assert.equal((await act(a, { a: 'heal' })).ok, false); put(ua, spot[0], spot[1]);
  });
  await t('box up: four walls round your own cell and a roof above are all accepted', async () => {
    const c = v => Math.floor(v / 4) * 4 + 2; put(ua, c(spot[0]) - 7.7, c(spot[1]) + .3);   // a cell the earlier building tests did not use
    ua.gb = ua.y; ua.mats = 50; await wait(60); const x = c(ua.x), z = c(ua.z), y = ua.y;
    for (const side of [0, 1, 2, 3]) assert.equal((await act(a, { a: 'build', k: 1, c: [x, z, side, y] })).ok, true, 'wall ' + side);
    assert.equal((await act(a, { a: 'build', k: 4, c: [x, z, 0, y + 3] })).ok, true, 'roof');
    for (const b of S.pieces.filter(b => b.owner === ua)) await act(a, { a: 'remove', i: b.nid });
  });
  await t('an eliminated player drops back in from the sky with the glider, and the match goes on', async () => {
    sim.eliminate(ub, ua); assert.equal(ub.dead, true); assert.ok(ub.reT > S.t, 'waiting to drop back in');
    await until(() => !ub.dead, 'back in', 8000);
    assert.equal(ub.state, 'glide'); assert.ok(ub.y - sim.ground(ub.x, ub.z) > 60, 'high in the sky'); assert.equal(ub.hp, 100); assert.equal(ub.slots.length, 7);
    await until(() => b.got.some(m => m.t === 's' && m.self.state === 'glide' && !m.self.dead), 'glider in the snapshot');
    assert.equal(a.last('over'), undefined, 'the match goes on'); put(ub, spot[0], spot[1] + 14);
  });
  await t('supply drops reach every player', async () => {
    S.dropT = S.t;
    await until(() => a.last('s').drops.length === 1 && b.last('s').drops.length === 1, 'drop in snapshots');
    assert.deepEqual(a.last('s').drops[0].slice(0, 1), b.last('s').drops[0].slice(0, 1));
  });
  await t('a dropped player can come back to the same match', async () => {
    const token = b.last('welcome').token; b.ws.close(); await until(() => a.last('lobby').players.length === 1, 'leave');
    const b2 = client(port); await b2.open(); b2.send({ t: 'join', token }); await until(() => b2.last('start'), 'full state');
    assert.equal(b2.last('start').you, B); assert.equal(ub.dead, false);
    b2.ws.close();
  });
  await t('a player who stays away is removed and the match ends', async () => {
    const over = await until(() => a.last('over'), 'result', 4000);
    assert.equal(ub.dead, true); assert.equal(over.winner, a.last('welcome').name); assert.equal(over.table.length, 2);
  });
  a.ws.close();
} finally { await srv.close(); }

await t('cloud setup: extra sites, a join code from outside the code, idle connections closed', async () => {
  const s = await createServer({ port: 0, sites: siteList(['https://friends.example/']), code: 'ab12', joinWait: .3 }), s2 = await createServer({ port: 0, code: 'Fr1ends', joinWait: 5 }), h = { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==' };
  assert.equal((await request(s.port, '/ws', { ...h, origin: 'https://friends.example' })).status, 101, 'an extra site may connect');
  const idle = client(s.port); await idle.open(); await wait(700); assert.notEqual(idle.ws.readyState, 1, 'a connection that never joins is closed');
  const c = client(s.port); await c.open(); c.send({ t: 'join', name: 'Cy', code: 'ab12' }); await until(() => c.last('welcome'), 'welcome with the code'); await wait(500); assert.equal(c.ws.readyState, 1, 'a joined player stays');
  c.ws.close(); await s.close();
  const d = client(s2.port); await d.open(); d.send({ t: 'join', name: 'Di', code: 'Fr1ends!' }); await until(() => d.last('welcome'), 'a code typed with a symbol matches its cleaned form'); d.ws.close(); await s2.close();
});
// ---------- the modes, each on its own server at the same time (they do not share anything)
const party = async (n, opt = {}) => {
  const s = await createServer({ port: 0, grace: .5, ...opt }), P = [];
  for (let i = 0; i < n; i++) { const c = client(s.port); await c.open(); c.send({ t: 'join', name: 'P' + (i + 1), outfit: 'coast' }); await until(() => c.last('welcome'), 'welcome'); c.id = c.last('welcome').id; P.push(c); }
  await until(() => P[0].last('lobby').players.length === n, 'everyone in the lobby');
  const begin = async (mode, bots) => { P[0].send({ t: 'start', mode, bots }); await until(() => P.every(c => c.last('start')?.mode === mode), mode + ' starts'); return s.sim.state; };
  return { s, sim: s.sim, P, begin, u: i => s.sim.humans.get(P[i].id), end: async () => { for (const c of P) c.ws.close(); await s.close(); } };
};
const own = c => { const o = { u: new Map() }; for (const m of c.got) if (m.own) { if (m.own.s) { o.s = m.own.s; o.r = m.own.r; } for (const r of m.own.u || []) o.u.set(r[0], r); } return o; };   // what a client knows of the score
await Promise.all([
  t('the host picks the mode; others cannot, and nonsense is ignored', async () => {
    const g = await party(2), [a, b] = g.P, L = () => a.last('lobby');
    b.send({ t: 'setup', mode: 'duel' }); await wait(100); assert.equal(L().mode, 'ffa');
    for (const mode of ['beacon', 'range', 'nope', '__proto__', 'constructor', 5, null]) a.send({ t: 'setup', mode }); await wait(150); assert.equal(L().mode, 'ffa');
    a.send({ t: 'setup', mode: 'infect', bots: 999 }); await until(() => b.last('lobby').mode === 'infect', 'mode reaches everyone'); assert.equal(L().bots, 19, 'bots capped');
    a.send({ t: 'team', n: 3 }); a.send({ t: 'team', n: 'x' }); a.send({ t: 'team', n: 2 }); await until(() => b.last('lobby').players[0].team === 2, 'side'); await g.end();
  }),
  t('duels: chosen sides, even teams, friends cannot hurt each other, rounds count for both, first to 3 wins', async () => {
    const g = await party(3); g.P[0].send({ t: 'team', n: 2 }); g.P[2].send({ t: 'team', n: 2 }); await until(() => g.P[1].last('lobby').players.filter(p => p.team === 2).length === 2, 'sides');
    const S = await g.begin('duel'), [u1, u2, u3] = [0, 1, 2].map(g.u); assert.equal(S.units.length, 4); assert.deepEqual([u1.team, u2.team, u3.team], [2, 1, 2]); assert.equal(S.ship, null);
    const A = g.P[0].last('start').arena; assert.equal(A[2], 56); for (const u of S.units) assert.ok(Math.hypot(u.x - A[0], u.z - A[1]) <= 56, 'inside the arena');
    await until(() => g.P[0].got.some(m => m.ev?.some(e => e.e === 'spawn')), 'spawn place told'); assert.deepEqual(g.P[0].last('s').mates.map(r => r[0]), [u3.id], 'only your own side\'s health');
    for (const u of S.units) { u.bot && (u.think = 1e9); u.safe = 0; }
    const hp = u3.hp + u3.sh; g.sim.hurt(u3, 30, u1); assert.equal(u3.hp + u3.sh, hp, 'no friendly fire'); const h2 = u2.hp + u2.sh; g.sim.hurt(u2, 10, u1); assert.equal(u2.hp + u2.sh, h2 - 10, 'the others can be hit');
    for (let k = 1; k <= 3; k++) { const n = S.round.n; for (const u of S.units) if (u.team === 1) g.sim.eliminate(u, u1); await until(() => S.score[1] === k, 'round won'); assert.equal(u2.reT || 0, 0, 'no coming back before the next round');
      if (k < 3) { await until(() => own(g.P[1]).s?.[1] === k, 'score reaches the loser'); await until(() => S.round.n === n + 1, 'next round', 9000); assert.ok(S.units.every(u => !u.dead)); } }
    const over = await until(() => g.P[1].last('over'), 'result'); assert.equal(over.mode, 'duel'); assert.ok(over.winners.includes(u1.id) && over.winners.includes(u3.id) && !over.winners.includes(u2.id)); await g.end();
  }),
  t('battle royale: one life, and the last one left wins', async () => {
    const g = await party(3), S = await g.begin('solo', 0); for (const i of [0, 1, 2]) Object.assign(g.u(i), { state: 'ground', x: i * 40, z: 0, y: g.sim.heightAt(i * 40, 0, 200) });
    g.sim.eliminate(g.u(1), g.u(0)); await wait(400); assert.ok(!g.u(1).reT, 'does not come back'); assert.equal(S.result, null); assert.equal(g.u(1).place, 3);
    g.sim.eliminate(g.u(0), g.u(2)); const over = await until(() => g.P[0].last('over'), 'result'); assert.deepEqual(over.winners, [g.P[2].id]); assert.deepEqual(over.table.map(r => r.place), [2, 3, 1]); await g.end();
  }),
  t('build mode: nobody can be hurt, a friend can join late, the host closes it', async () => {
    const g = await party(2), S = await g.begin('build', 30); assert.equal(S.units.length, 2, 'no bots'); g.u(0).hp = 100; g.sim.hurt(g.u(0), 60, g.u(1)); g.sim.hurt(g.u(0), 60, null, false, 'fall'); assert.equal(g.u(0).hp, 100);
    assert.ok(Math.hypot(g.u(0).x - g.u(1).x, g.u(0).z - g.u(1).z) < 15, 'together');
    const c = client(g.s.port); await c.open(); c.send({ t: 'join', name: 'Late' }); await until(() => c.last('welcome'), 'welcome'); assert.equal(c.last('start'), undefined); c.send({ t: 'enter' }); await until(() => c.last('start'), 'in the match');
    assert.equal(c.last('start').units.length, 3); const id = c.last('welcome').id; await until(() => g.P[0].last('unit')?.u.id === id, 'others are told'); await until(() => g.P[0].last('s').units.some(r => r[0] === id), 'and see them');
    c.send({ t: 'leave' }); await until(() => own(g.P[0]).u.get(id)?.[5] === 1, 'gone'); c.send({ t: 'enter' }); await until(() => own(g.P[0]).u.get(id)?.[5] === 0, 'back again'); assert.equal(S.units.length, 3, 'not twice');
    c.send({ t: 'stop' }); await wait(150); assert.equal(c.last('over'), undefined, 'only the host'); g.P[0].send({ t: 'stop' }); await until(() => c.last('over') && g.P[1].last('over'), 'closed'); c.ws.close(); await g.end();
  }),
  t('gun game: an elimination gives the next weapon, the last step wins, back on the ground after two seconds', async () => {
    const g = await party(2), S = await g.begin('gungame', 0), [a, b] = [g.u(0), g.u(1)]; assert.equal(a.slots[1].n, 'pistol'); g.sim.eliminate(b, a); assert.equal(a.slots[1].n, 'mpistol'); assert.equal(S.loot.filter(l => l.it.k !== 'food').length, 0, 'no loot');
    await until(() => own(g.P[1]).u.get(a.id)?.[2] === 1, 'step reaches the others'); assert.ok(g.P[1].last('s').self.back > 0, 'countdown'); const n = g.P[1].got.length; await until(() => !b.dead, 'back', 5000); assert.equal(b.state, 'ground'); await until(() => g.P[1].got.slice(n).some(m => m.ev?.some(e => e.e === 'spawn')), 'place told');
    a.lvl = 14; await wait(100); g.sim.eliminate(b, a); const over = await until(() => g.P[0].last('over'), 'result'); assert.deepEqual(over.winners, [a.id]); assert.equal(over.table.find(r => r.id === a.id).lvl, 15); await g.end();
  }),
  t('infection: some start infected, the caught change sides, nobody can join half way, survivors win on time', async () => {
    const g = await party(2), S = await g.begin('infect', 12), z = S.units.filter(u => u.zombie); assert.equal(z.length, 4); assert.ok(z.every(u => u.bot), 'bots first'); for (const u of S.units) if (u.bot) { u.ai = 1e9; }
    const v = g.u(1); g.sim.eliminate(v, z[0]); assert.equal(v.zombie, true); assert.equal(v.team, 2); await until(() => own(g.P[1]).u.get(v.id)?.[4] === 1, 'the caught player is told');
    const c = client(g.s.port); await c.open(); c.send({ t: 'join', name: 'Late' }); await until(() => c.last('welcome'), 'welcome'); c.send({ t: 'enter' }); await wait(150); assert.equal(c.last('start'), undefined); c.ws.close();
    S.t = 180; const over = await until(() => g.P[0].last('over'), 'result'); assert.ok(over.winners.includes(g.P[0].id) && !over.winners.includes(v.id)); await g.end();
  }),
  t('moon snipers and rocket rumble: their weapons, their gravity, own rockets do not hurt', async () => {
    const g = await party(2), S = await g.begin('moon', 8); assert.equal(S.grav, .32); assert.deepEqual(g.u(0).slots.map(w => w.n), ['pickaxe', 'sniper']); g.P[0].send({ t: 'stop' }); await until(() => g.P[0].last('over'), 'end'); await until(() => !g.P[0].last('lobby').running, 'lobby');
    const R = await g.begin('rockets', 8), a = g.u(0); assert.equal(R.grav, 1); a.safe = 0; const hp = a.hp + a.sh; g.sim.hurt(a, 50, a, false, 'rocket'); assert.equal(a.hp + a.sh, hp);
    a.x = R.arena.x + 500; await until(() => Math.hypot(a.x - R.arena.x, a.z - R.arena.z) <= 90, 'the arena keeps you in'); g.P[0].send({ t: 'leave' }); g.P[1].send({ t: 'leave' }); await until(() => !g.P[0].last('lobby').running, 'ends when nobody is left'); await g.end();
  }),
]);
const locked = await createServer({ port: 0, code: '4321' });
try {
  await t('a join code is required when set', async () => {
    const c = client(locked.port); await c.open(); c.send({ t: 'join', name: 'x', code: '0000' }); await until(() => c.last('refused'), 'refusal');
    const d = client(locked.port); await d.open(); d.send({ t: 'join', name: 'y', code: '4321' }); await until(() => d.last('welcome'), 'welcome'); d.ws.close();
  });
} finally { await locked.close(); }
console.log(`${passed} online-play tests passed`);
process.exit(0);
