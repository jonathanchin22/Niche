# Weekly features

One feature a week for brew and boba, newest first. Each entry: what shipped, why it matters to people using the app, the PR, and anything left to do.

> Earlier entries (2026-11-21 to 2026-12-05) live in the still-open PRs #23, #24 and #25, which each create this file too. When merging, keep every entry, newest first.

## 2026-12-12 · boba · Order it again
- **What:** a row of one-tap orders under "what" on boba's log screen. Tap one and the drink, sugar, ice and toppings fill in; the score never does.
  - Before a shop is picked, it shows your last orders with where you had them. Tapping one picks that shop, or "made at home".
  - Once a shop is picked (by hand, auto-detected, or from a shop page), it shows your orders there first. Then it shows what other people log there most, in the way most of them ordered it, with the average score.
  - Typing narrows the row, so it doubles as drink autocomplete.
  - A shop's "what to order" rows now open the log screen with that shop and drink filled in.
- **Why it matters:** logging is the start of the core loop, and most boba runs repeat an order.
  - Before this, logging a repeat order took typing plus about four taps. Now it's one tap, a score, then save.
  - A first-timer at a shop gets honest, community-sourced help with "what do I get here?".
  - Roadmap Phase 1 item 4 (drink autocomplete from the café's past logs).
- **PR:** [#27](https://github.com/jonathanchin22/Niche/pull/27)
- **Migration:** none. Adds `getPlaceOrders` in `packages/database`, an `order_reused` analytics event, and `reused_order` on `cup_logged`.
- **Caveats:**
  - `pnpm install` was blocked by this run's network policy, so typecheck, lint, build and e2e rely on CI.
  - The changed files were type-checked against the real package sources with stand-in React and Next types.
  - The order logic was unit-checked with a scratch script.
  - The card row was checked as a static mock at 375px, not in the running app.
  - There are no boba e2e tests yet.
- **Follow-ups:**
  - Brew's own version: same café, beans, brew method and dial-in.
  - "Order it again" from a cup's page.
  - A "you haven't tried…" nudge at shops you visit often.
