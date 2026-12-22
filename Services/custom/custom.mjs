// Custom matches and private lobbies (phase 17.5). Settings are validated on the server against a schema; rewards and leaderboard credit are always off.
import { randomBytes } from 'node:crypto';
import { fail } from '../shared/errors.mjs';
export const SCHEMA = {
  playerCap: { min: 2, max: 100 }, teamSize: { enum: [1, 2, 4] }, building: { bool: true }, lootMultiplier: { min: 0.5, max: 3 }, gravity: { min: 0.6, max: 1 }, zoneSpeed: { min: 0.5, max: 2 }, startingHealth: { min: 50, max: 100 }, friendlyFire: { bool: true }, spectatorSlots: { min: 0, max: 10 },
};
export const PRESETS = { hardcore: { building: false, startingHealth: 50, lootMultiplier: 1 }, lowGravity: { gravity: 0.6 }, noBuilding: { building: false }, lootDouble: { lootMultiplier: 2 } };
export function validateSettings(s) {
  const out = {}, bad = [];
  for (const [k, v] of Object.entries(s ?? {})) { const r = SCHEMA[k]; if (!r) { bad.push(`${k}: unknown`); continue; } if (r.bool ? typeof v !== 'boolean' : r.enum ? !r.enum.includes(v) : (typeof v !== 'number' || !Number.isFinite(v) || v < r.min || v > r.max)) { bad.push(`${k}: out of range`); continue; } out[k] = v; }
  if (bad.length) fail(400, 'illegal_settings', bad); return out;
}
/** Host permission: only an authorised creator or a verified account may host. Roles: host, player, spectator. */
export class CustomLobbies {
  constructor({ canHost = () => false, now = Date.now, maxPerHostPerDay = 20 } = {}) { Object.assign(this, { canHost, now, maxPerHostPerDay }); this.lobbies = new Map(); this.created = new Map(); }
  create(host, { preset, settings = {} } = {}) {
    if (!this.canHost(host)) fail(403, 'not_allowed_to_host');
    const day = Math.floor(this.now() / 86400e3), k = `${host}|${day}`; if ((this.created.get(k) ?? 0) >= this.maxPerHostPerDay) fail(429, 'host_limit'); this.created.set(k, (this.created.get(k) ?? 0) + 1);
    if (preset && !PRESETS[preset]) fail(400, 'bad_preset'); const code = randomBytes(4).toString('hex').toUpperCase(), s = validateSettings({ ...(preset ? PRESETS[preset] : {}), ...settings });
    const l = { code, host, settings: { playerCap: 100, teamSize: 1, building: true, lootMultiplier: 1, gravity: 1, zoneSpeed: 1, startingHealth: 100, friendlyFire: false, spectatorSlots: 2, ...s }, players: new Set(), spectators: new Set(), banned: new Set(), state: 'open', rewards: false, countsForLeaderboards: false };
    this.lobbies.set(code, l); return l;
  }
  get(code) { const l = this.lobbies.get(code); if (!l) fail(404, 'no_lobby'); return l; }
  join(code, a, { spectator = false } = {}) {
    const l = this.get(code); if (l.banned.has(a)) fail(403, 'banned'); if (l.state !== 'open') fail(409, 'started');
    if (spectator) { if (l.spectators.size >= l.settings.spectatorSlots) fail(409, 'no_spectator_slots'); l.spectators.add(a); return 'spectator'; }
    if (l.players.size >= l.settings.playerCap) fail(409, 'full'); l.players.add(a); return 'player';
  }
  update(code, actor, settings) { const l = this.get(code); if (actor !== l.host) fail(403, 'host_only'); if (l.state !== 'open') fail(409, 'started'); Object.assign(l.settings, validateSettings(settings)); return l.settings; }
  kick(code, actor, target, ban = false) { const l = this.get(code); if (actor !== l.host) fail(403, 'host_only'); if (target === l.host) fail(400, 'cannot_kick_host'); l.players.delete(target); l.spectators.delete(target); if (ban) l.banned.add(target); return { ok: true }; }
  start(code, actor) { const l = this.get(code); if (actor !== l.host) fail(403, 'host_only'); if (l.state !== 'open') fail(409, 'started'); if (l.players.size < 2) fail(409, 'need_two_players'); l.state = 'running'; return { settings: l.settings, pool: 'custom', rewards: false }; }
  stop(code, actor) { const l = this.get(code); if (actor !== l.host) fail(403, 'host_only'); l.state = 'ended'; return { ok: true }; }
}
