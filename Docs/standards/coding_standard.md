# Coding Standard
- Follow Epic's UE C++ coding standard; C++20; no raw owning pointers, use TObjectPtr/UPROPERTY.
- Every gameplay class header opens with a comment stating its AUTHORITY ROLE (Server / Client-predicted / Cosmetic).
- Server RPCs: always `WithValidation` or manual validation (range, finite floats, enum bounds, ownership, rate).
- Never hard-code tuning values: use DataAssets/DataTables.
- Cosmetic-only code must be guarded with `!IsRunningDedicatedServer()`.
- No gameplay logic in Level Blueprints. Blueprints wire content; C++ owns rules.
- Every system change ships with an automated test or a documented manual test.
- Backend: TypeScript strict mode (or Go vet clean), parameterised SQL only, every endpoint authorised and rate-limited.
