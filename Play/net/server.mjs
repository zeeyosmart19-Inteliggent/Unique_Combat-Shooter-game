// UNIQUE COMBAT game server: serves the browser game and runs online matches. No packages to install.
//   node Play/net/server.mjs              this computer only
//   node Play/net/server.mjs --lan        other devices on your network too (prints a join code)
//   node Play/net/server.mjs --cloud      on a cloud host (Render, see render.yaml): listens on $PORT, join code from $UC_JOIN_CODE if set
//   --sites a,b                           more pages that may connect, besides game/online.json's sites and $UC_SITES
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createSim } from './sim.mjs';
import { accept } from './ws.mjs';

const PLAY = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.bin': 'application/octet-stream', '.json': 'application/json' };
const clean = (s, max = 16) => String(s ?? '').replace(/[^A-Za-z0-9 _-]/g, '').trim().slice(0, max);
export const MAX_PLAYERS = 8, GRACE_SECONDS = 30, BURST = 240, MAX_SOCKETS = 64, JOIN_WAIT = 15;   // open connections at most; seconds a connection may wait before joining
// pages that may connect besides the server's own address: game/online.json (shared with the page), plus extra ones
export function siteList(extra = []) {
  let cfg = []; try { cfg = JSON.parse(fs.readFileSync(path.join(PLAY, 'game/online.json'), 'utf8')).sites || []; } catch { /* no file: own address only */ }
  const out = new Set(); for (const s of [...cfg, ...extra]) { try { out.add(new URL(String(s).trim()).origin); } catch { /* skip a bad entry */ } } return out;
}

