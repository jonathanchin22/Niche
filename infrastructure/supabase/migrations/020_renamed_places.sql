-- ============================================================
-- NICHE — Shops that change their name
-- Migration: 020_renamed_places
-- ============================================================
-- Idempotent.
-- The import used to skip a place it already had, so a shop that changed its
-- name kept the old one. Now it takes the map's new name, unless people have
-- reviewed or saved the place and the name is a different one altogether: that
-- may be a new shop at the old address, and their words were about the old one.
-- Those come back in `held`, for a person to settle.

-- Close enough to be one shop: a spelling, a suffix, a branch name.
create or replace function same_shop_name(a text, b text)
returns boolean
language sql
immutable
set search_path = public, extensions
as $$
  select similarity(lower(a), lower(b)) >= 0.45 or starts_with(lower(a), lower(b)) or starts_with(lower(b), lower(a))
$$;
revoke all on function same_shop_name(text, text) from public, anon, authenticated;

-- As in migration 019, with the renames.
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
  known     places;
  held      jsonb := '[]';
  n_renamed int := 0;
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

    -- Imported before: put its country, state and name right.
    select * into known from places where app_id = p_app_id and google_place_id = pid;
    if found then
      n_known := n_known + 1;
      if known.country <> pcountry or (pstate <> '' and known.state is distinct from pstate) then
        update places set country = pcountry, state = coalesce(nullif(pstate, ''), state) where id = known.id;
      end if;
      if known.name <> pname then
        if same_shop_name(known.name, pname)
           or not (exists (select 1 from reviews where place_id = known.id) or exists (select 1 from place_saves where place_id = known.id)) then
          update places set
            name          = pname,
            kind          = pkind,
            descriptors   = coalesce(array(select left(d, 32) from jsonb_array_elements_text(coalesce(r->8, '[]')) d limit 8), '{}'),
            classified_by = 'rules',
            classified_at = now()
          where id = known.id;
          n_renamed := n_renamed + 1;
        else
          held := held || jsonb_build_object('id', known.id, 'was', known.name, 'now', pname);
        end if;
      end if;
      continue;
    end if;

    -- Already on the map under another source.
    if exists (
      select 1 from places p
      where p.app_id = p_app_id and (p.lat <> 0 or p.lng <> 0)
        and st_dwithin(p.location, pt, 120)
        and (same_shop_name(p.name, pname)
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

  return jsonb_build_object('added', n_added, 'already_imported', n_known, 'duplicates', n_dupe, 'invalid', n_bad,
                            'renamed', n_renamed, 'held', held);
end;
$$;

revoke all on function import_places(app_id, jsonb) from public, anon, authenticated;
grant execute on function import_places(app_id, jsonb) to service_role;

notify pgrst, 'reload schema';
