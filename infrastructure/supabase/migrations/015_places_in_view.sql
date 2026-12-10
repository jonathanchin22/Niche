-- ============================================================
-- NICHE — Places in the map's view, and bulk-imported regions
-- Migration: 015_places_in_view
-- ============================================================
-- Idempotent.
-- The map loads whatever is on screen as you pan and zoom (no more "search
-- this area"): places_in_bbox() returns the relevant places inside a
-- longitude/latitude box. When a view holds more than fits, reviewed places
-- come first and the rest are a stable, evenly spread sample (ordered by a
-- hash of the id), so a zoomed-out map isn't crowded into one corner;
-- total_in_view says how many there are in all.
--
-- import_places() and mark_region_seeded() are for the bulk import
-- (scripts/places, run by the import-places GitHub Action with the service
-- role): once a region has been imported from Overture and OpenStreetMap,
-- every ~2.2 km cell inside it is marked seeded, so the app stops asking
-- Overpass about it on demand.

create or replace function places_in_bbox(
  p_app_id app_id,
  p_west   double precision,
  p_south  double precision,
  p_east   double precision,
  p_north  double precision,
  p_limit  int default 300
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
    and  p.relevant
    and  p_south < p_north and p_west < p_east
    and  p.location && st_makeenvelope(p_west, p_south, p_east, p_north, 4326)::geography
    and  p.lat between p_south and p_north
    and  p.lng between p_west and p_east
    and  not (p.lat = 0 and p.lng = 0)
  order  by (p.review_count > 0) desc, p.review_count desc, md5(p.id::text)
  limit  least(greatest(p_limit, 1), 500)
$$;

grant execute on function places_in_bbox(app_id, double precision, double precision, double precision, double precision, int) to anon, authenticated;

-- Cells use the app's own formula (packages/database/src/catalog.ts cellFor):
-- floor(lat / 0.02) ':' floor(lng / 0.02). Only cells wholly inside the box
-- are marked, so a cell on the region's edge is still seeded on demand.
create or replace function mark_region_seeded(
  p_app_id app_id,
  p_west   double precision,
  p_south  double precision,
  p_east   double precision,
  p_north  double precision
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  marked int;
begin
  if p_south >= p_north or p_west >= p_east or p_north - p_south > 5 or p_east - p_west > 5 then
    raise exception 'expected a box at most 5 degrees on a side' using errcode = '22023';
  end if;

  with counts as (
    select floor(p.lat / 0.02)::int as la, floor(p.lng / 0.02)::int as lo, count(*)::int as n
    from   places p
    where  p.app_id = p_app_id and p.relevant
      and  p.lat between p_south and p_north and p.lng between p_west and p_east
    group  by 1, 2
  )
  insert into seeded_areas (app_id, cell, place_count, seeded_at)
  select p_app_id, la || ':' || lo, coalesce(c.n, 0), now()
  from   generate_series(ceil(p_south / 0.02)::int, floor(p_north / 0.02)::int - 1) la
  cross  join generate_series(ceil(p_west / 0.02)::int, floor(p_east / 0.02)::int - 1) lo
  left   join counts c using (la, lo)
  on conflict (app_id, cell) do update
    set place_count = excluded.place_count, seeded_at = excluded.seeded_at;

  get diagnostics marked = row_count;
  return marked;
end;
$$;

revoke all on function mark_region_seeded(app_id, double precision, double precision, double precision, double precision) from public, anon, authenticated;

-- ─── Bulk import from Overture and OpenStreetMap ─────────────────────────────
-- import_places() is import_overture_places() (migration 014) for rows from
-- either source: ids "ovm_<uuid>" (Overture) or "osm_<type>_<id>"
-- (OpenStreetMap), with the same rules for what counts as the same café.
-- Rows: [id, name, address, city, state, lat, lng, kind, descriptors].
-- The bulk import sends OpenStreetMap first, then Overture, so a café both
-- list keeps its OpenStreetMap entry.

create or replace function import_places(p_app_id app_id, p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  r         jsonb;
  pid       text;
  pname     text;
  plat      double precision;
  plng      double precision;
  pkind     text;
  psource   text;
  pt        geography;
  existing  uuid;
  n_added   int := 0;
  n_known   int := 0;
  n_dupe    int := 0;
  n_adopt   int := 0;
  n_bad     int := 0;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'expected an array of at most 500 rows' using errcode = '22023';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    pid   := r->>0;
    pname := left(trim(r->>1), 120);
    plat  := (r->>5)::double precision;
    plng  := (r->>6)::double precision;
    pkind := r->>7;
    psource := case when pid ~ '^ovm_[0-9a-f-]{8,64}$' then 'overture'
                    when pid ~ '^osm_(node|way|relation)_[0-9]+$' then 'osm' end;
    if psource is null or coalesce(pname, '') = ''
       or plat not between -90 and 90 or plng not between -180 and 180 or (plat = 0 and plng = 0)
       or pkind not in ('specialty', 'chain', 'casual') then
      n_bad := n_bad + 1;
      continue;
    end if;
    pt := st_point(plng, plat)::geography;

    -- Imported before: nothing to do.
    if exists (select 1 from places where app_id = p_app_id and google_place_id = pid) then
      n_known := n_known + 1;
      continue;
    end if;

    -- Already on the map under another source.
    if exists (
      select 1 from places p
      where p.app_id = p_app_id and (p.lat <> 0 or p.lng <> 0)
        and st_dwithin(p.location, pt, 120)
        and (similarity(lower(p.name), lower(pname)) >= 0.45
             or lower(p.name) like lower(pname) || '%' or lower(pname) like lower(p.name) || '%'
             or (st_dwithin(p.location, pt, 40) and similarity(lower(p.name), lower(pname)) >= 0.3))
    ) then
      n_dupe := n_dupe + 1;
      continue;
    end if;

    -- A hand-typed café with no location and exactly this name (not a chain,
    -- and the only one of that name in this batch): give it this location.
    existing := null;
    if pkind <> 'chain'
       and (select count(*) from jsonb_array_elements(p_rows) e where lower(trim(e->>1)) = lower(pname)) = 1 then
      select p.id into existing from places p
      where p.app_id = p_app_id and p.lat = 0 and p.lng = 0 and p.google_place_id is null
        and lower(p.name) = lower(pname)
      order by p.created_at limit 1;
    end if;
    if existing is not null then
      update places set google_place_id = pid, lat = plat, lng = plng,
             address = coalesce(nullif(r->>2, ''), address), city = coalesce(nullif(r->>3, ''), city),
             state = coalesce(nullif(r->>4, ''), state), updated_at = now()
      where id = existing;
      n_adopt := n_adopt + 1;
      continue;
    end if;

    insert into places (app_id, name, address, city, state, country, lat, lng, google_place_id, source,
                        kind, relevant, descriptors, classified_by, classified_at)
    values (p_app_id, pname, coalesce(r->>2, ''), coalesce(r->>3, ''), coalesce(r->>4, ''), 'US', plat, plng, pid, psource,
            pkind, true,
            coalesce(array(select left(d, 32) from jsonb_array_elements_text(coalesce(r->8, '[]')) d limit 8), '{}'), 'rules', now());
    n_added := n_added + 1;
  end loop;

  return jsonb_build_object('added', n_added, 'already_imported', n_known, 'duplicates', n_dupe, 'adopted', n_adopt, 'invalid', n_bad);
end;
$$;

revoke all on function import_places(app_id, jsonb) from public, anon, authenticated;

create or replace function import_overture_places(p_app_id app_id, p_rows jsonb)
returns jsonb
language sql
security definer
set search_path = public
as $$ select import_places(p_app_id, p_rows) $$;

revoke all on function import_overture_places(app_id, jsonb) from public, anon, authenticated;
