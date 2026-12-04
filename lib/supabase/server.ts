/**
 * DOSYA: Sunucudan Supabase'e bağlanma
 *
 * NE İŞE YARAR:
 *   Sayfa daha ekrana gelmeden, sunucuda hazırlanırken veritabanından veri
 *   okumak için kullanılır. "Giriş yapan kim?" sorusunu da buradan sorarız.
 *
 * NEDEN AYRI BİR DOSYA:
 *   Giriş bilgisi tarayıcının "çerez" denen küçük bir kutusunda durur.
 *   Sunucu bu kutuyu okuyup kullanıcıyı tanıyabilsin diye çerez okuma/yazma
 *   ayarı burada yapılır.
 *
 * NE ZAMAN KULLANILIR:
 *   Sayfalarda (page.tsx) ve giriş/çıkış işlemlerinde (actions.ts).
 */
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Sunucu tarafında (sayfalar, Server Action'lar) Supabase'e bağlanır.
// Giriş bilgisi çerezlerde durduğu için çerez okuma/yazma burada bağlanır.
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Sunucu bileşeninden çağrılırsa çerez yazılamaz.
            // Sorun değil: oturumu zaten proxy.ts yeniliyor.
          }
        },
      },
    }
  );
}
