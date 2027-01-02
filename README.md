# niche

> A suite of niche social review apps — each its own world, one shared account.

**Apps:**
| App | Description | URL |
|-----|-------------|-----|
| `brew.` | Coffee & café reviews | `brew.niche.app` |
| `boba!` | Bubble tea reviews | `boba.niche.app` |
| `slice.` | Pizza reviews | `slice.niche.app` |

**The key idea:** Each app is a fully distinct brand and experience. But users sign up once — joining a second app is a single tap ("Continue as Maya →"), and your social graph carries over.

---

## Architecture

```
niche/
├── apps/
│   ├── brew/          # Next.js 14 app (App Router)
│   ├── boba/          # Next.js 14 app (App Router)
│   └── slice/         # Next.js 14 app (App Router)
├── packages/
│   ├── shared-types/  # TypeScript types shared across all apps
│   ├── auth/          # Shared Supabase auth helpers
│   ├── database/      # Shared query functions
│   ├── ui/            # Shared React component primitives
│   └── config/        # Shared ESLint, TS, Tailwind configs
└── infrastructure/
    └── supabase/
        ├── migrations/ # All DB migrations (run in order)
        └── seed/       # Dev seed data
```

### Tech stack

| Layer | Choice | Why |
|-------|--------|-----|
| Framework | Next.js 14 (App Router) | Server components = fast initial loads; file-based routing |
| Monorepo | Turborepo + pnpm workspaces | Shared packages with zero duplication |
| Database | Supabase (Postgres) | Auth + DB + realtime + storage in one; row-level security |
| Auth | Supabase Auth | OAuth (Google/Apple), magic link, shared across all apps |
| State | React Query v5 | Server state, caching, optimistic updates |
| Maps | MapLibre GL (free) + Google Places API (autocomplete only) | No per-tile cost |
| Styling | Tailwind CSS (per-app tokens) | Each app has its own color/font tokens |
| Deployment | Vercel (one project per app) | Preview URLs on every PR |

### Database key design decisions

- **One `profiles` table** — shared user identity, no duplication
- **`app_memberships` table** — tracks which apps a user has joined + per-app XP/badges
- **`follows` are global** — follow once, friend appears across all apps
- **`places` are per-app** — a Gong Cha in the boba database is a separate row from (hypothetically) the same location in another app
- **Row Level Security on every table** — enforced at the DB level, not just the API

---

## Getting started

### Prerequisites
- Node.js 20+
- pnpm 9+ (`npm install -g pnpm`)
- Supabase CLI (`brew install supabase/tap/supabase`)

### 1. Clone and install

```bash
git clone https://github.com/YOUR_USERNAME/niche.git
cd niche
pnpm install
```

### 2. Set up Supabase locally

```bash
# Start local Supabase (Docker required)
supabase start

# Run migrations
supabase db push

# Seed with sample data
supabase db reset --db-url postgresql://postgres:postgres@localhost:54322/postgres
```

### Applying migrations to an existing (production) project

Production has drifted from the migration history at times (see `current_schema_supabase.sql`).
If you don't use `supabase db push`, paste each file into the Supabase SQL editor **in order**.
All of them are safe to re-run.

Production is up to date through `013` (applied September 2026). Recent ones:

- `006_place_normalization.sql`: merges duplicate cafés/shops (same name, no map id) into the
  oldest row, moving their reviews, then adds a unique index so it can't happen again.
- `007_reconcile_schema_and_connection_fixes.sql`: reconciles schema drift and fixes OAuth signup.
- `008_want_to_try_and_social.sql`: "want to try" saves, save notifications and public app
  memberships for friend suggestions (needed by the brew and boba redesigns).
- `009_merge_manual_places.sql`: merges shops the first boba app saved with fake `manual_…` ids.
- `010_security_and_performance.sql`: drops the publicly readable `profiles.email`, limits photo
  uploads to your own folder, locks down trigger functions, and speeds up RLS and indexes.
- `011_safety_accounts_and_ranking.sql`: block and report, in-app account deletion, and personal
  rankings (`reviews.personal_rank`, from the old "which was better?" step; rankings are by score
  now and the column is no longer written).
- `012_place_catalog.sql`: a catalog of real places: area seeding from OpenStreetMap
  (`import_osm_places`, `seeded_areas`), `places_near()`, and place kind/descriptors/relevance.
- `013_first_reviews.sql`: `first_review_count()`, how many places someone was the
  first to review (for the "be the first" tab and its badges).
- `014_overture_places.sql`: `import_overture_places()` for bulk-importing a region from
  Overture Maps (operators only), skipping places already in the catalog.
- `015_places_in_view.sql`: `places_in_bbox()`, the places on the map's screen;
  `import_places()` (OpenStreetMap or Overture rows) and `mark_region_seeded()` for the
  regional import (operators only).
- `016_closed_places.sql`: shops that have closed for good leave the map, lists and search but
  keep their page and reviews. Either the map data says so (`sync_listed_closed()`, run by the
  monthly import) or people do (`say_place_closed()`: two people, or one in `place_checkers`).
- `017_place_saves.sql`: "want to try" for places, private to you.
- `019_places_by_country.sql`: every place's real country (they were all saved as `US`), and the
  import by state, province and country (replaces `mark_region_seeded()` and
  `import_overture_places()`).
