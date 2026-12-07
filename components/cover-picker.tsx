/**
 * DOSYA: Kapak seçici ("Kapak ekle" / "Kapağı değiştir" düğmesi ve paneli)
 *
 * NE İŞE YARAR:
 *   Düğmeye basınca küçük bir panel açılır, iki sekme var:
 *     "Hazır"        -> renk geçişlerinden birini seç.
 *     "Görsel yükle" -> kendi bilgisayarından bir resim yükle
 *                       (JPG, PNG, WEBP ya da GIF, en fazla 5 MB).
 *   Kapak varsa panelde ayrıca "Kapağı kaldır" düğmesi çıkar.
 *
 * NASIL ÇALIŞIR:
 *   - Hazır seçimde sadece "preset:okyanus" gibi bir yazı üretilir.
 *   - Yüklemede resim Supabase Storage'daki "covers" kutusuna, KENDİ
 *     klasörüne (<senin numaran>/<rastgele-ad>.png) gider ve herkese açık
 *     adresi kapak olarak kaydedilir.
 *   - Kapak değişince ya da kaldırılınca eski yüklenmiş görsel Storage'dan
 *     silinir (yer kaplamasın diye).
 *   Bu bileşen sayfayı kaydetmez, sadece seçimi onChange ile üst bileşene
 *   (page-editor.tsx) bildirir.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  COVER_PRESETS,
  PRESET_PREFIX,
  storagePathFromUrl,
} from "@/lib/covers";

const MAX_SIZE = 5 * 1024 * 1024; // 5 MB

// Kabul edilen dosya türleri ve uzantıları.
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

type CoverPickerProps = {
  value: string | null;
  onChange: (cover: string | null) => void;
  // Panelin düğmeye göre hangi yana açılacağı.
  align?: "left" | "right";
};

export default function CoverPicker({
  value,
  onChange,
  align = "left",
}: CoverPickerProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"preset" | "upload">("preset");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supabase] = useState(() => createClient());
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

  // Eski kapak yüklenmiş bir görselse Storage'dan sil. Başarısız olursa sorun değil.
  async function removeOldImage(oldValue: string | null) {
    const path = storagePathFromUrl(oldValue);
    if (path) await supabase.storage.from("covers").remove([path]);
  }

  function choose(next: string | null) {
    void removeOldImage(value);
    onChange(next);
    setOpen(false);
  }

  async function handleFile(file: File) {
    setError(null);

    const ext = EXTENSIONS[file.type];
    if (!ext) {
      setError("Sadece JPG, PNG, WEBP veya GIF yükleyebilirsin.");
      return;
    }
    if (file.size > MAX_SIZE) {
      setError("Dosya en fazla 5 MB olabilir.");
      return;
    }

    setBusy(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setBusy(false);
      setError("Oturum bulunamadı, sayfayı yenileyip tekrar dene.");
      return;
    }

    // Her kişinin kendi klasörü var: <kullanıcı numarası>/<rastgele-ad>.<uzantı>
    const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from("covers")
      .upload(path, file, { contentType: file.type, cacheControl: "31536000" });

    if (uploadError) {
      setBusy(false);
      setError("Yüklenemedi: " + uploadError.message);
      return;
    }

    const { data } = supabase.storage.from("covers").getPublicUrl(path);
    setBusy(false);
    choose(data.publicUrl);
  }

  const tabClass = (active: boolean) =>
    `flex-1 px-3 py-2 text-sm ${
      active
        ? "border-b-2 border-zinc-900 font-medium dark:border-zinc-100"
        : "text-zinc-500"
    }`;

  return (
    <div ref={box} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="rounded-md bg-white/80 px-2 py-1 text-sm text-zinc-600 hover:bg-white dark:bg-zinc-900/80 dark:text-zinc-300"
      >
        {value ? "Kapağı değiştir" : "🖼 Kapak ekle"}
      </button>

      {open && (
        <div
          className={`absolute top-full z-20 mt-2 w-80 overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-lg dark:border-zinc-700 dark:bg-zinc-950 ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          <div className="flex border-b border-zinc-200 dark:border-zinc-700">
            <button
              type="button"
              className={tabClass(tab === "preset")}
              onClick={() => setTab("preset")}
            >
              Hazır
            </button>
            <button
              type="button"
              className={tabClass(tab === "upload")}
              onClick={() => setTab("upload")}
            >
              Görsel yükle
            </button>
          </div>

          <div className="p-3">
            {tab === "preset" ? (
              <div className="grid grid-cols-4 gap-2">
                {COVER_PRESETS.map((p) => {
                  const selected = value === PRESET_PREFIX + p.key;
                  return (
                    <button
                      key={p.key}
                      type="button"
                      title={p.name}
                      aria-label={p.name}
                      onClick={() => choose(PRESET_PREFIX + p.key)}
                      style={{ background: p.css }}
                      className={`h-12 rounded-md ${
                        selected
                          ? "ring-2 ring-zinc-900 ring-offset-2 dark:ring-zinc-100"
                          : "hover:opacity-80"
                      }`}
                    />
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <label
                  className={`flex cursor-pointer items-center justify-center rounded-md border border-dashed border-zinc-300 px-3 py-6 text-sm text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900 ${
                    busy ? "pointer-events-none opacity-50" : ""
                  }`}
                >
                  {busy ? "Yükleniyor..." : "Bilgisayarından görsel seç"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    disabled={busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = ""; // aynı dosya tekrar seçilebilsin
                      if (file) void handleFile(file);
                    }}
                  />
                </label>
                <p className="text-xs text-zinc-500">
                  JPG, PNG, WEBP veya GIF. En fazla 5 MB. Geniş (yatay) görseller
                  daha güzel görünür.
                </p>
              </div>
            )}

            {error && (
              <p className="mt-2 text-sm text-red-600" role="alert">
                {error}
              </p>
            )}
          </div>

          {value && (
            <button
              type="button"
              onClick={() => choose(null)}
              className="w-full border-t border-zinc-200 px-3 py-2 text-left text-sm text-red-600 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
            >
              Kapağı kaldır
            </button>
          )}
        </div>
      )}
    </div>
  );
}
