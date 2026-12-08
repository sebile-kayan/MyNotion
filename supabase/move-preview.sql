-- =====================================================================
-- MyNotion: sayfa taşıma önizlemesi
--
-- Bu dosya ne yapar:
--   preview_page_move(sayfa, yeni_üst_sayfa) fonksiyonu, bir sayfayı taşımadan ÖNCE "taşırsam kimlerin erişimi değişir?" sorusunu cevaplar. Sayfa şu an
--   hangi üst sayfalardan miras alıyorsa onlarla, taşıdıktan sonra alacağı miraslar karşılaştırılır. Sadece rolü değişen kişiler döner:
--     old_role boş  -> kişi erişimi KAZANIR
--     new_role boş  -> kişi erişimi KAYBEDER
--     ikisi de dolu -> kişinin ROLÜ DEĞİŞİR
--   yeni_üst_sayfa boşsa (null) "en üst seviyeye taşı" demektir.
--
-- Sadece sayfanın sahibi çağırabilir (başkası boş liste alır). Bu fonksiyon
-- hiçbir şeyi değiştirmez, sadece hesaplar.
--
-- Supabase SQL Editor'da tek seferde çalıştır.
-- =====================================================================

create or replace function public.preview_page_move(
  p_page_id uuid,
  p_new_parent uuid
)
returns table (
  user_id uuid,
  email text,
  display_name text,
  old_role text,
  new_role text,
  is_me boolean
)
language sql stable security definer set search_path = ''
as $$
  with
  -- Şimdiki zincir: sayfa + üst sayfaları.
  old_ids as (
    select public.page_chain(p_page_id) as id
  ),
  -- Taşıdıktan sonraki zincir: sayfa + yeni üst sayfa ve onun üstleri.
  new_ids as (
    select p_page_id as id
    union
    select public.page_chain(p_new_parent) as id
    where p_new_parent is not null
  ),
  -- Zincirdeki sayfalardan kimlere hangi rol (3 sahip, 2 düzenleyen, 1 görüntüleyen) geçiyor.
  old_grants as (
    select p.owner_id as uid, 3 as rnk
    from public.pages p where p.id in (select id from old_ids)
    union all
    select m.user_id, case m.role when 'owner' then 3 when 'editor' then 2 else 1 end
    from public.page_members m where m.page_id in (select id from old_ids)
  ),
  new_grants as (
    select p.owner_id as uid, 3 as rnk
    from public.pages p where p.id in (select id from new_ids)
    union all
    select m.user_id, case m.role when 'owner' then 3 when 'editor' then 2 else 1 end
    from public.page_members m where m.page_id in (select id from new_ids)
  ),
  old_best as (select uid, max(rnk) as rnk from old_grants group by uid),
  new_best as (select uid, max(rnk) as rnk from new_grants group by uid)
  select
    coalesce(o.uid, n.uid),
    pr.email,
    pr.display_name,
    case o.rnk when 3 then 'owner' when 2 then 'editor' when 1 then 'viewer' end,
    case n.rnk when 3 then 'owner' when 2 then 'editor' when 1 then 'viewer' end,
    coalesce(o.uid, n.uid) = auth.uid()
  from old_best o
  full join new_best n on n.uid = o.uid
  join public.profiles pr on pr.id = coalesce(o.uid, n.uid)
  where o.rnk is distinct from n.rnk
    and public.is_page_owner(p_page_id)
  order by pr.email;
$$;

revoke execute on function public.preview_page_move(uuid, uuid) from public, anon;
grant  execute on function public.preview_page_move(uuid, uuid) to authenticated;
