-- ============================================================
-- NICHE — Places in more than one country
-- Migration: 019_places_by_country
-- ============================================================
-- Idempotent.
-- Every place used to be saved as 'US', wherever it was. Now a place's country
-- comes from whoever knows it (OpenStreetMap, Overture, the address lookup) as
-- an ISO 3166-1 code, and is '' when nobody does.
--
-- It also replaces the box-shaped bulk import (migration 015) with one that
-- takes whole states, provinces and countries.

alter table places alter column country set default '';

-- Typed in by name with no location: the country was never known.
update places set country = '' where lat = 0 and lng = 0 and country <> '';
-- Seeded around Waterloo, Toronto airport and Niagara Falls, Ontario. This box
-- stays west of the Niagara River; anywhere else is put right when it's next
-- seeded or imported.
update places set country = 'CA'
where  country = 'US' and lat between 42.9 and 43.7 and lng between -80.6 and -79.06;

-- ─── Saving a place from the app ─────────────────────────────────────────────
-- As in migration 007, but a blank address, city, state or country never
-- replaces a known one, and pinning a typed place saves its country.
create or replace function find_or_create_place(
  p_app_id app_id, p_name text, p_address text, p_city text, p_state text, p_country text,
  p_lat double precision, p_lng double precision,
  p_google_place_id text default null, p_foursquare_id text default null, p_cover_image_url text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id      uuid;
  v_country text := coalesce(p_country, '');
begin
  if auth.uid() is null then
    raise exception 'must be signed in to create places' using errcode = '42501';
  end if;
  if v_country !~ '^([A-Z]{2})?$' then
    raise exception 'expected a two-letter country code' using errcode = '22023';
  end if;

  if p_google_place_id is not null then
    select id into v_id from places where app_id = p_app_id and google_place_id = p_google_place_id limit 1;
    if v_id is not null then
      update places
      set    name            = p_name,
             address         = coalesce(nullif(p_address, ''), address),
             city            = coalesce(nullif(p_city, ''), city),
             state           = coalesce(nullif(p_state, ''), state),
             country         = coalesce(nullif(v_country, ''), country),
             lat             = p_lat,
             lng             = p_lng,
             foursquare_id   = coalesce(p_foursquare_id, foursquare_id),
             cover_image_url = coalesce(p_cover_image_url, cover_image_url),
             updated_at      = now()
      where  id = v_id;
      return v_id;
    end if;

    insert into places (app_id, name, address, city, state, country, lat, lng, google_place_id, foursquare_id, cover_image_url)
    values (p_app_id, p_name, p_address, p_city, p_state, v_country, p_lat, p_lng, p_google_place_id, p_foursquare_id, p_cover_image_url)
    on conflict (app_id, google_place_id) do update set updated_at = now()
    returning id into v_id;
    return v_id;
  end if;

  insert into places (app_id, name, address, city, state, country, lat, lng, google_place_id, foursquare_id, cover_image_url)
  values (p_app_id, p_name, p_address, p_city, p_state, v_country, p_lat, p_lng, null, p_foursquare_id, p_cover_image_url)
  on conflict (app_id, lower(name)) where google_place_id is null
  do update set
    address    = coalesce(nullif(excluded.address, ''), places.address),
    city       = coalesce(nullif(excluded.city, ''), places.city),
    state      = coalesce(nullif(excluded.state, ''), places.state),
    country    = coalesce(nullif(excluded.country, ''), places.country),
    lat        = case when excluded.lat <> 0 then excluded.lat else places.lat end,
    lng        = case when excluded.lng <> 0 then excluded.lng else places.lng end,
    updated_at = now()
  returning id into v_id;
  return v_id;
end;
$$;

-- ─── Seeding on demand ───────────────────────────────────────────────────────
-- As in migration 012, with each place's country (also filled in on places
-- seeded before).
create or replace function import_osm_places(p_app_id app_id, p_cell text, p_places jsonb)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  item      jsonb;
  osm_id    text;
  pname     text;
  plat      double precision;
  plng      double precision;
  pkind     text;
  existing  uuid;
  typed     uuid;
  pcountry  text;
  imported  int := 0;
