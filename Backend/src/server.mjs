// UNIQUE COMBAT backend HTTP layer. Put it behind a TLS-terminating proxy; it speaks plain HTTP itself.
import { createServer } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { ApiError, Core } from './core.mjs';
import { Telemetry } from './telemetry.mjs';
import { checkResultSignature } from './result_sig.mjs';

const hash = (s) => createHash('sha256').update(String(s)).digest();
export function createApp(core, { serverKey, resultKey, ratePerSec = 10, burst = 30, now = Date.now, telemetry = new Telemetry() }) {
  if (!serverKey || serverKey.length < 32) throw new Error('SERVER_KEY must be at least 32 characters');
  const open = { 'POST /v1/auth/guest': (b) => core.guest(b), 'GET /healthz': () => ({ ok: true }), 'POST /telemetry': (b) => telemetry.ingest(b) };
  const player = {
    'GET /v1/profile': (id) => core.profile(id), 'DELETE /v1/account': (id) => core.deleteAccount(id),
    'GET /v1/shop': () => core.shop(), 'POST /v1/shop/buy': (id, b) => core.buy(id, b), 'POST /v1/loadout': (id, b) => core.equip(id, b), 'POST /v1/appearance': (id, b) => core.setAppearance(id, b),
    'GET /v1/friends': (id) => core.friends(id), 'POST /v1/friends/add': (id, b) => core.addFriend(id, b), 'POST /v1/friends/remove': (id, b) => core.removeFriend(id, b),
    'POST /v1/friends/block': (id, b) => core.block(id, b), 'POST /v1/report': (id, b) => core.report(id, b),
    'GET /v1/party': (id) => core.party(id), 'POST /v1/party': (id) => core.createParty(id), 'POST /v1/party/join': (id, b) => core.joinParty(id, b), 'POST /v1/party/leave': (id) => core.leaveParty(id),
    'GET /v1/queue': (id) => core.status(id), 'POST /v1/queue': (id, b) => core.enqueue(id, b), 'DELETE /v1/queue': (id) => core.cancel(id) };
  const server = { 'POST /v1/server/register': (b) => core.registerServer(b), 'POST /v1/server/ticket': (b) => core.consumeTicket(b), 'POST /v1/server/results': (b) => { if (resultKey) { const bad = checkResultSignature(resultKey, b); if (bad) throw new ApiError(401, bad); } return core.submitResults(b); } };   // with RESULT_KEY set, unsigned results are refused
  const buckets = new Map();
  const allow = (key) => {
    const t = now(); if (buckets.size > 50000) buckets.clear();
    const b = buckets.get(key) ?? { n: burst, t }; b.n = Math.min(burst, b.n + ((t - b.t) / 1000) * ratePerSec); b.t = t; buckets.set(key, b);
    if (b.n < 1) return false; b.n--; return true;
  };
  const body = async (req) => {
    if (req.method === 'GET' || req.method === 'DELETE') return {};
    let size = 0; const parts = [];
    for await (const c of req) { if ((size += c.length) > 65536) throw new ApiError(413, 'too_large'); parts.push(c); }
    if (!size) return {};
    try { const v = JSON.parse(Buffer.concat(parts)); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch { /* handled below */ }
    throw new ApiError(400, 'bad_json');
  };
  return createServer(async (req, res) => {
    const send = (status, data) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(data)); };
    try {
      const route = `${req.method} ${req.url.split('?')[0]}`;
      if (Object.hasOwn(server, route)) {
        if (!timingSafeEqual(hash(req.headers['x-server-key'] ?? ''), hash(serverKey))) throw new ApiError(401, 'bad_server_key');
        return send(200, server[route](await body(req)));
      }
      if (Object.hasOwn(open, route)) { if (!allow(`ip:${req.socket.remoteAddress}`)) throw new ApiError(429, 'slow_down'); return send(200, open[route](await body(req))); }
      if (!Object.hasOwn(player, route)) throw new ApiError(404, 'no_route');
      const id = core.verify((req.headers.authorization ?? '').replace(/^Bearer /, ''));
      if (!allow(id)) throw new ApiError(429, 'slow_down');
      send(200, player[route](id, await body(req)));
    } catch (e) {
      if (e instanceof ApiError) return send(e.status, { error: e.code });
      console.error(e); send(500, { error: 'internal' });
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const core = new Core({ path: process.env.DB_PATH ?? 'uc.sqlite', secret: process.env.TOKEN_SECRET, minPlayers: Number(process.env.MIN_PLAYERS ?? 2) });
  const app = createApp(core, { serverKey: process.env.SERVER_KEY, resultKey: process.env.RESULT_KEY, telemetry: new Telemetry({ file: process.env.TELEMETRY_LOG }) });
  app.listen(Number(process.env.PORT ?? 8080), () => console.log('listening', app.address().port));
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => app.close(() => { core.db.close(); process.exit(0); }));
}
