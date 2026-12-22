# Network tuning

Starting values, all in `Rules/NetPlan.h` and `Config/DefaultEngine.ini`. Change one at a time and record the effect in a 100-bot test.

| Setting | Value | Why |
|---|---|---|
| Pawn relevancy radius | 150 m | beyond this a pawn is too small to matter in shooting |
| Loot relevancy | 60 m | loot is only useful near the player |
| Vehicle relevancy | 250 m | fast and large |
| Pawn update rate | 30 Hz near, 10 Hz far | spend bytes where the player can see detail |
| Loot rate | 2 Hz, building pieces 1 Hz | slow-changing |
| Interpolation delay | adaptive, 100 ms floor | the model showed fixed 100 ms extrapolates in about half the frames at 250 ms latency with heavy jitter; adaptive brought it near 7 percent |
| Extrapolation cap | 250 ms | past this a remote player freezes instead of sliding off |
| Grid cell | 50 m | relevancy lookups are cell based; equals brute force in the test |

Tune with: `net.stat`, the network profiler, `stat net`, and the Prometheus text from the server (port 9102).
