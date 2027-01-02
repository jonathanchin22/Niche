-- Deterministic people and cups for the end-to-end tests. Dates are relative
-- to now() so "this week" / "before that" sections always have content.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', 'maya@example.com',   '{"username":"maya","display_name":"Maya","source_app_id":"brew"}'),
  ('00000000-0000-0000-0000-000000000002', 'priya@example.com',  '{"username":"priya","display_name":"Priya","source_app_id":"brew"}'),
  ('00000000-0000-0000-0000-000000000003', 'sam@example.com',    '{"username":"sam","display_name":"Sam","source_app_id":"brew"}'),
  ('00000000-0000-0000-0000-000000000004', 'jonah@example.com',  '{"username":"jonah","display_name":"Jonah","source_app_id":"brew"}'),
  ('00000000-0000-0000-0000-000000000008', 'leaving@example.com','{"username":"leaving","display_name":"Leaving Soon","source_app_id":"brew"}'),
  -- Only for the pick of the day: no other test logs as her, so her taste stays put.
  ('00000000-0000-0000-0000-000000000007', 'ines@example.com',   '{"username":"ines","display_name":"Ines","source_app_id":"brew"}'),
  ('00000000-0000-0000-0000-000000000009', 'newbie@example.com', '{"username":"newbie","display_name":"New Person","source_app_id":"brew"}')
on conflict (id) do nothing;

insert into places (id, app_id, name, address, city, state, country, lat, lng, google_place_id) values
  ('10000000-0000-0000-0000-000000000001', 'brew', 'Sightglass', '270 7th St', 'San Francisco', 'CA', 'US', 37.7766, -122.4086, 'osm_node_1'),
  ('10000000-0000-0000-0000-000000000002', 'brew', 'Ritual', '1026 Valencia St', 'San Francisco', 'CA', 'US', 37.7564, -122.4213, 'osm_node_2'),
  ('10000000-0000-0000-0000-000000000003', 'brew', 'Blue Bottle', '66 Mint St', 'San Francisco', 'CA', 'US', 37.7823, -122.4073, 'osm_node_3'),
  -- A few kilometres out, with the hojicha ines loves: her pick of the day.
  ('10000000-0000-0000-0000-000000000004', 'brew', 'Fog Lane Coffee', '12 Fog Ln', 'San Francisco', 'CA', 'US', 37.7300, -122.4600, 'osm_node_4'),
  ('10000000-0000-0000-0000-000000000031', 'brew', 'Far Away Tea and Coffee', '1 Far Rd', '', 'CA', 'US', 41.6000, -119.0000, 'osm_node_9031'),
  -- A city with a café named after it, far from everything else.
  ('10000000-0000-0000-0000-000000000011', 'brew', 'Testville', '1 Main St', 'Testville', 'CA', 'US', 40.1000, -121.0000, 'osm_node_9011'),
  ('10000000-0000-0000-0000-000000000012', 'brew', 'Corner Cup', '2 Main St', 'Testville', 'CA', 'US', 40.1010, -121.0010, 'osm_node_9012'),
  ('10000000-0000-0000-0000-000000000013', 'brew', 'Mill Coffee', '3 Main St', 'Testville', 'California', 'US', 40.1020, -121.0020, 'osm_node_9013'),
  -- Two that people say have closed.
  ('10000000-0000-0000-0000-000000000021', 'brew', 'Last Call Coffee', '9 End Rd', '', 'CA', 'US', 41.1000, -120.0000, 'osm_node_9021'),
  ('10000000-0000-0000-0000-000000000022', 'brew', 'Shut Door Espresso', '10 End Rd', '', 'CA', 'US', 41.1010, -120.0010, 'osm_node_9022')
on conflict (id) do nothing;

insert into follows (follower_id, following_id) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003')
on conflict do nothing;

