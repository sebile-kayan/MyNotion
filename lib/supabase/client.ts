/**
 * DOSYA: Tarayıcıdan Supabase'e bağlanma
 *
 * NE İŞE YARAR:
 *   Ekranda çalışan (tarayıcıdaki) kodlar veritabanıyla konuşmak istediğinde
 *   bu dosyadaki createClient() fonksiyonunu kullanır.
 *
 * NE ZAMAN KULLANILIR:
 *   Editörde yazarken veritabanına kaydetme gibi, tarayıcıda olan işlerde.
 *   (Sayfa sunucuda hazırlanırken server.ts kullanılır.)
 */
import { createBrowserClient } from "@supabase/ssr";

// Tarayıcı tarafında Supabase'e bağlanan tek yer.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  );
}
