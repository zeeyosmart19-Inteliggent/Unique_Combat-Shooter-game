# ADR-0002: Netcode — Dedicated server, GAS, Replication Graph (Iris reviewed in Phase 14)
Status: Accepted (Replication choice re-evaluated in Phase 14 with measurements)
Context: 100 players, hitscan combat and player building need one trusted authority, fair hits at up to 200 ms delay, and a cost per match that can be predicted.
Decision: One UE5 Linux dedicated server process per match; server-authoritative; client prediction for movement and cosmetic feedback; Gameplay Ability System for abilities/attributes/effects; Replication Graph (stable) initially, Iris evaluated against it in Phase 14.
Why: cheat resistance, consistent hit validation (lag compensation up to 200 ms), predictable cost per match.
Rejected: listen-server/P2P (cheating, host advantage), lockstep (poor fit for 100 players).
Consequences: server hosting cost scales with concurrent matches; every system needs authority and validation design.
