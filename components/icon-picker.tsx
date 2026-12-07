/**
 * DOSYA: Sayfa simgesi seçici (başlığın üstündeki emoji)
 *
 * NE İŞE YARAR:
 *   Notion'daki gibi: simge yokken "Simge ekle" yazısı görünür. Tıklayınca
 *   emoji paneli açılır, bir emoji seçince sayfanın simgesi olur. Simge
 *   varsa büyük gösterilir; tıklayınca panel açılır ve "Simgeyi kaldır"
 *   düğmesi çıkar.
 *
 * NASIL ÇALIŞIR:
 *   Bu bileşen kaydetme yapmaz. Seçilen emojiyi onChange ile üst bileşene
 *   (page-editor.tsx) bildirir, kaydetmeyi orası yapar.
 *
 * NOT:
 *   Emoji paneli büyük bir paket. Sayfa ilk açılırken yavaşlatmasın diye
 *   ancak panel açılınca yüklenir (dynamic). Panelin dışına tıklarsan ya da
 *   Esc'ye basarsan kapanır.
 */
"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

const EmojiPicker = dynamic(() => import("emoji-picker-react"), {
  ssr: false,
  loading: () => <p className="p-4 text-sm text-zinc-400">Yükleniyor...</p>,
});

type IconPickerProps = {
  value: string | null;
  onChange: (icon: string | null) => void;
};

export default function IconPicker({ value, onChange }: IconPickerProps) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // Panel açıkken: dışına tıklayınca ya da Esc'ye basınca kapat.
  useEffect(() => {
    if (!open) return;

    const onMouseDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={box} className="relative mb-2 inline-block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Sayfa simgesi"
        className={
          value
            ? "rounded-md p-1 text-7xl leading-none hover:bg-zinc-100/60 dark:hover:bg-zinc-900/60"
            : "rounded-md px-2 py-1 text-sm text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
        }
      >
        {value ?? "☺ Simge ekle"}
      </button>

      {open && (
        <div className="absolute top-full left-0 z-20 mt-2 overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-lg dark:border-zinc-700">
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
              className="w-full border-b border-zinc-200 px-3 py-2 text-left text-sm text-red-600 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
            >
              Simgeyi kaldır
            </button>
          )}
          <EmojiPicker
            onEmojiClick={(emoji) => {
              onChange(emoji.emoji);
              setOpen(false);
            }}
            width={320}
            height={380}
            lazyLoadEmojis
            searchPlaceholder="Emoji ara..."
            previewConfig={{ showPreview: false }}
          />
        </div>
      )}
    </div>
  );
}
