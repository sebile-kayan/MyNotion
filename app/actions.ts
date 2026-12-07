/**
 * DOSYA: Sayfa işlemleri (sunucuda çalışan eylemler)
 *
 * NE İŞE YARAR:
 *   createPage() -> "Yeni sayfa" düğmesine basılınca çalışır:
 *     1) pages tablosuna boş bir sayfa satırı ekler (sahibi giriş yapan sen),
 *     2) seni o sayfanın adresine (/p/<numara>) yollar.
 *
 * NOT:
 *   Sahip, başlık ve içerik gibi alanlar veritabanındaki varsayılan
 *   değerlerle dolar (supabase/schema.sql). Yetki kontrolünü de veritabanı
 *   kuralları (RLS) yapar: başkası adına sayfa açılamaz.
 */
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function createPage() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("pages")
    .insert({})
    .select("id")
    .single();

  if (error || !data) {
    throw new Error("Sayfa oluşturulamadı: " + (error?.message ?? "bilinmeyen hata"));
  }

  // Soldaki menüde yeni sayfa hemen görünsün diye önbelleği tazele.
  revalidatePath("/", "layout");
  redirect(`/p/${data.id}`);
}
