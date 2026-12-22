// Game server allocation. IAllocator is one method: allocate({ region, matchId, mode, matchKey, players }) -> { serverId, host, port }.
// Implementations: AgonesAllocator (Kubernetes fleets; written against the Agones allocator REST API, not run here), LocalAllocator (fixed list, for development and tests).
// Providers such as GameLift, Multiplay or Hathora would be three more implementations of the same method.
import { ApiError } from '../shared/errors.mjs';
export class LocalAllocator {
  constructor(servers) { this.free = servers.map((s, i) => ({ serverId: `local-${i}`, ...s })); this.busy = new Map(); }
  async allocate({ region, matchId }) { const i = this.free.findIndex((s) => !s.region || s.region === region); if (i < 0) throw new ApiError(503, 'no_capacity'); const [s] = this.free.splice(i, 1); this.busy.set(matchId, s); return s; }
  release(matchId) { const s = this.busy.get(matchId); if (s) { this.busy.delete(matchId); this.free.push(s); } }
}
/** Agones allocator service (agones-allocator, gRPC-gateway REST). One fleet per region named uc-<region>. The match key travels as an annotation the server reads through the Agones SDK. */
export class AgonesAllocator {
  constructor({ url, namespace = 'uc', fleetPrefix = 'uc-', fetchImpl = fetch, timeoutMs = 5000, token }) { Object.assign(this, { url, namespace, fleetPrefix, fetchImpl, timeoutMs, token }); }
  async allocate({ region, matchId, mode, matchKey }) {
    const body = { namespace: this.namespace, gameServerSelectors: [{ matchLabels: { 'agones.dev/fleet': `${this.fleetPrefix}${region}` } }],
      metadata: { labels: { 'uc/match': matchId.slice(0, 63), 'uc/mode': mode }, annotations: { 'uc/match-key': matchKey, 'uc/match-id': matchId } } };
    let res; try { res = await this.fetchImpl(`${this.url}/gameserverallocation`, { method: 'POST', headers: { 'content-type': 'application/json', ...(this.token ? { authorization: `Bearer ${this.token}` } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(this.timeoutMs) }); } catch { throw new ApiError(503, 'allocator_unreachable'); }
    if (res.status === 429 || res.status === 503) throw new ApiError(503, 'no_capacity'); if (!res.ok) throw new ApiError(502, 'allocator_error');
    const j = await res.json(), port = j.ports?.find((p) => p.name === 'game') ?? j.ports?.[0]; if (!j.gameServerName || !j.address || !port) throw new ApiError(502, 'allocator_bad_response');
    return { serverId: j.gameServerName, host: j.address, port: port.port };
  }
}
/** Spend limits: at most maxServers running per region and maxPerMinute new allocations in total. A refused allocation leaves players queued. */
export class CostGuard {
  constructor(inner, { maxServers = 200, maxPerMinute = 60, now = Date.now } = {}) { Object.assign(this, { inner, maxServers, maxPerMinute, now }); this.live = new Map(); this.stamps = []; }
  async allocate(req) {
    const t = this.now(); this.stamps = this.stamps.filter((s) => t - s < 60000);
    if (this.stamps.length >= this.maxPerMinute) throw new ApiError(429, 'allocation_rate_limit'); if ((this.live.get(req.region) ?? 0) >= this.maxServers) throw new ApiError(503, 'region_at_cap');
    const s = await this.inner.allocate(req); this.stamps.push(t); this.live.set(req.region, (this.live.get(req.region) ?? 0) + 1); s.region = req.region; return s;
  }
  ended(region) { this.live.set(region, Math.max(0, (this.live.get(region) ?? 1) - 1)); }
}
/** Server lifecycle from the backend's point of view: Allocated -> Ready (server confirmed) -> Done. A server that never confirms is marked failed and its match is returned to the queue. */
export class Lifecycle {
  constructor({ now = Date.now, readyTimeoutMs = 60000, maxMatchMs = 3600e3 } = {}) { Object.assign(this, { now, readyTimeoutMs, maxMatchMs }); this.items = new Map(); }
  allocated(matchId, server) { this.items.set(matchId, { server, state: 'allocated', at: this.now() }); }
  ready(matchId) { const i = this.items.get(matchId); if (i && i.state === 'allocated') { i.state = 'ready'; i.at = this.now(); } }
  done(matchId) { const i = this.items.get(matchId); if (i) i.state = 'done'; }
  /** Returns the matches that need action: { matchId, action: 'requeue' | 'kill' }. */
  sweep() { const t = this.now(), out = []; for (const [id, i] of this.items) { if (i.state === 'allocated' && t - i.at > this.readyTimeoutMs) { i.state = 'failed'; out.push({ matchId: id, action: 'requeue' }); } else if (i.state === 'ready' && t - i.at > this.maxMatchMs) { i.state = 'failed'; out.push({ matchId: id, action: 'kill' }); } } return out; }
}