export function createServer({ host = '127.0.0.1', port = 8770, code = '', hz = 30, grace = GRACE_SECONDS, sites = siteList(), joinWait = JOIN_WAIT, log = () => {} } = {}) {
  const sim = createSim();
  const players = new Map();                  // id -> {id, token, name, outfit, sock, inMatch, gone, count, bad}
  let nextId = 1, running = false, ticks = 0, mode = 'ffa', bots = sim.modes[mode].net[0];

  const web = http.createServer((req, res) => {
    // any page may ask whether the server is up (the game's own pages on another site do, to wake a sleeping cloud server)
    if (req.url === '/ping') { res.writeHead(200, { 'content-type': 'text/plain', 'access-control-allow-origin': '*', 'cache-control': 'no-store' }).end('unique-combat'); return; }
    let file;
    try { file = path.normalize(path.join(PLAY, decodeURIComponent(new URL(req.url, 'http://x').pathname))); } catch { file = ''; }
    if (file === path.normalize(PLAY + path.sep)) file = path.join(PLAY, 'index.html');
    // only the game's own web files; the server's source and anything outside Play/ stay private
    if (!file.startsWith(PLAY + path.sep) || file.startsWith(path.join(PLAY, 'net') + path.sep) && !/(^|[/-])client\.js$/.test(path.basename(file)) || !TYPES[path.extname(file)]) { res.writeHead(404).end('Not found'); return; }
    fs.readFile(file, (err, data) => { if (err) { res.writeHead(404).end('Not found'); return; } res.writeHead(200, { 'content-type': TYPES[path.extname(file)], 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }).end(data); });
  });

  const send = (p, msg) => p.sock && p.sock.send(JSON.stringify(msg));
  const hostId = () => [...players.values()].find(p => p.sock)?.id;
  const lobby = () => { for (const p of players.values()) send(p, { t: 'lobby', you: p.id, host: hostId(), running, mode, bots, players: [...players.values()].filter(q => q.sock).map(q => ({ id: q.id, name: q.name, playing: q.inMatch, team: q.team || 0 })) }); };

  function join(sock, m) {
    if (code && clean(m.code) !== code) { /* both sides cleaned the same way, so a code typed with a symbol in it still matches */ sock.send(JSON.stringify({ t: 'refused', why: 'Wrong join code.' })); sock.close(); return null; }
    let p = m.token && [...players.values()].find(q => q.token === m.token && !q.sock);
    if (!p) {
      if ([...players.values()].filter(q => q.sock || q.inMatch).length >= MAX_PLAYERS) { sock.send(JSON.stringify({ t: 'refused', why: 'The game is full.' })); sock.close(); return null; }
      const id = nextId++;
      p = { id, token: crypto.randomBytes(16).toString('hex'), name: '', inMatch: false, count: 0, bad: 0 };
      const want = clean(m.name) || 'Player';
      p.name = [...players.values()].some(q => q.name === want) ? `${want.slice(0, 13)} ${id}` : want;
      p.outfit = clean(m.outfit, 24) || 'coast';
      p.mask = clean(m.mask, 24) || null;          // cosmetic only; the match keeps it only if it names a known mask
      players.set(id, p);
    }
    p.sock = sock; p.gone = 0;
    send(p, { t: 'welcome', id: p.id, token: p.token, name: p.name });
    if (running && p.inMatch) send(p, sim.fullState(p.id));
    log(`${p.name} joined`);
    lobby();
    return p;
  }

  // the host chooses the next match; anything that is not a known online mode or a whole number is ignored
  function setup(m) {
    if (typeof m.mode === 'string' && m.mode !== mode && Object.hasOwn(sim.modes, m.mode) && sim.modes[m.mode].net) { mode = m.mode; bots = sim.modes[mode].net[0]; }
    if (Number.isInteger(m.bots) && mode !== 'duel') bots = Math.min(sim.modes[mode].net[1], Math.max(0, m.bots));
  }
  const card = p => ({ id: p.id, name: p.name, outfit: p.outfit, mask: p.mask, team: p.team || 0 });

  function startMatch(m) {
    const list = [...players.values()].filter(p => p.sock);
    if (running || !list.length) return;
    setup(m);
    let fill = bots;
    if (mode === 'duel') { const side = n => list.filter(p => p.team === n).length, size = Math.min(MAX_PLAYERS / 2, Math.max(2, Math.ceil(list.length / 2), side(1), side(2))); fill = size * 2 - list.length; }   // practice bots make the sides even
    else if (mode !== 'build' && list.length + fill < 2) fill = 1;
    sim.begin(list.map(card), fill, mode);
    running = true; ticks = 0;
    for (const p of list) { p.inMatch = true; send(p, sim.fullState(p.id)); }
    log(`match started: ${mode}, ${list.length} player(s), ${fill} bot(s)`);
    lobby();
  }

  // joining a match that is already running, where the mode allows it
  function enterMatch(p) {
    if (!running || p.inMatch || !sim.enter(card(p))) return;
    p.inMatch = true; const u = sim.info(p.id);
    for (const q of players.values()) if (q.inMatch && q !== p) send(q, { t: 'unit', u });
    send(p, sim.fullState(p.id)); log(`${p.name} entered the match`); lobby();
  }

  function finish() {
    const result = sim.result;
    for (const p of players.values()) if (p.inMatch) send(p, { t: 'over', ...result });
    for (const [id, p] of players) { p.inMatch = false; if (!p.sock) players.delete(id); }
    running = false;
    log(`match over, winner: ${result.winner ?? 'nobody'}`);
    lobby();
  }

  const step = 1 / hz;
  const clock = setInterval(() => {
    for (const p of players.values()) p.count = Math.max(0, p.count - 12);
    if (!running) return;
    for (const p of players.values()) if (!p.sock && p.inMatch && p.gone && Date.now() - p.gone >= grace * 1000) { sim.leave(p.id); players.delete(p.id); }   // their place is free, and the old token no longer works
    sim.tick(step);
    if (++ticks % 2 === 0 || sim.result) { const view = sim.snapshot(); for (const p of players.values()) if (p.inMatch && p.sock) send(p, view(p.id)); }
    if (sim.result) finish();
  }, step * 1000);

  const sockets = new Set();
  web.on('upgrade', (req, socket) => {
    if (sockets.size >= MAX_SOCKETS) { socket.end('HTTP/1.1 503 Service Unavailable\r\n\r\n'); return; }
    sockets.add(socket); socket.once('close', () => sockets.delete(socket));
    let me = null;
    const wait = setTimeout(() => { if (!me && sock) sock.close(); }, joinWait * 1000);   // a connection that never joins is closed
    socket.once('close', () => clearTimeout(wait));
    const sock = accept(req, socket, {
      origins: sites,
      message(text) {
        if (me && me.count >= BURST) { if (++me.bad > 600) sock.close(); return; }   // 360 messages a second, and a bad connection may deliver up to two seconds' worth at once
        if (me) me.count++;
        let m; try { m = JSON.parse(text); } catch { return; }
        if (!m || typeof m !== 'object') return;
        if (!me) { if (m.t === 'join') me = join(sock, m); return; }
        if (m.t === 'start') { if (me.id === hostId()) startMatch(m); }
        else if (m.t === 'setup') { if (me.id === hostId() && !running) { setup(m); lobby(); } }
        else if (m.t === 'team') { if ([0, 1, 2].includes(m.n) && !running) { me.team = m.n; lobby(); } }
        else if (m.t === 'enter') enterMatch(me);
        else if (m.t === 'stop') { if (running && me.id === hostId()) sim.stop(); }
        else if (m.t === 'leave') { if (running && me.inMatch) { sim.leave(me.id); me.inMatch = false; lobby(); } }
        else if (running && me.inMatch) sim.input(me.id, m);
      },
      closed() {
        if (!me || me.sock !== sock) return;
        me.sock = null; log(`${me.name} disconnected`);
        if (running && me.inMatch) { me.gone = Date.now(); sim.idle(me.id); } else players.delete(me.id);
        lobby();
      },
    });
  });

  return new Promise((resolve, reject) => {
    web.once('error', reject);
    web.listen(port, host, () => resolve({
      port: web.address().port, sim,
      close: () => new Promise(done => { clearInterval(clock); for (const s of sockets) s.destroy(); web.closeAllConnections(); web.close(done); }),
    }));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
  const lan = process.argv.includes('--lan'), cloud = process.argv.includes('--cloud'), port = (cloud && Number(process.env.PORT)) || Number(arg('--port')) || 8770;
  const code = cloud ? clean(process.env.UC_JOIN_CODE) : lan ? String(crypto.randomInt(1000, 10000)) : '';
  const sites = siteList([...(arg('--sites') || '').split(','), ...(process.env.UC_SITES || '').split(',')].filter(Boolean));
  const s = await createServer({ host: lan || cloud ? '0.0.0.0' : '127.0.0.1', port, code, sites, log: m => console.log(m) });
  if (cloud) console.log(`Online server on port ${s.port}. Pages that may connect: its own address, ${[...sites].join(', ') || 'no others'}. Join code: ${code ? 'set' : 'none (anyone with the address can join)'}.`);
  else console.log(`Play on this computer:  http://127.0.0.1:${s.port}/`);
  if (lan) {
    for (const n of Object.values(os.networkInterfaces()).flat()) if (n.family === 'IPv4' && !n.internal) console.log(`Other devices:          http://${n.address}:${s.port}/`);
    console.log(`Join code: ${code}`);
    console.log('Use --lan only on a network you trust. The connection is not encrypted.');
  }
}
