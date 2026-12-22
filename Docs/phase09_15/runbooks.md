# Runbooks

Written from the design, not from an incident. Check each step against the real stack the first time it is used.

## API errors

1. Open the Grafana panel "API error rate". Which routes? `docker logs` or Loki, filter `level=error` (the logs are JSON and contain no tokens or emails).
2. Mostly 401 on `/v1/auth/refresh` after a deploy: the signing key ring changed. Check `/.well-known/jwks.json` lists the previous key until old tokens expire (15 minutes).
3. 5xx: roll back the image tag. The services keep no local state that a rollback loses (this changes once PostgreSQL is used).

## Queue stuck

1. Alert `QueueStuck`: players wait and no match starts. Look at `uc_mm_alloc_failures_total`. If it rises, go to Allocation.
2. If allocation is healthy, check the pool sizes (`uc_mm_queue_players` by mode and pool). A very small pool is normal at night; players are told how many are waiting and are never given fake opponents.
3. Never lower `minPlayers` to force matches in production. Change the soft timeout in configuration if the population is low and announce it.

## Allocation

1. `kubectl get gameservers -n uc` and `kubectl get fleet -n uc`. No Ready servers: the fleet is at its `maxReplicas` ceiling or nodes are full.
2. Raise the ceiling on purpose (`Infra/agones/fleet.yaml`, `maxReplicas`) and add nodes. The cost guard in the allocator (`UC_MAX_SERVERS`) must be raised too.
3. Servers stuck in Allocated: the lifecycle sweep requeues matches whose server never became ready within 60 seconds.

## Database restore

See [operations](ops.md), section Restore drill.
