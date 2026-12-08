/**
 * DOSYA: Menüdeki tek bir sayfa satırı (alt sayfalarıyla birlikte)
 *
 * NE İŞE YARAR:
 *   Soldaki menüde bir sayfanın satırını çizer ve altındaki sayfaları iç içe gösterir. Satırda:
 *     ▸ / ▾   -> alt sayfaları aç/kapat (alt sayfası varsa çıkar).
 *     +        -> bu sayfanın ALTINA yeni sayfa açar (üzerine gelince çıkar; sadece sayfayı düzenleyebilenlerde).
 *     Satırı sürükleyip başka bir satırın üzerine bırakınca o sayfanın altına
 *     taşınır (sadece sayfanın sahibi; taşıma işini move-provider.tsx yapar).
 *     ⋯        -> işlemler menüsü (üzerine gelince çıkar):
 *        "Taşı..."            -> sayfayı başka bir sayfanın altına taşımak için
 *                                liste açar (telefonda da çalışır).
 *        "Sayfayı sil"        -> sayfayı ve altındaki sayfaları siler. Sadece kurucu ve "Sahip" rolündekilerde görünür. Başkasının sayfasında "(herkesten)" yazar.
 *        "Listemden kaldır"   -> sadece SENİN üyeliğini siler, sayfa diğerleri için durur. Sadece sana doğrudan eklenmiş sayfalarda görünür (kurucuda yok).
 *   Üst sayfasına erişimin olmayan sayfada küçük "üstü gizli" etiketi çıkar.
 *   Silmeden önce onay sorar. Açık olan sayfa silinirse ana sayfaya dönülür.
 *   Sayfa silinince yüklediğin kapak resmi de Storage'dan silinir.
 * NOT:
 *   Asıl yetkiyi veritabanı kuralları (RLS) denetler; buradaki düğmeler sadece   kullanıcıya neyin yapılabileceğini gösterir.
 */
"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { createSubpage } from "@/app/actions";
import { storagePathFromUrl } from "@/lib/covers";
import { useMove } from "./move-provider";
import {
  containsPage,
  countDescendants,
  type PageNode,
} from "@/lib/page-tree";

type Props = {
  node: PageNode;
  userId: string;
  hint?: string; // satırın sağındaki küçük yazı (rol)
  depth?: number; // kaç seviye içeride (girinti için)
};

