-- ============================================================
-- NICHE — "Want to try" for places
-- Migration: 017_place_saves
-- ============================================================
-- Idempotent.
-- review_saves (migration 008) keeps someone's drink; this keeps a place, so
-- one nobody has reviewed yet can go on the list too. Only you see yours.
create table if not exists place_saves (
  user_id    uuid not null references profiles(id) on delete cascade,
  place_id   uuid not null references places(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, place_id)
);
create index if not exists place_saves_place_idx on place_saves(place_id);
alter table place_saves enable row level security;

drop policy if exists "People see their own saved places" on place_saves;
create policy "People see their own saved places" on place_saves for select using ((select auth.uid()) = user_id);
drop policy if exists "People save places" on place_saves;
create policy "People save places" on place_saves for insert with check ((select auth.uid()) = user_id);
drop policy if exists "People unsave places" on place_saves;
create policy "People unsave places" on place_saves for delete using ((select auth.uid()) = user_id);

notify pgrst, 'reload schema';
