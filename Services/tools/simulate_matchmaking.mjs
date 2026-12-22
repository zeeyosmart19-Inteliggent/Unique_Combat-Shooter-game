// TEST-ONLY simulation: feeds synthetic tickets to the real Matchmaker to measure queue times and match fill under a chosen arrival rate.
// Synthetic players never reach a game server and are never used as fill: they exist only inside this process, and the allocator is a fake that returns instantly.
// Refuses to run when NODE_ENV=production. Usage: node tools/simulate_matchmaking.mjs [playersPerMinute] [minutes] [seed]
import { Matchmaker } from '../matchmaking/matchmaker.mjs';
import { LocalAllocator } from '../allocator/allocator.mjs';
export function simulate({ perMinute = 600, minutes = 20, seed = 1, cfg = {} } = {}) {
  if (process.env.NODE_ENV === 'production') throw new Error('simulation is test-only');
  let s = seed >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
  const clock = { t: 0 }, alloc = new LocalAllocator(Array.from({ length: 5000 }, (_, i) => ({ host: 'sim', port: i }))), mm = new Matchmaker({ allocator: alloc, secret: 's'.repeat(40), now: () => clock.t, cfg });
  const waits = []; let id = 0; const regions = ['eu', 'us'], platforms = ['pc', 'console', 'mobile'];
  const pending = []; const step = 1000, steps = minutes * 60;
  return (async () => {
    for (let k = 0; k < steps; k++) {
      clock.t = k * step; const arrivals = Math.floor(perMinute / 60) + (rnd() < (perMinute / 60) % 1 ? 1 : 0);
      for (let i = 0; i < arrivals; i++) { const mode = rnd() < 0.7 ? 'solo' : 'duo', size = mode === 'duo' && rnd() < 0.6 ? 2 : 1, players = Array.from({ length: size }, () => `sim${++id}`), r = regions[Math.floor(rnd() * 2)];
        mm.enqueue({ players, mode, platform: platforms[Math.floor(rnd() * 3)], crossplay: rnd() < 0.8, mmr: Math.max(0, Math.round(1000 + (rnd() + rnd() + rnd() - 1.5) * 600)), regions: { [r]: 20 + Math.floor(rnd() * 60) } }); }
      await mm.tick();
    }
    const stillQueued = [...mm.tickets.values()].reduce((n, t) => n + t.players.length, 0), avgWait = mm.metrics.waits.reduce((a, b) => a + b, 0) / Math.max(1, mm.metrics.waits.length) / 1000;
    const fills = mm.metrics.fills; return { enqueued: mm.metrics.enqueued, matched: mm.metrics.matched, matches: mm.metrics.matches, stillQueued, avgWaitSec: +avgWait.toFixed(1), avgFill: +(fills.reduce((a, b) => a + b, 0) / Math.max(1, fills.length)).toFixed(3), minPlayersPerMatch: Math.min(...mm.metrics.fills.map((f) => f * 100)) };
  })();
}
if (import.meta.url === `file://${process.argv[1]}`) console.log(await simulate({ perMinute: +(process.argv[2] ?? 600), minutes: +(process.argv[3] ?? 20), seed: +(process.argv[4] ?? 1) }));
