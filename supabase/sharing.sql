-- =====================================================================
-- MyNotion paylaşma altyapısı
--
-- Bu dosya ne yapar:
--   1) Herkesin birbirinin e-postasını görmesini engeller
--      (profiles tablosunu sadece kendi satırına daraltır).
--   2) Paylaşırken kişiyi e-postayla bulmak için tam eşleşme fonksiyonu.
--   3) Sayfa sahibinin üye listesini görmesi için ayrı bir fonksiyon.
-- =====================================================================
-- ---------------------------------------------------------------------
-- BÖLÜM 1: profiles görünürlüğünü daralt
-- Artık herkes sadece KENDİ profilini görür. Başkalarının bilgisine
-- aşağıdaki özel fonksiyonlar üzerinden, sınırlı ve kontrollü ulaşılır.
-- ---------------------------------------------------------------------

drop policy if exists "profiles_select" on public.profiles;

create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

-- E-postayla arama hızlı olsun (büyük/küçük harf fark etmeden).
create index if not exists profiles_email_lower_idx
  on public.profiles (lower(email));

-- ---------------------------------------------------------------------
-- BÖLÜM 2: E-postayla kişi bulma (tam eşleşme)
-- Sadece "bu e-postayla kayıtlı biri var mı?" sorusuna cevap verir.
--   - Tam e-posta yazılmalı. Listeleme ya da "ali ile başlayanlar" gibi, arama YOK, yani kimse e-posta listesi çıkaramaz.
--   - Bulursa sadece numarasını ve adını döndürür (e-postayı geri vermez,   zaten kullanıcı onu kendisi yazdı).
-- "security definer": profiles'ı kurallara takılmadan okuyabilsin diye.
-- ---------------------------------------------------------------------

create or replace function public.find_user_by_email(p_email text)
returns table (id uuid, display_name text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.display_name
  from public.profiles p
  where lower(p.email) = lower(trim(p_email))
  limit 1;
$$;

-- Sadece giriş yapmış kullanıcılar çağırabilir (anon(anonim) çağıramaz).
revoke execute on function public.find_user_by_email(text) from public, anon;
grant  execute on function public.find_user_by_email(text) to authenticated;

-- ---------------------------------------------------------------------
-- BÖLÜM 3: Sayfa üyelerini listeleme
-- Paylaşım penceresinde "kimler bu sayfaya erişebiliyor" listesi için.
--   - SADECE sayfanın sahibi (ilk oluşturan ya da owner rolündeki kişi) sonuç alır. Başkası çağırırsa boş liste döner.
--   - İlk oluşturan "creator" rolüyle listenin en başında gelir (bu bir etiket, page_members'a yazılmaz, silinemez/değiştirilemez).
-- ---------------------------------------------------------------------

create or replace function public.get_page_members(p_page_id uuid)
returns table (user_id uuid, role text, email text, display_name text)
language sql stable security definer set search_path = ''
as $$
  select t.user_id, t.role, t.email, t.display_name
  from (
    select pg.owner_id as user_id, 'creator'::text as role,
           p.email, p.display_name, 0 as sort_group, pg.created_at as sort_at
    from public.pages pg
    join public.profiles p on p.id = pg.owner_id
    where pg.id = p_page_id

    union all

    select m.user_id, m.role,
           p.email, p.display_name, 1 as sort_group, m.created_at as sort_at
    from public.page_members m
    join public.profiles p on p.id = m.user_id
    where m.page_id = p_page_id
  ) t
  where public.is_page_owner(p_page_id)
  order by t.sort_group, t.sort_at;
$$;

revoke execute on function public.get_page_members(uuid) from public, anon;
grant  execute on function public.get_page_members(uuid) to authenticated;
