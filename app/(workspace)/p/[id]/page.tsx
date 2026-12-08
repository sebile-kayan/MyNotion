/**
 * DOSYA: Tek bir notun sayfası (/p/<numara>)
 *
 * NE İŞE YARAR:
 *   Her notun kendi adresi olur. Örnek: /p/3f2a...-... Bu dosya adresteki
 *   numarayı alır, o sayfayı veritabanından okur ve editörle birlikte
 *   gösterir.
 *
 * NASIL ÇALIŞIR:
 *   - Klasör adındaki [id] köşeli parantezi "buraya her şey gelebilir"
 *     demektir. Adresteki numara "id" olarak elimize geçer.
 *   - Sayfayı okurken veritabanı kuralları (RLS) devrede: izni olmayan
 *     birine sayfa hiç dönmez ve "bulunamadı" görür.
 *   - Numara geçersizse ya da sayfa yoksa 404 (bulunamadı) gösterilir.
 *     Giriş yapmamış biri için sayfa görünmüyorsa giriş sayfasına yollanır.
 *   - Bakan kişinin rolü burada belirlenir (owner / editor / viewer) ve
 *     editöre verilir: görüntüleyici sadece okuyabilir. Rol, üst sayfalardan  da miras alınır (veritabanındaki page_role fonksiyonu hesaplar).
 *   - Üstte yol göstergesi var (Ana sayfa › Üst sayfa › ...).
 */
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import PageEditor, { type PageRole } from "@/components/page-editor";

// Geçerli bir numara (UUID) biçimi. Saçma bir adres yazılırsa veritabanına hiç sormadan 404 ver.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function PageContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();

  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: page } = await supabase
    .from("pages")
    .select("id, owner_id, is_public, title, icon, cover_url, content")
    .eq("id", id)
    .maybeSingle();

  if (!page) {
    // Giriş yapmamışsa belki giriş yapınca görebilir: girişe gönder.
    if (!user) redirect("/login");
    notFound();
  }

  // Rolü veritabanına sor: bu sayfada ya da üst sayfalarında bana verilen en
  // yüksek rol (kurucu = owner). Hiçbiri yoksa (herkese açık sayfa) görüntüleyici.
  // Giriş yapmamış kişi için sormuyoruz.
  let role: PageRole = "viewer";
  if (user) {
    const { data } = await supabase.rpc("page_role", { p_page_id: id });
    if (data === "owner" || data === "editor" || data === "viewer") role = data;
  }

  const { owner_id: _ownerId, ...pageData } = page;
  void _ownerId;

  // Kuruculuk (tek kişi) ile "Sahip" rolü farklı şeyler: devretme sadece kurucuda.
  const isCreator = !!user && page.owner_id === user.id;

  return <PageEditor page={pageData} role={role} isCreator={isCreator} />;
}

// Yol göstergesi: "← Ana sayfa › 📁 Proje › 📄 Plan". Sadece sayfanın üst
// sayfalarını gösterir (ve sadece benim erişebildiklerimi). Giriş yapmamış
// biri için sadece "Ana sayfa" bağlantısı kalır.
async function Crumbs({ params }: { params: Promise<{ id: string }> }) {
  await connection();

  const { id } = await params;
  const home = (
    <Link href="/" className="hover:underline">
      ← Ana sayfa
    </Link>
  );
  if (!UUID.test(id)) return home;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return home;

  const { data } = await supabase.rpc("get_page_ancestors", {
    p_page_id: id,
  });
  const ancestors = (data ?? []) as {
    id: string;
    title: string;
    icon: string | null;
  }[];

  return (
    <>
      {home}
      {ancestors.map((a) => (
        <span key={a.id} className="flex items-center gap-2">
          <span>›</span>
          <Link href={`/p/${a.id}`} className="hover:underline">
            {a.icon ?? "📄"} {a.title || "Başlıksız"}
          </Link>
        </span>
      ))}
    </>
  );
}

export default function Page(props: PageProps<"/p/[id]">) {
  return (
    // Kenar boşluğu yok: kapak ekranın kenarından kenarına yayılabilsin diye.
    // Yazı alanının genişliğini ve kenar boşluklarını page-editor.tsx belirler.
    <main className="w-full flex-1">
      <div className="flex flex-wrap items-center gap-2 px-6 py-3 pr-40 text-sm text-zinc-500">
        <Suspense
          fallback={<span className="text-zinc-400">← Ana sayfa</span>}
        >
          <Crumbs params={props.params} />
        </Suspense>
      </div>
      <Suspense
        fallback={<p className="px-6 text-zinc-400">Sayfa yükleniyor...</p>}
      >
        <PageContent params={props.params} />
      </Suspense>
    </main>
  );
}
