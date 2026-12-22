# Privacy and data inventory

Draft for engineering. **A lawyer must review this, the privacy policy and the age rules before launch.** Laws differ by country (GDPR in the EU/UK, COPPA in the US for under 13, and others).

## Data we hold (by service)

| Data | Where | Why | Retention (proposed) |
|---|---|---|---|
| Email, password hash (argon2id), date of birth or age band | auth | account, age rules | until account deletion |
| Device ids, refresh token hashes | auth | sessions, theft detection | 30 days after last use |
| Display name, level, stats, match history | profiles | the game | until deletion; history 12 months |
| Purchases, ledger | economy | accounting, refunds | 7 years (accounting law, confirm locally), anonymised after account deletion |
| Friends, blocks, party | social | the game | until deletion |
| Chat text | social | moderation | 30 days unless reported (then until the case closes) |
| Reports and sanctions | moderation | safety | sanction life + 12 months |
| Telemetry | telemetry | quality, balance | 90 days; off if the player opts out; never contains email or tokens |
| Evidence traces | security | cheating review | 14 days |

## Player rights built in

* Export: `Privacy.export(account)` returns everything above for the account as JSON.
* Erase: `Privacy.erase(account)` removes or anonymises it in every service and `Privacy.verify` scans all services for leftovers. Tested in `security.test.mjs`.
* Telemetry opt-out is honoured on the client and rechecked on the server.
* Logs redact tokens, passwords and emails (`Services/shared/log.mjs`).

## Not done

Consent screens per country, age gate values per country, a data processing agreement with each vendor, a breach response plan, the actual privacy policy text.
