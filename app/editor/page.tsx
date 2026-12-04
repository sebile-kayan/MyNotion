/**
 * DOSYA: /editor deneme sayfası
 *
 * NE İŞE YARAR:
 *   Editörü ekranda denemek için geçici bir sayfa. Adres: /editor
 *   Henüz kaydetme yok; sayfayı yenilersen yazdıkların silinir.
 *   İleride gerçek sayfa ekranı (her notun kendi adresi) bunun yerine geçecek.
 */
import Editor from "@/components/editor-loader";

export default function EditorPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-6">
      <h1 className="mb-4 text-2xl font-semibold">Editör denemesi</h1>
      <Editor />
    </main>
  );
}
