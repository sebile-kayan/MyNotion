/**
 * DOSYA: Sayfa editörü (kapak + simge + başlık + not alanı + otomatik kaydetme)
 *
 * NE İŞE YARAR:
 *   Bir notun kapağını, simgesini, başlığını ve içeriğini ekranda gösterir.
 *   Kapak ve simge seçicileri ayrı bileşenlerdir (cover-picker, icon-picker),
 *   seçimi buraya bildirirler, kaydetmeyi burası yapar. Sen yazdıkça
 *   değişiklikleri biriktirir, yazmayı bıraktıktan yaklaşık 1 saniye sonra
 *   veritabanına (pages tablosu) kaydeder. Sağ üstte durum yazar:
 *   "Kaydediliyor...", "Kaydedildi" ya da "Kaydedilemedi".
 *
 * GÖRÜNÜM (Notion gibi):
 *   - Kapak, ekranın kenarından kenarına yatay yayılır.
 *   - Simge (emoji) kapağın alt kenarına yarı yarıya taşar.
 *   - Başlık ve yazı alanı ortada, dar bir sütundadır (max-w-3xl).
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
import { useRouter } from "next/navigation";
import type { Block, PartialBlock } from "@blocknote/core";
import Editor from "./editor-loader";
import IconPicker from "./icon-picker";
import CoverPicker from "./cover-picker";
import ShareDialog from "./share-dialog";
import { coverBackground } from "@/lib/covers";
import { createClient } from "@/lib/supabase/client";

type PageData = {
  id: string;
  title: string;
  icon: string | null;
  cover_url: string | null;
  content: PartialBlock[] | null;
  is_public: boolean;
};

type SaveStatus = "saved" | "saving" | "error";

// Yazmayı bıraktıktan kaç milisaniye sonra kaydedilsin.
const SAVE_DELAY = 1000;

type Changes = {
  title?: string;
  content?: Block[];
  icon?: string | null;
  cover_url?: string | null;
};

export type PageRole = "owner" | "editor" | "viewer";

export default function PageEditor({
  page,
  role,
  isCreator,
}: {
  page: PageData;
  role: PageRole;
  isCreator: boolean;
}) {
  const router = useRouter();
  // Görüntüleyici hiçbir şeyi değiştiremez.
  const readOnly = role === "viewer";
  const [title, setTitle] = useState(page.title);
  const [icon, setIcon] = useState(page.icon);
  const [cover, setCover] = useState(page.cover_url);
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
    } else {
      if (Object.keys(pending.current).length === 0) setStatus("saved");
      // Başlık ya da simge değiştiyse soldaki menü de güncellensin.
      // (İçerik değişince yenilemiyoruz, gereksiz olur.)
      if ("title" in changes || "icon" in changes) router.refresh();
    }
  }, [supabase, page.id, router]);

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

  // Kaydedilmiş kapak değerini CSS arka planına çevir (geçersizse null).
  const coverCss = coverBackground(cover);
  const onCoverChange = (next: string | null) => {
    setCover(next);
    schedule({ cover_url: next });
  };

  return (
    <div>
      {/* Durum yazısı: ekranın sağ üstünde sabit durur. */}
      <div className="fixed top-3 right-4 z-30 flex items-center gap-3 rounded-md bg-white/80 px-2 py-0.5 dark:bg-zinc-950/80">
        {role === "owner" && (
          <ShareDialog
            pageId={page.id}
            initialPublic={page.is_public}
            isCreator={isCreator}
          />
        )}
        <span
          className={
            status === "error"
              ? "text-sm text-red-600"
              : "text-sm text-zinc-500"
          }
        >
          {readOnly ? "Sadece okuma" : statusText}
        </span>
      </div>

      {/* Kapak: ekranın kenarından kenarına. Düğme, yazı sütununun sağ hizasında. */}
      {coverCss && (
        <div
          className="relative h-48 w-full sm:h-64"
          style={{ background: coverCss }}
        >
          {!readOnly && (
            <div className="absolute inset-x-0 bottom-3">
              <div className="mx-auto flex w-full max-w-3xl justify-end px-6">
                <CoverPicker
                  value={cover}
                  onChange={onCoverChange}
                  align="right"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Yazı sütunu: ortada ve dar. */}
      <div className="mx-auto w-full max-w-3xl px-6 pb-24">
        {!coverCss && !readOnly && (
          <div className="mt-2 mb-2">
            <CoverPicker value={cover} onChange={onCoverChange} />
          </div>
        )}

        {/* Kapak varsa simge yukarı kayar ve kapağın üstüne taşar (z-10: kapağın önünde). */}
        <div className={coverCss ? "relative z-10 -mt-10" : ""}>
          {readOnly ? (
            icon && <div className="mb-2 p-1 text-7xl leading-none">{icon}</div>
          ) : (
            <IconPicker
              value={icon}
              onChange={(next) => {
                setIcon(next);
                schedule({ icon: next });
              }}
            />
          )}
        </div>

        <input
          value={title}
          readOnly={readOnly}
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
          readOnly={readOnly}
          onChange={(blocks) => schedule({ content: blocks })}
        />
      </div>
    </div>
  );
}
