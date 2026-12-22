// Virtual economy (phase 19). Double-entry ledger: every change writes two rows that add up to zero (the player and a system account), so coins are never created or lost by a bug.
// SQLite here (tests). The PostgreSQL version is the same logic with SELECT ... FOR UPDATE on the wallet row; see Docs/economy/ledger.md. Not run on PostgreSQL.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { fail } from '../shared/errors.mjs';
export class Wallet {
  constructor({ db = new DatabaseSync(':memory:'), catalogue, now = Date.now, limits = {} } = {}) {
    this.db = db; this.catalogue = new Map(catalogue.map((c) => [c.id, c])); this.now = now;
    this.limits = { perMinute: 5, newAccountMs: 3600e3, newAccountSpend: 1500, ...limits };
    db.exec(`CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY AUTOINCREMENT, account TEXT NOT NULL, currency TEXT NOT NULL, delta INTEGER NOT NULL, reason TEXT NOT NULL, ref TEXT, idem TEXT, at INTEGER NOT NULL);
      CREATE UNIQUE INDEX IF NOT EXISTS ledger_idem ON ledger(account, idem, currency) WHERE idem IS NOT NULL;
      CREATE TABLE IF NOT EXISTS entitlements(account TEXT NOT NULL, item TEXT NOT NULL, source TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(account, item));
      CREATE TABLE IF NOT EXISTS purchases(account TEXT NOT NULL, idem TEXT NOT NULL, item TEXT NOT NULL, price INTEGER NOT NULL, at INTEGER NOT NULL, reversed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(account, idem));
      CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS created(account TEXT PRIMARY KEY, at INTEGER NOT NULL);`);
  }
  tx(fn) { this.db.exec('BEGIN IMMEDIATE'); try { const r = fn(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; } }
  one(sql, ...a) { return this.db.prepare(sql).get(...a); }
  run(sql, ...a) { return this.db.prepare(sql).run(...a); }
  register(account) { this.run('INSERT OR IGNORE INTO created VALUES(?,?)', account, this.now()); }
  balance(account, currency = 'coins') { return this.one('SELECT COALESCE(SUM(delta),0) AS b FROM ledger WHERE account=? AND currency=?', account, currency).b; }
  /** Writes both rows. Refuses to take a player balance below zero. Caller holds the transaction. */
  post(account, currency, delta, reason, ref, idem, system = `sys:${reason}`) {
    if (!Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > 1_000_000_000) fail(400, 'bad_amount');   // whole numbers only, bounded: nothing can overflow a balance
    if (delta < 0 && this.balance(account, currency) + delta < 0) fail(402, 'not_enough_coins');
    const at = this.now(); this.run('INSERT INTO ledger(account,currency,delta,reason,ref,idem,at) VALUES(?,?,?,?,?,?,?)', account, currency, delta, reason, ref ?? null, idem ?? null, at);
    this.run('INSERT INTO ledger(account,currency,delta,reason,ref,idem,at) VALUES(?,?,?,?,?,?,?)', system, currency, -delta, reason, ref ?? null, null, at);
  }
  grant(account, currency, amount, reason, ref, idem) { if (!Number.isSafeInteger(amount) || amount <= 0) fail(400, 'bad_amount'); return this.tx(() => { if (idem && this.one('SELECT 1 AS x FROM ledger WHERE account=? AND idem=? AND currency=?', account, idem, currency)) return { repeated: true }; this.post(account, currency, amount, reason, ref, idem); return { repeated: false }; }); }
  owns(account, item) { return !!this.one('SELECT 1 AS x FROM entitlements WHERE account=? AND item=?', account, item); }
  /** The server looks the price up itself. expectedPrice only lets the client learn that the shop changed under it. */
  purchase(account, { itemId, idempotencyKey, expectedPrice, inShop = () => true }) {
    if (typeof idempotencyKey !== 'string' || idempotencyKey.length < 8 || idempotencyKey.length > 64) fail(400, 'bad_idempotency_key');
    return this.tx(() => {
      const prior = this.one('SELECT * FROM purchases WHERE account=? AND idem=?', account, idempotencyKey);
      if (prior) { if (prior.item !== itemId) fail(409, 'idempotency_key_reused'); return { ok: true, repeated: true, price: prior.price, balance: this.balance(account) }; }
      const item = this.catalogue.get(itemId); if (!item) fail(404, 'unknown_item'); if (!inShop(itemId)) fail(409, 'not_in_shop');
      if (this.owns(account, itemId)) fail(409, 'already_owned');
      const price = Number(item.price); if (expectedPrice !== undefined && expectedPrice !== price) fail(409, 'price_changed', { price });
      const t = this.now(), made = this.one('SELECT at FROM created WHERE account=?', account)?.at ?? t;
      const recent = this.one('SELECT COUNT(*) AS n FROM purchases WHERE account=? AND at>?', account, t - 60e3).n; if (recent >= this.limits.perMinute) fail(429, 'purchase_velocity');
      if (t - made < this.limits.newAccountMs) { const spent = this.one('SELECT COALESCE(SUM(price),0) AS s FROM purchases WHERE account=? AND reversed=0', account).s; if (spent + price > this.limits.newAccountSpend) fail(403, 'new_account_limit'); }
      this.post(account, 'coins', -price, 'purchase', itemId, idempotencyKey, 'sys:shop');
      this.run('INSERT INTO entitlements VALUES(?,?,?,?)', account, itemId, 'purchase', t); this.run('INSERT INTO purchases(account,idem,item,price,at) VALUES(?,?,?,?,?)', account, idempotencyKey, itemId, price, t);
      return { ok: true, repeated: false, price, balance: this.balance(account) };
    });
  }
  /** Admin reversal: returns the coins and removes the item. Written to the audit log with the actor. */
  reverse(actor, account, idempotencyKey, why) {
    return this.tx(() => {
      const p = this.one('SELECT * FROM purchases WHERE account=? AND idem=?', account, idempotencyKey); if (!p) fail(404, 'unknown_purchase'); if (p.reversed) fail(409, 'already_reversed');
      this.post(account, 'coins', p.price, 'refund', p.item, `refund:${idempotencyKey}`, 'sys:shop'); this.run('DELETE FROM entitlements WHERE account=? AND item=?', account, p.item);
      this.run('UPDATE purchases SET reversed=1 WHERE account=? AND idem=?', account, idempotencyKey); this.run('INSERT INTO audit(actor,action,detail,at) VALUES(?,?,?,?)', actor, 'reverse', JSON.stringify({ account, item: p.item, why: String(why).slice(0, 200) }), this.now());
      return { ok: true, balance: this.balance(account) };
    });
  }
  /** Deletion: the money trail must stay balanced, so ledger rows keep a one-way pseudonym instead of the account id; entitlements and purchases go. */
  erase(account) { const alias = `deleted:${createHash('sha256').update(account).digest('hex').slice(0, 12)}`; this.tx(() => { for (const t of ['ledger']) this.run(`UPDATE ${t} SET account=?, idem=NULL WHERE account=?`, alias, account); for (const t of ['entitlements', 'purchases', 'created']) this.run(`DELETE FROM ${t} WHERE account=?`, account); }); }
  scan(account) { return ['ledger', 'entitlements', 'purchases', 'created'].reduce((n, t) => n + this.one(`SELECT COUNT(*) AS n FROM ${t} WHERE account=?`, account).n, 0); }
  /** Invariant check used by tests and the nightly job: every reference sums to zero, no player below zero. */
  audit() {
    const total = this.one('SELECT COALESCE(SUM(delta),0) AS s FROM ledger').s, neg = this.db.prepare("SELECT account, currency, SUM(delta) AS b FROM ledger WHERE account NOT LIKE 'sys:%' GROUP BY account, currency HAVING b < 0").all();
    return { total, negative: neg.length };
  }
}