- `020_renamed_places.sql`: the import takes a shop's new name from the map. If people reviewed or saved
  the place and the name is entirely different, it's listed in the run's summary instead.
- `021_review_changes_shop.sql`: when a review moves to another shop, the one it left recounts its score too.

### Place catalog and classification

Explore lists every café (or boba shop) near you, reviewed or not. The first visit to an area
calls `/api/places/near`, which imports that ~2 km cell from OpenStreetMap (Overpass) with
rule-based classification (`packages/database/src/catalog.ts`); after that it's served from the
database. `OVERPASS_URL` overrides the Overpass endpoint.

The map (`packages/ui/src/map`, shared by both apps) draws its own base map from
OpenFreeMap's vector tiles in each app's colours, loads the places on screen as you pan and zoom
(`/api/places/bbox` → `places_in_bbox()`), and folds unreviewed places that would overlap into
numbered groups; every pin and group is a button.

The US and Canada can be imported whole, or a state or province at a time, from OpenStreetMap and [Overture Maps](https://overturemaps.org) (open data from Meta,
Microsoft, Foursquare and others), by `.github/workflows/import-places.yml`: monthly, or by hand
with a region (`US`, `CA`, `CA-ON`…) and "dry run". `scripts/overture/export.py` pulls Overture's coffee and bubble tea
places (bubble tea by name too, whatever the category), `scripts/places/import.mjs` fetches
OpenStreetMap one state or province at a time, classifies both with the app's own rules, sends them to
`import_places()` (OpenStreetMap first; a café both list is kept once) and marks the cells with cafés in them
seeded, so the apps stop asking Overpass there. A place typed in by name is never matched to a
listing by name alone; once a person says which it is, `locate_typed_place()` moves its reviews over. It needs the repo secrets `SUPABASE_URL`
and `SUPABASE_SERVICE_ROLE_KEY` and skips without them.

`scripts/classify-places.mjs` refines those rules with Claude: relevance, kind, descriptors. It
runs daily from `.github/workflows/classify-places.yml` once these repo secrets exist:
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY` (it skips otherwise). Trigger it
by hand with "dry run" to preview the classifications before any are written.


### 3. Configure environment variables

```bash
# Copy the example env for the app you're working on
cp apps/boba/.env.example apps/boba/.env.local
# Fill in your Supabase URL and keys (shown after `supabase start`)
```

### 4. Run dev server

```bash
# Run all apps at once
pnpm dev

# Or run just boba
pnpm dev --filter=@niche/boba
```

Apps run at:
- `brew` → http://localhost:3000
- `boba` → http://localhost:3001
- `slice` → http://localhost:3002

---

### 5. End-to-end tests

`e2e/` drives the real brew app in Chromium against a local stand-in for Supabase:
Postgres (with PostGIS) with every migration applied, PostgREST, and a small fake
auth server. CI runs it on every PR (the `e2e` job in `.github/workflows/ci.yml`).
To run it locally:

```bash
PGHOST=localhost PGUSER=postgres PGPASSWORD=postgres e2e/scripts/setup-db.sh   # fresh seeded DB
PGRST_DB_URI=postgres://authenticator:authenticator@localhost:5432/niche_e2e PGRST_DB_ANON_ROLE=anon \
  PGRST_JWT_SECRET=test-secret-test-secret-test-secret-123 PGRST_SERVER_PORT=3999 postgrest &
node e2e/scripts/fake-supabase.mjs &
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54399 NEXT_PUBLIC_SUPABASE_ANON_KEY=e2e pnpm turbo build --filter=@niche/brew
pnpm --filter @niche/e2e test:e2e
```

Re-run `setup-db.sh` before each run: the tests change the data.

## Deployment

Each app deploys independently to Vercel. Deployments are triggered automatically on push to `main`.

### First-time setup (do once per app)

```bash
# Install Vercel CLI
npm i -g vercel

# Link boba to Vercel
cd apps/boba
vercel link

# Add environment variables
vercel env add NEXT_PUBLIC_SUPABASE_URL
vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY
vercel env add SUPABASE_SERVICE_ROLE_KEY
vercel env add NEXT_PUBLIC_GOOGLE_PLACES_API_KEY
```

### Deploy

```bash
# Deploy boba to production
cd apps/boba
vercel --prod
```

### Adding a new app (e.g. `ramen`)

1. Add `"ramen"` to the `app_id` enum in `001_initial_schema.sql` and create a new migration
2. `cp -r apps/boba apps/ramen`
3. Update `apps/ramen/next.config.js` — set `NEXT_PUBLIC_APP_ID: "ramen"`
4. Update colors/fonts in `tailwind.config.js`
5. Add `ramen` to the `APPS` list in `packages/shared-types/src/index.ts`
6. Create a new Vercel project pointing to `apps/ramen`

---

## Project conventions

- **Server components by default** — only add `"use client"` when you need interactivity
- **Optimistic updates everywhere** — likes, follows, etc. should feel instant
- **Types first** — all data shapes live in `@niche/shared-types`
- **No secrets in code** — all API keys go in `.env.local` (gitignored)
- **Migrations are append-only** — never edit a migration that's been run in production; always add a new one

---

## Contributing

1. Create a branch: `git checkout -b feat/your-feature`
2. Make changes, ensure `pnpm typecheck` and `pnpm lint` pass
3. Open a PR — Vercel will auto-deploy a preview URL
