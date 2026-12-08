-- =====================================================================
-- MyNotion: alt sayfalar ve paylaşımın alt sayfalara geçmesi (miras)
--
-- Bu dosya ne yapar:
--   1) Yetki fonksiyonlarını "üst sayfalara da bak" diye günceller:
--      Bir sayfayı paylaşırsan, altındaki tüm sayfalar da aynı rolle paylaşılmış sayılır. (Kişi üst sayfada Sahip/Düzenleyen/Görüntüleyen ise
--      alt sayfalarda da öyle. Üst sayfanın kurucusu alt sayfalarda da Sahip.)
--      Herkese açık link miras ALINMAZ: sadece o sayfayı açar.
--   2) Alt sayfa açma kuralı: sadece üst sayfayı DÜZENLEYEBİLEN kişi açabilir.
--   3) Bir sayfa kendi altına taşınamaz (döngü olmasın).
--   4) Menü ve sayfa için üç yeni fonksiyon:
--        get_my_pages()         -> erişebildiğim tüm sayfalar (menü ağacı için)
--        get_page_ancestors()   -> sayfanın üst sayfaları (yol göstergesi için)
--        page_role()            -> bu sayfadaki rolüm (owner/editor/viewer)
--   5) get_page_members: üst sayfalardan gelen kişileri de "inherited" ile döner.
--
-- Hepsini Supabase SQL Editor'da tek seferde çalıştır.
-- =====================================================================
-- BÖLÜM 1: Sayfanın kendisi + tüm üst sayfaları (zincir)
-- Dışarıdan çağrılamaz, sadece diğer fonksiyonlar kullanır.
-- (UNION: bir döngü olsa bile sonsuza gitmez.)
-- ---------------------------------------------------------------------

create or replace function public.page_chain(p_page_id uuid)
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  with recursive chain as (
    select p.id, p.parent_id from public.pages p where p.id = p_page_id
    union
    select p.id, p.parent_id
    from public.pages p join chain c on p.id = c.parent_id
  )
  select id from chain;
$$;

