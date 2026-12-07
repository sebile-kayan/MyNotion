-- =====================================================================
-- MyNotion: kuruculuğu devretme
--
-- Bu dosya ne yapar:
--   Sayfanın kurucusunun, kuruculuğu başka bir üyeye devretmesini sağlar.
--   Her sayfanın hep TEK kurucusu vardır. Devredince:
--     - Yeni kişi kurucu olur (listeden çıkar, "Kurucu" etiketini alır).
--     - Eski kurucu sayfadan düşmesin diye "Sahip" rolüyle üye olarak eklenir.
--   Hepsi tek işlemde olur, yarım kalmaz.
--
-- Silme kuralına DOKUNMUYORUZ: kurucu ve "Sahip" rolündeki kişiler sayfayı
-- silebilir (is_page_owner). Sayfadan ayrılmak için de yeni kural gerekmiyor:
-- members_delete kuralı zaten herkesin kendi üyeliğini silmesine izin veriyor.
-- =====================================================================

create or replace function public.transfer_page_ownership(
  p_page_id uuid,
  p_new_owner uuid
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  -- Sadece mevcut kurucu devredebilir.
  if not exists (
    select 1 from public.pages where id = p_page_id and owner_id = me
  ) then
    raise exception 'Kuruculuğu sadece sayfanın kurucusu devredebilir';
  end if;

  -- Yeni kurucu sayfanın üyesi olmalı (önce Paylaş'tan eklenmiş olmalı).
  if not exists (
    select 1 from public.page_members
    where page_id = p_page_id and user_id = p_new_owner
  ) then
    raise exception 'Bu kişi önce sayfaya eklenmeli';
  end if;

  -- Yeni kurucu artık "üye" değil kurucu: üye satırını sil.
  delete from public.page_members
  where page_id = p_page_id and user_id = p_new_owner;

  -- Eski kurucu "Sahip" olarak kalsın.
  insert into public.page_members (page_id, user_id, role)
  values (p_page_id, me, 'owner');

  update public.pages set owner_id = p_new_owner where id = p_page_id;
end;
$$;

revoke execute on function public.transfer_page_ownership(uuid, uuid) from public, anon;
grant  execute on function public.transfer_page_ownership(uuid, uuid) to authenticated;
