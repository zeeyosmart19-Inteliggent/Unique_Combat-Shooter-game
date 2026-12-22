// Quests and challenges (phase 18.3). Daily (3) and weekly (7) sets rotate at 00:00 UTC for everybody, so no player's local timezone can gain or lose a day.
import { createHash } from 'node:crypto';
import { fail } from '../shared/errors.mjs';
import { dayIndex, weekIndex } from '../economy/shop.mjs';
export const TEMPLATES = [
  { id: 'elim_10', scope: 'daily', event: 'elimination', target: 10, reward: { xp: 2000 }, text: 'Eliminate 10 players' },
  { id: 'harvest_500', scope: 'daily', event: 'material', target: 500, reward: { xp: 1500 }, text: 'Harvest 500 materials' },
  { id: 'play_3', scope: 'daily', event: 'match', target: 3, reward: { xp: 1500 }, text: 'Play 3 matches' },
  { id: 'build_30', scope: 'daily', event: 'piece', target: 30, reward: { xp: 1500 }, text: 'Place 30 building pieces' },
  { id: 'heal_5', scope: 'daily', event: 'heal', target: 5, reward: { xp: 1200 }, text: 'Use 5 healing items' },
  { id: 'top10_2', scope: 'daily', event: 'top10', target: 2, reward: { xp: 2500 }, text: 'Finish in the top 10 twice' },
  { id: 'revive_2', scope: 'daily', event: 'revive', target: 2, reward: { xp: 2000 }, text: 'Revive 2 teammates' },
  { id: 'win_1', scope: 'weekly', event: 'win', target: 1, reward: { xp: 8000, coins: 100 }, text: 'Win a match' },
  { id: 'elim_75', scope: 'weekly', event: 'elimination', target: 75, reward: { xp: 8000 }, text: 'Eliminate 75 players' },
  { id: 'play_20', scope: 'weekly', event: 'match', target: 20, reward: { xp: 7000, coins: 50 }, text: 'Play 20 matches' },
  { id: 'material_5000', scope: 'weekly', event: 'material', target: 5000, reward: { xp: 6000 }, text: 'Harvest 5,000 materials' },
  { id: 'piece_300', scope: 'weekly', event: 'piece', target: 300, reward: { xp: 6000 }, text: 'Place 300 building pieces' },
  { id: 'top10_10', scope: 'weekly', event: 'top10', target: 10, reward: { xp: 9000, coins: 100 }, text: 'Finish in the top 10 ten times' },
  { id: 'revive_10', scope: 'weekly', event: 'revive', target: 10, reward: { xp: 7000 }, text: 'Revive 10 teammates' },
  { id: 'dist_50', scope: 'weekly', event: 'distance_km', target: 50, reward: { xp: 5000 }, text: 'Travel 50 km' },
  { id: 'heal_40', scope: 'weekly', event: 'heal', target: 40, reward: { xp: 6000 }, text: 'Use 40 healing items' },
];
const pick = (arr, n, seed) => { const a = [...arr].sort((x, y) => (createHash('sha256').update(seed + x.id).digest().readUInt32LE(0) - createHash('sha256').update(seed + y.id).digest().readUInt32LE(0))); return a.slice(0, n); };
export class QuestService {
  constructor({ templates = TEMPLATES, seed = 'season1', now = Date.now } = {}) { Object.assign(this, { templates, seed, now }); this.players = new Map(); }
  set(scope, ms) { const idx = scope === 'daily' ? dayIndex(ms) : weekIndex(ms); return pick(this.templates.filter((t) => t.scope === scope), scope === 'daily' ? 3 : 7, `${this.seed}|${scope}|${idx}`).map((t) => t.id); }
  state(p) { let s = this.players.get(p); if (!s) { s = { sets: {}, progress: {}, claimed: new Set(), events: new Set(), rerolls: {} }; this.players.set(p, s); } return s; }
  /** Rolls the player's sets over when the UTC day or week changed. Old progress of unclaimed quests is dropped. */
  sync(p) {
    const s = this.state(p), ms = this.now();
    for (const scope of ['daily', 'weekly']) { const idx = scope === 'daily' ? dayIndex(ms) : weekIndex(ms); if (s.sets[scope]?.idx !== idx) { const old = s.sets[scope]?.ids ?? []; for (const id of old) { delete s.progress[`${s.sets[scope].idx}:${id}`]; } s.sets[scope] = { idx, ids: this.set(scope, ms) }; s.rerolls[scope] = 0; } }
    return s;
  }
  list(p) { const s = this.sync(p); return ['daily', 'weekly'].flatMap((scope) => s.sets[scope].ids.map((id) => { const t = this.templates.find((x) => x.id === id), key = `${s.sets[scope].idx}:${id}`; return { id, scope, text: t.text, target: t.target, progress: Math.min(t.target, s.progress[key] ?? 0), claimed: s.claimed.has(key), reward: t.reward }; })); }
  /** eventId makes progress idempotent: a result replayed by the uploader counts once. Batches are fine. */
  progress(p, eventId, event, amount = 1) {
    const s = this.sync(p); if (s.events.has(eventId)) return { repeated: true }; s.events.add(eventId); if (s.events.size > 5000) s.events.delete(s.events.values().next().value);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e6) fail(400, 'bad_amount');
    for (const scope of ['daily', 'weekly']) for (const id of s.sets[scope].ids) { const t = this.templates.find((x) => x.id === id); if (t.event === event) { const k = `${s.sets[scope].idx}:${id}`; s.progress[k] = Math.min(t.target, (s.progress[k] ?? 0) + amount); } }
    return { repeated: false };
  }
  claim(p, id) {
    const s = this.sync(p), scope = ['daily', 'weekly'].find((sc) => s.sets[sc].ids.includes(id)); if (!scope) fail(404, 'not_active'); const t = this.templates.find((x) => x.id === id), k = `${s.sets[scope].idx}:${id}`;
    if (s.claimed.has(k)) fail(409, 'already_claimed'); if ((s.progress[k] ?? 0) < t.target) fail(409, 'not_complete'); s.claimed.add(k); return t.reward;
  }
  /** One reroll per scope per period, only for a quest with no progress. */
  reroll(p, id) {
    const s = this.sync(p), scope = ['daily', 'weekly'].find((sc) => s.sets[sc].ids.includes(id)); if (!scope) fail(404, 'not_active'); const k = `${s.sets[scope].idx}:${id}`;
    if (s.rerolls[scope] >= 1) fail(409, 'no_rerolls'); if ((s.progress[k] ?? 0) > 0 || s.claimed.has(k)) fail(409, 'has_progress');
    const spare = this.templates.find((t) => t.scope === scope && !s.sets[scope].ids.includes(t.id)); if (!spare) fail(409, 'no_spare'); s.sets[scope].ids[s.sets[scope].ids.indexOf(id)] = spare.id; s.rerolls[scope]++; return spare.id;
  }
}
