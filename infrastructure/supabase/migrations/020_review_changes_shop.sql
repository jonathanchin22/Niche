-- ============================================================
-- NICHE — A review can move to another shop
-- Migration: 020_review_changes_shop
-- ============================================================
-- Idempotent.
-- As in migration 002, but when an edit moves a review to another place, the
-- place it left is worked out again too. Before, it kept counting the review.
create or replace function update_place_stats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  touched uuid[] := case TG_OP
    when 'INSERT' then array[new.place_id]
    when 'DELETE' then array[old.place_id]
    else array[new.place_id, old.place_id]
  end;
begin
  update places p
  set    avg_score    = (select round(avg(r.score)::numeric, 2) from reviews r where r.place_id = p.id),
         review_count = (select count(*) from reviews r where r.place_id = p.id),
         updated_at   = now()
  where  p.id = any(touched);
  return null;
end;
$$;
revoke execute on function update_place_stats() from public, anon, authenticated;
