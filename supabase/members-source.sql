-- =====================================================================
-- MyNotion: Paylaş penceresinde "hangi üst sayfadan geldi" bilgisi
--
-- Bu dosya ne yapar:
--   get_page_members fonksiyonunu günceller. Üst sayfadan miras gelen kişiler
--   için artık şunları da döndürür:
--     source_id     : erişimin geldiği üst sayfanın numarası
--     source_title  : o üst sayfanın başlığı
--     source_hidden : o üst sayfaya BENİM erişimim yok mu
--   Üst sayfaya erişimin yoksa başlığı ve numarası GİZLENİR (null döner),
--   sadece source_hidden = true gelir. Böylece erişimin olmayan bir sayfanın
--   adı sızmaz.
--   Aynı kişi birden çok üst sayfadan gelirse en yüksek rolü veren, eşitlikte
--   sayfaya en yakın olan üst sayfa gösterilir.
--
-- Supabase SQL Editor'da tek seferde çalıştır.
-- =====================================================================

drop function if exists public.get_page_members(uuid);

create function public.get_page_members(p_page_id uuid)
returns table (
  user_id uuid, role text, email text, display_name text, inherited boolean,
  source_id uuid, source_title text, source_hidden boolean
)
language sql stable security definer set search_path = ''
as $$
  with recursive up as (
    select p.id, p.parent_id, p.owner_id, 0 as depth
    from public.pages p where p.id = p_page_id
    union all
    select p.id, p.parent_id, p.owner_id, u.depth + 1
    from public.pages p join up u on p.id = u.parent_id
    where u.depth < 50
  ),
  all_rows as (
    -- Bu sayfanın kurucusu
    select u.owner_id as uid, 'creator'::text as r, false as inh,
           0 as grp, 0 as rnk, null::uuid as src, 0 as dpt
    from up u where u.depth = 0
    union all
    -- Bu sayfaya doğrudan eklenenler
    select m.user_id, m.role, false, 1, 0, null::uuid, 0
    from public.page_members m where m.page_id = p_page_id
    union all
    -- Üst sayfaların kurucuları (burada Sahip gibi)
    select u.owner_id, 'owner'::text, true, 2, 3, u.id, u.depth
    from up u where u.depth > 0
    union all
    -- Üst sayfalara eklenenler
    select m.user_id, m.role, true, 2,
           case m.role when 'owner' then 3 when 'editor' then 2 else 1 end,
           u.id, u.depth
    from public.page_members m join up u on m.page_id = u.id
    where u.depth > 0
  ),
  best as (
    select distinct on (a.uid) a.uid, a.r, a.inh, a.grp, a.src
    from all_rows a
    order by a.uid, a.grp, a.rnk desc, a.dpt
  )
  select
    b.uid, b.r, p.email, p.display_name, b.inh,
    -- Kaynak sayfa sadece bana görünüyorsa adı ve numarası verilir.
    case when b.src is not null and public.page_role(b.src) is not null
         then b.src end,
    case when b.src is not null and public.page_role(b.src) is not null
         then sp.title end,
    (b.src is not null and public.page_role(b.src) is null)
  from best b
  join public.profiles p on p.id = b.uid
  left join public.pages sp on sp.id = b.src
  where public.is_page_owner(p_page_id)
  order by b.grp, p.email;
$$;

revoke execute on function public.get_page_members(uuid) from public, anon;
grant  execute on function public.get_page_members(uuid) to authenticated;
