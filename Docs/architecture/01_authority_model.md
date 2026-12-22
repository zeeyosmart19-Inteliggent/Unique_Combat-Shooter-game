# Authority Model

Rule: clients send INTENT (inputs, "fire", "place wall at grid X,Y rotation R"). The server decides outcomes. Clients never send results, prices, balances, hit confirmations or inventory contents.

| System | Server owns | Client predicts |
|---|---|---|
| Movement | Final position, velocity, speed limits, slide/sprint legality, fall damage | Own movement (sprint, slide, jump) with rewind-and-replay on correction |
| Shooting | Fire-rate, ammo, spread seed, origin sanity, lag-compensated hit test | Muzzle flash, animation, camera recoil, tracer |
| Damage | All health/shield changes, elimination, assists | Hit marker (provisional), damage direction UI after server confirm |
| Inventory | Slots, ammo, stacks, pickup locks, drops, swaps | Optimistic UI for drag/swap, rolled back on rejection |
| Building | Placement validity, material spend, piece health, destruction, stability collapse | Ghost preview and local build-up animation |
| Loot spawn | Seeded spawn tables, chest contents, drops, supply drops | None (display only) |
| Zone | Circle centres/radii, timers, storm damage ticks | Interpolated rendering of replicated zone state |
| Match state | Phase machine, alive counts, win conditions, placements, results | Display of replicated state |
| Currency / purchases | Ledger, prices, ownership, entitlements, receipt validation | Display of balance; sends purchase request with idempotency key only |

## Enforcement checklist
- Every Server RPC validates range, finite floats, enum bounds, ownership, state and rate.
- Hidden information (enemy inventories, unrelevant actors) is not replicated.
- Match results are submitted only by authenticated game servers (signed), never by clients.
