// API gateway for the Phase 15 services. One HTTP surface (see openapi/openapi.json), request ids, body size limit, schema validation, JSON logs, /healthz /readyz /metrics.
// Behind a TLS-terminating proxy or WAF in production (Docs/phase09_15/ops.md). Profile, shop, party and social routes are still served by Backend/ until their tables move to PostgreSQL.
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { ApiError } from '../shared/errors.mjs';
import { validate } from '../shared/schema.mjs';
import { makeLogger } from '../shared/log.mjs';
const S = {
  register: { type: 'object', required: ['email', 'password', 'username', 'birthYear'], additionalProperties: false, properties: { email: { type: 'string', maxLength: 254 }, password: { type: 'string', maxLength: 128 }, username: { type: 'string', maxLength: 16 }, birthYear: { type: 'integer', minimum: 1900, maximum: 2100 } } },
  login: { type: 'object', required: ['email', 'password', 'deviceId'], additionalProperties: false, properties: { email: { type: 'string', maxLength: 254 }, password: { type: 'string', maxLength: 128 }, deviceId: { type: 'string', minLength: 8, maxLength: 128 } } },
  refresh: { type: 'object', required: ['refreshToken', 'deviceId'], additionalProperties: false, properties: { refreshToken: { type: 'string', maxLength: 200 }, deviceId: { type: 'string', minLength: 8, maxLength: 128 } } },
  queue: { type: 'object', required: ['mode', 'platform', 'regions'], additionalProperties: false, properties: { mode: { type: 'string', enum: ['solo', 'duo', 'squad'] }, platform: { type: 'string', enum: ['pc', 'console', 'mobile'] }, crossplay: { type: 'boolean' }, party: { type: 'array', maxItems: 3, items: { type: 'string', maxLength: 64 } }, regions: { type: 'object' } } },
  results: { type: 'object', required: ['match', 'players', 'idempotencyKey', 'signature'], additionalProperties: false, properties: { match: { type: 'string', maxLength: 64 }, players: { type: 'array', maxItems: 100, items: { type: 'object' } }, idempotencyKey: { type: 'string', maxLength: 64 }, signature: { type: 'string', maxLength: 128 } } },
};
export function createGateway({ auth, matchmaker, results, serverKey, mmr = () => 1000, log = makeLogger('gateway'), maxBody = 65536 }) {
  if (!serverKey || serverKey.length < 32) throw new Error('serverKey must be at least 32 characters');
  const ip = (req) => req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;
  const bearer = (req) => auth.verifyAccess((req.headers.authorization ?? '').replace(/^Bearer /, ''));
  const routes = {
    'GET /healthz': () => ({ ok: true }), 'GET /readyz': () => ({ ready: true }), 'GET /.well-known/jwks.json': () => ({ keys: auth.keys.publicJwks() }),
    'POST /v1/auth/register': { schema: S.register, run: (b, r) => auth.register(b, ip(r)) }, 'POST /v1/auth/login': { schema: S.login, run: (b, r) => auth.login(b, ip(r)) },
    'POST /v1/auth/refresh': { schema: S.refresh, run: (b) => auth.refresh(b) }, 'POST /v1/auth/logout': { run: (b) => auth.logout(b) },
    'POST /v1/auth/logout-all': { user: true, run: (b, r, u) => auth.logoutEverywhere(u.sub) }, 'DELETE /v1/account': { user: true, run: (b, r, u) => auth.deleteAccount(u.sub) },
    'POST /v1/queue': { user: true, schema: S.queue, run: (b, r, u) => { if (!u.online) throw new ApiError(403, 'parental_consent_required'); return matchmaker.enqueue({ players: [u.sub, ...(b.party ?? [])], mode: b.mode, platform: b.platform, crossplay: b.crossplay ?? true, mmr: mmr(u.sub), regions: b.regions }); } },
    'GET /v1/queue': { user: true, run: (b, r, u) => matchmaker.status(u.sub) }, 'DELETE /v1/queue': { user: true, run: (b, r, u) => matchmaker.cancel(u.sub) },
    'POST /v1/server/results': { server: true, schema: S.results, run: (b) => results.submit(b) },
  };
  const metrics = { requests: 0, errors: 0, byRoute: new Map() };
  return createServer(async (req, res) => {
    const id = randomUUID(), t0 = Date.now(); const send = (status, data, type = 'application/json') => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-request-id': id, 'x-content-type-options': 'nosniff' }); res.end(type === 'application/json' ? JSON.stringify(data) : data); };
    const route = `${req.method} ${req.url.split('?')[0]}`; metrics.requests++;
    try {
      if (route === 'GET /metrics') return send(200, `# TYPE uc_http_requests_total counter\nuc_http_requests_total ${metrics.requests}\n# TYPE uc_http_errors_total counter\nuc_http_errors_total ${metrics.errors}\n` + matchmaker.metricsText(), 'text/plain; version=0.0.4');
      const r = Object.hasOwn(routes, route) ? routes[route] : null; if (!r) throw new ApiError(404, 'no_route');
      if (typeof r === 'function') return send(200, r());
      if (r.server) { const k = Buffer.from(String(req.headers['x-server-key'] ?? '')), w = Buffer.from(serverKey); const ok = k.length === w.length && (await import('node:crypto')).timingSafeEqual(k, w); if (!ok) throw new ApiError(401, 'bad_server_key'); }
      const user = r.user ? bearer(req) : null; let body = {};
      if (req.method === 'POST') { let size = 0; const parts = []; for await (const c of req) { if ((size += c.length) > maxBody) throw new ApiError(413, 'too_large'); parts.push(c); } if (size) { try { body = JSON.parse(Buffer.concat(parts)); } catch { throw new ApiError(400, 'bad_json'); } } }
      if (r.schema) validate(r.schema, body); else if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, 'bad_json');
      send(200, await r.run(body, req, user)); log.info('request', { id, route, ms: Date.now() - t0, status: 200 });
    } catch (e) {
      metrics.errors++; if (e instanceof ApiError) { log.info('request', { id, route, ms: Date.now() - t0, status: e.status, code: e.code }); return send(e.status, { error: e.code }); }
      log.error('unhandled', { id, route, err: String(e?.stack ?? e).slice(0, 500) }); send(500, { error: 'internal' });
    }
  });
}
