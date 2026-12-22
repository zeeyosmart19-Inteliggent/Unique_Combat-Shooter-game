# Phases 24-26: security, testing, release

## Every build
`sh Tools/rules_tests/run.sh`, `python3 Tools/world/test_aurelia.py`, `python3 Tools/check_source.py`, and `npm test` in `Backend`. Then Unreal automation tests (`UniqueCombat.*`) and one full bot match.

## Cheating attempts that must fail
Firing faster than the gun allows; firing with no ammo; shots from another position; aim rewind beyond 200 ms; building out of range or without materials; opening crates through walls; editing local inventory; reusing a join ticket; buying twice or without coins; calling server routes without the key.

## Play tests
- 2 players at 150 ms and 2% loss: movement, shooting, building, gliding.
- 60 bots for 4 hours: no crash, steady memory, server tick under 33 ms.
- Disconnect in every match state: the match still ends.
- Oldest supported phone for 20 minutes.

## Before release
- [ ] Easy Anti-Cheat integrated and tested
- [ ] Guest login replaced or backed by platform accounts
- [ ] TLS in front of the backend, secrets in a secret store, backups restored once as a drill
- [ ] Privacy policy, terms, age rating, data export and deletion reviewed by a lawyer
- [ ] Rules for players under 13 and for purchases by children
- [ ] Trademark search for the name UNIQUE COMBAT
- [ ] Licences recorded for every sound, font, model and plugin; Unreal royalty terms read
- [ ] Crash reporting, alerts and a rollback that has been tried
- [ ] Closed test, then regional soft launch, then global