begin
  if auth.uid() is null then
    raise exception 'must be signed in' using errcode = '42501';
  end if;
  if jsonb_typeof(p_places) <> 'array' or jsonb_array_length(p_places) > 150 then
    raise exception 'expected an array of at most 150 places' using errcode = '22023';
  end if;
  -- p_cell is null for a one-off import (a search result), which mustn't mark
  -- the whole area as seeded.
  if p_cell is not null and p_cell !~ '^-?[0-9]+:-?[0-9]+$' then
    raise exception 'bad cell' using errcode = '22023';
  end if;

  for item in select * from jsonb_array_elements(p_places) loop
    typed := null;
    osm_id := item->>'osm_id';
    pname  := left(trim(item->>'name'), 120);
    plat   := (item->>'lat')::double precision;
    plng   := (item->>'lng')::double precision;
    pkind  := item->>'kind';
    pcountry := coalesce(item->>'country', '');

    if osm_id !~ '^osm_(node|way|relation)_[0-9]+$' or pname is null or pname = ''
       or plat not between -90 and 90 or plng not between -180 and 180
       or (plat = 0 and plng = 0)
       or (pkind is not null and pkind not in ('specialty', 'chain', 'casual', 'other'))
       or pcountry !~ '^([A-Z]{2})?$' then
      continue;
    end if;

    select id into existing from places where app_id = p_app_id and google_place_id = osm_id;

    if existing is null and coalesce(pkind, '') <> 'chain' then
      -- A hand-typed place with this exact name and no coordinates: adopt it,
      -- so its cups gain a real address rather than splitting into two places.
      -- Only when the name is unambiguous in this import, and the person whose
      -- area is being seeded has logged there (so it's very likely the same
      -- café, not a namesake in another city).
      if (select count(*) from jsonb_array_elements(p_places) e where lower(trim(e->>'name')) = lower(pname)) = 1 then
        select p.id into typed from places p
        where p.app_id = p_app_id and p.google_place_id is null and p.lat = 0 and p.lng = 0
          and lower(p.name) = lower(pname)
          and exists (select 1 from reviews r where r.place_id = p.id and r.user_id = auth.uid())
        order by p.created_at limit 1;
        if typed is not null then
          update places set google_place_id = osm_id, lat = plat, lng = plng,
                 address = coalesce(nullif(item->>'address', ''), address),
                 city = coalesce(nullif(item->>'city', ''), city),
                 state = coalesce(nullif(item->>'state', ''), state),
                 updated_at = now()
          where id = typed;
          existing := typed;
        end if;
      end if;
    end if;

    if existing is null then
      insert into places (app_id, name, address, city, state, country, lat, lng, google_place_id, source)
      values (p_app_id, pname, coalesce(item->>'address', ''), coalesce(item->>'city', ''), coalesce(item->>'state', ''), pcountry, plat, plng, osm_id, 'osm')
      returning id into existing;
    end if;

    -- Map facts and rule-based classification; never overwrite a model's.
    update places set
      osm_tags     = case when jsonb_typeof(item->'tags') = 'object' then item->'tags' else osm_tags end,
      address      = case when coalesce(address, '') = '' then coalesce(item->>'address', '') else address end,
      city         = case when coalesce(city, '') = '' then coalesce(item->>'city', '') else city end,
      state        = coalesce(nullif(state, ''), item->>'state', ''),
      country      = coalesce(nullif(pcountry, ''), country),
      kind         = case when classified_by = 'model' then kind else pkind end,
      relevant     = case when classified_by = 'model' then relevant else coalesce((item->>'relevant')::boolean, true) end,
      descriptors  = case when classified_by = 'model' then descriptors
                          else coalesce(array(select left(d, 32) from jsonb_array_elements_text(coalesce(item->'descriptors', '[]')) d limit 8), '{}') end,
      classified_by = case when classified_by = 'model' then classified_by else 'rules' end,
      classified_at = case when classified_by = 'model' then classified_at else now() end
    where id = existing;

    imported := imported + 1;
  end loop;

  if p_cell is not null then
    insert into seeded_areas (app_id, cell, place_count, seeded_at)
    values (p_app_id, p_cell, imported, now())
    on conflict (app_id, cell) do update set place_count = excluded.place_count, seeded_at = excluded.seeded_at;
  end if;

  return imported;
end;
$$;

revoke all on function import_osm_places(app_id, text, jsonb) from public, anon;
grant execute on function import_osm_places(app_id, text, jsonb) to authenticated;

