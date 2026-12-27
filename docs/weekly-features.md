# Weekly features

One user-facing feature a week for boba and brew. Newest first.

## 2026-12-26 · boba · Your sweet spot
- **What:** a page at `/sweet-spot`, linked from the "your usual" row on the profile, that reads how you take your boba:
  - An order ticket with the drink, sugar, ice and toppings that score best for you.
  - Your average score at each sugar and ice level, with the sweet spot marked.
  - Toppings to keep and to skip.
  - Your drinks and go-to shop.
  - The untried sugar level next to your sweet spot.
  - Friends' 8+ sips that fit your sweet spot, at shops you haven't tried.
  - Friends' sweet spots are at `/profile/<username>/sweet-spot`, with "where you two meet".
- **Why it matters:** boba gave nothing back for logging sugar, ice and toppings. Now that data answers a real question ("you order 100% most, but your 50% sips score higher") and gives you a reason to keep logging. New users see a 3-sip goal with progress. It only reads your own scores and needs at least 2 sips before calling anything a sweet spot, so it stays honest.
- **PR:** https://github.com/jonathanchin22/Niche/pull/29
- **Migration:** none.
- **Caveats and follow-ups:**
  - The network blocked `pnpm install` in this run, so the real typecheck, lint and build are left to CI. The 13 unit tests pass, the files type-check under the strict config against stubs, and the page was rendered and screenshotted in four states.
  - Earlier weekly PRs (#23–#28) are still open; #28 creates this same file, so keep both entries when merging.
  - `docs/ROADMAP.md` progress isn't updated here, to avoid conflicting with #28's line. Add "Done: your sweet spot on boba" when both are in.
  - Next: a weekly recap (Phase 3 item 1) that can quote the sweet spot and palate. Also bump CI to Node 22 and run `pnpm test`.
