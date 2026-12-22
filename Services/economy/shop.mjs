// Item shop rotation (phase 19). Everything is computed from the UTC date and a season seed, so any server gives the same shop and a preview tool can show next week.
// Dates are UTC days: a player in any timezone sees the same six to eight items and the same end time (the server sends the end time; the client counts down to it).
import { createHash } from 'node:crypto';
const DAY = 86400e3;
export const dayIndex = (ms) => Math.floor(ms / DAY);
export const dayEnd = (ms) => (dayIndex(ms) + 1) * DAY;
export const weekIndex = (ms) => Math.floor((dayIndex(ms) + 3) / 7);   // weeks start on Monday (1970-01-01 was a Thursday, so Mondays are days 4, 11, ..)
function rng(seed) { let s = createHash('sha256').update(seed).digest().readUInt32LE(0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 2 ** 32; }; }
const shuffle = (a, r) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
export class ShopRotation {
  constructor({ catalogue, seed = 'season1', cooldownDays = 7, daily = 6, featured = 2, overrides = new Map(), startDay = 0 }) {
    Object.assign(this, { catalogue: catalogue.filter((c) => !['emote', 'victory'].includes(c.category) || true), seed, cooldownDays, daily, featured, overrides, startDay }); this.cache = new Map();
  }
  /** Items shown on one day. Deterministic; recomputes the history needed for the cooldown from startDay. */
  day(d) {
    if (this.overrides.has(d)) return this.overrides.get(d);
    if (this.cache.has(d)) return this.cache.get(d);
    const recent = new Map(); for (let p = Math.max(this.startDay, d - this.cooldownDays); p < d; p++) for (const id of this.day(p).items) recent.set(id, p);
    const r = rng(`${this.seed}|${d}`), n = this.daily + (r() < 0.4 ? 1 : 0) + (r() < 0.2 ? 1 : 0), want = Math.min(8, n);
    const ok = this.catalogue.filter((c) => !recent.has(c.id)), pool = shuffle(ok, r), take = [];
    // rarity mix: at most one legendary and two epics per day, the rest common to rare, so the shop always has something affordable
    const caps = { legendary: 1, epic: 2 }, count = {};
    for (const c of pool) { if (take.length >= want) break; if (caps[c.rarity] !== undefined && (count[c.rarity] ?? 0) >= caps[c.rarity]) continue; take.push(c.id); count[c.rarity] = (count[c.rarity] ?? 0) + 1; }
    const featuredIds = take.filter((id) => this.catalogue.find((c) => c.id === id).rarity !== 'common').slice(0, this.featured + (r() < 0.5 ? 1 : 0));
    const out = { day: d, items: take, featured: featuredIds, bundles: this.bundles(d, take), endsAt: (d + 1) * DAY }; this.cache.set(d, out); return out;
  }
  /** A bundle is the featured outfit with a backpack and a tool of the same theme; it costs the sum minus 10 percent, shown as arithmetic. No countdown pressure texts. */
  bundles(d, items) {
    const by = (id) => this.catalogue.find((c) => c.id === id), outfits = items.map(by).filter((c) => c.category === 'outfit'); const b = [];
    for (const o of outfits.slice(0, 1)) { const parts = this.catalogue.filter((c) => c.theme === o.theme && ['backpack', 'harvest_tool', 'glider'].includes(c.category)).slice(0, 2).map((c) => c.id); if (parts.length) { const sum = [o.id, ...parts].reduce((s, id) => s + Number(by(id).price), 0); b.push({ id: `bundle.${d}.${o.id}`, items: [o.id, ...parts], sum, price: Math.round(sum * 0.9) }); } }
    return b;
  }
  shop(ms) { const s = this.day(dayIndex(ms)); return { ...s, serverTime: ms }; }
  /** Weekly offers: three items that stay a whole week. */
  weekly(ms) { const w = weekIndex(ms), r = rng(`${this.seed}|w${w}`); return { week: w, items: shuffle(this.catalogue, r).slice(0, 3).map((c) => c.id), endsAt: ((w + 1) * 7 - 3) * DAY }; }
  preview(fromMs, days) { return Array.from({ length: days }, (_, i) => this.day(dayIndex(fromMs) + i)); }
  inShop(ms) { const s = this.day(dayIndex(ms)); const set = new Set([...s.items, ...s.bundles.flatMap((b) => b.items), ...this.weekly(ms).items]); return (id) => set.has(id); }
}
