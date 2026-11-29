# Weekly features

One feature a week for brew and boba, newest first. Each entry: what shipped, why it matters to people using the app, the PR, and anything left to do.

## 2026-11-28 · brew + boba · Invite links
- **What:** `/i/<username>` is a personal invite page: who's inviting you and their top three, readable signed out. "Join brew/boba with <name>" → sign in any way → home, already following them, with a note saying so. Share or copy your link from Friends, your own profile, and the welcome page.
- **Why it matters:** the biggest drop-off is the empty first day. A newcomer invited by a friend now starts with that friend's cups on their first page and someone to react to their first log. Nobody gets an automatic follow back, and a link alone never makes a signed-in person follow anyone.
- **PR:** [#24](https://github.com/jonathanchin22/Niche/pull/24)
- **Migration:** none.
- **Caveats:** `pnpm install` was blocked by this run's network policy, so typecheck, lint, build and e2e rely on CI. The code was type-checked locally against stand-in types only.
- **Follow-ups:** a "<name> joined from your link — follow back?" moment for the inviter (needs a new notification type, via migration); an OG share image for invite links.
