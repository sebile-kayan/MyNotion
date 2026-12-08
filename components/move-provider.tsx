/**
 * DOSYA: Sayfa taşıma (menüdeki sürükle-bırak ve "Taşı..." penceresi)
 *
 * NE İŞE YARAR:
 *   Menüdeki bir sayfayı başka bir sayfanın ALTINA taşımayı sağlar. İki yolu var:
 *     1) Sürükle-bırak (bilgisayarda): satırı sürükleyip başka bir satırın
 *        üzerine bırak. "Benim sayfalarım" başlığına bırakırsan en üst seviyeye çıkar.
 *     2) "Taşı..." (her yerde, telefonda da): satırın "⋯" menüsünden açılır,
 *        listeden hedef sayfayı seçersin.
 *   Taşımadan önce onay sorar, çünkü sayfa yeni yerde yeni üst sayfanın
 *   paylaşımını miras alır (kimlerin görebildiği değişir). Onay penceresi bu
 *   yüzden kimlerin erişimi kaybedeceğini, kazanacağını ve rolünün değişeceğini
 *   önceden listeler (veritabanındaki preview_page_move fonksiyonu hesaplar).
 *
 * NASIL ÇALIŞIR:
 *   Menüdeki tüm bileşenler bu dosyanın içinde durur ve "useMove()" ile buradaki
 *   işlevleri kullanır. Kuralları:
 *     - Sadece sayfanın SAHİBİ taşıyabilir.
 *     - Hedef sayfada düzenleme yetkin olmalı (Görüntüleyen olduğun yere taşıyamazsın).
 *     - Sayfa kendi altına ya da kendi alt sayfalarının altına taşınamaz.
 *   Asıl denetimi veritabanı yapar (supabase/move.sql); buradaki kurallar sadece
 *   geçersiz yerleri baştan göstermemek içindir.
 */
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export type FlatPage = {
  id: string;
  parentId: string | null;
  title: string;
  icon: string | null;
  role: "owner" | "editor" | "viewer";
};

// Taşımadan önce veritabanının hesapladığı "erişimi değişen kişi" satırı.
// old_role boş = erişimi kazanır, new_role boş = erişimi kaybeder.
type AccessChange = {
  user_id: string;
  email: string | null;
  display_name: string | null;
  old_role: "owner" | "editor" | "viewer" | null;
  new_role: "owner" | "editor" | "viewer" | null;
  is_me: boolean;
};

const ROLE_LABELS = {
  owner: "Sahip",
  editor: "Düzenleyebilir",
  viewer: "Görüntüleyebilir",
};

type MoveApi = {
  startDrag: (id: string) => void;
  endDrag: () => void;
  // Sürüklenen sayfa bu hedefe (null = en üst seviye) bırakılabilir mi?
  canDrop: (targetId: string | null) => boolean;
  dropOn: (targetId: string | null) => void;
  openPicker: (id: string) => void;
};

const MoveContext = createContext<MoveApi | null>(null);

export function useMove(): MoveApi {
  const ctx = useContext(MoveContext);
  if (!ctx) throw new Error("useMove, MoveProvider içinde kullanılmalı");
  return ctx;
}

