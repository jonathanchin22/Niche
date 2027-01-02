-- What the bulk import's database functions do (migrations 019 and 020), run in CI
-- against the seeded test database. Changes nothing: it rolls back.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values ('99999999-0000-0000-0000-000000000001', 'import-test@example.com');
select set_config('request.jwt.claim.sub', '99999999-0000-0000-0000-000000000001', true);

do $$
declare
  me       uuid := '99999999-0000-0000-0000-000000000001';
  synonym  uuid;
  listing  uuid;
  r        jsonb;
  row_ca   jsonb := '["osm_node_880001", "Synonym", "328 James St N", "Hamilton", "ON", 43.2650, -79.8660, "casual", ["wifi"], "CA"]';
  p        places;
begin
  -- A typed-in place has no country and no location…
  synonym := find_or_create_place('brew', 'Synonym', '', '', '', '', 0, 0);
  select * into p from places where id = synonym;
  assert p.country = '', 'a typed place has no country';
  insert into reviews (user_id, app_id, place_id, score, item_name) values (me, 'brew', synonym, 7, 'iced americano');
  insert into place_saves (user_id, place_id) values (me, synonym);

  -- …and the import doesn't guess it's the listing of the same name.
  r := import_places('brew', jsonb_build_array(row_ca));
  assert r = '{"added": 1, "already_imported": 0, "duplicates": 0, "invalid": 0, "renamed": 0, "held": []}', r::text;
  select * into p from places where id = synonym;
  assert p.lat = 0 and p.google_place_id is null, 'the typed place is untouched';
  select * into p from places where google_place_id = 'osm_node_880001';
  listing := p.id;
  assert p.country = 'CA' and p.state = 'ON' and p.source = 'osm', 'an imported place has its country and province';

  -- Again: kept, and a wrong country is put right.
  update places set country = 'US', state = '' where id = listing;
  r := import_places('brew', jsonb_build_array(row_ca));
  assert r->>'already_imported' = '1', r::text;
  select * into p from places where id = listing;
  assert p.country = 'CA' and p.state = 'ON', 'importing again corrects the country';

  -- The same café from Overture is a duplicate; a row with no country is refused.
  r := import_places('brew', '[["ovm_0000000a-0000-0000-0000-000000000000", "Synonym Cafe", "", "", "ON", 43.2651, -79.8661, "casual", [], "CA"],
                               ["ovm_0000000b-0000-0000-0000-000000000000", "No Country Coffee", "", "", "", 50, -100, "casual", [], null]]');
  assert r = '{"added": 0, "already_imported": 0, "duplicates": 1, "invalid": 1, "renamed": 0, "held": []}', r::text;

  -- A person says the typed place is this listing: everything moves over.
  assert locate_typed_place(synonym, listing) = 1, 'one review moved';
  assert not exists (select 1 from places where id = synonym), 'the typed entry is gone';
  select * into p from places where id = listing;
  assert p.review_count = 1 and p.avg_score = 7, 'the listing has the review and score';
  assert exists (select 1 from place_saves where place_id = listing and user_id = me), 'the save moved';
  begin
    perform locate_typed_place(listing, listing);
    assert false, 'a located place can''t be merged away';
  exception when sqlstate '22023' then null;
  end;

  -- A new spelling is taken even with a review; a different name is held for a person…
  r := import_places('brew', jsonb_build_array(jsonb_set(row_ca, '{1}', '"SYNONYM Cafe"')));
  assert r->>'renamed' = '1' and r->'held' = '[]', r::text;
  r := import_places('brew', jsonb_build_array(jsonb_set(row_ca, '{1}', '"Blue Door Bagels"')));
  assert r->>'renamed' = '0' and r->'held' = jsonb_build_array(jsonb_build_object('id', listing, 'was', 'SYNONYM Cafe', 'now', 'Blue Door Bagels')), r::text;
  assert (select name from places where id = listing) = 'SYNONYM Cafe', 'a reviewed shop keeps its name';
  -- …and when nobody has reviewed or saved it, it's just renamed.
  perform import_places('brew', '[["osm_node_880009", "Sharetea", "", "", "ON", 43.5, -79.5, "chain", [], "CA"]]');
  r := import_places('brew', '[["osm_node_880009", "Auntea Jenny", "", "", "ON", 43.5, -79.5, "casual", [], "CA"]]');
  assert r->>'renamed' = '1', r::text;
  select * into p from places where google_place_id = 'osm_node_880009';
  assert p.name = 'Auntea Jenny' and p.kind = 'casual', 'renamed, and judged again';
  insert into place_saves (user_id, place_id) values (me, p.id);
  r := import_places('brew', '[["osm_node_880009", "Blue Door Bagels", "", "", "ON", 43.5, -79.5, "casual", [], "CA"]]');
  assert r->>'renamed' = '0' and jsonb_array_length(r->'held') = 1, 'a saved shop is held too';
  assert not has_function_privilege('authenticated', 'same_shop_name(text, text)', 'execute');

  -- Picking it again in the app, with blanks, loses nothing.
  perform find_or_create_place('brew', 'Synonym', '', '', '', '', 43.2650, -79.8660, 'osm_node_880001');
  select * into p from places where id = listing;
  assert p.country = 'CA' and p.state = 'ON' and p.city = 'Hamilton', 'blanks never replace what''s known';

  -- Pinning a typed place saves its country.
  synonym := find_or_create_place('brew', 'Pinned Test Cafe', '', '', '', '', 0, 0);
  perform find_or_create_place('brew', 'Pinned Test Cafe', '', 'Hamilton', 'Ontario', 'CA', 43.2, -79.9);
  select * into p from places where id = synonym;
  assert p.country = 'CA' and p.lat = 43.2, 'pinned in Canada';

  -- Seeding on demand takes the country it's told, or none.
  perform import_osm_places('brew', '2160:-3964', '[{"osm_id": "osm_node_880002", "name": "Seeded CA", "lat": 43.2, "lng": -79.27, "kind": "casual", "country": "CA"},
                                                    {"osm_id": "osm_node_880003", "name": "Seeded Unknown", "lat": 43.21, "lng": -79.27, "kind": "casual"}]');
  assert (select country from places where google_place_id = 'osm_node_880002') = 'CA';
  assert (select country from places where google_place_id = 'osm_node_880003') = '';

  assert mark_cells_seeded('brew', '{"2163:-3994": 4, "1:-2": 1}') = 2;
  assert (select place_count from seeded_areas where app_id = 'brew' and cell = '2163:-3994') = 4;

  assert not has_function_privilege('authenticated', 'import_places(app_id, jsonb)', 'execute');
  assert not has_function_privilege('anon', 'locate_typed_place(uuid, uuid)', 'execute');
  assert not has_function_privilege('authenticated', 'mark_cells_seeded(app_id, jsonb)', 'execute');
  assert has_function_privilege('service_role', 'import_places(app_id, jsonb)', 'execute');
end $$;
rollback;
\echo import functions ok
