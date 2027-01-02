-- ============================================================
-- NICHE — Photos out of profile and review rows
-- Migration: 018_inline_images
-- ============================================================
-- Idempotent.
-- Early versions saved some photos as base64 text inside profiles.avatar_url
-- and reviews.image_urls: half a megabyte each, sent again with every cup in
-- every feed. This moves them, untouched, to their own table and leaves a
-- short address (/api/image/<id>) that both apps serve and browsers cache.
-- New photos go to storage; the checks below keep it that way.
create table if not exists inline_images (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references profiles(id) on delete cascade,
  mime       text not null,
  data       text not null,
  created_at timestamptz not null default now()
);
create index if not exists inline_images_user_idx on inline_images(user_id);
alter table inline_images enable row level security;
-- As public as the rows they came from. Nobody writes here through the API.
drop policy if exists "Photos are public" on inline_images;
create policy "Photos are public" on inline_images for select using (true);

do $$
declare
  r record;
  new_id uuid;
begin
  for r in select id, avatar_url as url from profiles where avatar_url like 'data:image/%;base64,%' loop
    insert into inline_images (user_id, mime, data)
    values (r.id, substring(r.url from '^data:([^;]+);'), substr(r.url, strpos(r.url, ',') + 1)) returning id into new_id;
    update profiles set avatar_url = '/api/image/' || new_id where id = r.id;
  end loop;

  for r in select v.id, v.user_id, u.url, u.at from reviews v, unnest(v.image_urls) with ordinality as u(url, at)
           where u.url like 'data:image/%;base64,%' loop
    insert into inline_images (user_id, mime, data)
    values (r.user_id, substring(r.url from '^data:([^;]+);'), substr(r.url, strpos(r.url, ',') + 1)) returning id into new_id;
    update reviews set image_urls[r.at] = '/api/image/' || new_id where id = r.id;
    -- The same photo may be its shop's cover.
    update places set cover_image_url = '/api/image/' || new_id where cover_image_url = r.url;
  end loop;
end $$;

-- A place's cover whose review is gone is only a copy.
update places set cover_image_url = null where cover_image_url like 'data:%';

alter table profiles drop constraint if exists profiles_avatar_is_an_address;
alter table profiles add constraint profiles_avatar_is_an_address check (avatar_url is null or avatar_url not like 'data:%');
alter table reviews drop constraint if exists reviews_photos_are_addresses;
alter table reviews add constraint reviews_photos_are_addresses check (array_to_string(image_urls, ' ') not like '%data:%');

notify pgrst, 'reload schema';
