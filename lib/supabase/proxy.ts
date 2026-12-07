/**
 * DOSYA: Kapıdaki görevli (oturum kontrolü)
 *
 * NE İŞE YARAR:
 *   Biri bir sayfayı açmak istediğinde, sayfa gösterilmeden önce şunu sorar:
 *   "Bu kişi giriş yapmış mı?"
 *     - Giriş yapmamışsa  -> /login sayfasına gönderir
 *       (tek istisna: /p/... sayfaları, herkese açık linkler için).
 *     - Giriş yapmışsa ve /login'e gitmek istiyorsa -> ana sayfaya gönderir.
 *   Ayrıca giriş oturumunun süresi dolmadan yeniler, böylece sürekli
 *   tekrar giriş yapman gerekmez.
 *
 * KİM ÇAĞIRIR:
 *   Projenin ana klasöründeki proxy.ts, her istekte bu dosyayı çalıştırır.
 */
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Her istekte oturumu yeniler ve giriş yapmamışları /login'e yönlendirir.
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // getUser() oturumu Supabase sunucusuna sorarak doğrular (çereze körü körüne güvenmez).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isLoginPage = path.startsWith("/login");
  // Sayfa adresleri (/p/...) giriş yapmamışlara da açık: herkese açık
  // sayfaların linki girişsiz görülebilsin. Erişimi veritabanı kuralları (RLS) denetler.
  const isPageRoute = path.startsWith("/p/");

  if (!user && !isLoginPage && !isPageRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (user && isLoginPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return response;
}
