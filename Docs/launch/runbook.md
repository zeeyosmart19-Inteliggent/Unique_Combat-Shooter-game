# Launch runbook

Everything here is a plan; nothing has been rehearsed. Rehearse the whole thing in staging at least once.

## T minus 7 days
Feature freeze. Final release candidate built and signed. Staging load test at 2x expected peak. Support staff trained, macros ready. Status page and social accounts live. Kill switches verified in staging. Backups restored once in a drill (`Infra/db/restore.sh`).

## T minus 1 day
Capacity reserved (game servers, database size, matchmaker). On-call rota published with names and phone numbers. Rollback build identified. Store release set to a scheduled time.

## T day
Hour -2: all dashboards green, flags in launch state. Hour 0: release. Watch: login success, queue time, match start failures, server crash rate, purchase errors, 5xx rate. First hour: no deploys. Decision points: if login success is under 95% for 10 minutes, turn on the queue limiter; if the shop errors, turn off the shop flag; if a mode is broken, turn the mode off.

## T plus 1 to 7 days
Daily review of crash-free sessions, queue times, reports per 1000 matches, refunds, top bugs. Hotfix path: data and flags first, server build second, client build last. Day 3 and day 7 retrospectives; update this runbook.

## Incident basics
One incident lead, one communicator. Write down times. Public message within 30 minutes of a player-visible outage. After: a written review without blame and a regression test or alert for it.
