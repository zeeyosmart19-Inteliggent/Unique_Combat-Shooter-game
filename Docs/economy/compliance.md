# Monetisation compliance notes

These are engineering notes, not legal advice. A lawyer must review before launch (see [store and legal](../launch/store_legal.md)).

* **No loot boxes.** Every purchasable item is shown with its price and its exact contents. Nothing in the catalogue or code gives a random item for money or for coins. The catalogue validator requires `gameplayNeutral = true` for all 120 items.
* **No pay to win.** Cosmetics only. Level rewards give coins, banners and cosmetics, never weapons or ammo.
* **No fake discounts.** The shop shows a "was" price only for bundles, computed as the sum of the parts; the bundle discount is a flat 10%.
* **Minors.** Accounts under 13 cannot make real-money purchases; accounts under 18 have a monthly cap (a setting). Parental consent flows are not built and need a legal decision per country.
* **Refunds.** A store refund makes the player's coins go negative as "refund debt" rather than blocking the account; support can reverse a purchase.
* **Real-money payments in the game UI.** None. Real money goes only through the platform stores (Apple, Google, Steam), which handle payment details; the game never sees card data.
* **Odds display** is not needed because nothing is random. If random rewards are ever added, odds must be shown and counsel consulted first.
