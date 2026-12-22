// Battle Pass (phase 18.5). 100 tiers plus 10 bonus tiers. Everything that changes how the game plays is free for everybody; the paid track holds cosmetics only.
import { fail } from '../shared/errors.mjs';
export const PASS = { tiers: 100, bonusTiers: 10, xpPerTier: 2000, bonusXpPerTier: 2000, premiumPrice: 1000, tierPrice: 150, catchUpPerWeek: 0.25, weeks: 12 };
/** Rewards come from the catalogue: free track mostly coins and banners, premium track cosmetics. No weapon, ammo, armour or resource reward exists in either track. */
export function buildTrack(cosmeticIds, p = PASS) {
  const free = [], premium = []; let c = 0;
  for (let t = 1; t <= p.tiers + p.bonusTiers; t++) {
    free.push(t % 10 === 0 ? { banner: `banner.season1_${t}` } : { coins: t % 2 ? 50 : 100 });
    premium.push(t <= p.tiers && t % 3 !== 0 ? { cosmetic: cosmeticIds[c++ % cosmeticIds.length] } : { coins: 75 });
  }
  return { free, premium };
}
export class BattlePass {
  constructor({ track, wallet = null, now = Date.now, start = Date.parse('2026-12-01T00:00:00Z'), p = PASS }) { Object.assign(this, { track, wallet, now, start, p }); this.season = 1; this.players = new Map(); this.archive = []; this.end = start + p.weeks * 7 * 86400e3; }
  st(a) { let s = this.players.get(a); if (!s) { s = { xp: 0, premium: false, bought: 0, claimed: new Set(), keys: new Set() }; this.players.set(a, s); } return s; }
  tierOf(s) { const base = this.p.tiers * this.p.xpPerTier, xp = s.xp + s.bought * this.p.xpPerTier; if (xp < base) return Math.floor(xp / this.p.xpPerTier); return Math.min(this.p.tiers + this.p.bonusTiers, this.p.tiers + Math.floor((xp - base) / this.p.bonusXpPerTier)); }
  /** Catch-up: for each week the season is old, XP counts 25% more for players still below the average pace tier. */
  addXp(a, xp) { if (this.now() >= this.end) fail(409, 'season_over'); const s = this.st(a), week = Math.floor((this.now() - this.start) / (7 * 86400e3)), pace = (week * this.p.tiers) / this.p.weeks; const behind = this.tierOf(s) < pace; s.xp += Math.round(xp * (behind ? 1 + this.p.catchUpPerWeek : 1)); return this.tierOf(s); }
  claim(a, tier, track) {
    const s = this.st(a), key = `${track}:${tier}`; if (tier < 1 || tier > this.p.tiers + this.p.bonusTiers) fail(400, 'bad_tier'); if (track !== 'free' && track !== 'premium') fail(400, 'bad_track');
    if (this.tierOf(s) < tier) fail(409, 'tier_locked'); if (track === 'premium' && !s.premium) fail(403, 'premium_required'); if (s.claimed.has(key)) fail(409, 'already_claimed'); s.claimed.add(key); return this.track[track][tier - 1];
  }
  claimAll(a) { const s = this.st(a), out = []; for (let t = 1; t <= this.tierOf(s); t++) for (const tr of s.premium ? ['free', 'premium'] : ['free']) if (!s.claimed.has(`${tr}:${t}`)) out.push({ tier: t, track: tr, reward: this.claim(a, t, tr) }); return out; }
  /** Paid with coins through the wallet; the idempotency key makes a retry free. Premium unlocks rewards for tiers already reached too. */
  buyPremium(a, idem) { const s = this.st(a); if (s.keys.has(idem)) return { repeated: true }; if (s.premium) fail(409, 'already_premium'); this.wallet?.tx(() => this.wallet.post(a, 'coins', -this.p.premiumPrice, 'pass_premium', `season${this.season}`, `pass:${idem}`, 'sys:pass')); s.premium = true; s.keys.add(idem); return { repeated: false }; }
  buyTier(a, idem) { const s = this.st(a); if (this.tierOf(s) >= this.p.tiers + this.p.bonusTiers) fail(409, 'max_tier'); if (s.keys.has(idem)) return { repeated: true }; this.wallet?.tx(() => this.wallet.post(a, 'coins', -this.p.tierPrice, 'pass_tier', `season${this.season}`, `pass:${idem}`, 'sys:pass')); s.bought++; s.keys.add(idem); return { repeated: false, tier: this.tierOf(s) }; }
  /** Season rollover: progress is archived, the pass starts again. Earned items stay with the player (they are entitlements, not pass state). */
  rollover() { this.archive.push({ season: this.season, players: [...this.players].map(([a, s]) => ({ a, tier: this.tierOf(s), premium: s.premium })) }); this.players = new Map(); this.season++; this.start = this.end; this.end = this.start + this.p.weeks * 7 * 86400e3; }
}
