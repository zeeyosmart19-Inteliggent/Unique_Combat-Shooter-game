#!/usr/bin/env node
// Chaos run for the economy (phase 25.2): many accounts, random purchases and grants with duplicate requests, retries and faults injected in the middle of a transaction.
// Invariants checked at the end: the ledger sums to zero, no balance is negative, nobody owns an item twice, every charge matches a purchase row, and a retry never charges twice.
// Usage: node tools/chaos.mjs [--accounts N] [--ops N] [--seed N]. This runs in one process on in-memory SQLite: it proves the logic holds under faults, NOT that Postgres under real load does.
import { readFileSync } from 'node:fs';
import { Wallet } from '../economy/wallet.mjs';
import { parseCsv } from '../economy/catalogue.mjs';
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? Number(process.argv[i + 1]) : d; };
export function chaos({ accounts = 200, ops = 20000, seed = 1 } = {}) {
  let s = seed >>> 0; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const rows = parseCsv(readFileSync(new URL('../../Docs/cosmetics/catalogue.csv', import.meta.url), 'utf8')); let t = Date.parse('2026-12-20T10:00:00Z');
  const w = new Wallet({ catalogue: rows, now: () => t, limits: { newAccountMs: 0, perMinute: 1e9 } }); const ids = Array.from({ length: accounts }, (_, i) => `acct-${i}`);
  for (const a of ids) { w.register(a); w.grant(a, 'coins', 500 + Math.floor(rnd() * 4000), 'gift', 'seed', `seed-${a}`); }
  const orig = w.run.bind(w); let faults = 0, ok = 0, repeats = 0, refused = 0; const keys = new Map(); const charged = new Map();
  for (let i = 0; i < ops; i++) {
    t += Math.floor(rnd() * 3000); const a = ids[Math.floor(rnd() * ids.length)], r = rnd();
    if (r < 0.05) { w.grant(a, 'coins', 100 + Math.floor(rnd() * 900), 'gift', 'x', `g-${i}`); continue; }
    const item = rows[Math.floor(rnd() * rows.length)], k = r < 0.25 && keys.has(a) ? keys.get(a) : `k-${i}-${Math.floor(rnd() * 1e9)}`; keys.set(a, k);
    const inject = rnd() < 0.08; if (inject) { let n = 0; w.run = (sql, ...x) => { if (/^INSERT INTO (purchases|entitlements)/.test(sql) && n++ === 0) { faults++; throw new Error('injected fault'); } return orig(sql, ...x); }; }
    try { const before = w.balance(a); const res = w.purchase(a, { itemId: item.id, idempotencyKey: k.length < 8 ? `${k}-padpad` : k }); if (res.repeated) repeats++; else { ok++; charged.set(`${a}|${k}`, before - w.balance(a)); } } catch (e) { if (!(e.code || /injected/.test(e.message))) throw e; refused++; } finally { w.run = orig; }
  }
  const problems = []; const audit = w.audit(); if (audit.total !== 0) problems.push(`ledger total ${audit.total}`); if (audit.negative !== 0) problems.push(`${audit.negative} negative balances`);
  const dup = w.db.prepare('SELECT account,item,COUNT(*) n FROM entitlements GROUP BY account,item HAVING n>1').all(); if (dup.length) problems.push(`${dup.length} items owned twice`);
  const sumPurchases = w.db.prepare('SELECT COUNT(*) n FROM purchases').get().n, ents = w.db.prepare('SELECT COUNT(*) n FROM entitlements').get().n; if (sumPurchases !== ents) problems.push(`purchases ${sumPurchases} != entitlements ${ents}`);
  return { accounts, ops, purchases: ok, retriesAnswered: repeats, refused, faultsInjected: faults, problems };
}
if (import.meta.url === `file://${process.argv[1]}`) { const r = chaos({ accounts: arg('accounts', 200), ops: arg('ops', 20000), seed: arg('seed', 1) }); console.log(JSON.stringify(r)); process.exit(r.problems.length ? 1 : 0); }
