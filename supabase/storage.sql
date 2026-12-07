-- =====================================================================
-- MyNotion dosya depolama (Storage): kapak görselleri
-- Supabase panelinde SQL Editor'e yapıştırıp bir kez çalıştır.
-- (schema.sql'den SONRA, ayrı bir sorgu olarak.)
-- =====================================================================


-- ---------------------------------------------------------------------
-- BÖLÜM 1: "covers" kutusu (bucket)
-- Yüklenen kapak görselleri bu kutuda durur.
--   public = true      -> görselin adresini bilen, giriş yapmadan da görür
--                         (sayfa kapağı <img> ile gösterilebilsin diye).
--   file_size_limit    -> en fazla 5 MB (5 * 1024 * 1024 bayt).
--   allowed_mime_types -> sadece resim dosyaları kabul edilir.
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'covers',
  'covers',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;


-- ---------------------------------------------------------------------
-- BÖLÜM 2: KURALLAR (RLS)
-- Dosyalar şu düzende saklanır:   <kullanıcı numarası>/<rastgele-ad>.png
-- Yani herkesin kendi klasörü var. Kurallar: kimse başkasının klasörüne
-- dosya yükleyemez ya da başkasının dosyasını silemez.
--   storage.foldername(name))[1]  -> dosya yolunun ilk klasörü
--   auth.uid()                    -> giriş yapan kişinin numarası
-- ---------------------------------------------------------------------

-- Yükleme: sadece kendi klasörüne.
create policy "covers_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Görme/listeleme (silme işleminin çalışması için gerekir): sadece kendi klasörün.
-- Not: Görseli sayfada göstermek için bu kural gerekmez, kutu herkese açık.
create policy "covers_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Silme: sadece kendi dosyaların.
create policy "covers_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
