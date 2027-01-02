-- ============================================================
-- NICHE — Shops that have closed for good
-- Migration: 016_closed_places
-- ============================================================
-- Idempotent.
-- Two signals say a place has closed, and either is enough:
--   * the open map data it came from lists it as permanently closed
--     (listed_closed, kept up to date by scripts/places/import.mjs);
--   * people say so: two people, or one of place_checkers.
-- People can also say it's open, which outvotes the map data the same way.
-- places.closed is the answer; closed places leave the map, lists and search
-- but keep their page and reviews. Nothing is deleted.

alter table places add column if not exists listed_closed boolean not null default false;
alter table places add column if not exists closed boolean not null default false;

create table if not exists place_status_votes (
  place_id   uuid not null references places(id) on delete cascade,
  user_id    uuid not null references profiles(id) on delete cascade,
  closed     boolean not null,
  created_at timestamptz not null default now(),
  primary key (place_id, user_id)
);
create index if not exists place_status_votes_user_idx on place_status_votes(user_id);
alter table place_status_votes enable row level security;
drop policy if exists "People see their own place reports" on place_status_votes;
create policy "People see their own place reports" on place_status_votes for select using ((select auth.uid()) = user_id);
-- Written only through say_place_closed().

-- People whose word is enough on its own. Managed by an operator; no API access.
create table if not exists place_checkers (user_id uuid primary key references profiles(id) on delete cascade);
alter table place_checkers enable row level security;

create or replace function settle_place_closed(p_place_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  update places p
  set    closed = (case when p.listed_closed then 2 else 0 end) + coalesce((
           select sum((case when v.closed then 1 else -1 end) * (case when c.user_id is null then 1 else 2 end))
           from   place_status_votes v left join place_checkers c using (user_id)
           where  v.place_id = p.id), 0) >= 2
  where  p.id = p_place_id
  returning p.closed;
$$;
revoke all on function settle_place_closed(uuid) from public, anon, authenticated;

-- Say a place is closed (true) or open (false), or take back what you said
-- (null). Returns whether it now counts as closed.
create or replace function say_place_closed(p_place_id uuid, p_closed boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  -- One at a time per place, so two people at once are both counted.
  perform 1 from places where id = p_place_id for update;
  if not found then raise exception 'no such place' using errcode = 'P0002'; end if;
  if p_closed is null then
    delete from place_status_votes where place_id = p_place_id and user_id = me;
  else
    insert into place_status_votes (place_id, user_id, closed) values (p_place_id, me, p_closed)
    on conflict (place_id, user_id) do update set closed = excluded.closed, created_at = now();
  end if;
  return settle_place_closed(p_place_id);
end;
$$;
revoke all on function say_place_closed(uuid, boolean) from public, anon;
grant execute on function say_place_closed(uuid, boolean) to authenticated;

-- Operators only: what the newest map data says about places imported from it.
create or replace function sync_listed_closed(p_closed text[], p_open text[])
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  changed uuid[];
begin
  with u as (
    update places set listed_closed = (google_place_id = any (p_closed))
    where  google_place_id = any (p_closed || p_open)
      and  listed_closed is distinct from (google_place_id = any (p_closed))
    returning id
  ) select coalesce(array_agg(id), '{}') into changed from u;
  perform settle_place_closed(id) from unnest(changed) id;
  return cardinality(changed);
end;
$$;
revoke all on function sync_listed_closed(text[], text[]) from public, anon, authenticated;
grant execute on function sync_listed_closed(text[], text[]) to service_role;

-- ─── Closed places leave the map and lists ───────────────────────────────────
create or replace function places_near(
  p_app_id app_id, p_lat double precision, p_lng double precision, p_radius_m int default 2000, p_limit int default 40
)
returns table (
  id uuid, name text, address text, city text, state text, lat double precision, lng double precision,
  google_place_id text, cover_image_url text, avg_score numeric, review_count int,
  kind text, descriptors text[], distance_m double precision
)
language sql
stable
set search_path = public
as $$
  select p.id, p.name, p.address, p.city, p.state, p.lat, p.lng,
         p.google_place_id, p.cover_image_url, p.avg_score, p.review_count,
         p.kind, p.descriptors,
         st_distance(p.location, st_point(p_lng, p_lat)::geography) as distance_m
  from   places p
  where  p.app_id = p_app_id
    and  p.relevant and not p.closed
    and  not (p.lat = 0 and p.lng = 0)
    and  st_dwithin(p.location, st_point(p_lng, p_lat)::geography, least(greatest(p_radius_m, 100), 20000))
  order  by distance_m
  limit  least(greatest(p_limit, 1), 100)
$$;

create or replace function places_in_bbox(
  p_app_id app_id, p_west double precision, p_south double precision, p_east double precision, p_north double precision, p_limit int default 300
)
returns table (
  id uuid, name text, address text, city text, state text, lat double precision, lng double precision,
  google_place_id text, cover_image_url text, avg_score numeric, review_count int,
  kind text, descriptors text[], total_in_view bigint
)
language sql
stable
set search_path = public, extensions
as $$
  select p.id, p.name, p.address, p.city, p.state, p.lat, p.lng,
         p.google_place_id, p.cover_image_url, p.avg_score, p.review_count,
         p.kind, p.descriptors,
         count(*) over () as total_in_view
  from   places p
  where  p.app_id = p_app_id
    and  p.relevant and not p.closed
    and  p_south < p_north and p_west < p_east
    and  p.location && st_makeenvelope(p_west, p_south, p_east, p_north, 4326)::geography
    and  p.lat between p_south and p_north
    and  p.lng between p_west and p_east
    and  not (p.lat = 0 and p.lng = 0)
  order  by (p.review_count > 0) desc, p.review_count desc, md5(p.id::text)
  limit  least(greatest(p_limit, 1), 500)
$$;
