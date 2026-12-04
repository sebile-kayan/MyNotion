/**
 * DOSYA: Editörü sadece tarayıcıda yükleyen kapı
 *
 * NE İŞE YARAR:
 *   Editör (editor.tsx), sayfa sunucuda hazırlanırken çalıştırılamaz çünkü
 *   tarayıcıya ait özelliklere ihtiyaç duyar. Bu dosya, "editörü sunucuda
 *   hazırlama, tarayıcıda yükle" der (ssr: false). Yüklenirken de
 *   "Editör yükleniyor..." yazısı görünür.
 *
 * NEREDE KULLANILIR:
 *   Sayfalarda doğrudan editor.tsx yerine BU dosya kullanılır.
 */
"use client";

import dynamic from "next/dynamic";

const Editor = dynamic(() => import("./editor"), {
  ssr: false,
  loading: () => <p className="text-zinc-400">Editör yükleniyor...</p>,
});

export default Editor;
