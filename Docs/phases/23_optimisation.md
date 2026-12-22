# Phase 23: performance targets

| Target | Frame | Game thread | Draw calls | Memory |
|---|---|---|---|---|
| PC recommended | 60 fps, 16.6 ms | 6 ms | 3,000 | 8 GB |
| High-end phone | 60 fps | 8 ms | 700 | 2.5 GB |
| Mid-range phone | 30 fps, 33 ms | 14 ms | 400 | 1.8 GB |
| Server, 60 players | 30 ticks, 33 ms | 20 ms | - | 4 GB |

These are goals, not results. Measure with `stat unit`, `stat net`, Unreal Insights and the platform profilers, in this order: server tick with 60 bots, game thread, draw calls, GPU, memory, heat after 20 minutes.

Likely first problems in the current code: bot sight checks (every bot against every player), `FindTarget` overlapping every frame in the HUD, and one actor per building piece late in a match.
