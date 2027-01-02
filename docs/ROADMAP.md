# Niche: from hobby app to a habit people come back to

_Status (January 2027): the first slice and the map home have shipped (see "Progress" at the end)._


## Feature list (January 2027): start here

Home is now the map (`packages/ui/src/home`, used by both apps). New features belong on it or around it: the map and its cards, the list, Friends, +, You. Take the highest item that isn't done. Items marked with a pull request were built for the old screens: bring that work over instead of starting again.

1. **Put logged places on the map.** Most early logs were typed in by hand and have no location, so their scores and words never show up at home (every brew café, and 7 boba shops). When someone opens one of their own logs, or that place's page, ask "where is this?" with map suggestions to pick from. Never guess a location.
2. **Picked for you: a shockwave on the map.** _First slice built (`packages/ui/src/home/pick.ts`, [#40](https://github.com/jonathanchin22/Niche/pull/40)): don't build it again. Next: use toppings, tags and `taste_attributes` too._ One place a little way off that suits you sends out a slow wave, so there's a reason to scroll around. A little like Snap Map, only a little. Both apps.
   - **The pick:** somewhere semi-nearby (about 2 to 15 km, tune it) that you haven't logged. Score it on your own logs (drinks, toppings, tags and `taste_attributes` you rate highly), other people's reviews there (`steadyScore`), and people you follow. One tested function beside `rank.ts`.
   - **Say why, and only what's true:** "you love oolong, and people rate it here". With few logs of your own, say "well rated nearby". Where nobody has logged yet, say "nobody's tried this one, be the first"; never imply a match.
   - **The look:** it must not read as the rings on places rated 8+ (`pm-glow`). One wide, slow wave that crosses the streets around it, then a rest of several seconds. If the pick is off screen, the wave rolls in from that edge of the map, with a pointer that flies there.
   - **Restraint:** one pick at a time, changing daily, quiet once opened or dismissed. It goes off as the map loads. With reduced motion, a still halo.
   - **First slice:** works signed out and with few logs by using the honest fallbacks above. Gets much better after item 1.
3. **Notifications, and follow back.** New followers, cheers, comments and saves, from You. Both apps.
   - **Most of it exists:** triggers already fill the `notifications` table, and `getActivity` reads it for "lately" in Friends. Nobody is told there's anything new, and nothing ever sets `read`.
   - **Build:** a bell at the top of You with a count of unread ones, a dot on You in the menu, and a page of them, newest first, with recent followers together at the top. Opening it marks them read. Then "lately" in Friends shows only friends' logs, so nothing appears twice.
   - **Follow back:** beside each new follower you don't follow. Use the same button as the followers list (`/friends/following?show=followers`).
   - Old unread ones from before this ships shouldn't all light up at once: count only the last 14 days. No push notifications yet, they come with the native app.
4. **Order it again** ([#27](https://github.com/jonathanchin22/Niche/pull/27)): one tap to log your usual. Both apps.
5. **Invite links** ([#24](https://github.com/jonathanchin22/Niche/pull/24); #23 is an earlier duplicate): a friend's link that follows you both, and lands on a map where their places stand out.
6. **Messages between friends.** Start with the thing only Niche can do: send a friend a shop or a drink, with a few words, and they can reply. Both apps.
   - **First slice:** "send to a friend" on a shop's card and page and on a drink, and a list of conversations reached from Friends (not a fifth menu item). Plain text plus the shop or drink as a card. New ones count in item 3's notifications.
   - **Who:** only people who follow each other. Blocking ends the conversation both ways, and any message can be reported, with the existing `blocks` and `reports`.
   - **Private by construction:** the database only lets the two people in a conversation read it, with tests that a third person can't. Limit how fast someone can send. Say in the privacy page that messages are stored and aren't end-to-end encrypted.
   - **Not yet:** group chats, photos, typing or seen indicators.
7. **Relevance.** Record when someone opens a place or taps its pin (place, app, day; counts only, no location), then rank by: logs and "want to try" first, recent and from friends above others, views a little. One function in `packages/ui/src/home/rank.ts`, with tests. Big chains stay last until people log there.
8. **One line for your friends.** Ask for a short line when logging ("worth the line"), since these are the words that pop up in the opening. Keep the longer note optional.
9. **A friend's latest, on the map.** Coming back to the map shows one new log from someone you follow beside its pin. At most one per visit.
10. **Photos view.** A third view beside map and list: one drink per screen, from places in view, with "want to try" and "see the shop". Only once an area has about 10 photos.
11. **Your taste** in You: brew's palate ([#28](https://github.com/jonathanchin22/Niche/pull/28); #25 is an earlier duplicate) and boba's sweet spot ([#29](https://github.com/jonathanchin22/Niche/pull/29)).
12. **Trending.** A filter for places doing better than their own usual week, so small places can beat busy ones. Needs item 7, and about 30 logs a week in an area before it means anything; hide it where there's less.

Keep: the opening stays under 6 seconds the first time and under 3 after that, can be skipped, and never blocks the map. People's notes and names are only shown to people who've joined.

### Later, not for the weekly task: boosts for local shops
Jon's idea for supporting local businesses and earning money: a shop pays to attract attention on the map for a while. Don't build it until Jon says so. Suggested rules to settle first:
- Always labelled ("boosted"), with its own look. Never the shockwave from item 2 or the rings for high scores: those have to stay earned.
- A boost buys attention only. It never changes a score, a review, the list order or who gets picked for you.
- Independent shops only, a small number on screen at once, and only near the viewer.
- Needs first: shops claiming their page, payments, and enough people in one area for a boost to be worth buying.

## Context
brew and boba now work: redesigned UI, a friends feed, nearby cafés, a hardened database. But nothing brings people back after day one:
- **Empty first day.** A new user has no friends on the app, so the feed is blank or shows "from the archive".
- **Logging takes effort** and gives nothing back beyond a score.
- **Nothing pulls them back.** No push notifications, no rituals, no "you'll miss out".
- **Blind.** No analytics, so nobody can see where people drop off.

Decisions from the user:
- **Native iOS/Android.**
- **One app with niche "rooms",** only if it stays personal and uncongested.

Apps that retain well in this space each have one sharp loop:
- **Beli:** a quick verdict, then a score, builds your personal list.
- **Letterboxd:** a diary plus yearly stats and lists.
- **Strava:** kudos, segments and weekly recaps.
- **Untappd:** check-ins at a venue, badges and venue leaderboards.
- **Duolingo:** streaks and well-timed push notifications.

Niche's version:
> **Log a cup in 10 seconds → it slots into your personal ranked list → friends react → you get pinged → weekly recap and "your taste" keep you logging.**

## North-star metrics (what "next level" means)
- **Activation:** within 24h of signup, logged 1 cup and follows 3 people. Target 40%+ of signups.
- **Retention:**
  - D1 at least 40%, D7 at least 20%, D30 at least 10%.
  - Weekly retention curve flattens by week 4.
- **Engagement:** logs per weekly active user per week of 2+, and 30%+ of logs get a social reaction within 24h.
- **Tracking:** all of these are reviewed weekly on a dashboard.

---

## Phase 0: See what's happening and meet production basics (1–2 weeks)
1. **Product analytics.** Add PostHog: events, funnels and retention cohorts; free tier.
   - Events: `signup`, `onboarding_step`, `niche_joined`, `cup_logged` (with photo?, time-to-log), `friend_followed`, `feed_viewed`, `cheer_sent`, `comment_sent`, `push_opened`, `invite_sent/accepted`.
   - Build one shared `track()` helper in a new `packages/analytics`, called from the existing write paths in `packages/database/src/index.ts` (`createReview`, `cheerReview`, `saveReview`, `followUser`).
2. **Errors and performance.** Add Sentry to the web apps now and native later.
3. **Tests in CI.** CI currently runs typecheck, lint and build only.
   - Playwright end-to-end tests for sign-up, logging a cup, the feed and cheers, against a Supabase branch database.
   - The local harness from this session already does this (Postgres + PostgREST + fake auth) and is a good template.
4. **Environments.** Use a Supabase staging branch; run migrations through the Supabase CLI in CI instead of pasting SQL. The files in `infrastructure/supabase/migrations/` are already idempotent.
5. **App Store requirements.** Apple and Google will reject the app without these, and they're good practice anyway:
   - In-app account deletion: a new `delete_my_account()` function, security definer, cascading.
   - Report and block for user-generated content (a new `reports` / `blocks` table, filtered in the feed queries).
   - Sign in with Apple, since Google sign-in exists.
   - A privacy policy and terms.
6. **Operations.** Point-in-time recovery backups; drop `backup_20260925`; enable leaked-password protection.

## Phase 1: Activation, a great first 5 minutes (3–4 weeks)
1. **Onboarding that ends with a full feed:**
   - Pick your niches. Each is a card with its own art and vibe, like joining a community.
   - Find friends: contacts import with hashed phone numbers and emails, plus "people from your city in this niche".
   - Log your first cup.
   - Land on a feed that already has content.
2. **The feed is never empty.** Extend `getHomeFeed` in `packages/database/src/index.ts` with a "near you" tier: popular cups from the user's city or area, which are public anyway. Label it clearly ("cups around Hayes Valley") so it never pretends to be friends.
3. **Invites that attribute.** Invite links (`/i/<code>`) that auto-follow both ways on signup, plus a "friends who joined" moment.
4. **Faster logging.** The flow becomes camera, drink, done:
   - The camera opens first.
   - The café is auto-picked from location. The existing `findNearbyPlaces` in `packages/database/src/nearby.ts` supplies the list; this adds choosing one automatically.
   - Drink autocomplete from the café's past logs.
   - Score, then save.
5. ~~**Pairwise ranking (Beli's core mechanic).**~~ Shipped, then replaced: the "which was better?" questions felt like a survey. Logging now asks how it was (loved it / it was fine / not for me), which presets a score, and you tap the exact number (1–10, halves). Your ranked list is your scores.

## Phase 2: Native app plus push, the retention engine (4–6 weeks)
1. **Expo (React Native) in the monorepo** as `apps/mobile`.
   - It reuses `packages/database` (the query layer is plain supabase-js), `packages/shared-types` and `packages/auth` logic.
   - The Next.js apps stay for public share pages, SEO café pages and web sign-in.
   - Why Expo over wrapping the web apps in Capacitor: native camera, push, haptics, widgets and 60fps lists.
2. **Push notifications.** Expo Notifications, sent by a Supabase Edge Function fired from database webhooks on `notifications` inserts. The triggers already exist: `notify_new_follower`, `notify_review_comment`, `notify_review_saved` and the cheers trigger.
   - Social pushes: cheers, comments, a new follower, "priya saved your cortado".
   - Timely pushes: "a friend just logged at a café on your want-to-try list", "your friend is at Phin right now".
   - Guardrails: batching, quiet hours, per-type toggles, a daily cap. Over-notifying kills retention faster than silence.
3. **Home-screen widget:** "cup of the day" from friends, plus a one-tap log.
4. **"Log your drink" Live Activity when you're in a café.** On iOS the app shows up on the lock screen and in the Dynamic Island while you're in a café. Android gets an ongoing notification with a "log your drink" button.
   - **Detecting the visit, on the device.** Geofence up to 20 cafés that matter to you, re-picked on significant location changes as you move: ones you've logged at, your want-to-try list, and popular ones nearby. Location never leaves the phone.
   - **Only after a real stop.** Trigger after about 5 minutes inside. Skip it if you logged there today, respect quiet hours, and show it at most once a day.
   - **Starting it.** iOS only starts Live Activities from the background via push-to-start (iOS 17.2+). On arrival the app sends just the place id to a Supabase Edge Function, which sends the push. The activity ends when you leave, or after about 90 minutes.
   - **Content that earns the tap.** Café name, a friend's go-to there ("priya's go-to: cortado 8.9") and a "log your drink" button. The button deep-links to the log screen with the café picked and the camera open.
   - **Consent.** Needs "Always" location. Ask only after a few logs, with a preview of what they'll get. Add a per-café "not here" option and a toggle in settings. App Review scrutinises this permission, so the explanation text matters.
   - **Build notes.** Geofencing via `expo-location` plus `expo-task-manager`. The Live Activity is a small SwiftUI widget extension added through an Expo config plugin (e.g. `expo-apple-targets`); push-to-start tokens are stored per user.
   - **Needs** café coordinates. Places picked from the nearby list have them. Backfill the older hand-typed ones (lat/lng 0) by name search.
   - **Already on the web:** opening the log screen inside a café pre-selects it ("looks like you're here · not here?"). The events `cafe_autodetected` and `cafe_autodetect_rejected` measure how often it's right before the native version is built.

## Phase 3: Reasons to come back every week (ongoing)
1. **Weekly recap.** A Sunday push that opens a story-style recap: your cups, your top café, your friends' best find, and your rank changes.
2. **Streaks, framed kindly.** Weekly logging streaks with a freeze, not daily pressure. Boba is a weekly habit; coffee can be daily.
3. **Your taste profile.**
   - Built from the tags and `taste_attributes` already stored: "you like bright, fruity pour-overs; 72% oat milk; less-sweet boba".
   - Powers "you'd probably love…" café and drink suggestions.
4. **Place leaderboards and badges.**
   - "Top regular at Phin this month", "first to log Tiger Sugar in your crew", "tried 10 cafés".
   - The `app_memberships.xp` and `badges` columns already exist but are unused.
5. **Year-in-review "Wrapped."** Shareable, and the biggest organic growth moment of the year.
6. **Lists.** Build on the saves table (`review_saves`, migration 008): "want to try", "best study spots", "date-night boba". Lists can be public and followable.

## Phase 4: Growth loops
- **Share cards.** Every cup, list and recap renders to an Instagram-story or iMessage image through Next.js `ImageResponse` (OG images) on the web app, and deep-links back into the app.
- **Public café pages.** SEO pages like "Best cortado in Hayes Valley, ranked by locals" pull in search traffic.
- **Group challenges.** "Boba crawl: 5 shops this month" with friends.

## The "one app, many niches" design (the clever part)
The goal is one account, one friends list and one install, while every niche still feels like its own place.
- **Niche rooms, not one mixed feed.**
  - Home shows one niche at a time. A switcher sits at the top, like account switching in Instagram or servers in Discord.
  - Each room keeps its own brand. The theme tokens already differ: brew is editorial tan with Cormorant, boba is jade with DM Serif. The whole UI reskins per room.
- **Your niches only.** You see rooms you've joined. A friend's boba logs never show up in your coffee room. Cross-niche activity appears only on profiles and in a quiet "your friends are also into…" nudge.
- **Per-niche identity.** An optional different display name or bio per niche, and a niche-specific profile grid. This keeps it personal.
- **Engineering fit.** `app_id` is already first-class on `reviews`, `places` and `app_memberships`, so the data model needs almost nothing. It becomes one mobile shell that reads the room's theme and copy from a config per niche; today these live in `apps/{brew,boba}/src/lib/{brew,boba}.ts` plus the globals.css tokens.
- **Store presence.** If needed later, the same codebase can also ship branded single-niche store listings through build variants for App Store discovery.
- **New niches** (the `AppId` type already reserves `slice`, `ramen` and `pizza`) become a config plus a doodle set, not a new app.

## Production engineering (runs alongside the phases)
- **Place data.** OpenStreetMap is fine for starting out. Move to Foursquare or Google Places for better coverage, photos and hours, keeping OSM as a fallback in `nearby.ts`.
- **Photos.** Serve through an image CDN with resizing and blur-up placeholders: Supabase image transforms (Pro plan) or Cloudflare Images.
- **Feed at scale.** Cursor pagination and infinite scroll now. Later, a ranked feed that blends recency, closeness to the friend and place relevance.
- **Moderation.** Automated photo checks, a report queue, rate limits on comments and logs.
- **Offline.** Queue logs on mobile and sync when back online.

## Recommended first slice (what I'd build first, if approved)
Phase 0, items 1–5, plus Phase 1 items 2 and 5:
- Analytics
- Sentry
- Playwright tests in CI
- Account deletion plus report and block
- A feed that is never empty
- Pairwise ranking

Together these make the web apps measurable, store-ready and noticeably stickier before the native build starts.

## Verification
- **Analytics:** events show up in PostHog from a local run; the activation funnel and D1/D7 cohort dashboards exist.
- **Tests:** Playwright end-to-end tests run and pass in the CI workflow (`.github/workflows/ci.yml`).
- **Account deletion:** removes every row for the user, checked with SQL against staging.
- **Report and block:** blocked users' cups disappear from the feed.
- **Never-empty feed:** a brand-new account sees a populated feed (the "near you" tier), checked in a Playwright test.
- **Pairwise ranking:** after 3 comparisons the user's ranked list order matches their choices.
- **Security:** Supabase advisors stay clean after each migration.

## Progress
- **Done: first slice** ([PR #12](https://github.com/jonathanchin22/Niche/pull/12))
  - Analytics and Sentry (off until keys are set).
  - End-to-end tests in CI.
  - Account deletion, block and report (migration 011).
  - Settings, privacy and terms.
  - A never-empty feed (the "around brew/boba" section).
  - Pairwise ranking and the ranked tab.
- **Done: "you're at <café>" on the web**, the Phase 2 item 4 preview.
- **Done: Explore that's never empty.**
  - Areas are seeded from OpenStreetMap on first visit.
  - Every café near you appears, reviewed or not, with "be the first" prompts.
  - Search falls back to the map.
  - Unreviewed cafés get their own pages, with a "first logged by" credit.
  - A map in each app's colours (MapLibre + OpenFreeMap, no API key).
  - A Claude classification job, switched on once its keys are added.
- **Waiting on the owner:**
  - PostHog, Sentry and support email keys in Vercel.
  - Leaked-password protection in the Supabase dashboard.
  - Sign in with Apple (Apple developer account).
  - A legal read of the privacy and terms drafts.
  - A Supabase staging branch (needs a paid plan).
- **Done: the map is home** (January 2027). Opening, search, filters, list and place cards for both apps; the feed moved to Friends; visitors can look around; brew keeps big chains out of sight.
- **Done: readable map and editing** (January 2027). Names from far out, round score pearls sized by score with rings on the best, a one-colour map (packages/ui/src/map/shades.ts: areas differ by shade only, never hue; each person picks the colour in settings, from packages/ui/src/map/palettes.ts) with highways, borders and bold place names; edit your own review (drink, score, note); search goes to cities, neighbourhoods and streets; boba is always from a shop ("made at home" is brew only).
- **Next:** the feature list at the top, then:
  - Phase 1 onboarding, invite links and camera-first logging.
  - Then Phase 2, the native app with push.
