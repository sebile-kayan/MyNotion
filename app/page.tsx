/**
 * DOSYA: Ana sayfa (/)
 *  app = localhost:3000
 *  app/page.tsx= localhost:3000/  ANLAMINA GELİYOR
 * NE İŞE YARAR:
 *   Giriş yapan kişinin gördüğü ilk sayfa. "Merhaba, adın", "Çıkış yap",
 *   bir "Yeni sayfa" düğmesi ve kendi sayfalarının listesini gösterir.
 *   Bir sayfaya tıklayınca /p/<numara> adresinde açılır (editör orada).
 *
 * NOT:
 *   Giriş yapmamış biri bu sayfayı göremez, proxy.ts onu /login'e yollar.
 *   "Greeting" ve "PageList" ayrı parçalar, çünkü kullanıcıya özel veri
 *   çekerler ve bu yüzden sayfanın geri kalanından sonra yüklenirler
 *   (Suspense).
 */
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./login/actions";
import { createPage } from "./actions";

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

// Giriş yapan kişinin kendi sayfaları, en son değişen en üstte.
async function PageList() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: pages, error } = await supabase
    .from("pages")
    .select("id, title, icon, updated_at")
    .eq("owner_id", user!.id)
    .order("updated_at", { ascending: false });

  if (error) {
    return <p className="text-sm text-red-600">Sayfalar okunamadı: {error.message}</p>;
  }

  if (!pages || pages.length === 0) {
    return (
      <p className="text-sm text-zinc-500">
        Henüz sayfan yok. &quot;Yeni sayfa&quot; ile başla.
      </p>
    );
  }

  return (
    <ul className="flex w-full flex-col gap-1">
      {pages.map((p) => (
        <li key={p.id}>
          <Link
            href={`/p/${p.id}`}
            className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            <span className="w-5 text-center">{p.icon ?? "📄"}</span>
            <span>{p.title || "Başlıksız"}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">MyNotion</h1>
          <Suspense fallback={<p className="text-zinc-400">Yükleniyor...</p>}>
            <Greeting />
          </Suspense>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700"
          >
            Çıkış yap
          </button>
        </form>
      </div>

      <form action={createPage}>
        <button
          type="submit"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          + Yeni sayfa
        </button>
      </form>

      <Suspense fallback={<p className="text-zinc-400">Sayfalar yükleniyor...</p>}>
        <PageList />
      </Suspense>
    </main>
  );
}