export default function SidebarItem({ node, userId, hint, depth = 0 }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const activeId = pathname.startsWith("/p/") ? pathname.slice(3) : null;
  const active = activeId === node.id;
  const hasChildren = node.children.length > 0;
  const hasActiveInside = !!activeId && containsPage(node, activeId);

  const [expanded, setExpanded] = useState(hasActiveInside);
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, startAdding] = useTransition();
  const [dropOver, setDropOver] = useState(false); // sürüklenen sayfa üzerimde mi
  const move = useMove();
  const row = useRef<HTMLDivElement>(null);
  const [supabase] = useState(() => createClient());

  // Açık sayfa bu satırın altına girdiyse satır kendiliğinden açılsın.
  // (Efekt yerine, değişimi çizim sırasında yakalıyoruz: React'in önerdiği yol.)
  const [wasInside, setWasInside] = useState(hasActiveInside);
  if (hasActiveInside !== wasInside) {
    setWasInside(hasActiveInside);
    if (hasActiveInside) setExpanded(true);
  }

  // Menü açıkken dışına tıklayınca ya da Esc'ye basınca kapat.
  useEffect(() => {
    if (!menuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (row.current && !row.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const canDelete = node.role === "owner";
  const canLeave = node.isMember && !node.isCreator;
  const canAdd = node.role !== "viewer";
  const canMove = node.role === "owner"; // taşıma: sadece sahip
  const name = node.title || "Başlıksız";

  // İşlem bitince: açık sayfa bu satırın içindeyse ana sayfaya dön, menüyü yenile.
  function done() {
    setMenuOpen(false);
    if (hasActiveInside) router.push("/");
    router.refresh();
  }

  async function deletePage() {
    const inner = countDescendants(node);
    const scope = node.isCreator ? "" : "HERKESTEN ";
    const extra = inner > 0 ? ` İçindeki ${inner} alt sayfa da silinecek.` : "";
    if (
      !window.confirm(
        `"${name}" sayfası ${scope}silinecek.${extra} Bu geri alınamaz. Devam edilsin mi?`
      )
    )
      return;
    setError(null);

    // Kapak yüklenmiş bir görselse, silmeden önce adresini al (sonra Storage'dan sileceğiz).
    const { data: before } = await supabase
      .from("pages")
      .select("cover_url")
      .eq("id", node.id)
      .maybeSingle();

    // .select() ile silinen satırı geri alıyoruz: boş gelirse silinememiştir.
    const { data, error: err } = await supabase
      .from("pages")
      .delete()
      .eq("id", node.id)
      .select("id");
    if (err || !data || data.length === 0) {
      setError("Silinemedi.");
      return;
    }

    // Kapak resmini sil. Sadece kendi yüklediğini silebiliriz; olmazsa sorun değil.
    const path = storagePathFromUrl(before?.cover_url ?? null);
    if (path) await supabase.storage.from("covers").remove([path]);

    done();
  }

  async function leavePage() {
    if (
      !window.confirm(
        `"${name}" sayfası senin listenden kalkacak. Sayfa diğer kişiler için durur. Devam edilsin mi?`
      )
    )
      return;
    setError(null);
    const { data, error: err } = await supabase
      .from("page_members")
      .delete()
      .eq("page_id", node.id)
      .eq("user_id", userId)
      .select("page_id");
    if (err || !data || data.length === 0) {
      setError("İşlem yapılamadı.");
      return;
    }
    done();
  }

  const hasMenu = canDelete || canLeave || canMove;
  // Üzerine gelince görünsün (menü açıkken hep görünür).
  const hoverBtn =
    "rounded px-1 text-zinc-500 hover:bg-zinc-300 dark:hover:bg-zinc-700 opacity-0 group-hover:opacity-100 focus:opacity-100";

  return (
    <li>
      <div ref={row} className="group relative">
        <div
          // Sahip ise satır sürüklenebilir; başka bir satıra bırakınca altına taşınır.
          draggable={canMove}
          onDragStart={(e) => {
            e.dataTransfer.setData("text/plain", node.id); // Firefox için gerekli
            e.dataTransfer.effectAllowed = "move";
            move.startDrag(node.id);
          }}
          onDragEnd={() => move.endDrag()}
          onDragOver={(e) => {
            if (!move.canDrop(node.id)) return;
            e.preventDefault(); // bırakmaya izin ver
            setDropOver(true);
          }}
          onDragLeave={(e) => {
            // Satırın içindeki alt öğelere geçerken titremesin.
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setDropOver(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDropOver(false);
            setExpanded(true);
            move.dropOn(node.id);
          }}
          className={`flex items-center rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-800 ${
            active ? "bg-zinc-200 dark:bg-zinc-800" : ""
          } ${dropOver ? "bg-blue-100 ring-1 ring-blue-400 dark:bg-blue-950" : ""}`}
          style={{ paddingLeft: depth * 12 }}
        >
          {/* Aç/kapat oku (alt sayfası yoksa boşluk bırak, hizalama bozulmasın). */}
          {hasChildren ? (
            <button
              type="button"
              aria-label={expanded ? "Alt sayfaları kapat" : "Alt sayfaları aç"}
              onClick={() => setExpanded((e) => !e)}
              className="w-5 shrink-0 py-1.5 text-xs text-zinc-500"
            >
              {expanded ? "▾" : "▸"}
            </button>
          ) : (
            <span className="w-5 shrink-0" />
          )}

          <Link
            href={`/p/${node.id}`}
            draggable={false} // bağlantı değil, satırın kendisi sürüklensin
            className="flex min-w-0 flex-1 items-center gap-2 py-1.5 pr-14 text-sm"
          >
            <span className="w-5 shrink-0 text-center">
              {node.icon ?? "📄"}
            </span>
            <span className="min-w-0 flex-1 truncate">{name}</span>
            {node.hiddenParent && (
              // Üst sayfasına erişimim yok: o sayfanın sahipleri bu sayfada da yetkili.
              <span
                title="Bu sayfa, erişimin olmayan bir sayfanın altında. O sayfanın sahipleri bu sayfada da yetkilidir."
                className="shrink-0 rounded bg-amber-100 px-1 text-[10px] text-amber-800 dark:bg-amber-950 dark:text-amber-300"
              >
                üstü gizli
              </span>
            )}
            {hint && (
              <span className="shrink-0 text-xs text-zinc-500">{hint}</span>
            )}
          </Link>
        </div>

        <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center gap-0.5">
          {canAdd && (
            <button
              type="button"
              aria-label="Alt sayfa ekle"
              title="Alt sayfa ekle"
              disabled={adding}
              onClick={() =>
                startAdding(async () => {
                  setExpanded(true);
                  await createSubpage(node.id);
                })
              }
              className={hoverBtn}
            >
              +
            </button>
          )}
          {hasMenu && (
            <button
              type="button"
              aria-label="Sayfa işlemleri"
              onClick={() => setMenuOpen((o) => !o)}
              className={menuOpen ? hoverBtn.replace("opacity-0", "opacity-100") : hoverBtn}
            >
              ⋯
            </button>
          )}
        </div>

        {menuOpen && (
          <div className="absolute top-full right-1 z-50 mt-1 w-52 overflow-hidden rounded-lg border border-zinc-200 bg-white text-sm shadow-lg dark:border-zinc-700 dark:bg-zinc-950">
            {canLeave && (
              <button
                type="button"
                onClick={() => void leavePage()}
                className="w-full px-3 py-2 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900"
              >
                Listemden kaldır
              </button>
            )}
            {canMove && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  move.openPicker(node.id);
                }}
                className="w-full px-3 py-2 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900"
              >
                Taşı...
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() => void deletePage()}
                className="w-full px-3 py-2 text-left text-red-600 hover:bg-zinc-50 dark:hover:bg-zinc-900"
              >
                {node.isCreator ? "Sayfayı sil" : "Sayfayı sil (herkesten)"}
              </button>
            )}
            {error && <p className="px-3 py-2 text-xs text-red-600">{error}</p>}
          </div>
        )}
      </div>

      {hasChildren && expanded && (
        <ul className="flex flex-col">
          {node.children.map((c) => (
            <SidebarItem key={c.id} node={c} userId={userId} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}
