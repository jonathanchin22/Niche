# Weekly features

One user-facing feature a week for boba and brew. Newest first.

## 2026-12-19 · brew · Your palate
- **What:** a taste profile read from your cups at `/palate`, linked from the profile header. It shows a one-line summary ("Fruity and bright — happiest with a pour over, ideally from Sightglass"), the notes you reach for and the one that lifts your scores, your drinks and cafés, how you use the 0–10 scale, and friends' best matching cups at cafés you haven't tried. Friends' palates are at `/profile/<username>/palate`.
- **Why it matters:** brew gave nothing back for logging beyond a score. This is the "you get something meaningful back" step of the core loop. New users get a "still steeping, log 2 more cups" goal, regulars get an honest read of their taste, and a friend's 7.8 now comes with context.
- **PR:** https://github.com/jonathanchin22/Niche/pull/28
- **Migration:** none.
- **Caveats and follow-ups:**
  - The network blocked `pnpm install` in this run, so the real typecheck, lint, build and e2e checks are left to CI. The unit tests pass, and the changed files type-check against stubs.
  - Next up: boba's palate (sugar, ice, toppings).
  - Bump CI to Node 22 and run `pnpm test` so the unit tests are enforced.
