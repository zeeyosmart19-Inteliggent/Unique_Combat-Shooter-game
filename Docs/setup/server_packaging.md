# Dedicated server: package, run, stop

**State:** the container entrypoint and health check are tested with a stand-in process. The package, image and smoke test need a Linux build of Unreal, and have not been run.

## Package

On Linux, or Windows with the cross toolchain (not macOS):

```bash
UE_ROOT=/opt/UnrealEngine bash Tools/package_server.sh Development --client --image
```

It runs `RunUAT BuildCookRun -server -noclient -serverplatform=Linux -build -cook -stage -pak -iostore -compressed`.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | 7777 | UDP port |
| `UC_MODE` | solo | solo, duo or squad |
| `UC_MIN_PLAYERS` | 2 | Players needed to start |
| `UC_MATCH_ID` | - | Used in logs and results until a join ticket supplies one |
| `UC_MAP` | `/Engine/Maps/Entry` | Map to load |
| `UC_BACKEND_URL`, `UC_SERVER_KEY`, `UC_SERVER_ID`, `UC_PUBLIC_ADDRESS`, `UC_REGION` | - | Backend link. Pass the key as a secret |
| `UC_TELEMETRY_URL` | from the ini | Telemetry address |
| `UC_HEALTH_FILE` | `/run/uc/health` | Touched every 5 seconds by the game thread |

A Shipping server with no backend refuses every player, on purpose.

## Smoke test

```bash
bash Tools/run_server_local.sh docker
```

Starts the server and two headless clients. It passes only if both join, the match leaves the waiting state, and the server stops cleanly on SIGTERM. Use `editor` instead of `docker` to test without packaging.

## Network

| Port | Protocol | Open to |
|---|---|---|
| 7777 | UDP | Players. One port per server process on a machine: 7777, 7778, ... |
| 8080 | TCP | Backend, private network only, behind a TLS proxy |

- Allow UDP in to the game range, and UDP replies out. Nothing else from the internet.
- Outbound HTTPS to the backend, telemetry and crash service.
- Allow ICMP "fragmentation needed", or some players will time out for no visible reason.
- Use a host with UDP flood protection. Rate limits inside the game do not stop a network flood.

## Resources

Starting requests, **not measurements**. Replace them after the 60-bot test.

| Per server process | Request | Limit |
|---|---|---|
| CPU | 1 core | 2 cores. Single-thread speed matters most |
| Memory | 3 GB | 6 GB |
| Outbound traffic | About 60 players x 100 kB/s at most = 48 Mbit/s | |

## Stopping

1. The host sends SIGTERM. `tini` and the entrypoint pass it to the server. (The script Unreal generates does not, which is why it is not used.)
2. The engine begins a normal exit. `UUCServerLifecycle` fires `OnStopping` while the world still exists.
3. The match mode uploads results. In an unfinished match, players still in get time and eliminations but no placement.
4. It tells the backend the server is gone, sends the last telemetry, and waits up to 10 seconds.

Give it 40 seconds before SIGKILL. A server cannot finish a 20-minute match in that time, so **drain first**: stop assigning matches, wait for the match to end, then stop the container. Uploads are safe to repeat; the backend ignores duplicates.
