# Replication Graph or Iris

**Decision for now:** Replication Graph, written in `Net/UCReplicationGraph.cpp`, with relevancy and rates from `Rules/NetPlan.h`.

**Why:** it is the approach with the most public experience for 100-player battle royale servers and the rules it needs (grid, radii, rates) are already written and tested without the engine.

**Not measured.** No benchmark of Replication Graph, default replication and Iris was run: that needs Unreal and bots. The plan: 100 bot match, record server frame time, bytes out per client and relevant actor count for each; keep the cheapest that holds a 33 ms server tick. Iris stays a candidate, and the rules module is independent of either choice.
