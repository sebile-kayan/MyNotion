-- =====================================================================
-- MyNotion: sayfa taşıma kuralı
--
-- Bu dosya ne yapar:
--   Bir sayfayı başka bir sayfanın altına taşırken (pages.parent_id değişirken) yeni üst sayfayı DÜZENLEYEBİLİYOR olmanı şart koşar. Yoksa biri,
--   erişimi olmayan bir sayfanın altına kendi sayfasını sokabilirdi.
--
-- Eski kurallar aynen duruyor:
--   - Sayfayı taşıyabilmek için o sayfanın sahibi olmak gerekir.
--   - Bir sayfa kendi altına (ya da alt sayfasının altına) taşınamaz.
--   - Üst sayfasız (en üst seviyeye) taşımak için ek şart yok.
-- =====================================================================

-- "security definer": page_chain gibi dışarıya kapalı fonksiyonları çağırabilsin
-- diye. İşlemi kimin yaptığı (auth.uid()) bundan etkilenmez.
create or replace function public.pages_before_update()
returns trigger
language plpgsql security definer set search_path = ''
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

    -- Yeni üst sayfayı düzenleyebiliyor olmalıyım.
    if new.parent_id is not null
       and new.parent_id is distinct from old.parent_id
       and not public.can_edit_page(new.parent_id) then
      raise exception 'Hedef sayfayı düzenleme yetkin yok';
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
