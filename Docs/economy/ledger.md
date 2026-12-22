# Wallet and ledger

Source: `Services/economy/wallet.mjs`. Tests: `Services/test/economy.test.mjs`, `chaos.test.mjs`, `exploits.test.mjs` (EX-03, EX-04).

* Every change of coins is two rows: one for the player and the opposite one for a system account (`sys:<reason>`). The sum of all rows must be 0; `Wallet.audit()` checks that and that no player balance is negative.
* Amounts are whole numbers, at most 1,000,000,000 in size. A grant must be positive. Debits happen only through a purchase or a reversal.
* A purchase is one database transaction: ledger rows, purchase row, ownership row. A fault in the middle rolls everything back (tested with injected faults).
* A purchase is idempotent by the pair (account, idempotency key). A retry after a lost connection returns the first result and charges nothing more.
* The price is read from the catalogue on the server. If the client sends an expected price that differs, the answer is `price_changed`.
* An item you own cannot be bought again (`already_owned`), whatever key is used.
* Limits: purchases per minute, and a smaller allowance for accounts under a day old. Both are settings, not hard-coded.
* A reversal (support) needs an admin id and a reason and writes an audit row; it gives the coins back and removes the item.
* Erasure for privacy: `Wallet.erase(account)` removes personal rows but keeps anonymous ledger totals, which the audit still needs.

Not done: PostgreSQL version of this ledger (the SQL is portable, but it has not been run on Postgres), a daily reconciliation job against store receipts.
