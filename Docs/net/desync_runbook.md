# Desync runbook

A desync is when a client's view of a discrete fact (who is alive, what an item is, which pieces stand) differs from the server's.

1. Reproduce with a recorded input log: the server and client both record inputs (`FInputLog`); replaying the same log must give a bit-identical state hash (tested for the rules).
2. Compare the discrete state hash (alive set, item ids, build piece set). Positions are not hashed; they are compared with a tolerance (`PositionDesync`).
3. Find the first tick where the hashes differ. The actor or rule involved is usually one of: an item registry mismatch (the connect check refuses it), a build piece event dropped, a foliage removal not received.
4. Fix on the server side first. The client never repairs its own state; it asks for a resync.

The state hash RPC and the debug overlay are not written yet; until they are, step 2 cannot be done in a running game.
