/**
 * DOSYA: Kapının kendisi (her isteği yakalayan dosya)
 *
 * NE İŞE YARAR:
 *   Next.js, bu dosyayı sitenin her sayfa isteğinden ÖNCE çalıştırır.
 *   Biz de burada asıl işi lib/supabase/proxy.ts dosyasına devrediyoruz
 *   (giriş yapmış mı kontrolü).
 *
 * NOT:
 *   Dosyanın adı "proxy.ts" olmak ZORUNDA ve proje ana klasöründe durmalı.
 *   Next.js bu adı arar. (Eski sürümlerde adı middleware.ts idi.)
 *   Alttaki "matcher", görseller gibi dosyalarda çalışmasın diye ayardır.
 */
import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Statik dosyaları ve görselleri hariç tut, geri kalan her sayfada çalış.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
