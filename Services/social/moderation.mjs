// Reports, sanctions and appeals (phase 20.5). Every action goes through RBAC and the audit log; every sanction is checked by the other services through isSanctioned().
import { fail } from '../shared/errors.mjs';
export const ROLES = { viewer: ['read'], moderator: ['read', 'warn', 'mute', 'suspend', 'reset_name', 'review_appeal'], admin: ['read', 'warn', 'mute', 'suspend', 'ban', 'reset_name', 'review_appeal', 'shadow_ban', 'revoke'] };
export const REASONS = ['cheating', 'abuse', 'harassment', 'spam', 'name', 'other'];
export class Moderation {
  constructor({ now = Date.now, notify = () => {}, retentionDays = 30, reportsPerDay = 10 } = {}) { Object.assign(this, { now, notify, retentionDays, reportsPerDay }); this.staff = new Map(); this.reports = []; this.queue = []; this.sanctions = []; this.appeals = []; this.audit = []; this.devices = new Map(); this.banned = new Set(); this.seq = 0; }
  addStaff(id, role) { if (!ROLES[role]) fail(400, 'bad_role'); this.staff.set(id, role); }
  can(actor, action) { return (ROLES[this.staff.get(actor)] ?? []).includes(action); }
  need(actor, action) { if (!this.can(actor, action)) { this.log(actor, 'denied', { action }); fail(403, 'forbidden'); } }
  log(actor, action, detail) { this.audit.push({ actor, action, detail, at: this.now() }); }
  /** Duplicate reports (same reporter, target and reason within 24 h) are dropped; a reporter has a daily limit. Several different reporters raise the priority. */
  report({ reporter, target, reason, evidence = null }) {
    if (!REASONS.includes(reason)) fail(400, 'bad_reason'); if (reporter === target) fail(400, 'self'); const t = this.now(), day = this.reports.filter((r) => r.reporter === reporter && t - r.at < 86400e3);
    if (day.length >= this.reportsPerDay) fail(429, 'report_limit'); if (day.some((r) => r.target === target && r.reason === reason)) return { ok: true, duplicate: true };
    const r = { id: ++this.seq, reporter, target, reason, evidence, at: t }; this.reports.push(r);
    const uniq = new Set(this.reports.filter((x) => x.target === target && x.reason === reason && t - x.at < 86400e3).map((x) => x.reporter)).size, item = this.queue.find((q) => q.target === target && q.reason === reason && !q.done);
    if (item) { item.reports.push(r.id); item.priority = uniq >= 3 ? 'high' : item.priority; } else this.queue.push({ target, reason, reports: [r.id], priority: reason === 'cheating' && uniq >= 3 ? 'high' : 'normal', done: false }); return { ok: true, duplicate: false };
  }
  next(actor) { this.need(actor, 'read'); return this.queue.filter((q) => !q.done).sort((a, b) => (b.priority === 'high') - (a.priority === 'high'))[0] ?? null; }
  /** kind: warn, mute, suspend, ban, shadow_ban, reset_name. days: for mute and suspend. */
  sanction(actor, target, kind, { days = 0, reason = '' } = {}) {
    this.need(actor, kind); if (['mute', 'suspend'].includes(kind) && !(days > 0 && days <= 365)) fail(400, 'bad_duration');
    const s = { id: ++this.seq, target, kind, until: days ? this.now() + days * 86400e3 : null, reason: reason.slice(0, 200), actor, at: this.now(), revoked: false }; this.sanctions.push(s); this.log(actor, kind, { target, id: s.id });
    for (const q of this.queue) if (q.target === target && !q.done) q.done = true; if (kind === 'ban') this.banned.add(target); if (kind !== 'shadow_ban') this.notify(target, { kind, until: s.until, id: s.id }); return s;
  }
  /** Used by login (suspend, ban), chat (mute) and matchmaking (shadow ban pool). Returns the sanction in force, or null. */
  isSanctioned(target, kind) { const t = this.now(); return this.sanctions.find((s) => s.target === target && s.kind === kind && !s.revoked && (s.until === null || s.until > t)) ?? null; }
  appeal(target, sanctionId, text) {
    const s = this.sanctions.find((x) => x.id === sanctionId && x.target === target); if (!s) fail(404, 'no_sanction'); if (s.kind === 'warn') fail(409, 'not_appealable'); if (this.appeals.some((a) => a.sanction === sanctionId)) fail(409, 'already_appealed');
    const a = { id: ++this.seq, sanction: sanctionId, target, text: String(text).slice(0, 1000), state: 'open', reviewer: null }; this.appeals.push(a); return a;
  }
  /** Not by the person who issued the sanction. Overturning lifts it at once and tells the player. */
  review(actor, appealId, decision) {
    this.need(actor, 'review_appeal'); const a = this.appeals.find((x) => x.id === appealId); if (!a) fail(404, 'no_appeal'); if (a.state !== 'open') fail(409, 'already_decided'); const s = this.sanctions.find((x) => x.id === a.sanction);
    if (s.actor === actor) fail(403, 'cannot_review_own_sanction'); if (!['upheld', 'overturned'].includes(decision)) fail(400, 'bad_decision'); a.state = decision; a.reviewer = actor;
    if (decision === 'overturned') { s.revoked = true; if (s.kind === 'ban') this.banned.delete(s.target); } this.log(actor, 'appeal_' + decision, { appeal: appealId }); this.notify(a.target, { kind: 'appeal', decision }); return a;
  }
  /** Ban evasion signal: a new account on a device that belongs to a banned account is flagged for review, not banned automatically. */
  seenDevice(account, deviceHash) { const prior = this.devices.get(deviceHash) ?? new Set(); const evasion = [...prior].some((a) => a !== account && this.banned.has(a)); prior.add(account); this.devices.set(deviceHash, prior); if (evasion) this.queue.push({ target: account, reason: 'ban_evasion', reports: [], priority: 'high', done: false }); return evasion; }
  purge() { const cut = this.now() - this.retentionDays * 86400e3; const before = this.reports.length; this.reports = this.reports.filter((r) => r.at >= cut); return before - this.reports.length; }
}
