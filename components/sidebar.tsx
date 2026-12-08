/**
 * DOSYA: Sol menü (sayfa listeleri)
 *
 * NE İŞE YARAR:
 *   Giriş yapan kişiye solda şunları gösterir:
 *     - "Merhaba, adın" ve "Yeni sayfa" düğmesi
 *     - BENİM SAYFALARIM: kendi oluşturduğun sayfalar (en son değişen üstte)
 *     - BENİMLE PAYLAŞILANLAR: başkalarının sana eklediği sayfalar, yanında rolün
 *     Sayfalar iç içe (ağaç) gösterilir: bir sayfanın altındaki sayfalar okla açılır. Ağacı lib/page-tree.ts hazırlar.
 *     Sayfaları sürükleyip taşımak için listeler move-provider.tsx içine sarılır.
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
import MoveProvider, { type FlatPage } from "./move-provider";
import RootDropHeading from "./sidebar-root-drop";
import { buildTree, type MyPageRow } from "@/lib/page-tree";

const ROLE_LABELS: Record<string, string> = {
  owner: "Sahip",
  editor: "Düzenleyebilir",
  viewer: "Görüntüleyebilir",
};

export default async function Sidebar() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: rows }] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle(),
    // Erişebildiğim tüm sayfalar (kendi sayfalarım + bana ya da üst sayfalarına paylaşılanlar), alt sayfalar dahil. Ağaca aşağıda çeviriyoruz.
    supabase.rpc("get_my_pages"),
  ]);

  const pageRows = (rows ?? []) as MyPageRow[];
  const { mine, shared } = buildTree(pageRows, user.id);

  // Taşıma işlemi için düz liste (hedef seçerken ve geçerlilik denetlerken lazım).
  const flatPages: FlatPage[] = pageRows.map((r) => ({
    id: r.id,
    parentId: r.parent_id,
    title: r.title,
    icon: r.icon,
    role: r.role,
  }));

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

        <MoveProvider pages={flatPages}>
        <nav className="flex flex-col gap-4">
          <section>
            <RootDropHeading>Benim sayfalarım</RootDropHeading>
            {mine.length > 0 ? (
              <ul className="flex flex-col">
                {mine.map((n) => (
                  <SidebarItem key={n.id} node={n} userId={user.id} />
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
                {shared.map((n) => (
                  <SidebarItem
                    key={n.id}
                    node={n}
                    userId={user.id}
                    hint={ROLE_LABELS[n.role]}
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
        </MoveProvider>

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
