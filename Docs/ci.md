# Continuous integration

Defined in `.github/workflows/ci.yml`.

| Job | Runs on | What it proves |
|---|---|---|
| `docs` | GitHub machine | Titles, ADR sections, links; generated files are current |
| `assets` | GitHub machine | Sizes, Git LFS, name prefixes |
| `rules-and-backend` | GitHub machine | Game rules, world generator, tools, scripts, backend |
| `unreal-Win64`, `unreal-LinuxServer` | **Your machine** | The C++ compiles; Unreal automation tests pass |
| `nightly` | **Your machine** | Linux server package, crash symbols, smoke test, upload |

The first three work as soon as the repository is on GitHub. The Unreal jobs are skipped until you set the repository variable `UE_RUNNERS` to `true`.

## Run the same checks yourself

```bash
bash Tools/test_all.sh
```

## Your own build machine

| | Minimum | Comfortable |
|---|---|---|
| CPU | 8 cores | 16-32 cores |
| Memory | 32 GB | 64-128 GB |
| SSD | 500 GB | 2 TB NVMe |
| GPU | Not needed for builds | Needed for rendering tests |

1. Build the engine on it: [engine source build](setup/engine_source_build.md).
2. Set `UE_ROOT` for the account that runs the jobs. On Linux also install Docker, `git-lfs` and `sentry-cli`.
3. In GitHub: Settings, Actions, Runners, New self-hosted runner. Add the label `unreal`.
4. Set the variable `UE_RUNNERS` to `true`.

**Safety:** keep the repository private, or require approval for outside contributors. The workflow refuses to run Unreal jobs for forks, because a pull request can contain any code. Run the runner as an ordinary user, on a machine with nothing else on it.

## Cost

Planning figures, not quotes. Check current prices.

| Option | Cost | Good for | Drawbacks |
|---|---|---|---|
| GitHub machines, light jobs | Free for public repositories; private ones include monthly minutes | Docs, rules, backend | Too little disk for Unreal |
| GitHub larger runners | Billed per minute, more with size | Rare bursts | The engine must be downloaded or kept in a paid image |
| One owned PC | About US$1,500-3,000 once, plus power | Small teams. **Start here** | You maintain it; one build at a time |
| Rented dedicated server | About US$60-200 a month | Always-on Linux builds | Windows licence costs extra |
| Cloud machine on demand | About US$0.70-3 an hour for 16-32 cores, plus disk | Nightly only | Must be switched off automatically |

Also budget for Git LFS storage and traffic, which grow with art, and for build uploads. Nightly packages are kept 7 days. When art passes a few hundred gigabytes, compare Perforce or a self-hosted LFS server.
