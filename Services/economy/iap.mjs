// Real-money currency packs (phase 19.5). The store (Steam, Apple, Google) takes the card; this service only verifies a transaction the store confirms and grants coins exactly once.
// The three store verifiers are injected: real ones call the Apple App Store Server API, the Google Play Developer API and Steam MicroTxn, which need accounts and keys that do not exist yet.
// No random paid rewards (loot boxes) exist in this game; see Docs/economy/compliance.md.
import { fail } from '../shared/errors.mjs';
export const PACKS = { 'pack.small': { coins: 500 }, 'pack.medium': { coins: 1200 }, 'pack.large': { coins: 2800 } };
export class IapService {
  constructor({ wallet, verifiers, now = Date.now, ageOf = () => 30, minorMonthlyCap = 3000 }) { Object.assign(this, { wallet, verifiers, now, ageOf, minorMonthlyCap }); wallet.db.exec('CREATE TABLE IF NOT EXISTS iap(store TEXT NOT NULL, txn TEXT NOT NULL, account TEXT NOT NULL, pack TEXT NOT NULL, coins INTEGER NOT NULL, at INTEGER NOT NULL, refunded INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(store, txn))'); }
  /** minors (under 18) have a monthly spending limit; under 13 cannot buy at all. */
  limitFor(account, coins) {
    const age = this.ageOf(account); if (age < 13) fail(403, 'purchases_not_allowed');
    if (age < 18) { const since = this.now() - 30 * 86400e3, s = this.wallet.one('SELECT COALESCE(SUM(coins),0) AS s FROM iap WHERE account=? AND at>? AND refunded=0', account, since).s; if (s + coins > this.minorMonthlyCap) fail(403, 'monthly_limit'); }
  }
  async redeem(account, { store, transactionId, receipt }) {
    const v = this.verifiers[store]; if (!v) fail(400, 'bad_store'); if (typeof transactionId !== 'string' || !transactionId) fail(400, 'bad_transaction');
    const done = this.wallet.one('SELECT * FROM iap WHERE store=? AND txn=?', store, transactionId);
    if (done) { if (done.account !== account) fail(409, 'transaction_owned_by_other'); return { ok: true, repeated: true, coins: done.coins }; }   // replay: same answer, no second grant
    const r = await v({ transactionId, receipt }); if (!r?.valid) fail(402, 'receipt_rejected'); const pack = PACKS[r.productId]; if (!pack) fail(400, 'unknown_product');
    return this.wallet.tx(() => {
      if (this.wallet.one('SELECT 1 AS x FROM iap WHERE store=? AND txn=?', store, transactionId)) return { ok: true, repeated: true, coins: pack.coins };   // a parallel call won the race
      this.limitFor(account, pack.coins); this.wallet.post(account, 'coins', pack.coins, 'iap', `${store}:${transactionId}`, `iap:${store}:${transactionId}`, 'sys:iap');
      this.wallet.run('INSERT INTO iap VALUES(?,?,?,?,?,?,0)', store, transactionId, account, r.productId, pack.coins, this.now()); return { ok: true, repeated: false, coins: pack.coins };
    });
  }
  /** Refund or chargeback webhook: takes the coins back. If they were already spent the balance goes to zero and the rest is recorded as debt that blocks purchases. */
  refund(store, transactionId) {
    return this.wallet.tx(() => {
      const row = this.wallet.one('SELECT * FROM iap WHERE store=? AND txn=?', store, transactionId); if (!row) fail(404, 'unknown_transaction'); if (row.refunded) return { ok: true, repeated: true };
      const bal = this.wallet.balance(row.account), take = Math.min(bal, row.coins), debt = row.coins - take;
      if (take > 0) this.wallet.post(row.account, 'coins', -take, 'iap_refund', `${store}:${transactionId}`, `iaprefund:${store}:${transactionId}`, 'sys:iap');
      if (debt > 0) this.wallet.run('INSERT INTO audit(actor,action,detail,at) VALUES(?,?,?,?)', 'system', 'iap_debt', JSON.stringify({ account: row.account, debt }), this.now());
      this.wallet.run('UPDATE iap SET refunded=1 WHERE store=? AND txn=?', store, transactionId); return { ok: true, repeated: false, taken: take, debt };
    });
  }
}
