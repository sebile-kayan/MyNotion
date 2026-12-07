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
 */
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import PageEditor from "@/components/page-editor";

// Geçerli bir numara (UUID) biçimi. Saçma bir adres yazılırsa veritabanına hiç sormadan 404 ver.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function PageContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();

  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const { data: page } = await supabase
    .from("pages")
    .select("id, title, icon, cover_url, content")
    .eq("id", id)
    .maybeSingle();

  if (!page) notFound();

  return <PageEditor page={page} />;
}

export default function Page(props: PageProps<"/p/[id]">) {
  return (
    // Kenar boşluğu yok: kapak ekranın kenarından kenarına yayılabilsin diye.
    // Yazı alanının genişliğini ve kenar boşluklarını page-editor.tsx belirler.
    <main className="w-full flex-1">
      <div className="px-6 py-3">
        <Link href="/" className="text-sm text-zinc-500 hover:underline">
          ← Ana sayfa
        </Link>
      </div>
      <Suspense
        fallback={<p className="px-6 text-zinc-400">Sayfa yükleniyor...</p>}
      >
        <PageContent params={props.params} />
      </Suspense>
    </main>
  );
}
