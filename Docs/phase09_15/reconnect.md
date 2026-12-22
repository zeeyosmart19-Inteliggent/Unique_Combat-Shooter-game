# Reconnect and disconnect fairness

A player who loses connection keeps their place for 120 seconds.

- The server keeps the inventory and position in a reconnect store for 120 seconds (tested: `FReconnectStore`).
- The body stays in the world and **stays vulnerable** for those 120 seconds. Disconnecting is never a way to survive a fight. If the player has not come back after 120 seconds they are eliminated and placed as if they had been knocked out at that moment.
- The reconnect token is signed by the server (HMAC) and holds the match id, player id and an expiry. A token for another match, a changed player id or an expired token is refused (tested).
- A rejoining client gets a new join ticket path: the token replaces the ticket, so a stolen ticket cannot take the place of a disconnected player.
- Results for players who left early are still reported with their placement; see the known gaps in [status](../STATUS.md).
