// UNIQUE COMBAT game server: serves the browser game and runs online matches. No packages to install.
//   node Play/net/server.mjs              this computer only
//   node Play/net/server.mjs --lan        other devices on your network too (prints a join code)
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
export const MAX_PLAYERS = 8, GRACE_SECONDS = 30, BURST = 240;

export function createServer({ host = '127.0.0.1', port = 8770, code = '', hz = 30, grace = GRACE_SECONDS, log = () => {} } = {}) {
  const sim = createSim();
  const players = new Map();                  // id -> {id, token, name, outfit, sock, inMatch, gone, count, bad}
  let nextId = 1, running = false, ticks = 0, bots = 20;

  const web = http.createServer((req, res) => {
    if (req.url === '/ping') { res.writeHead(200, { 'content-type': 'text/plain' }).end('unique-combat'); return; }
    let file;
    try { file = path.normalize(path.join(PLAY, decodeURIComponent(new URL(req.url, 'http://x').pathname))); } catch { file = ''; }
    if (file === path.normalize(PLAY + path.sep)) file = path.join(PLAY, 'index.html');
    // only the game's own web files; the server's source and anything outside Play/ stay private
    if (!file.startsWith(PLAY + path.sep) || file.startsWith(path.join(PLAY, 'net') + path.sep) && !/(^|[/-])client\.js$/.test(path.basename(file)) || !TYPES[path.extname(file)]) { res.writeHead(404).end('Not found'); return; }
    fs.readFile(file, (err, data) => { if (err) { res.writeHead(404).end('Not found'); return; } res.writeHead(200, { 'content-type': TYPES[path.extname(file)], 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }).end(data); });
  });

  const send = (p, msg) => p.sock && p.sock.send(JSON.stringify(msg));
  const hostId = () => [...players.values()].find(p => p.sock)?.id;
  const lobby = () => { for (const p of players.values()) send(p, { t: 'lobby', you: p.id, host: hostId(), running, bots, players: [...players.values()].filter(q => q.sock).map(q => ({ id: q.id, name: q.name, playing: q.inMatch })) }); };

  function join(sock, m) {
    if (code && String(m.code ?? '') !== code) { sock.send(JSON.stringify({ t: 'refused', why: 'Wrong join code.' })); sock.close(); return null; }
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

  function startMatch(want) {
    const list = [...players.values()].filter(p => p.sock);
    if (running || !list.length) return;
    bots = Math.min(39, Math.max(0, Number.isInteger(want) ? want : bots));
    if (list.length + bots < 2) bots = 1;
    sim.begin(list.map(p => ({ id: p.id, name: p.name, outfit: p.outfit, mask: p.mask })), bots);
    running = true; ticks = 0;
    for (const p of list) { p.inMatch = true; send(p, sim.fullState(p.id)); }
    log(`match started: ${list.length} player(s), ${bots} bot(s)`);
    lobby();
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
    for (const p of players.values()) if (!p.sock && p.inMatch && p.gone && Date.now() - p.gone >= grace * 1000) { sim.leave(p.id); p.gone = 0; }
    sim.tick(step);
    if (++ticks % 2 === 0 || sim.result) { const view = sim.snapshot(); for (const p of players.values()) if (p.inMatch && p.sock) send(p, view(p.id)); }
    if (sim.result) finish();
  }, step * 1000);

  const sockets = new Set();
  web.on('upgrade', (req, socket) => {
    sockets.add(socket); socket.once('close', () => sockets.delete(socket));
    let me = null;
    const sock = accept(req, socket, {
      message(text) {
        if (me && me.count >= BURST) { if (++me.bad > 600) sock.close(); return; }   // 360 messages a second, and a bad connection may deliver up to two seconds' worth at once
        if (me) me.count++;
        let m; try { m = JSON.parse(text); } catch { return; }
        if (!m || typeof m !== 'object') return;
        if (!me) { if (m.t === 'join') me = join(sock, m); return; }
        if (m.t === 'start') { if (me.id === hostId()) startMatch(m.bots); }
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
  const lan = process.argv.includes('--lan'), port = Number(arg('--port')) || 8770;
  const code = lan ? String(crypto.randomInt(1000, 10000)) : '';
  const s = await createServer({ host: lan ? '0.0.0.0' : '127.0.0.1', port, code, log: m => console.log(m) });
  console.log(`Play on this computer:  http://127.0.0.1:${s.port}/`);
  if (lan) {
    for (const n of Object.values(os.networkInterfaces()).flat()) if (n.family === 'IPv4' && !n.internal) console.log(`Other devices:          http://${n.address}:${s.port}/`);
    console.log(`Join code: ${code}`);
    console.log('Use --lan only on a network you trust. The connection is not encrypted.');
  }
}
