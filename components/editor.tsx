/**
 * DOSYA: Not editörü (Notion'daki gibi yazı alanı)
 *
 * NE İŞE YARAR:
 *   BlockNote kütüphanesiyle bir not yazma alanı çizer. Boş satırda "/"
 *   yazınca blok menüsü açılır (başlık, madde imi, yapılacaklar, kod...),
 *   satırların solundaki noktalardan sürükleyip yerini değiştirebilirsin.
 *
 * ŞU AN:
 *   Sadece ekranda yazı yazılıyor, henüz hiçbir yere KAYDEDİLMİYOR.
 *   Kaydetmeyi bir sonraki adımda ekleyeceğiz. O yüzden bu bileşen iki şey
 *   alıyor, ileride işimize yarayacak:
 *     initialContent -> açılışta gösterilecek içerik (veritabanından gelecek)
 *     onChange       -> her değişiklikte çağrılır (kaydetmek için kullanacağız)
 *
 * NOT:
 *   "use client": editör tarayıcıda çalışır (tıklama, yazma, sürükleme).
 *   Menüler Türkçe olsun diye "tr" dil paketini veriyoruz.
 */
"use client"; 

import type { Block, PartialBlock } from "@blocknote/core";
import { tr } from "@blocknote/core/locales";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";

// Editörün görünümü (yazı tipi ve renkler). Bunlar olmazsa editör çirkin görünür.
import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";

type EditorProps = {
  initialContent?: PartialBlock[];
  onChange?: (blocks: Block[]) => void;
  // true ise sadece okunur: yazılamaz, menüler çıkmaz (görüntüleyiciler için).
  readOnly?: boolean;
};

export default function Editor({
  initialContent,
  onChange,
  readOnly = false,
}: EditorProps) {
  const editor = useCreateBlockNote({
    dictionary: tr,
    initialContent,
  });

  return (
    <BlockNoteView
      editor={editor}
      editable={!readOnly}
      onChange={() => onChange?.(editor.document)}
    />
  );
}
