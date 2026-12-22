# ADR-0003: Engine version and upgrades

Status: Accepted

Context: Dedicated-server targets need a source build. Engine minor versions change C++ signatures, saved asset formats and the Linux toolchain, and assets saved in a newer version cannot be opened in an older one. The project code was written against 5.5.

Decision: Pin Unreal Engine to the **5.5** release branch. Everyone, including CI, uses the same commit, recorded below.

| Item | Pinned value |
|---|---|
| Branch | `5.5` |
| Commit | Not set. Fill in after the first successful build (`git -C "$UE_ROOT" rev-parse HEAD`) |
| Linux toolchain | v23, clang 18.1.0 |
| `EngineAssociation` | `5.5` |

Upgrade policy:
- Hotfixes within 5.5: one person, one branch, full test suite, merged within a week.
- Minor versions: only between milestones, never within eight weeks of a release, and only for a named benefit or a platform requirement.
- Try it on a copy first: build all targets, run `UniqueCombat.*` automation tests, one full bot match, one package per platform, and compare performance.
- Everyone upgrades on the same day. Resaving assets is a separate commit.
- Local engine changes are avoided. If one is unavoidable, it goes on a `uc/5.5` engine branch, marked `// UC:` with the reason.

Rejected: always using the newest version (breaks work in progress), never upgrading (app stores raise their SDK requirements every year).

Consequences: fixes in newer versions arrive late. Before the first compile it is worth checking whether a newer release should be pinned instead, because no assets exist yet and the cost is lowest now. A yearly upgrade must be planned for store requirements.
