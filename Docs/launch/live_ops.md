# Live operations

## Calendar (proposal)

Season length 12 weeks (matches `PASS.weeks`). Daily: shop rotation 00:00 UTC, daily quests. Weekly (Monday): weekly quests and featured shop. Each season: new battle pass, a map tweak, one new weapon or item, a balance patch in week 1 and week 6. Events (weekend modes) toggled with feature flags, never a build.

## Tools that exist

* Feature flags and kill switches with rollout percentage and a signed snapshot for game servers (`Services/ops/flags.mjs`).
* Shop and quest overrides for support and events (`ShopRotation` overrides).
* Reversal of a purchase with audit (`Wallet.reverse`), sanctions and appeals (`moderation.mjs`).
* Dashboards and alerts definitions in `Infra/observability` (not deployed).

## Support

Ticket tool not chosen. Macros needed: lost purchase, refund, ban appeal, account recovery, report feedback. Support staff get the viewer and moderator roles only.
