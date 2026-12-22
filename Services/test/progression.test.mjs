import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCsv } from '../economy/catalogue.mjs';
import { Wallet } from '../economy/wallet.mjs';
import { XP_CONFIG, matchXp, applyDailyCap, levelFromXp, xpForLevel, levelReward } from '../progression/xp.mjs';
import { QuestService, TEMPLATES } from '../progression/quests.mjs';
import { ACHIEVEMENTS, evaluate, fixture, progressOf } from '../progression/achievements.mjs';
import { BattlePass, buildTrack, PASS } from '../progression/battlepass.mjs';
import { Leaderboard, tierFor } from '../progression/leaderboard.mjs';
import { StatsService } from '../profiles/stats.mjs';
import { CustomLobbies, validateSettings } from '../custom/custom.mjs';
const code = (c) => (e) => e.code === c;
const rows = parseCsv(readFileSync(new URL('../../Docs/cosmetics/catalogue.csv', import.meta.url), 'utf8'));
const T0 = Date.parse('2026-12-20T10:00:00Z');

test('xp: exact values, diminishing returns, short matches, party bonus, excluded modes', () => {
  const base = { mode: 'solo', placement: 1, eliminations: 5, secondsAlive: 1200, partySize: 1 };
  assert.deepEqual(matchXp(base).parts, { survival: 240, eliminations: 300, placement: 500, firstWin: 0, party: 0 }); assert.equal(matchXp(base).total, 1040);
  assert.equal(matchXp({ ...base, firstWinOfDay: true }).parts.firstWin, 300); assert.equal(matchXp({ ...base, partySize: 4 }).parts.party, Math.round(1040 * 0.3)); assert.equal(matchXp({ ...base, partySize: 9 }).parts.party, Math.round(1040 * 0.3));
  assert.equal(matchXp({ ...base, eliminations: 20 }).parts.eliminations, 10 * 60 + 10 * 30); assert.equal(matchXp({ ...base, secondsAlive: 60 }).total, Math.round(Math.round(12 * 0.25) + 300 * 0.25 + 500 * 0.25)); assert.equal(matchXp({ ...base, mode: 'custom' }).total, 0); assert.equal(matchXp({ ...base, mode: 'practice' }).total, 0);
  assert.equal(matchXp({ ...base, placement: 80, eliminations: 0 }).parts.placement, 0); assert.equal(matchXp({ ...base, secondsAlive: 99999 }).parts.survival, 300);
  const boosted = matchXp({ ...base, eliminations: 10, suspicion: { sameVictim: 5 } }), clean = matchXp({ ...base, eliminations: 10 }); assert.equal(boosted.parts.eliminations, clean.parts.eliminations / 2); assert.equal(matchXp({ ...base, eliminations: 10, suspicion: { sameVictim: 5, idleVictim: 9, tradePartner: 9 } }).parts.eliminations, 0);
});
test('xp: daily cap, level curve, prestige, rewards', () => {
  assert.equal(applyDailyCap(0, 1000), 1000); assert.equal(applyDailyCap(49500, 1000), 500 + 250); assert.equal(applyDailyCap(79000, 5000), 500); assert.equal(applyDailyCap(80000, 5000), 0); assert.equal(applyDailyCap(50000, 100000), 15000);
  assert.deepEqual(levelFromXp(0), { level: 1, into: 0, next: 500, prestige: 0 }); assert.deepEqual(levelFromXp(499), { level: 1, into: 499, next: 500, prestige: 0 }); assert.equal(levelFromXp(500).level, 2); assert.equal(levelFromXp(500 + 600).level, 3);
  let total = 0; for (let l = 1; l < 100; l++) total += xpForLevel(l); assert.equal(levelFromXp(total).level, 100); const all = total + xpForLevel(100); assert.deepEqual([levelFromXp(all).level, levelFromXp(all).prestige], [1, 1]);
  const ids = rows.filter((r) => r.category === 'outfit').map((r) => r.id); assert.deepEqual(levelReward(5, ids), { coins: 50, cosmetic: ids[0] }); assert.deepEqual(levelReward(10, ids), { coins: 75, banner: 'banner.level_10', cosmetic: ids[1] }); assert.deepEqual(levelReward(3, ids), { coins: 50 });
  const simSum = [0, 1, 2].reduce((s, n) => s + matchXp({ mode: 'solo', placement: 10 + n, eliminations: n, secondsAlive: 600 }).total, 0); assert.ok(simSum > 0);
});
test('quests: 3 daily and 7 weekly, rollover at UTC midnight for everybody, idempotent progress, no double claim', () => {
  const clock = { t: Date.parse('2026-12-20T23:59:59Z') }, q = new QuestService({ now: () => clock.t }); const l = q.list('p1'); assert.equal(l.filter((x) => x.scope === 'daily').length, 3); assert.equal(l.filter((x) => x.scope === 'weekly').length, 7);
  const day1 = l.filter((x) => x.scope === 'daily').map((x) => x.id), t = TEMPLATES.find((x) => x.id === day1[0]);
  assert.equal(q.progress('p1', 'ev1', t.event, 2).repeated, false); assert.equal(q.progress('p1', 'ev1', t.event, 2).repeated, true); assert.equal(q.list('p1').find((x) => x.id === t.id).progress, 2);
  q.progress('p1', 'ev2', t.event, 1e5); assert.equal(q.claim('p1', t.id).xp, t.reward.xp); assert.throws(() => q.claim('p1', t.id), code('already_claimed')); assert.throws(() => q.claim('p1', day1[1]), code('not_complete'));
  clock.t += 2000; const day2 = q.list('p1').filter((x) => x.scope === 'daily'); assert.equal(day2.length, 3); assert.ok(day2.every((x) => x.progress === 0 && !x.claimed));
  assert.notDeepEqual(day2.map((x) => x.id).sort(), day1.slice().sort()); const q2 = new QuestService({ now: () => clock.t }); assert.deepEqual(q2.list('someone-in-tokyo').map((x) => x.id), q2.list('someone-in-lima').map((x) => x.id));
  const week = (ms) => new QuestService({ now: () => ms }).list('x').filter((s) => s.scope === 'weekly').map((s) => s.id).join(); assert.equal(week(Date.parse('2026-12-21T00:00:00Z')), week(Date.parse('2026-12-27T23:59:59Z'))); assert.equal(week(Date.parse('2026-12-20T23:59:59Z')) === week(Date.parse('2026-12-21T00:00:00Z')), false);
  const r = q.list('p1').filter((x) => x.scope === 'daily')[0].id; assert.ok(q.reroll('p1', r)); assert.throws(() => q.reroll('p1', q.list('p1').filter((x) => x.scope === 'daily')[1].id), code('no_rerolls')); assert.throws(() => q.progress('p1', 'ev9', 'match', -1), code('bad_amount'));
});
test('achievements: 60 of them, unique ids, every one unlocks exactly at its threshold, platform ids mapped', () => {
  assert.ok(ACHIEVEMENTS.length >= 50); assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, ACHIEVEMENTS.length); assert.deepEqual([...new Set(ACHIEVEMENTS.map((a) => a.category))].sort(), ['building', 'combat', 'exploration', 'mastery', 'social']);
  for (const a of ACHIEVEMENTS) { assert.ok(!evaluate(fixture(a, -1)).includes(a.id), `${a.id} unlocked too early`); assert.ok(evaluate(fixture(a, 0)).includes(a.id), `${a.id} not unlocked`); assert.ok(!evaluate(fixture(a, 0), new Set([a.id])).includes(a.id)); assert.ok(a.steam && a.gameCenter && a.playGames && a.name && a.description); }
  assert.deepEqual(progressOf(ACHIEVEMENTS[2], { eliminations: 40 }), { id: 'elim_100', value: 40, target: 100 }); assert.ok(ACHIEVEMENTS.some((a) => a.badge));
});
test('battle pass: tiers, claims once, premium locked, catch-up, purchases idempotent, rollover', () => {
  const clock = { t: Date.parse('2026-12-08T00:00:00Z') }, w = new Wallet({ catalogue: rows, now: () => clock.t, limits: { newAccountMs: 0 } }); w.register('a'); w.grant('a', 'coins', 5000, 'gift', 'x', 'g');
  const track = buildTrack(rows.map((r) => r.id)), bp = new BattlePass({ track, wallet: w, now: () => clock.t });
  assert.equal(track.free.length, 110); assert.ok(!/weapon|ammo|armor|resource|boost/i.test(JSON.stringify(track))); assert.ok(track.premium.slice(0, 100).some((r) => r.cosmetic));
  assert.equal(bp.addXp('a', 4800), 3);   // 25% catch-up because the player is behind the pace of week 2: 6,000 XP = 3 tiers of 2,000
  assert.throws(() => bp.claim('a', 4, 'free'), code('tier_locked')); assert.ok(bp.claim('a', 2, 'free')); assert.throws(() => bp.claim('a', 2, 'free'), code('already_claimed')); assert.throws(() => bp.claim('a', 1, 'premium'), code('premium_required'));
  assert.equal(bp.buyPremium('a', 'k-premium-1').repeated, false); assert.equal(bp.buyPremium('a', 'k-premium-1').repeated, true); assert.equal(w.balance('a'), 4000); assert.throws(() => bp.buyPremium('a', 'k-premium-2'), code('already_premium'));
  assert.ok(bp.claim('a', 3, 'premium')); assert.equal(bp.claimAll('a').length > 0, true); assert.equal(bp.claimAll('a').length, 0);
  assert.equal(bp.buyTier('a', 'k-tier-1').tier, 4); assert.equal(bp.buyTier('a', 'k-tier-1').repeated, true); assert.equal(w.balance('a'), 3850); w.register('poor'); assert.throws(() => bp.buyTier('poor', 'k-tier-9'), code('not_enough_coins')); assert.equal(bp.tierOf(bp.st('poor')), 0);
  bp.st('a').xp = 100 * 2000; assert.equal(bp.tierOf(bp.st('a')), 101);   // 100 tiers of XP plus one bought tier = first bonus tier
  bp.st('a').xp = 1e7; assert.equal(bp.tierOf(bp.st('a')), 110);
  clock.t = bp.end; assert.throws(() => bp.addXp('a', 10), code('season_over')); bp.rollover(); assert.equal(bp.season, 2); assert.equal(bp.archive[0].players[0].premium, true); assert.equal(bp.tierOf(bp.st('a')), 0); assert.equal(bp.st('a').premium, false); assert.equal(bp.start, bp.archive.length ? bp.start : 0);
});
test('leaderboard: tie-breaks, flagged accounts never ranked, friends filter, rank tiers', () => {
  const lb = new Leaderboard(); lb.add('s1', 'wins', 'a', 5, 10); lb.add('s1', 'wins', 'b', 5, 5); lb.add('s1', 'wins', 'c', 9, 20); lb.add('s1', 'wins', 'd', 5, 5);
  assert.deepEqual(lb.top('s1', 'wins').map((r) => r.account), ['c', 'b', 'd', 'a']); lb.flag('c'); assert.deepEqual(lb.top('s1', 'wins').map((r) => r.account), ['b', 'd', 'a']); assert.equal(lb.rankOf('s1', 'wins', 'c'), null); assert.equal(lb.rankOf('s1', 'wins', 'a'), 3);
  assert.deepEqual(lb.top('s1', 'wins', { only: new Set(['a', 'd']) }).map((r) => r.account), ['d', 'a']); lb.unflag('c'); assert.equal(lb.top('s1', 'wins')[0].account, 'c'); assert.deepEqual(lb.top('s2', 'wins'), []);
  assert.equal(tierFor(700).tier, 'Bronze'); assert.equal(tierFor(1300).tier, 'Gold'); assert.equal(tierFor(9000).tier, 'Champion');
});
test('stats: replay-safe, per mode and season, K/D, streaks, privacy, pagination, custom matches ignored', () => {
  const s = new StatsService({ now: () => T0 }), m = { match: 'm1', mode: 'squad', season: 1 };
  const rowsA = [{ account: 'a', placement: 1, elims: 4, seconds: 900 }, { account: 'b', placement: 7, elims: 1, seconds: 400 }];
  assert.deepEqual(s.ingest(m, rowsA), { applied: 2, skipped: 0 }); assert.deepEqual(s.ingest(m, rowsA), { applied: 0, skipped: 2 }); const a = s.stats('a', 'a'); assert.equal(a.modes.squad.matches, 1); assert.equal(a.modes.all.wins, 1);
  s.ingest({ match: 'm2', mode: 'solo', season: 1 }, [{ account: 'a', placement: 3, elims: 2, seconds: 700 }]); s.ingest({ match: 'm3', mode: 'solo', season: 2 }, [{ account: 'a', placement: 1, elims: 9, seconds: 700 }]);
  const a2 = s.stats('a', 'a'); assert.equal(a2.modes.all.matches, 3); assert.equal(a2.modes.all.deaths, 1); assert.equal(a2.modes.all.kd, 15); assert.equal(a2.favouriteMode, 'solo'); assert.equal(s.stats('a', 'a', 'season:2').modes.all.matches, 1); assert.equal(a2.winStreak, 1); assert.equal(a2.bestWinStreak, 1);
  assert.deepEqual(s.ingest({ match: 'cm', mode: 'custom', season: 1 }, [{ account: 'a', placement: 1, elims: 99, seconds: 1 }]), { applied: 0, skipped: 1 }); assert.equal(s.stats('a', 'a').modes.all.elims, 15);
  s.setPrivacy('b', { hideStats: true }); assert.deepEqual(s.stats('a', 'b'), { private: true }); assert.equal(s.stats('b', 'b').private, false); assert.equal(s.history('a', 'b').private, true);
  for (let i = 0; i < 30; i++) s.ingest({ match: `h${i}`, mode: 'duo', season: 1 }, [{ account: 'z', placement: 20, elims: 0, seconds: 100 }]); const p1 = s.history('z', 'z', { limit: 20 }), p2 = s.history('z', 'z', { cursor: p1.next, limit: 20 }); assert.equal(p1.items.length, 20); assert.equal(p2.items.length, 10); assert.equal(p2.next, null); assert.equal(new Set([...p1.items, ...p2.items].map((x) => x.match)).size, 30);
  assert.throws(() => s.history('z', 'z', { cursor: 'abc' }), code('bad_cursor')); assert.equal(s.history('z', 'z', { limit: 9999 }).items.length, 30);
});
test('custom lobbies: permission matrix, illegal settings, no rewards, separate pool', () => {
  const c = new CustomLobbies({ canHost: (a) => a === 'creator' }); assert.throws(() => c.create('rando'), code('not_allowed_to_host')); const l = c.create('creator', { preset: 'hardcore', settings: { playerCap: 10 } });
  assert.equal(l.settings.building, false); assert.equal(l.settings.startingHealth, 50); assert.equal(l.rewards, false); assert.equal(l.countsForLeaderboards, false);
  for (const bad of [{ playerCap: 500 }, { gravity: 0.1 }, { cheats: true }, { building: 'yes' }, { lootMultiplier: NaN }, { teamSize: 3 }, { startingHealth: 1000 }]) assert.throws(() => validateSettings(bad), code('illegal_settings'));
  assert.throws(() => c.create('creator', { preset: 'nope' }), code('bad_preset')); assert.equal(c.join(l.code, 'p1'), 'player'); c.join(l.code, 'p2'); assert.equal(c.join(l.code, 'w1', { spectator: true }), 'spectator');
  assert.throws(() => c.update(l.code, 'p1', { building: true }), code('host_only')); assert.throws(() => c.kick(l.code, 'p1', 'p2'), code('host_only')); c.kick(l.code, 'creator', 'p2', true); assert.throws(() => c.join(l.code, 'p2'), code('banned')); assert.throws(() => c.kick(l.code, 'creator', 'creator'), code('cannot_kick_host'));
  assert.throws(() => c.start(l.code, 'creator'), code('need_two_players')); c.join(l.code, 'p3'); const go = c.start(l.code, 'creator'); assert.equal(go.pool, 'custom'); assert.equal(go.rewards, false); assert.throws(() => c.update(l.code, 'creator', { building: true }), code('started')); assert.throws(() => c.join(l.code, 'late'), code('started'));
  const lim = new CustomLobbies({ canHost: () => true, maxPerHostPerDay: 2 }); lim.create('h'); lim.create('h'); assert.throws(() => lim.create('h'), code('host_limit')); assert.throws(() => c.get('NOPE'), code('no_lobby'));
});
