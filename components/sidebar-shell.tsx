/**
 * DOSYA: Sol menünün kabuğu (aç/kapat düğmesi)
 *
 * NE İŞE YARAR:
 *   Sol menüyü açıp kapatır. Menünün içeriğini (sayfa listeleri) sidebar.tsx hazırlar ve buraya "children" olarak verir. Bu dosya sadece kabuktur:
 *   "‹" düğmesiyle menü kapanır, kapalıyken köşede küçük bir "☰" düğmesi kalır.
 *
 * NOT:
 *   Dar ekranlarda (telefon gibi) menü kapalı başlar, geniş ekranda açık başlar.
 *   Açılışta ekran genişliğini tarayıcıda ölçtüğümüz için bu dosya "use client" (tarayıcıda çalışır).
 */
"use client";

import { useState, useSyncExternalStore } from "react";

// Ekran geniş mi (768px ve üstü)? Tarayıcıdan okunur, boyut değişince güncellenir.
const WIDE = "(min-width: 768px)";
function subscribeWide(callback: () => void) {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

export default function SidebarShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const isWide = useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE).matches,
    () => true // sunucuda geniş say
  );

  // Kullanıcı düğmeye basana kadar ekran genişliğine göre karar verilir:
  // geniş ekranda açık, dar ekranda kapalı.
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? isWide;
  const setOpen = (value: boolean) => setChosen(value);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Menüyü aç"
        className="fixed top-3 left-3 z-40 rounded-md bg-white/80 px-2 py-1 text-zinc-600 hover:bg-zinc-100 dark:bg-zinc-950/80 dark:text-zinc-300 dark:hover:bg-zinc-900"
      >
        ☰
      </button>
    );
  }

  return (
    <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
      <button
        type="button"
        onClick={() => setOpen(false)}
        aria-label="Menüyü kapat"
        className="absolute top-3 right-3 rounded-md px-2 text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800"
      >
        ‹
      </button>
      {children}
    </aside>
  );
}
