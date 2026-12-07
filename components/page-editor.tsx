/**
 * DOSYA: Sayfa editörü (başlık + not alanı + otomatik kaydetme)
 *
 * NE İŞE YARAR:
 *   Bir notun simgesini, başlığını ve içeriğini ekranda gösterir. Sen yazdıkça
 *   değişiklikleri biriktirir, yazmayı bıraktıktan yaklaşık 1 saniye sonra
 *   veritabanına (pages tablosu) kaydeder. Sağ üstte durum yazar:
 *   "Kaydediliyor...", "Kaydedildi" ya da "Kaydedilemedi".
 *
 * NEDEN BİR SANİYE BEKLİYORUZ:
 *   Her tuşa basışta veritabanına gitmek gereksiz ve yavaş. Biraz bekleyip
 *   toplu kaydediyoruz (buna "debounce" denir).
 *
 * KAYIP OLMASIN DİYE:
 *   Sayfadan ayrılırken ya da sekmeyi gizlerken bekleyen değişiklik hemen
 *   kaydedilir.
 *
 * NOT:
 *   "use client": tarayıcıda çalışır. Kaydı doğrudan tarayıcıdan yapıyoruz,
 *   yetkiyi veritabanı kuralları (RLS) denetler: sahip ya da editor ise
 *   kaydedilir, viewer ise "Kaydedilemedi" olur.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Block, PartialBlock } from "@blocknote/core";
import Editor from "./editor-loader";
import IconPicker from "./icon-picker";
import { createClient } from "@/lib/supabase/client";

type PageData = {
  id: string;
  title: string;
  icon: string | null;
  content: PartialBlock[] | null;
};

type SaveStatus = "saved" | "saving" | "error";

// Yazmayı bıraktıktan kaç milisaniye sonra kaydedilsin.
const SAVE_DELAY = 1000;

type Changes = { title?: string; content?: Block[]; icon?: string | null };

export default function PageEditor({ page }: { page: PageData }) {
  const [title, setTitle] = useState(page.title);
  const [icon, setIcon] = useState(page.icon);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [supabase] = useState(() => createClient());

  // Henüz kaydedilmemiş değişiklikler ve bekleme sayacı.
  const pending = useRef<Changes>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Bekleyen değişiklikleri hemen veritabanına yaz.
  const flush = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const changes = pending.current;
    if (Object.keys(changes).length === 0) return;

    pending.current = {};
    setStatus("saving");

    const { error } = await supabase
      .from("pages")
      .update(changes)
      .eq("id", page.id);

    if (error) {
      // Başarısız olursa değişiklikleri geri koy ki bir sonraki sefer yeniden denensin.
      pending.current = { ...changes, ...pending.current };
      setStatus("error");
    } else if (Object.keys(pending.current).length === 0) {
      setStatus("saved");
    }
  }, [supabase, page.id]);

  // Yeni bir değişikliği biriktir ve kaydetmeyi 1 saniye sonraya ertele.
  const schedule = useCallback(
    (change: Changes) => {
      pending.current = { ...pending.current, ...change };
      setStatus("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY);
    },
    [flush]
  );

  // Sekme gizlenirken ya da sayfadan çıkarken bekleyeni hemen kaydet.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      void flush();
    };
  }, [flush]);

  const statusText =
    status === "saving"
      ? "Kaydediliyor..."
      : status === "error"
        ? "Kaydedilemedi"
        : "Kaydedildi";

  return (
    <div>
      <div className="mb-2 flex justify-end">
        <span
          className={
            status === "error"
              ? "text-sm text-red-600"
              : "text-sm text-zinc-400"
          }
        >
          {statusText}
        </span>
      </div>

      <IconPicker
        value={icon}
        onChange={(next) => {
          setIcon(next);
          schedule({ icon: next });
        }}
      />

      <input
        value={title}
        onChange={(e) => {
          setTitle(e.target.value);
          schedule({ title: e.target.value });
        }}
        placeholder="Başlıksız"
        className="mb-4 w-full bg-transparent text-4xl font-bold outline-none placeholder:text-zinc-400"
      />

      <Editor
        // BlockNote boş bir liste ile açılamaz, içerik yoksa hiç vermiyoruz.
        initialContent={
          page.content && page.content.length > 0 ? page.content : undefined
        }
        onChange={(blocks) => schedule({ content: blocks })}
      />
    </div>
  );
}
