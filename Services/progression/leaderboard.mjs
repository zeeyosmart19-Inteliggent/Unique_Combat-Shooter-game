// Leaderboards (phase 18.6). A sorted set per season and metric (same semantics as a Redis ZSET, which the production service would use). Flagged accounts are removed and never ranked.
export class Leaderboard {
  constructor() { this.sets = new Map(); this.flagged = new Set(); }
  set(season, metric) { const k = `${season}:${metric}`; if (!this.sets.has(k)) this.sets.set(k, new Map()); return this.sets.get(k); }
  add(season, metric, account, delta, at = 0) { const m = this.set(season, metric), e = m.get(account) ?? { v: 0, at }; e.v += delta; if (delta > 0) e.at = at; m.set(account, e); }
  /** Higher value first; a tie is won by whoever reached the value first, then by account id, so the order is always the same. */
  top(season, metric, { limit = 100, only = null } = {}) {
    return [...this.set(season, metric)].filter(([a]) => !this.flagged.has(a) && (!only || only.has(a))).sort((x, y) => y[1].v - x[1].v || x[1].at - y[1].at || (x[0] < y[0] ? -1 : 1)).slice(0, limit).map(([account, e], i) => ({ rank: i + 1, account, value: e.v }));
  }
  rankOf(season, metric, account, only = null) { return this.flagged.has(account) ? null : this.top(season, metric, { limit: 1e9, only }).find((r) => r.account === account)?.rank ?? null; }
  flag(account) { this.flagged.add(account); } unflag(account) { this.flagged.delete(account); }
}
/** Ranked ladder data model for later (design only): hidden MMR drives matchmaking, a visible tier is derived from it with a margin so players do not see every small swing. */
export const TIERS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Champion'];
export const tierFor = (mmr) => { const i = Math.max(0, Math.min(TIERS.length - 1, Math.floor((mmr - 800) / 250))); return { tier: TIERS[i], division: 3 - Math.min(2, Math.floor(((mmr - 800) % 250) / 84)) }; };
