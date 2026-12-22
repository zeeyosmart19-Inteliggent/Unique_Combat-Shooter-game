// Feature flags and kill switches for live operations (phase 26.4). Staff-only changes with an audit log; game servers and clients read the signed snapshot.
import { createHash, createHmac } from 'node:crypto';
import { fail } from '../shared/errors.mjs';
const ROLE = { support: [], liveops: ['set'], admin: ['set', 'kill'] };
export class Flags {
  constructor({ now = Date.now, key }) { if (!key || key.length < 32) throw new Error('flag signing key must be at least 32 characters'); Object.assign(this, { now, key }); this.flags = new Map(); this.staff = new Map(); this.audit = []; this.version = 0; }
  addStaff(id, role) { this.staff.set(id, role); }
  need(actor, action) { if (!(ROLE[this.staff.get(actor)] ?? []).includes(action)) { this.audit.push({ actor, action: 'denied:' + action, at: this.now() }); fail(403, 'forbidden'); } }
  define(name, def = { on: false, percent: 100, kill: false }) { this.flags.set(name, { on: false, percent: 100, kill: false, ...def }); }
  set(actor, name, patch) { this.need(actor, 'set'); const f = this.flags.get(name); if (!f) fail(404, 'no_flag'); if (f.kill) fail(409, 'killed'); if (patch.percent !== undefined && !(patch.percent >= 0 && patch.percent <= 100)) fail(400, 'bad_percent'); Object.assign(f, { on: patch.on ?? f.on, percent: patch.percent ?? f.percent }); this.version++; this.audit.push({ actor, action: 'set', name, patch, at: this.now() }); return f; }
  /** A kill switch turns the feature off for everyone at once, ignores rollout percent, and can only be undone by an admin through `revive`. */
  kill(actor, name) { this.need(actor, 'kill'); const f = this.flags.get(name); if (!f) fail(404, 'no_flag'); f.kill = true; f.on = false; this.version++; this.audit.push({ actor, action: 'kill', name, at: this.now() }); }
  revive(actor, name) { this.need(actor, 'kill'); this.flags.get(name).kill = false; this.version++; this.audit.push({ actor, action: 'revive', name, at: this.now() }); }
  enabled(name, account = '') { const f = this.flags.get(name); if (!f || f.kill || !f.on) return false; if (f.percent >= 100) return true; return createHash('sha256').update(`${name}|${account}`).digest().readUInt16LE(0) / 65536 * 100 < f.percent; }
  snapshot() { const body = JSON.stringify({ version: this.version, at: this.now(), flags: Object.fromEntries([...this.flags].map(([n, f]) => [n, { on: f.on && !f.kill, percent: f.percent }])) }); return { body, signature: createHmac('sha256', this.key).update(body).digest('hex') }; }
}
export const verifySnapshot = (key, s) => createHmac('sha256', key).update(s.body).digest('hex') === s.signature;
