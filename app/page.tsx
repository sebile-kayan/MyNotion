/**
 * DOSYA: Ana sayfa (/)
 *  app = localhost:3000
 *  app/page.tsx= localhost:3000/  ANLAMINA GELİYOR
 * NE İŞE YARAR:
 *   Giriş yapan kişinin gördüğü ilk sayfa. Şu an "Merhaba, adın" yazar ve
 *   bir "Çıkış yap" düğmesi gösterir. İleride sayfa listesi ve editör
 *   buraya ya da buradan açılan sayfalara gelecek.
 *
 * NOT:
 *   Giriş yapmamış biri bu sayfayı göremez, proxy.ts onu /login'e yollar.
 *   "Greeting" ayrı bir parça, çünkü kullanıcıya özel veri çeker ve bu
 *   yüzden sayfanın geri kalanından sonra yüklenir (Suspense).
 */
import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./login/actions";

// Kullanıcıya özel veri (çerez) okuduğu için ayrı bir bileşen.
// Sayfa iskeleti hemen gelir, bu kısım hazır olunca dolar.
async function Greeting() {
  // Bu bileşen her istekte, giriş yapan kullanıcıya göre çalışmalı (önceden hazırlanamaz).
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Kayıtta tetikleyicinin oluşturduğu profil satırı.
  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, email")
    .eq("id", user!.id)
    .single();

  return (
    <p className="text-zinc-600 dark:text-zinc-400">
      Merhaba, {profile?.display_name ?? user?.email}
    </p>
  );
}

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
      <h1 className="text-3xl font-semibold">MyNotion</h1>
      <Suspense
        fallback={<p className="text-zinc-400">Yükleniyor...</p>}
      >
        <Greeting />
      </Suspense>
      <form action={signOut}>
        <button
          type="submit"
          className="rounded-md border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700"
        >
          Çıkış yap
        </button>
      </form>
    </main>
  );
}
