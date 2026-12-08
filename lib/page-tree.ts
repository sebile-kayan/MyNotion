/**
 * DOSYA: Sayfa ağacı (menüdeki iç içe liste için)
 *
 * NE İŞE YARAR:
 *   Veritabanından gelen düz sayfa listesini (her sayfada "üstü kim" bilgisi
 *   var) iç içe bir ağaca çevirir:
 *     Proje
 *       ├─ Plan
 *       └─ Toplantı
 *   Menü bu ağacı çizer.
 *
 * NOT:
 *   Bir sayfanın üst sayfasına erişimim yoksa (listede yoksa) o sayfa
 *   "kök" olur, yani ağacın en üstünde görünür.
 */

// Veritabanından (get_my_pages) gelen tek satır.
export type MyPageRow = {
  id: string;
  parent_id: string | null;
  owner_id: string;
  title: string;
  icon: string | null;
  role: "owner" | "editor" | "viewer";
  is_member: boolean;
};

export type PageNode = {
  id: string;
  title: string;
  icon: string | null;
  role: "owner" | "editor" | "viewer";
  isCreator: boolean; // sayfayı ilk oluşturan ben miyim
  isMember: boolean; // doğrudan üye olarak eklenmişim (listemden kaldırabilirim)
  // Sayfanın bir üst sayfası var ama o sayfaya benim erişimim yok. Bu yüzden
  // menüde en üstte görünür; üst sayfasının sahipleri bu sayfada da yetkilidir.
  hiddenParent: boolean;
  children: PageNode[];
};

// Düz listeyi ağaca çevir. Kök sayfalar "mine" ve "shared" diye ikiye ayrılır:
// mine = ilk oluşturanı ben olan kökler, shared = geri kalanlar.
export function buildTree(rows: MyPageRow[], myId: string) {
  const nodes = new Map<string, PageNode>();
  for (const r of rows) {
    nodes.set(r.id, {
      id: r.id,
      title: r.title,
      icon: r.icon,
      role: r.role,
      isCreator: r.owner_id === myId,
      isMember: r.is_member,
      hiddenParent: false,
      children: [],
    });
  }

  const mine: PageNode[] = [];
  const shared: PageNode[] = [];

  // rows zaten "en son değişen önce" sıralı geliyor, o sırayı koruyoruz.
  for (const r of rows) {
    const node = nodes.get(r.id)!;
    const parent = r.parent_id ? nodes.get(r.parent_id) : undefined;
    if (parent) {
      parent.children.push(node);
      continue;
    }
    // Üst sayfası var ama listemde yok: erişimim olmayan bir sayfanın altında.
    if (r.parent_id) node.hiddenParent = true;
    if (node.isCreator) mine.push(node);
    else shared.push(node);
  }

  return { mine, shared };
}

// Bir sayfanın altındaki tüm sayfa sayısı (silme onayında göstermek için).
export function countDescendants(node: PageNode): number {
  return node.children.reduce((n, c) => n + 1 + countDescendants(c), 0);
}

// Bu sayfanın altında (kendisi dahil) verilen numaralı sayfa var mı?
export function containsPage(node: PageNode, id: string): boolean {
  return node.id === id || node.children.some((c) => containsPage(c, id));
}
