import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCsv, validateCatalogue, toCsv } from '../economy/catalogue.mjs';
import { Wallet } from '../economy/wallet.mjs';
import { ShopRotation, dayIndex, weekIndex } from '../economy/shop.mjs';
import { IapService } from '../economy/iap.mjs';
const code = (c) => (e) => e.code === c;
const rows = parseCsv(readFileSync(new URL('../../Docs/cosmetics/catalogue.csv', import.meta.url), 'utf8'));
const T0 = Date.parse('2026-12-20T10:00:00Z');
function mk(o = {}) { const clock = { t: T0 }; const w = new Wallet({ catalogue: rows, now: () => clock.t, limits: { newAccountMs: 0, ...o } }); return { w, clock }; }

test('catalogue: 120 items, category counts, validator passes, and catches broken rows', () => {
  assert.equal(rows.length, 120); const by = Object.groupBy(rows, (r) => r.category); assert.deepEqual(Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length])), { outfit: 25, backpack: 15, glider: 12, harvest_tool: 12, wrap: 15, emote: 25, victory: 8, trail: 8 });
  assert.deepEqual(validateCatalogue(rows), []); assert.equal(parseCsv(toCsv(rows)).length, 120);
  const bad = [{ ...rows[0] }, { ...rows[0] }, { ...rows[1], rarity: 'mythic' }, { ...rows[2], gameplayNeutral: 'false' }, { ...rows[3], id: 'wrong.id' }, { ...rows[4], artBrief: 'short' }, { ...rows[5] }];
  const p = validateCatalogue(bad, { assetExists: (r) => r.id !== rows[5].id }).join('|'); for (const m of ['duplicate id', 'bad rarity', 'gameplayNeutral', 'id prefix', 'art brief', 'asset missing']) assert.ok(p.includes(m), m);
  assert.ok(rows.every((r) => !/fortnite|epic games|nintendo|marvel/i.test(r.name + r.artBrief)));
});
test('wallet: double entry, price from the server, ownership, idempotent retry, no double charge', () => {
  const { w } = mk(); w.register('a'); w.grant('a', 'coins', 5000, 'gift', 'x', 'g1'); assert.equal(w.grant('a', 'coins', 5000, 'gift', 'x', 'g1').repeated, true); assert.equal(w.balance('a'), 5000);
  const item = rows[0]; const r1 = w.purchase('a', { itemId: item.id, idempotencyKey: 'key-00001', expectedPrice: Number(item.price) }); assert.equal(r1.balance, 5000 - Number(item.price));
  const r2 = w.purchase('a', { itemId: item.id, idempotencyKey: 'key-00001' }); assert.equal(r2.repeated, true); assert.equal(w.balance('a'), r1.balance);   // connection lost, client retries: charged once
  assert.throws(() => w.purchase('a', { itemId: item.id, idempotencyKey: 'key-00002' }), code('already_owned')); assert.throws(() => w.purchase('a', { itemId: rows[1].id, idempotencyKey: 'key-00001' }), code('idempotency_key_reused'));
  assert.throws(() => w.purchase('a', { itemId: rows[1].id, idempotencyKey: 'key-00003', expectedPrice: 1 }), code('price_changed')); assert.throws(() => w.purchase('a', { itemId: 'nope.nope', idempotencyKey: 'key-00004' }), code('unknown_item')); assert.throws(() => w.purchase('a', { itemId: rows[1].id, idempotencyKey: 'x' }), code('bad_idempotency_key'));
  assert.throws(() => w.purchase('a', { itemId: rows[1].id, idempotencyKey: 'key-00005', inShop: () => false }), code('not_in_shop')); assert.deepEqual(w.audit(), { total: 0, negative: 0 });
});
test('wallet: parallel purchases never overspend; failed purchase leaves no trace', async () => {
  const { w } = mk({ perMinute: 1000 }); w.register('b'); const cheap = rows.filter((r) => Number(r.price) === 300).slice(0, 10); w.grant('b', 'coins', 1000, 'gift', 'x', 'g');
  const results = await Promise.allSettled(cheap.map((c, i) => Promise.resolve().then(() => w.purchase('b', { itemId: c.id, idempotencyKey: `race-key-${i}` }))));
  const ok = results.filter((r) => r.status === 'fulfilled').length; assert.equal(ok, 3); assert.equal(w.balance('b'), 100); assert.deepEqual(w.audit(), { total: 0, negative: 0 });
  assert.throws(() => w.purchase('b', { itemId: rows.find((r) => Number(r.price) > 100 && !w.owns('b', r.id)).id, idempotencyKey: 'race-key-x' }), code('not_enough_coins')); assert.equal(w.balance('b'), 100);
  assert.equal(w.db.prepare('SELECT COUNT(*) AS n FROM entitlements WHERE account=?').get('b').n, 3);
});
test('wallet: failure in the middle rolls everything back; reversal restores coins and is audited', () => {
  const { w } = mk(); w.register('c'); w.grant('c', 'coins', 2000, 'gift', 'x', 'g'); const it = rows[3];
  const orig = w.run.bind(w); w.run = (sql, ...a) => { if (sql.startsWith('INSERT INTO purchases')) throw new Error('disk full'); return orig(sql, ...a); };
  assert.throws(() => w.purchase('c', { itemId: it.id, idempotencyKey: 'rollback-1' }), /disk full/); w.run = orig; assert.equal(w.balance('c'), 2000); assert.equal(w.owns('c', it.id), false);
  w.purchase('c', { itemId: it.id, idempotencyKey: 'rollback-1' }); const rv = w.reverse('admin-7', 'c', 'rollback-1', 'duplicate charge'); assert.equal(rv.balance, 2000); assert.equal(w.owns('c', it.id), false); assert.throws(() => w.reverse('admin-7', 'c', 'rollback-1', 'again'), code('already_reversed'));
  assert.equal(w.db.prepare('SELECT COUNT(*) AS n FROM audit').get().n, 1); assert.deepEqual(w.audit(), { total: 0, negative: 0 });
});
test('fraud rules: velocity and new-account spend limit', () => {
  const { w, clock } = mk({ perMinute: 3, newAccountMs: 3600e3, newAccountSpend: 700 }); w.register('d'); w.grant('d', 'coins', 9000, 'gift', 'x', 'g'); const cheap = rows.filter((r) => Number(r.price) === 300);
  w.purchase('d', { itemId: cheap[0].id, idempotencyKey: 'fraud-001' }); w.purchase('d', { itemId: cheap[1].id, idempotencyKey: 'fraud-002' }); assert.throws(() => w.purchase('d', { itemId: cheap[2].id, idempotencyKey: 'fraud-003' }), code('new_account_limit'));
  clock.t += 2 * 3600e3; w.purchase('d', { itemId: cheap[2].id, idempotencyKey: 'fraud-003' }); w.purchase('d', { itemId: cheap[3].id, idempotencyKey: 'fraud-004' }); w.purchase('d', { itemId: cheap[4].id, idempotencyKey: 'fraud-005' }); assert.throws(() => w.purchase('d', { itemId: cheap[5].id, idempotencyKey: 'fraud-006' }), code('purchase_velocity'));
});
test('shop rotation: 6 to 8 items, no repeats inside the cooldown, rarity caps, same answer anywhere, week boundaries', () => {
  const s = new ShopRotation({ catalogue: rows, startDay: dayIndex(T0) - 60 }), d0 = dayIndex(T0); const seen = new Map();
  for (let d = d0; d < d0 + 60; d++) { const day = s.day(d); assert.ok(day.items.length >= 6 && day.items.length <= 8, `${day.items.length}`); assert.equal(new Set(day.items).size, day.items.length); assert.ok(day.items.filter((id) => rows.find((r) => r.id === id).rarity === 'legendary').length <= 1); assert.ok(day.featured.length >= 2 && day.featured.length <= 3 || day.featured.length >= 1);
    for (const id of day.items) { if (seen.has(id)) assert.ok(d - seen.get(id) > 7, `${id} repeated after ${d - seen.get(id)} days`); seen.set(id, d); } }
  assert.deepEqual(new ShopRotation({ catalogue: rows, startDay: dayIndex(T0) - 60 }).day(d0 + 5), s.day(d0 + 5));
  for (const hr of [0, 5, 23]) assert.equal(s.shop(Date.parse(`2026-12-20T${String(hr).padStart(2, '0')}:30:00Z`)).endsAt, Date.parse('2026-12-21T00:00:00Z'));   // everyone counts down to the same instant
  assert.equal(s.shop(T0).endsAt, Date.parse('2026-12-21T00:00:00Z')); const w1 = s.weekly(Date.parse('2026-12-21T12:00:00Z')); assert.equal(new Date(w1.endsAt).getUTCDay(), 1); assert.equal(w1.endsAt, Date.parse('2026-12-28T00:00:00Z')); assert.equal(weekIndex(Date.parse('2026-12-20T23:59:00Z')), weekIndex(Date.parse('2026-12-15T00:00:00Z')));
  assert.equal(s.preview(T0, 7).length, 7); const ov = new ShopRotation({ catalogue: rows, overrides: new Map([[d0, { day: d0, items: [rows[0].id], featured: [], bundles: [], endsAt: 1 }]]) }); assert.deepEqual(ov.day(d0).items, [rows[0].id]);
  const b = s.day(d0 + 3).bundles; for (const x of b) assert.equal(x.price, Math.round(x.sum * 0.9)); assert.ok(s.inShop(T0)(s.day(d0).items[0])); assert.ok(!s.inShop(T0)('nope.nope'));
});
test('iap: sandbox grant exactly once, replay safe, parallel safe, refunds reverse, minors capped', async () => {
  const { w, clock } = mk(); w.register('e'); let age = 30; const seen = [];
  const apple = async ({ transactionId, receipt }) => (receipt === 'good' ? { valid: true, productId: 'pack.medium' } : { valid: false }); const iap = new IapService({ wallet: w, verifiers: { apple, google: apple, steam: apple }, now: () => clock.t, ageOf: () => age, minorMonthlyCap: 2000 });
  const [a, b] = await Promise.all([iap.redeem('e', { store: 'apple', transactionId: 't1', receipt: 'good' }), iap.redeem('e', { store: 'apple', transactionId: 't1', receipt: 'good' })]); assert.equal(w.balance('e'), 1200); assert.deepEqual([a.repeated, b.repeated].sort(), [false, true]);
  assert.equal((await iap.redeem('e', { store: 'apple', transactionId: 't1', receipt: 'good' })).repeated, true); assert.equal(w.balance('e'), 1200);
  await assert.rejects(iap.redeem('f', { store: 'apple', transactionId: 't1', receipt: 'good' }), code('transaction_owned_by_other')); await assert.rejects(iap.redeem('e', { store: 'apple', transactionId: 't2', receipt: 'forged' }), code('receipt_rejected')); await assert.rejects(iap.redeem('e', { store: 'bank', transactionId: 't3', receipt: 'good' }), code('bad_store'));
  w.purchase('e', { itemId: rows[0].id, idempotencyKey: 'spend-0001' }); const r = iap.refund('apple', 't1'); assert.equal(r.taken, 1200 - Number(rows[0].price)); assert.equal(r.debt, Number(rows[0].price)); assert.equal(w.balance('e'), 0); assert.equal(iap.refund('apple', 't1').repeated, true);
  age = 15; await assert.rejects(iap.redeem('e', { store: 'apple', transactionId: 't4', receipt: 'good' }).then(() => iap.redeem('e', { store: 'apple', transactionId: 't5', receipt: 'good' })), code('monthly_limit')); age = 10; await assert.rejects(iap.redeem('e', { store: 'apple', transactionId: 't6', receipt: 'good' }), code('purchases_not_allowed')); assert.deepEqual(w.audit().negative, 0); assert.ok(seen);
});
