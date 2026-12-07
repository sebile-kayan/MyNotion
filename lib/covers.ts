/**
 * DOSYA: Kapak (arka plan) yardımcıları
 *
 * NE İŞE YARAR:
 *   Bir sayfanın kapağı veritabanında (pages.cover_url) tek bir yazı olarak
 *   saklanır. İki türü var:
 *     "preset:okyanus"          -> hazır renk geçişi (aşağıdaki listeden)
 *     "https://.../covers/..."  -> kendi yüklediğin görsel (Supabase Storage)
 *   Bu dosya o yazıyı ekranda kullanılacak CSS arka planına çevirir.
 *
 * GÜVENLİK:
 *   Veritabanındaki yazı bir şekilde bozulsa ya da başka bir adres yazılsa
 *   bile, sadece kendi Storage adresimizdeki görseller ve hazır listedeki
 *   renkler gösterilir. Başka adresler yok sayılır.
 *
 * YENİ HAZIR ARKA PLAN EKLEMEK İSTERSEN:
 *   COVER_PRESETS listesine { key, name, css } satırı eklemen yeter.
 */

export const COVER_PRESETS = [
  { key: "gunbatimi", name: "Gün batımı", css: "linear-gradient(135deg, #f6d365 0%, #fda085 100%)" },
  { key: "okyanus", name: "Okyanus", css: "linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)" },
  { key: "orman", name: "Orman", css: "linear-gradient(135deg, #11998e 0%, #38ef7d 100%)" },
  { key: "lavanta", name: "Lavanta", css: "linear-gradient(135deg, #a18cd1 0%, #fbc2eb 100%)" },
  { key: "seftali", name: "Şeftali", css: "linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)" },
  { key: "gece", name: "Gece", css: "linear-gradient(135deg, #0f2027 0%, #2c5364 100%)" },
  { key: "alev", name: "Alev", css: "linear-gradient(135deg, #f12711 0%, #f5af19 100%)" },
  { key: "nane", name: "Nane", css: "linear-gradient(135deg, #84fab0 0%, #8fd3f4 100%)" },
  { key: "mor", name: "Mor gece", css: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)" },
  { key: "pembe", name: "Pembe", css: "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)" },
  { key: "gokyuzu", name: "Gökyüzü", css: "linear-gradient(135deg, #89f7fe 0%, #66a6ff 100%)" },
  { key: "kum", name: "Kum", css: "linear-gradient(135deg, #d7d2cc 0%, #304352 100%)" },
  { key: "gri", name: "Gri", css: "#e5e7eb" },
  { key: "krem", name: "Krem", css: "#f5e6c8" },
] as const;

export const PRESET_PREFIX = "preset:";

// Yüklenen görsellerin Supabase'deki herkese açık adres başlangıcı.
const STORAGE_PREFIX = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/covers/`;

// Kaydedilmiş kapak değerini CSS "background" değerine çevir. Geçersizse null.
export function coverBackground(value: string | null): string | null {
  if (!value) return null;

  if (value.startsWith(PRESET_PREFIX)) {
    const key = value.slice(PRESET_PREFIX.length);
    return COVER_PRESETS.find((p) => p.key === key)?.css ?? null;
  }

  if (value.startsWith(STORAGE_PREFIX)) {
    return `center / cover no-repeat url("${value}")`;
  }

  return null;
}

// Kendi yüklediğimiz bir görselse, Storage içindeki yolunu ver (silmek için). Değilse null.
export function storagePathFromUrl(value: string | null): string | null {
  if (!value || !value.startsWith(STORAGE_PREFIX)) return null;
  return decodeURIComponent(value.slice(STORAGE_PREFIX.length));
}
