# ADR-0005: Traversal moves are driven by code, not by root motion
Status: Accepted
Context: Climbing over ledges, ladders, deploying the glider and slides move the player along paths that the server has to check. Root motion takes the path from an animation asset.
Decision: The movement component computes each path from shared rules (`Rules/Traversal.h`). Animations play in place and are stretched to the computed time. Root motion is allowed only where nothing competes with it: emotes, menu scenes, and elimination clips.
Why: Dedicated servers do not evaluate animations, cheats cannot swap a clip to change a path, and the rules are tested before any clip exists.
Rejected: Root motion montages with network support (the server would need the animation data and pose evaluation for 100 players; a correction in the middle of a clip is visible).
Consequences: Animators deliver in-place clips with the lengths given in [04_animation](../phases/04_animation.md). Hands need IK targets from the ledge, because clip and path do not match exactly.
