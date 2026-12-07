/**
 * DOSYA: Menüdeki tek bir sayfa satırı ("⋯" işlemler menüsüyle)
 *
 * NE İŞE YARAR:
 *   Soldaki menüde bir sayfanın satırını çizer. Üzerine gelince sağda "⋯"
 *   çıkar, tıklayınca işlemler açılır:
 *     - "Sayfayı sil"         -> sayfayı siler. Sadece kurucu ve "Sahip"
 *                                rolündeki kişilerde görünür. Başkasının sana
 *                                eklediği sayfada "(herkesten)" yazar, kendi
 *                                sayfanda yazmaz.
 *     - "Listemden kaldır"    -> sadece SENİN üyeliğini siler, sayfa diğerleri
 *                                için durur. Sayfanın kurucusunda yoktur
 *                                (kurucu önce kuruculuğu devretmeli ya da sayfayı silmeli).
 *   İkisi de onay sorar. Açık olan sayfayı silersen/bırakırsan ana sayfaya
 *   döner. Sonunda menü yenilenir.
 *
 * NOT:
 *   Asıl yetkiyi veritabanı kuralları (RLS) denetler; buradaki düğmeler sadece
 *   kullanıcıya neyin yapılabileceğini gösterir.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Props = {
  page: { id: string; title: string; icon: string | null };
  hint?: string; // satırın sağındaki küçük yazı (rol)
  userId: string;
  canDelete: boolean;
  canLeave: boolean;
};

export default function SidebarItem({
  page,
  hint,
  userId,
  canDelete,
  canLeave,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLLIElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const [supabase] = useState(() => createClient());

  // Menü açıkken dışına tıklayınca ya da Esc'ye basınca kapat.
  useEffect(() => {
    if (!menuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) {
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

  // İşlem bitince: açık sayfa buysa ana sayfaya dön, menüyü yenile.
  function done() {
    setMenuOpen(false);
    if (pathname === `/p/${page.id}`) router.push("/");
    router.refresh();
  }

  async function deletePage() {
    if (
      !window.confirm(
        `"${page.title || "Başlıksız"}" sayfası ${
          canLeave ? "HERKESTEN " : ""
        }silinecek. Bu geri alınamaz. Devam edilsin mi?`
      )
    )
      return;
    setError(null);
    // .select() ile silinen satırı geri alıyoruz: boş gelirse silinememiştir.
    const { data, error: err } = await supabase
      .from("pages")
      .delete()
      .eq("id", page.id)
      .select("id");
    if (err || !data || data.length === 0) {
      setError("Silinemedi.");
      return;
    }
    done();
  }

  async function leavePage() {
    if (
      !window.confirm(
        `"${page.title || "Başlıksız"}" sayfası senin listenden kalkacak. Sayfa diğer kişiler için durur. Devam edilsin mi?`
      )
    )
      return;
    setError(null);
    const { data, error: err } = await supabase
      .from("page_members")
      .delete()
      .eq("page_id", page.id)
      .eq("user_id", userId)
      .select("page_id");
    if (err || !data || data.length === 0) {
      setError("İşlem yapılamadı.");
      return;
    }
    done();
  }

  const hasMenu = canDelete || canLeave;
  const active = pathname === `/p/${page.id}`;

  return (
    <li ref={box} className="group relative">
      <Link
        href={`/p/${page.id}`}
        className={`flex items-center gap-2 rounded-md px-2 py-1.5 pr-8 text-sm hover:bg-zinc-200 dark:hover:bg-zinc-800 ${
          active ? "bg-zinc-200 dark:bg-zinc-800" : ""
        }`}
      >
        <span className="w-5 shrink-0 text-center">{page.icon ?? "📄"}</span>
        <span className="min-w-0 flex-1 truncate">
          {page.title || "Başlıksız"}
        </span>
        {hint && <span className="shrink-0 text-xs text-zinc-500">{hint}</span>}
      </Link>

      {hasMenu && (
        <button
          type="button"
          aria-label="Sayfa işlemleri"
          onClick={() => setMenuOpen((o) => !o)}
          className={`absolute top-1/2 right-1 -translate-y-1/2 rounded px-1 text-zinc-500 hover:bg-zinc-300 dark:hover:bg-zinc-700 ${
            menuOpen ? "" : "opacity-0 group-hover:opacity-100 focus:opacity-100"
          }`}
        >
          ⋯
        </button>
      )}

      {menuOpen && (
        <div className="absolute top-full right-1 z-50 mt-1 w-48 overflow-hidden rounded-lg border border-zinc-200 bg-white text-sm shadow-lg dark:border-zinc-700 dark:bg-zinc-950">
          {canLeave && (
            <button
              type="button"
              onClick={() => void leavePage()}
              className="w-full px-3 py-2 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900"
            >
              Listemden kaldır
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => void deletePage()}
              className="w-full px-3 py-2 text-left text-red-600 hover:bg-zinc-50 dark:hover:bg-zinc-900"
            >
              {canLeave ? "Sayfayı sil (herkesten)" : "Sayfayı sil"}
            </button>
          )}
          {error && <p className="px-3 py-2 text-xs text-red-600">{error}</p>}
        </div>
      )}
    </li>
  );
}
