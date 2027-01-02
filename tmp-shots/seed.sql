update profiles set display_name='Maya Lin', bio='matcha first, questions later' where username='maya';
insert into app_memberships (user_id, app_id) select id,'boba' from profiles on conflict do nothing;
insert into places (id, app_id, name, address, city, state, country, lat, lng, google_place_id, kind) values
 ('30000000-0000-0000-0000-000000000001','boba','Boba Guys','3491 19th St','San Francisco','CA','US',37.7800,-122.4100,'osm_node_7001','chain'),
 ('30000000-0000-0000-0000-000000000002','boba','Plentea','341 Kearny St','San Francisco','CA','US',37.7750,-122.4040,'osm_node_7002','casual'),
 ('30000000-0000-0000-0000-000000000003','boba','Wondertea','66 Mint St','San Francisco','CA','US',37.7823,-122.4073,'osm_node_7003','casual'),
 ('30000000-0000-0000-0000-000000000004','boba','Tancca','1 Main St','San Francisco','CA','US',37.7720,-122.4120,'osm_node_7004','casual'),
 ('30000000-0000-0000-0000-000000000005','boba','Yi Fang Fruit Tea','2 Main St','San Francisco','CA','US',37.7740,-122.4150,'osm_node_7005','chain') on conflict (id) do update set name=excluded.name;
delete from reviews where app_id='boba';
insert into reviews (id, app_id, user_id, place_id, score, item_name, category, note, tags, toppings, taste_attributes, image_urls, created_at) values
 ('40000000-0000-0000-0000-000000000001','boba','00000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',9.5,'Strawberry matcha latte','matcha','the good kind of grassy','{creamy,rich}','{boba}','{"sugar_level":50,"ice_level":"less","drink_type":"matcha"}','{/img/signin.jpg}',now()-interval '2 days'),
 ('40000000-0000-0000-0000-000000000002','boba','00000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000002',8,'Brown sugar milk tea','brown sugar',null,'{chewy}','{boba}','{"sugar_level":75,"ice_level":"regular"}','{}',now()-interval '9 days'),
 ('40000000-0000-0000-0000-000000000003','boba','00000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000003',7,'Jasmine green milk tea','milk tea','light, bit watery','{floral}','{}',null,'{/img/welcome.jpg}',now()-interval '30 days'),
 ('40000000-0000-0000-0000-000000000011','boba','00000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001',9,'Hojicha crème brûlée','milk tea','tastes like a campfire hug','{creamy}','{"creme brulee"}','{"sugar_level":25,"ice_level":"no ice"}','{/img/welcome.jpg}',now()-interval '5 hours'),
 ('40000000-0000-0000-0000-000000000012','boba','00000000-0000-0000-0000-000000000003','30000000-0000-0000-0000-000000000005',8.5,'Winter melon lemonade','fruit tea','so cold, so right','{refreshing}','{aiyu}',null,'{}',now()-interval '1 day'),
 ('40000000-0000-0000-0000-000000000013','boba','00000000-0000-0000-0000-000000000004','30000000-0000-0000-0000-000000000004',8,'Taro fresh milk','taro','real taro chunks','{rich}','{taro}',null,'{/img/signin.jpg}',now()-interval '3 days') on conflict do nothing;
update reviews set image_urls='{/img/signin.jpg}' where id in ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000011');
update reviews set personal_rank = score where personal_rank is null;
insert into review_comments (review_id,user_id,body) values ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','ok I need this tomorrow'),('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','ok I need this tomorrow');
insert into review_votes (review_id,user_id,vote) values ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002',1),('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003',1) on conflict do nothing;
insert into place_saves (user_id,place_id) values ('00000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000004'),('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000011') on conflict do nothing;
