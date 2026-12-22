# Logging, telemetry and crash reports

## Categories

Declared in `Core/UCLog.h`. Never use `LogTemp`; the source check rejects it.

| Category | Covers |
|---|---|
| `LogUCCore` | Start-up, settings, telemetry |
| `LogUCCharacter` | Movement, traversal, animation |
| `LogUCCombat` | Weapons, damage, health |
| `LogUCInventory` | Items, loot |
| `LogUCBuild` | Harvesting, construction |
| `LogUCMatch` | Match flow, storm, results |
| `LogUCNet` | Validation failures, rate limits, corrections |
| `LogUCUI`, `LogUCAudio`, `LogUCCosmetics` | Presentation |
| `LogUCOnline` | Backend calls, tickets |

## Levels

| Level | Use it when | Example |
|---|---|---|
| Fatal | Continuing would corrupt data | Never on a live server without review |
| Error | A player or match is affected | Result upload failed |
| Warning | Recovered, but someone should look | Client request rejected |
| Display | Rare life-cycle facts | Match started |
| Log | Useful detail, at most a few per second | Phase changed |
| Verbose, VeryVerbose | Debugging. Off by default | Each shot |

- Shipping clients keep Warning and above. Servers keep Log and above.
- Never log once per frame or per shot above Verbose. Rate-limit warnings a client can trigger, or a cheater can fill the disk.
- Write what happened, then the numbers: `Place rejected: range 812, limit 600`.

## Never log

E-mail addresses, real names, player names typed by people, passwords, tokens, join tickets, device keys, server keys, IP addresses, payment data, chat text, or full URLs (a join address contains a ticket).

Use the match ID and the engine's short player number. A server operator can link those to an account through the backend, with access control. Log a field's **name** when you reject it, never its value.

## Server logs

- Log to standard output in containers; the container runtime rotates. Limit: 5 files of 50 MB each, set in `Backend/deploy/docker-compose.dev.yml`.
- Outside containers use `Tools/server/uc-server.logrotate`: daily or at 100 MB, 7 files, compressed.
- Keep 14 days centrally, then delete. Matches under investigation are exported separately.

## Telemetry

- `UUCTelemetrySubsystem::RecordEvent(Name, Fields)`. The catalogue is [events.md](../telemetry/events.md).
- Two barriers: only catalogued fields pass, then values that look like an e-mail, credential or IP address are dropped. The backend repeats both checks.
- Batches of up to 100 every 10 seconds, at most 500 waiting, slower after failures. Low-value events are sampled by session.
- **Choice:** nothing is collected until the player agrees (`bRequireConsent=True`). Refusing clears the queue at once. Show the question on first run, and keep a switch in settings that calls `SetAllowed`.
- Have a lawyer confirm the consent text and the rules for children before launch.
- Set the address in `DefaultGame.ini` under `[UniqueCombat.Telemetry]`, or with `UC_TELEMETRY_URL`. An empty address turns telemetry off.

## Crash reports

- **Service:** the Sentry plugin for Unreal. It is marked optional in `UniqueCombat.uproject`, so the project opens without it. Install a release that matches the engine into `Game/Plugins/Sentry`.
- **Address:** set `SENTRY_DSN` in the environment, or in Project Settings. Do not commit it.
- **Breadcrumbs:** `FUCBreadcrumbs` keeps the last 20 project warnings and errors, cleaned, inside the engine crash context. This works with any crash service. Sentry can also capture log breadcrumbs itself: turn on warnings and errors only, and keep "send default personal data" **off**.
- **Symbols:** `Tools/upload_symbols.sh` after each packaged build. CI runs it when the secret exists. Without symbols a crash report is a list of addresses.
- **Cost:** Sentry has a free tier with limits. Check its current pricing before launch; Backtrace is the alternative.
- **Test it:** run `debug crash` in a Development build and confirm a readable stack with line numbers arrives.

Not tested yet: the plugin, the upload and the crash context, because they need an Unreal build and an account.
