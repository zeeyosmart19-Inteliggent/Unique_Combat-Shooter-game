# Operations hardening

Everything below is **written, not set up**. The development machine has no cluster, no PostgreSQL and no cloud account. Each item says what to do and what to check.

## Transport and secrets

- **Mutual TLS between services.** Use a service mesh (Linkerd or Istio) or cert-manager with a private CA, one certificate per service, short lifetime, and a policy that only the gateway may call each service. Check with a request from a pod that has no certificate; it must fail.
- **Secret manager.** Keys never go in images, repositories or Terraform state. `UC_SERVER_KEY`, `UC_RESULT_KEY`, `UC_MATCH_SECRET` and database passwords come from the cloud secret manager through the Kubernetes external-secrets operator and become environment variables. Rotation: create the new value, deploy, then retire the old one. The access-token signing keys rotate with the key ring (`KeyRing.rotate`, old key retired after 15 minutes).
- **Gateway and WAF.** Terminate TLS at a managed load balancer with a web application firewall in front of the gateway: rate limit by IP, block bodies over 64 KB (the gateway also refuses them), allow only the paths in the OpenAPI file. `/metrics` and `/healthz` must not be reachable from the internet.
- **Cheating and abuse limits** already in code: login rate limit per IP, account lockout, registration limit, signed idempotent results.

## Database roles

`Services/migrations/001_initial.sql` creates one login role per service (`uc_auth`, `uc_profile`, `uc_social`, `uc_shop`, `uc_results`, `uc_stats`) with grants only on the tables it owns. The shop can add an entitlement but not read passwords; the results service can insert results but not edit accounts. Check: connect as `uc_results` and try `select pw_hash from accounts`; it must be denied.

## Backups

- **Point-in-time recovery:** enable continuous WAL archiving on managed PostgreSQL with a 7 day window, plus a daily base backup kept 30 days.
- **Logical dump** for drills: `Infra/db/backup.sh`.
- **Restore drill:** monthly, `Infra/db/restore_drill.sh <dump>` restores into a scratch database, counts accounts and results and drops it. Write the date and duration here after each run. **No drill has been run.**

## Disaster recovery

Targets to agree with the team (suggested, not promised): recovery point 5 minutes, recovery time 4 hours. Steps: freeze logins at the gateway, restore the newest base backup plus WAL to the target time in a second region, point the services at it, check `accounts` and `match_results` counts against the last metric values, open traffic. Game servers are stateless and need no restore; running matches end and results that did not upload are replayed from the servers' disk spill (`Saved/PendingResults`) if the server survived, otherwise they are lost.

## Observability

Prometheus scrapes the gateway and the game servers (port 9102, `/metrics`). Alerts are in `Infra/observability/alerts.yml`, the dashboard in `grafana-dashboard.json`, logs go to Loki. Logs carry no passwords, tokens or emails: `Services/shared/log.mjs` removes them and a test proves it. Game server tick time (`uc_server_tick_ms_p95`) is named in the alert and dashboard; the game server does not export it yet.

## Load test and capacity

`Infra/k6/load.js` ramps to 5,000 requests per second. **Not run.** Until it is, the gateway capacity is unknown. See [capacity](../net/capacity.md) for the plan to 100,000 concurrent players.
