/**
 * DOSYA: Çalışma alanı çerçevesi (solda menü, sağda sayfa)
 *
 * NE İŞE YARAR:
 *   Ana sayfa (/) ve not sayfaları (/p/...) bu klasörde durur ve hepsi bu
 *   çerçevenin içinde açılır: solda sayfa listesi menüsü, sağda sayfanın kendisi.
 *   /login bu klasörün dışında olduğu için menü orada çıkmaz.
 *
 * NOT:
 *   "(workspace)" parantezli klasör adresi değiştirmez: adres yine / ve /p/...
 *   Menü giriş yapmamış biri için kendini göstermez (sidebar.tsx içinde).
 */
import { Suspense } from "react";
import Sidebar from "@/components/sidebar";

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-1">
      <Suspense fallback={null}>
        <Sidebar />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
