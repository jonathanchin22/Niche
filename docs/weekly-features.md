# Weekly features

One feature a week for brew and boba, newest first. Each entry: what shipped, why it matters to people using the app, the PR, and anything left to do.

## 2026-12-05 · brew · Your palate
- **What:** a taste profile read from your own cups, at `/profile/palate`, linked from a "your palate" line on your profile. It shows the tasting notes on your better-than-usual cups ("bright, fruity pour overs."), notes that don't land for you, what you order, where you drink best, home vs out, how you score and your no. 1. "You'd probably love…" suggests friends' well-rated cups that share your notes, cafés you haven't tried first; if none match, it uses labelled cups from around brew. A friend's palate (`/profile/<username>/palate`) shows what you both love.
- **Why it matters:** it closes the core loop. Logging now gives back something personal beyond a score, and the suggestions turn your friends' best cups into your next one. New users see "log 3 cups to read it", with progress dots, from day one.
- **PR:** [#25](https://github.com/jonathanchin22/Niche/pull/25)
- **Migration:** none. It's computed from the existing review fields. Adds a `palate_viewed` analytics event.
- **Caveats:** `pnpm install` was blocked by this run's network policy, so typecheck, lint, build and e2e rely on CI. The new files were type-checked against the real database and shared-types sources with stand-in React and Next types, and the palate logic was unit-checked with a scratch script. The page hasn't been looked at in a browser yet. This file is also created by #24; that entry is copied below verbatim.
- **Follow-ups:** boba's version (sugar, ice and toppings vs score, which grows its existing "your usual" line); a "your palate changed" moment after logging; palate in the weekly recap; a share card.

## 2026-11-28 · brew + boba · Invite links
- **What:** `/i/<username>` is a personal invite page: who's inviting you and their top three, readable signed out. "Join brew/boba with <name>" → sign in any way → home, already following them, with a note saying so. Share or copy your link from Friends, your own profile, and the welcome page.
- **Why it matters:** the biggest drop-off is the empty first day. A newcomer invited by a friend now starts with that friend's cups on their first page and someone to react to their first log. Nobody gets an automatic follow back, and a link alone never makes a signed-in person follow anyone.
- **PR:** [#24](https://github.com/jonathanchin22/Niche/pull/24)
- **Migration:** none.
- **Caveats:** `pnpm install` was blocked by this run's network policy, so typecheck, lint, build and e2e rely on CI. The code was type-checked locally against stand-in types only.
- **Follow-ups:** a "<name> joined from your link — follow back?" moment for the inviter (needs a new notification type, via migration); an OG share image for invite links.
