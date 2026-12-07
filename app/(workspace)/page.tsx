/**
 * DOSYA: Ana sayfa (/)
 *  app/(workspace)/page.tsx = localhost:3000/  ANLAMINA GELİYOR
 *
 * NE İŞE YARAR:
 *   Giriş yapan kişinin gördüğü ilk sayfa. Sayfa listeleri, "Yeni sayfa" ve
 *   "Çıkış yap" artık solda menüde (components/sidebar.tsx). Burada sadece
 *   sade bir karşılama yazısı var.
 *
 * NOT:
 *   Giriş yapmamış biri bu sayfayı göremez, proxy.ts onu /login'e yollar.
 */
export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <p className="text-center text-zinc-500">
        Soldan bir sayfa seç ya da &quot;Yeni sayfa&quot; ile başla.
      </p>
    </main>
  );
}