-- ─── Bulk import ─────────────────────────────────────────────────────────────
-- Rows: [id, name, address, city, state, lat, lng, kind, descriptors, country].
-- Unlike migration 015, it never gives a typed-in place the location of a
-- listing with the same name: across two countries that's often a namesake in
-- another city. A person says which it is (locate_typed_place below, or the
-- place's own page).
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
  pcountry  text;
  pstate    text;
  pt        geography;
  n_added   int := 0;
  n_known   int := 0;
  n_dupe    int := 0;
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
    pstate := coalesce(r->>4, '');
    pcountry := r->>9;
    psource := case when pid ~ '^ovm_[0-9a-f-]{8,64}$' then 'overture'
                    when pid ~ '^osm_(node|way|relation)_[0-9]+$' then 'osm' end;
    if psource is null or coalesce(pcountry, '') !~ '^[A-Z]{2}$' or coalesce(pname, '') = ''
       or plat not between -90 and 90 or plng not between -180 and 180 or (plat = 0 and plng = 0)
       or pkind not in ('specialty', 'chain', 'casual') then
      n_bad := n_bad + 1;
      continue;
    end if;
    pt := st_point(plng, plat)::geography;

    -- Imported before: only its country and state can need putting right.
    if exists (select 1 from places where app_id = p_app_id and google_place_id = pid) then
      update places set country = pcountry, state = coalesce(nullif(pstate, ''), state)
      where  app_id = p_app_id and google_place_id = pid
        and  (country <> pcountry or (pstate <> '' and state is distinct from pstate));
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

    insert into places (app_id, name, address, city, state, country, lat, lng, google_place_id, source,
                        kind, relevant, descriptors, classified_by, classified_at)
    values (p_app_id, pname, coalesce(r->>2, ''), coalesce(r->>3, ''), pstate, pcountry, plat, plng, pid, psource,
            pkind, true,
            coalesce(array(select left(d, 32) from jsonb_array_elements_text(coalesce(r->8, '[]')) d limit 8), '{}'), 'rules', now());
    n_added := n_added + 1;
  end loop;

  return jsonb_build_object('added', n_added, 'already_imported', n_known, 'duplicates', n_dupe, 'invalid', n_bad);
end;
$$;

revoke all on function import_places(app_id, jsonb) from public, anon, authenticated;
grant execute on function import_places(app_id, jsonb) to service_role;

drop function if exists import_overture_places(app_id, jsonb);

-- After a complete import, the cells (cellFor in packages/database/src/catalog.ts)
-- that hold an imported place stop being seeded on demand. Cells with none still
-- are, the first time someone looks there.
drop function if exists mark_region_seeded(app_id, double precision, double precision, double precision, double precision);
create or replace function mark_cells_seeded(p_app_id app_id, p_cells jsonb)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  marked int;
begin
  if jsonb_typeof(p_cells) <> 'object' then
    raise exception 'expected an object of cell → place count' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_object_keys(p_cells) cell where cell !~ '^-?[0-9]+:-?[0-9]+$') then
    raise exception 'bad cell' using errcode = '22023';
  end if;
  insert into seeded_areas (app_id, cell, place_count, seeded_at)
  select p_app_id, key, value::int, now() from jsonb_each_text(p_cells)
  on conflict (app_id, cell) do update set place_count = excluded.place_count, seeded_at = excluded.seeded_at;
  get diagnostics marked = row_count;
  return marked;
end;
$$;
revoke all on function mark_cells_seeded(app_id, jsonb) from public, anon, authenticated;
grant execute on function mark_cells_seeded(app_id, jsonb) to service_role;

-- ─── A typed-in place turns out to be this listing ───────────────────────────
-- Operators only, once a person has said so: its reviews, saves and reports
-- move to the listing, and the typed-in entry goes.
create or replace function locate_typed_place(p_typed uuid, p_listing uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  moved int;
begin
  if not exists (
    select 1 from places t join places l on l.app_id = t.app_id
    where  t.id = p_typed and l.id = p_listing and t.id <> l.id
      and  t.google_place_id is null and t.lat = 0 and t.lng = 0
      and  not (l.lat = 0 and l.lng = 0)
  ) then
    raise exception 'expected a typed-in place with no location, and a located place in the same app' using errcode = '22023';
  end if;
  update reviews set place_id = p_listing where place_id = p_typed;
  get diagnostics moved = row_count;
  insert into place_saves (user_id, place_id, created_at)
  select user_id, p_listing, created_at from place_saves where place_id = p_typed on conflict do nothing;
  insert into place_status_votes (place_id, user_id, closed, created_at)
  select p_listing, user_id, closed, created_at from place_status_votes where place_id = p_typed on conflict do nothing;
  delete from places where id = p_typed;
  perform settle_place_closed(p_listing);
  return moved;
end;
$$;
revoke all on function locate_typed_place(uuid, uuid) from public, anon, authenticated;
grant execute on function locate_typed_place(uuid, uuid) to service_role;

notify pgrst, 'reload schema';