insert into reviews (id, app_id, user_id, place_id, score, item_name, category, note, tags, created_at) values
  -- maya's own cups (her ranking ladder)
  ('20000000-0000-0000-0000-000000000001', 'brew', '00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 9.2, 'Ethiopia pour over', 'pour over', 'floral, like tea', '{}', now() - interval '3 days'),
  ('20000000-0000-0000-0000-000000000002', 'brew', '00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 8.5, 'Cortado', 'cortado', null, '{}', now() - interval '12 days'),
  ('20000000-0000-0000-0000-000000000003', 'brew', '00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 7.8, 'Latte', 'latte', null, '{}', now() - interval '40 days'),
  -- friends
  ('20000000-0000-0000-0000-000000000011', 'brew', '00000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 8.9, 'Flat white', 'flat white', 'sat by the window', '{}', now() - interval '1 day'),
  ('20000000-0000-0000-0000-000000000012', 'brew', '00000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 8.1, 'Espresso', 'espresso', null, '{}', now() - interval '20 days'),
  ('20000000-0000-0000-0000-000000000021', 'brew', '00000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', 7.5, 'Iced latte', 'latte', null, '{}', now() - interval '90 days'),
  -- someone maya doesn't follow (community tier)
  ('20000000-0000-0000-0000-000000000031', 'brew', '00000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 8.6, 'Gibraltar', 'gibraltar', 'barely there milk', '{}', now() - interval '2 days'),
  ('20000000-0000-0000-0000-000000000041', 'brew', '00000000-0000-0000-0000-000000000008', '10000000-0000-0000-0000-000000000002', 6.5, 'Mocha', 'mocha', null, '{}', now() - interval '5 days'),
  ('20000000-0000-0000-0000-000000000051', 'brew', '00000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000004', 9.1, 'Hojicha latte', 'latte', null, '{}', now() - interval '70 days'),
  ('20000000-0000-0000-0000-000000000052', 'brew', '00000000-0000-0000-0000-000000000007', '10000000-0000-0000-0000-000000000031', 9.4, 'Hojicha', null, null, '{}', now() - interval '80 days')
on conflict (id) do nothing;

update reviews set personal_rank = score where personal_rank is null;

-- Jonah's word is enough to say a place has closed.
insert into place_checkers (user_id) values ('00000000-0000-0000-0000-000000000004') on conflict do nothing;

-- boba: everyone's a member, with a few shops and drinks.
insert into app_memberships (user_id, app_id) select id, 'boba' from profiles where username <> 'newbie' on conflict do nothing;
insert into places (id, app_id, name, address, city, state, country, lat, lng, google_place_id, kind) values
  ('30000000-0000-0000-0000-000000000001', 'boba', 'Pearl Street Tea', '10 Mint St', 'San Francisco', 'CA', 'US', 37.7800, -122.4100, 'osm_node_7001', 'casual'),
  ('30000000-0000-0000-0000-000000000002', 'boba', 'Plentea', '341 Kearny St', 'San Francisco', 'CA', 'US', 37.7750, -122.4040, 'osm_node_7002', 'casual')
on conflict (id) do nothing;
insert into reviews (id, app_id, user_id, place_id, score, item_name, category, note, tags, toppings, created_at) values
  ('40000000-0000-0000-0000-000000000001', 'boba', '00000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 9, 'Matcha latte', 'matcha', 'the good kind of grassy', '{}', '{boba}', now() - interval '2 days'),
  ('40000000-0000-0000-0000-000000000011', 'boba', '00000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002', 8.5, 'Hojicha milk tea', 'milk tea', null, '{}', '{}', now() - interval '5 hours')
on conflict (id) do nothing;
update reviews set personal_rank = score where personal_rank is null;

-- A photo from before they went to storage (migration 018): one see-through pixel.
insert into inline_images (id, user_id, mime, data) values
  ('50000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'image/png', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),
  ('50000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'image/svg+xml', 'PHN2Zy8+')
on conflict (id) do nothing;
update profiles set avatar_url = '/api/image/50000000-0000-0000-0000-000000000001' where username = 'priya';
insert into places (id, app_id, name, address, city, state, country, lat, lng, google_place_id, kind) values ('30000000-0000-0000-0000-000000000009','boba','Moon Lake Tea','1 Moon St','San Francisco','CA','US',37.7300,-122.4600,'osm_node_7009','casual');
insert into reviews (id, app_id, user_id, place_id, score, item_name, category, tags, toppings, created_at) values ('40000000-0000-0000-0000-000000000099','boba','00000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000009',9.3,'Matcha milk tea','matcha','{}','{}',now()-interval '9 days');