revoke execute on function public.page_chain(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- BÖLÜM 2: Yetki fonksiyonları (artık zincire bakıyor)
-- ---------------------------------------------------------------------

-- Sahip miyim? (Zincirdeki bir sayfanın kurucusu ya da owner rolündeki üye.)
create or replace function public.is_page_owner(p_page_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.pages p
    where p.id in (select public.page_chain(p_page_id))
      and p.owner_id = auth.uid()
  ) or exists (
    select 1 from public.page_members m
    where m.page_id in (select public.page_chain(p_page_id))
      and m.user_id = auth.uid() and m.role = 'owner'
  );
$$;

-- Üye miyim? (Zincirde herhangi bir rolle.)
create or replace function public.is_page_member(p_page_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.page_members m
    where m.page_id in (select public.page_chain(p_page_id))
      and m.user_id = auth.uid()
  );
$$;

-- Düzenleyebilir miyim? (Kurucu, owner ya da editor.)
create or replace function public.can_edit_page(p_page_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.pages p
    where p.id in (select public.page_chain(p_page_id))
      and p.owner_id = auth.uid()
  ) or exists (
    select 1 from public.page_members m
    where m.page_id in (select public.page_chain(p_page_id))
      and m.user_id = auth.uid() and m.role in ('owner', 'editor')
  );
$$;

-- Bu sayfadaki rolüm: 'owner', 'editor', 'viewer' ya da hiçbiri (null).
create or replace function public.page_role(p_page_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when public.is_page_owner(p_page_id) then 'owner'
    when public.can_edit_page(p_page_id) then 'editor'
    when public.is_page_member(p_page_id) then 'viewer'
  end;
$$;

-- ---------------------------------------------------------------------
-- BÖLÜM 3: Kurallar (RLS)
-- ---------------------------------------------------------------------

-- Görme: kendi sayfam, herkese açık sayfa ya da üst zincirden bir rolüm var.
drop policy if exists "pages_select" on public.pages;
create policy "pages_select" on public.pages
  for select to anon, authenticated
  using (
    owner_id = (select auth.uid())
    or is_public
    or public.page_role(id) is not null
  );

-- Oluşturma: kendi adıma. Alt sayfa ise üst sayfayı düzenleyebiliyor olmalıyım.
drop policy if exists "pages_insert" on public.pages;
create policy "pages_insert" on public.pages
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (parent_id is null or public.can_edit_page(parent_id))
  );

-- ---------------------------------------------------------------------
-- BÖLÜM 4: Döngü engeli (bir sayfa kendi altına taşınamasın)
-- pages_before_update'in eski kuralları aynen duruyor, üstüne döngü kontrolü eklendi.
-- ---------------------------------------------------------------------

create or replace function public.pages_before_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.updated_at = now();

  if auth.uid() is not null then
    if new.owner_id is distinct from old.owner_id
       and auth.uid() <> old.owner_id then
      raise exception 'Sayfanın ilk sahibini sadece o değiştirebilir';
    end if;

    if (new.is_public is distinct from old.is_public
        or new.parent_id is distinct from old.parent_id)
       and not public.is_page_owner(old.id) then
      raise exception 'Bu alanı sadece sayfanın sahibi değiştirebilir';
    end if;
  end if;

  -- Döngü engeli: yeni üst sayfa, sayfanın kendisi ya da alt sayfası olamaz.
  if new.parent_id is not null
     and new.parent_id is distinct from old.parent_id
     and new.id in (select public.page_chain(new.parent_id)) then
    raise exception 'Bir sayfa kendi altına taşınamaz';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- BÖLÜM 5: Menü için: erişebildiğim tüm sayfalar
-- Kendi sayfalarım + bana (ya da üst sayfalarına) rol verilenler.
-- Herkese açık ama bana ait olmayan sayfalar GELMEZ.
--   role      : bu sayfadaki etkin rolüm
--   is_member : bu sayfaya doğrudan üye olarak eklenmiş miyim (ayrılabilir miyim)
-- ---------------------------------------------------------------------

create or replace function public.get_my_pages()
returns table (
  id uuid, parent_id uuid, owner_id uuid,
  title text, icon text, role text, is_member boolean
)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.parent_id, p.owner_id, p.title, p.icon,
         public.page_role(p.id),
         exists (
           select 1 from public.page_members m
           where m.page_id = p.id and m.user_id = auth.uid()
         )
  from public.pages p
  where public.page_role(p.id) is not null
  order by p.updated_at desc;
$$;

revoke execute on function public.get_my_pages() from public, anon;
grant  execute on function public.get_my_pages() to authenticated;

-- ---------------------------------------------------------------------
-- BÖLÜM 6: Yol göstergesi: sayfanın üst sayfaları (en üstten başlayarak)
-- Sadece benim erişebildiğim üst sayfalar gelir.
-- ---------------------------------------------------------------------

create or replace function public.get_page_ancestors(p_page_id uuid)
returns table (id uuid, title text, icon text)
language sql stable security definer set search_path = ''
as $$
  with recursive up as (
    select p.id, p.parent_id, p.title, p.icon, 0 as depth
    from public.pages p where p.id = p_page_id
    union all
    select p.id, p.parent_id, p.title, p.icon, u.depth + 1
    from public.pages p join up u on p.id = u.parent_id
    where u.depth < 50
  )
  select up.id, up.title, up.icon
  from up
  where up.depth > 0
    and public.page_role(p_page_id) is not null
    and public.page_role(up.id) is not null
  order by up.depth desc;
$$;

revoke execute on function public.get_page_ancestors(uuid) from public, anon;
grant  execute on function public.get_page_ancestors(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- BÖLÜM 7: Paylaş penceresi için üye listesi (üstten gelenlerle)
-- inherited = true: kişi bu sayfaya değil, bir üst sayfaya eklenmiş.
-- Aynı kişi hem doğrudan hem üstten varsa sadece doğrudan satır gelir.
-- Sadece sayfanın sahibi sonuç alır.
-- ---------------------------------------------------------------------

drop function if exists public.get_page_members(uuid);

create function public.get_page_members(p_page_id uuid)
returns table (
  user_id uuid, role text, email text, display_name text, inherited boolean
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
    select u.owner_id as uid, 'creator'::text as r, false as inh, 0 as grp, 0 as rnk
    from up u where u.depth = 0
    union all
    -- Bu sayfaya doğrudan eklenenler
    select m.user_id, m.role, false, 1, 0
    from public.page_members m where m.page_id = p_page_id
    union all
    -- Üst sayfaların kurucuları (burada Sahip gibi)
    select u.owner_id, 'owner'::text, true, 2, 3
    from up u where u.depth > 0
    union all
    -- Üst sayfalara eklenenler
    select m.user_id, m.role, true, 2,
           case m.role when 'owner' then 3 when 'editor' then 2 else 1 end
    from public.page_members m join up u on m.page_id = u.id
    where u.depth > 0
  ),
  best as (
    select distinct on (a.uid) a.uid, a.r, a.inh, a.grp
    from all_rows a
    order by a.uid, a.grp, a.rnk desc
  )
  select b.uid, b.r, p.email, p.display_name, b.inh
  from best b
  join public.profiles p on p.id = b.uid
  where public.is_page_owner(p_page_id)
  order by b.grp, p.email;
$$;

revoke execute on function public.get_page_members(uuid) from public, anon;
grant  execute on function public.get_page_members(uuid) to authenticated;
