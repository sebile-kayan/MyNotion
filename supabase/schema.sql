-- =====================================================================
-- MyNotion veritabanı şeması (Aşama 1)
-- Supabase panelinde SQL Editor'e yapıştırıp bir kez çalıştır.
-- =====================================================================


-- ---------------------------------------------------------------------
-- BÖLÜM 1: TABLOLAR
-- ---------------------------------------------------------------------

-- Kullanıcı bilgisi. Giriş sistemi (auth.users) gizli olduğu için
-- uygulamanın okuyabileceği kopyası burada tutulur.
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text,
  display_name text,
  created_at   timestamptz not null default now()
);

-- Sayfalar. İçerik (bloklar) JSON olarak "content" alanında durur.
create table public.pages (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid()
             references auth.users (id) on delete cascade,
  parent_id  uuid references public.pages (id) on delete cascade,
  title      text not null default 'Başlıksız',
  icon       text,
  cover_url  text,
  content    jsonb not null default '[]'::jsonb,
  is_public  boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Paylaşım: hangi kişi, hangi sayfada, hangi rolde.
create table public.page_members (
  page_id    uuid not null references public.pages (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null check (role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (page_id, user_id)
);

-- Arama hızlansın diye indeksler.
create index pages_owner_id_idx        on public.pages (owner_id);
create index pages_parent_id_idx       on public.pages (parent_id);
create index page_members_user_id_idx  on public.page_members (user_id);


-- ---------------------------------------------------------------------
-- BÖLÜM 2: YARDIMCI FONKSİYONLAR
-- "security definer": kuralların birbirini sonsuz döngüye sokmaması için
-- tabloyu kuralları atlayarak okurlar. Sadece evet/hayır döndürürler.
-- ---------------------------------------------------------------------

-- Bu sayfanın sahibi miyim? (Sayfayı oluşturan ya da "owner" rolü verilen kişi.)
-- Sahipler: kişi ekler/çıkarır, rol değiştirir, herkese açar, sayfayı siler.
create or replace function public.is_page_owner(p_page_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.pages
    where id = p_page_id and owner_id = auth.uid()
  ) or exists (
    select 1 from public.page_members
    where page_id = p_page_id and user_id = auth.uid() and role = 'owner'
  );
$$;

-- Bu sayfaya üye olarak eklenmiş miyim (editor ya da viewer)?
create or replace function public.is_page_member(p_page_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.page_members
    where page_id = p_page_id and user_id = auth.uid()
  );
$$;

-- Bu sayfayı düzenleyebilir miyim (sahip, owner rolü ya da editor)?
create or replace function public.can_edit_page(p_page_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.pages
    where id = p_page_id and owner_id = auth.uid()
  ) or exists (
    select 1 from public.page_members
    where page_id = p_page_id and user_id = auth.uid()
      and role in ('owner', 'editor')
  );
$$;


-- ---------------------------------------------------------------------
-- BÖLÜM 3: TETİKLEYİCİLER (otomatik çalışan küçük işler)
-- ---------------------------------------------------------------------

-- 3a) Biri kayıt olunca profiles'a otomatik satır ekle.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 3b) Sayfa güncellenirken: updated_at'i yenile ve yetkiyi koru:
--     - is_public ve parent_id'yi sadece sahipler (owner) değiştirebilir,
--     - owner_id'yi (ilk oluşturan) sadece ilk oluşturan değiştirebilir.
create or replace function public.pages_before_update()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at = now();

  -- auth.uid() boşsa işlem panelden (yönetici) yapılıyordur, serbest bırak.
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

  return new;
end;
$$;

create trigger pages_before_update
  before update on public.pages
  for each row execute function public.pages_before_update();


-- ---------------------------------------------------------------------
-- BÖLÜM 4: ERİŞİM İZNİ (GRANT)
-- Projeyi "yeni tablolara otomatik izin verme" ayarıyla kurduk,
-- bu yüzden hangi role ne verildiğini burada elle yazıyoruz.
-- anon = giriş yapmamış, authenticated = giriş yapmış.
-- ---------------------------------------------------------------------

grant usage on schema public to anon, authenticated;

grant select                         on public.pages        to anon, authenticated;
grant insert, update, delete         on public.pages        to authenticated;

grant select, insert, update, delete on public.page_members to authenticated;

grant select                         on public.profiles     to authenticated;
grant update (display_name)          on public.profiles     to authenticated;


-- ---------------------------------------------------------------------
-- BÖLÜM 5: SATIR GÜVENLİĞİ (RLS) KURALLARI
-- Kural yoksa kimse hiçbir şey göremez. Aşağıdakiler izin verir.
-- ---------------------------------------------------------------------

alter table public.profiles     enable row level security;
alter table public.pages        enable row level security;
alter table public.page_members enable row level security;

-- ---- profiles ----
-- Giriş yapmış herkes profilleri okuyabilir (paylaşırken arkadaşı bulmak için).
create policy "profiles_select" on public.profiles
  for select to authenticated
  using (true);

-- Herkes sadece kendi adını değiştirebilir.
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---- pages ----
-- Görme: sahibi, herkese açık sayfa ya da üye.
create policy "pages_select" on public.pages
  for select to anon, authenticated
  using (
    owner_id = (select auth.uid())
    or is_public
    or public.is_page_member(id)
  );

-- Oluşturma: sadece kendi adına.
create policy "pages_insert" on public.pages
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

-- Düzenleme: sahibi ya da editor.
create policy "pages_update" on public.pages
  for update to authenticated
  using (public.can_edit_page(id))
  with check (public.can_edit_page(id));

-- Silme: sahipler (ilk oluşturan ve owner rolündekiler).
create policy "pages_delete" on public.pages
  for delete to authenticated
  using (public.is_page_owner(id));

-- ---- page_members ----
-- ("Sahip" = ilk oluşturan ya da owner rolündeki kişi.)
-- Görme: kendi üyeliğim, ya da sayfanın sahibiysem hepsi.
create policy "members_select" on public.page_members
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_page_owner(page_id));

-- Ekleme / rol değiştirme: sadece sayfanın sahibi.
create policy "members_insert" on public.page_members
  for insert to authenticated
  with check (public.is_page_owner(page_id));

create policy "members_update" on public.page_members
  for update to authenticated
  using (public.is_page_owner(page_id))
  with check (public.is_page_owner(page_id));

-- Silme: sahibi herkesi çıkarabilir, üye kendini çıkarabilir (sayfadan ayrılma).
create policy "members_delete" on public.page_members
  for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_page_owner(page_id));