export default function MoveProvider({
  pages,
  children,
}: {
  pages: FlatPage[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const dragging = useRef<string | null>(null);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Onay penceresi: neyi nereye taşıyoruz ve kimlerin erişimi değişecek.
  // changes null ise önizleme henüz yükleniyor (ya da failed ise hesaplanamadı).
  const [confirmState, setConfirmState] = useState<{
    movingId: string;
    targetId: string | null;
    changes: AccessChange[] | null;
    failed: boolean;
    reason: string | null; // hesaplama başarısızsa veritabanının hata mesajı
  } | null>(null);

  const byId = useMemo(() => new Map(pages.map((p) => [p.id, p])), [pages]);

  // Bir sayfanın altındaki tüm sayfaların numaraları.
  function descendantsOf(id: string) {
    const result = new Set<string>();
    const stack = [id];
    while (stack.length > 0) {
      const current = stack.pop()!;
      for (const p of pages) {
        if (p.parentId === current && !result.has(p.id)) {
          result.add(p.id);
          stack.push(p.id);
        }
      }
    }
    return result;
  }

  function canMove(movingId: string, targetId: string | null) {
    const moving = byId.get(movingId);
    if (!moving || moving.role !== "owner") return false;
    if (targetId === null) return moving.parentId !== null;

    const target = byId.get(targetId);
    if (!target || target.role === "viewer") return false;
    if (targetId === movingId || moving.parentId === targetId) return false;
    return !descendantsOf(movingId).has(targetId);
  }

  // "Proje › Plan" gibi tam yol (aynı adlı sayfaları ayırt etmek için).
  function pathLabel(id: string) {
    const parts: string[] = [];
    const seen = new Set<string>();
    let current = byId.get(id);
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      parts.unshift(current.title || "Başlıksız");
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return parts.join(" › ");
  }

  // 1. adım: taşıma isteği. Önce "kimlerin erişimi değişir" önizlemesini
  // veritabanından alır ve onay penceresini açar. Henüz hiçbir şey taşınmaz.
  async function movePage(movingId: string, targetId: string | null) {
    if (!byId.get(movingId) || busy || confirmState) return;

    setPickerFor(null);
    setConfirmState({
      movingId,
      targetId,
      changes: null,
      failed: false,
      reason: null,
    });

    const { data, error: err } = await supabase.rpc("preview_page_move", {
      p_page_id: movingId,
      p_new_parent: targetId,
    });
    setConfirmState((s) =>
      s && s.movingId === movingId
        ? {
            ...s,
            changes: err ? null : (data as AccessChange[]),
            failed: !!err,
            reason: err?.message ?? null,
          }
        : s
    );
  }

  // 2. adım: onay penceresinde "Taşı"ya basılınca gerçekten taşı.
  async function confirmMove() {
    if (!confirmState || busy) return;
    const { movingId, targetId } = confirmState;

    setBusy(true);
    const { error: err } = await supabase
      .from("pages")
      .update({ parent_id: targetId })
      .eq("id", movingId);
    setBusy(false);
    setConfirmState(null);

    if (err) {
      window.alert("Taşınamadı: " + err.message);
      return;
    }
    router.refresh();
  }

  const api: MoveApi = {
    startDrag: (id) => {
      dragging.current = id;
    },
    endDrag: () => {
      dragging.current = null;
    },
    canDrop: (targetId) =>
      dragging.current !== null && canMove(dragging.current, targetId),
    dropOn: (targetId) => {
      const id = dragging.current;
      dragging.current = null;
      if (id && canMove(id, targetId)) void movePage(id, targetId);
    },
    openPicker: (id) => {
      setFilter("");
      setError(null);
      setPickerFor(id);
    },
  };

  // "Taşı..." ve onay pencereleri açıkken Esc ile kapansın.
  const anyOpen = pickerFor !== null || confirmState !== null;
  useEffect(() => {
    if (!anyOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPickerFor(null);
        setConfirmState(null);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [anyOpen]);

  // Onay penceresinin içeriği.
  const confirming = confirmState ? byId.get(confirmState.movingId) : undefined;
  const lost = confirmState?.changes?.filter((c) => !c.new_role) ?? [];
  const gained = confirmState?.changes?.filter((c) => !c.old_role) ?? [];
  const changed =
    confirmState?.changes?.filter((c) => c.old_role && c.new_role) ?? [];
  const personName = (c: AccessChange) =>
    (c.display_name ?? c.email ?? "Bilinmeyen") + (c.is_me ? " (sen)" : "");

  // Taşı penceresindeki seçenekler: geçerli hedefler (filtreye uyanlar).
  const moving = pickerFor ? byId.get(pickerFor) : undefined;
  const options = pickerFor
    ? pages
        .filter((p) => canMove(pickerFor, p.id))
        .map((p) => ({ page: p, label: pathLabel(p.id) }))
        .filter((o) => o.label.toLowerCase().includes(filter.trim().toLowerCase()))
        .sort((a, b) => a.label.localeCompare(b.label, "tr"))
    : [];
  const canGoRoot = pickerFor ? canMove(pickerFor, null) : false;

  return (
    <MoveContext.Provider value={api}>
      {children}

      {/* createPortal: pencereyi menünün içinde değil, sayfanın en dışında
          (document.body) çizer. Yoksa menünün katmanında kalıp sayfadaki
          öğelerin arkasına düşer. */}
      {pickerFor && moving && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center bg-black/40 p-4 pt-24"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPickerFor(null);
          }}
        >
          <div className="flex max-h-[70vh] w-full max-w-md flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-950">
            <div className="border-b border-zinc-200 p-3 dark:border-zinc-700">
              <p className="mb-2 text-sm font-medium">
                &quot;{moving.title || "Başlıksız"}&quot; sayfasını nereye taşıyalım?
              </p>
              <input
                autoFocus
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Sayfa ara..."
                className="w-full rounded-md border border-zinc-300 bg-transparent px-2 py-1 text-sm outline-none dark:border-zinc-700"
              />
            </div>

            <ul className="overflow-y-auto p-1">
              {canGoRoot && (
                <li>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void movePage(pickerFor, null)}
                    className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-900"
                  >
                    ⬆ En üst seviye (üst sayfasız)
                  </button>
                </li>
              )}
              {options.map(({ page, label }) => (
                <li key={page.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void movePage(pickerFor, page.id)}
                    className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-900"
                  >
                    <span>{page.icon ?? "📄"}</span>
                    <span className="truncate">{label}</span>
                  </button>
                </li>
              ))}
              {options.length === 0 && !canGoRoot && (
                <li className="px-3 py-2 text-sm text-zinc-500">
                  Taşınabilecek bir yer yok.
                </li>
              )}
            </ul>

            {error && (
              <p className="border-t border-zinc-200 p-3 text-sm text-red-600 dark:border-zinc-700">
                {error}
              </p>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* Onay penceresi: neyi nereye taşıyoruz ve kimlerin erişimi değişecek. */}
      {confirmState && confirming && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center bg-black/40 p-4 pt-24"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConfirmState(null);
          }}
        >
          <div className="flex max-h-[75vh] w-full max-w-md flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-950">
            <div className="overflow-y-auto p-4 text-sm">
              <p className="font-medium">
                &quot;{confirming.title || "Başlıksız"}&quot; sayfası{" "}
                {confirmState.targetId
                  ? `"${pathLabel(confirmState.targetId)}" altına`
                  : "en üst seviyeye"}{" "}
                taşınsın mı?
              </p>
              <p className="mt-1 text-zinc-500">
                Sayfa yeni yerdeki paylaşım ayarlarını miras alır. Sayfaya
                doğrudan eklenen kişiler etkilenmez.
              </p>

              {confirmState.changes === null && !confirmState.failed && (
                <p className="mt-3 text-zinc-500">
                  Erişimi değişenler hesaplanıyor...
                </p>
              )}
              {confirmState.failed && (
                <p className="mt-3 text-red-600">
                  Erişimi değişenler hesaplanamadı. İstersen yine de
                  taşıyabilirsin.
                  {confirmState.reason && (
                    <span className="mt-1 block text-xs break-words text-zinc-500">
                      Hata: {confirmState.reason}
                    </span>
                  )}
                </p>
              )}

              {confirmState.changes !== null && (
                <div className="mt-3 flex flex-col gap-3">
                  {lost.length > 0 && (
                    <div>
                      <p className="font-medium text-red-600">
                        Erişimi kaybedecekler ({lost.length})
                      </p>
                      <ul className="mt-1 list-disc pl-5">
                        {lost.map((c) => (
                          <li key={c.user_id}>
                            {personName(c)}{" "}
                            <span className="text-zinc-500">
                              (şu an: {ROLE_LABELS[c.old_role!]})
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {gained.length > 0 && (
                    <div>
                      <p className="font-medium text-green-600">
                        Erişim kazanacaklar ({gained.length})
                      </p>
                      <ul className="mt-1 list-disc pl-5">
                        {gained.map((c) => (
                          <li key={c.user_id}>
                            {personName(c)}{" "}
                            <span className="text-zinc-500">
                              ({ROLE_LABELS[c.new_role!]})
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {changed.length > 0 && (
                    <div>
                      <p className="font-medium">
                        Rolü değişecekler ({changed.length})
                      </p>
                      <ul className="mt-1 list-disc pl-5">
                        {changed.map((c) => (
                          <li key={c.user_id}>
                            {personName(c)}{" "}
                            <span className="text-zinc-500">
                              ({ROLE_LABELS[c.old_role!]} →{" "}
                              {ROLE_LABELS[c.new_role!]})
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {confirmState.changes.length === 0 && (
                    <p className="text-zinc-500">
                      Bu taşımayla kimsenin erişimi değişmiyor.
                    </p>
                  )}
                  {lost.some((c) => c.is_me) && (
                    <p className="text-red-600">
                      Dikkat: Bu taşımayla sen de sayfaya erişimini
                      kaybediyorsun, bu yüzden işlem reddedilebilir.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-zinc-200 p-3 dark:border-zinc-700">
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={busy || (confirmState.changes === null && !confirmState.failed)}
                onClick={() => void confirmMove()}
                className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
              >
                Taşı
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </MoveContext.Provider>
  );
}
