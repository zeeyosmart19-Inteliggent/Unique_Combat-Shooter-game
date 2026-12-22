# ADR-0004: Vehicles — a small shared model instead of Chaos Vehicles
Status: Accepted (written; not yet compiled or driven)
Context: Up to 25 vehicles drive in a 100-player match. The driver must feel no delay at 150 ms and the server must decide where the vehicle is. Chaos Vehicles simulates wheels and springs with physics; its result is hard to replay exactly on two machines, and it costs server time for every wheel.
Decision: One arcade model in `Rules/Vehicle.h`: speed, steering, grip and a handbrake, without wheels. The driver predicts with it, the server runs the same code on the same inputs, and corrections replay the moves that were not confirmed. Each packet carries the last three moves. The server limits the number of moves by time, so faster sending gives no speed.
Why: The rules are tested without Unreal, cost almost nothing per vehicle and give the same result everywhere.
Rejected: Chaos Vehicles with network physics (costly, harder to keep fair; may be reviewed when Epic calls it production ready). Position sent by the driver (open to cheating).
Consequences: No rollover, suspension or damage to single wheels. Springs, wheel turning and body roll are only drawn. The vehicle follows ground height and slope by tracing. Vehicles push players by rules, not by physics.
