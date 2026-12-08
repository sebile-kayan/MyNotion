/**
 * DOSYA: "Benim sayfalarım" başlığı (sürükleyip bırakınca en üst seviyeye taşır)
 *
 * NE İŞE YARAR:
 *   Menüdeki bir sayfayı sürükleyip bu başlığın üzerine bırakırsan sayfa,
 *   üst sayfasından ayrılıp en üst seviyeye çıkar. Geçerli bir sayfa
 *   sürüklenirken başlık vurgulanır. Taşıma işini move-provider.tsx yapar.
 */
"use client";

import { useState } from "react";
import { useMove } from "./move-provider";

export default function RootDropHeading({
  children,
}: {
  children: React.ReactNode;
}) {
  const move = useMove();
  const [over, setOver] = useState(false);

  return (
    <h2
      onDragOver={(e) => {
        if (!move.canDrop(null)) return;
        e.preventDefault(); // bırakmaya izin ver
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        move.dropOn(null);
      }}
      className={`mb-1 rounded px-2 py-0.5 text-xs font-semibold tracking-wide text-zinc-500 uppercase ${
        over ? "bg-blue-100 text-blue-700 dark:bg-blue-950" : ""
      }`}
    >
      {children}
    </h2>
  );
}
