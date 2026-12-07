/**
 * DOSYA: Sol menü (sayfa listeleri)
 *
 * NE İŞE YARAR:
 *   Giriş yapan kişiye solda şunları gösterir:
 *     - "Merhaba, adın" ve "Yeni sayfa" düğmesi
 *     - BENİM SAYFALARIM: kendi oluşturduğun sayfalar (en son değişen üstte)
 *     - BENİMLE PAYLAŞILANLAR: başkalarının sana eklediği sayfalar, yanında rolün
 *     - "Çıkış yap"
 *   Her satırın "⋯" menüsü (sil / listemden kaldır) sidebar-item.tsx'te.
 *   Giriş yapmamış biri (ör. herkese açık linke bakan) için hiçbir şey çizmez.
 *
 * NOT:
 *   Kullanıcıya özel veri çektiği için sunucuda çalışır ve layout'ta
 *   Suspense içine konur. Aç/kapat kısmı sidebar-shell.tsx'te.
 *   Herkese açık sayfalar "Benimle paylaşılanlar"a girmez, çünkü onlara
 *   sadece linkle ulaşılır. Sadece sana özel olarak eklenenler listelenir.
 */
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/login/actions";
import { createPage } from "@/app/actions";
import SidebarShell from "./sidebar-shell";
import SidebarItem from "./sidebar-item";

const ROLE_LABELS: Record<string, string> = {
  owner: "Sahip",
  editor: "Düzenleyebilir",
  viewer: "Görüntüleyebilir",
};

type ListedPage = { id: string; title: string; icon: string | null };

export default async function Sidebar() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: mine }, { data: memberships }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("display_name")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("pages")
        .select("id, title, icon")
        .eq("owner_id", user.id)
        .order("updated_at", { ascending: false }),
      // Bana eklenen sayfalar. pages(...) ile sayfa bilgisini birlikte alıyoruz.
      supabase
        .from("page_members")
        .select("role, pages(id, title, icon)")
        .eq("user_id", user.id),
    ]);

  // Birleştirilen sayfa bazen tek nesne, bazen liste gelebilir: ikisini de karşıla.
  const shared = (memberships ?? []).flatMap((m) => {
    const p = (Array.isArray(m.pages) ? m.pages[0] : m.pages) as
      | ListedPage
      | null
      | undefined;
    return p ? [{ page: p, role: m.role as string }] : [];
  });

  return (
    <SidebarShell>
      <div className="flex flex-col gap-4 p-3 pt-3">
        <div className="pr-8">
          <p className="font-semibold">MyNotion</p>
          <p className="truncate text-sm text-zinc-500">
            {profile?.display_name ?? user.email}
          </p>
        </div>

        <form action={createPage}>
          <button
            type="submit"
            className="w-full rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
          >
            + Yeni sayfa
          </button>
        </form>

        <nav className="flex flex-col gap-4">
          <section>
            <h2 className="mb-1 px-2 text-xs font-semibold tracking-wide text-zinc-500 uppercase">
              Benim sayfalarım
            </h2>
            {mine && mine.length > 0 ? (
              <ul className="flex flex-col">
                {mine.map((p) => (
                  <SidebarItem
                    key={p.id}
                    page={p}
                    userId={user.id}
                    canDelete
                    canLeave={false}
                  />
                ))}
              </ul>
            ) : (
              <p className="px-2 text-sm text-zinc-500">Henüz sayfan yok.</p>
            )}
          </section>

          <section>
            <h2 className="mb-1 px-2 text-xs font-semibold tracking-wide text-zinc-500 uppercase">
              Benimle paylaşılanlar
            </h2>
            {shared.length > 0 ? (
              <ul className="flex flex-col">
                {shared.map(({ page, role }) => (
                  <SidebarItem
                    key={page.id}
                    page={page}
                    hint={ROLE_LABELS[role]}
                    userId={user.id}
                    canDelete={role === "owner"}
                    canLeave
                  />
                ))}
              </ul>
            ) : (
              <p className="px-2 text-sm text-zinc-500">
                Seninle paylaşılan sayfa yok.
              </p>
            )}
          </section>
        </nav>

        <form action={signOut} className="mt-auto">
          <button
            type="submit"
            className="w-full rounded-md border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700"
          >
            Çıkış yap
          </button>
        </form>
      </div>
    </SidebarShell>
  );
}
