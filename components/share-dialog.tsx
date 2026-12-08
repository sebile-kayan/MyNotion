/**
 * DOSYA: Paylaş penceresi ("Paylaş" düğmesi ve açılan panel)
 *
 * NE İŞE YARAR:
 *   Sadece sayfanın SAHİBİNE gösterilir. Panelde üç şey var:
 *     1) Kişi ekle: e-postayı yaz, rolü seç (Görüntüleyebilir / Düzenleyebilir
 *        / Sahip), "Ekle"ye bas.
 *     2) Üye listesi: kimler erişebiliyor. Rolü değiştirebilir ya da kişiyi
 *        kaldırabilirsin. Üst sayfadan gelenler "üst sayfadan: <ad>" yazar
 *        ve burada değiştirilemez (üst sayfanın Paylaş penceresinden yapılır).
 *        Erişimin geldiği üst sayfaya senin erişimin yoksa adı gösterilmez,
 *        "erişimin olmayan bir üst sayfadan" yazar. Sayfayı ilk oluşturan "Kurucu" olarak en üstte durur,
 *        değiştirilemez ve kaldırılamaz.
 *     3) Herkese açık link: açarsan linki bilen herkes (giriş yapmadan da)
 *        sayfayı SADECE OKUYABİLİR.
 *
 * NASIL ÇALIŞIR:
 *   - E-posta ile arama: find_user_by_email (tam eşleşme gerekir).
 *   - Üye listesi: get_page_members (sadece sahip görebilir).
 *   - Kurucu "Kurucu yap" ile kuruculuğu bir üyeye devredebilir
 *     (transfer_page_ownership). Her sayfanın tek kurucusu vardır; eski kurucu
 *     "Sahip" olarak kalır.
 *   - Ekleme/değiştirme/silme doğrudan page_members tablosuna yapılır, yetkiyi
 *     veritabanı kuralları (RLS) denetler.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Role = "owner" | "editor" | "viewer";

type Member = {
  user_id: string;
  role: Role | "creator";
  email: string | null;
  display_name: string | null;
  // true: kişi bu sayfaya değil, bir üst sayfaya eklenmiş (değişiklik orada yapılır).
  inherited: boolean;
  // Üstten gelen kişi için: erişimin geldiği üst sayfa. Sayfa bana görünmüyorsa
  // numarası ve başlığı boş gelir, source_hidden true olur.
  source_id: string | null;
  source_title: string | null;
  source_hidden: boolean;
};

const ROLE_LABELS: Record<Role, string> = {
  viewer: "Görüntüleyebilir",
  editor: "Düzenleyebilir",
  owner: "Sahip",
};

export default function ShareDialog({
  pageId,
  initialPublic,
  isCreator,
}: {
  pageId: string;
  initialPublic: boolean;
  // Sadece sayfanın kurucusu kuruculuğu devredebilir.
  isCreator: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("viewer");
  const [isPublic, setIsPublic] = useState(initialPublic);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [supabase] = useState(() => createClient());
  const box = useRef<HTMLDivElement>(null);

  const loadMembers = useCallback(async () => {
    const { data, error: err } = await supabase.rpc("get_page_members", {
      p_page_id: pageId,
    });
    if (err) {
      setError("Üye listesi alınamadı.");
      return;
    }
    setMembers((data ?? []) as Member[]);
  }, [supabase, pageId]);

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

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const wanted = email.trim();
    if (!wanted) return;

    setBusy(true);
    const { data: found, error: findErr } = await supabase.rpc(
      "find_user_by_email",
      { p_email: wanted }
    );
    const user = (found as { id: string }[] | null)?.[0];

    if (findErr) {
      setBusy(false);
      setError("Arama yapılamadı, tekrar dene.");
      return;
    }
    if (!user) {
      setBusy(false);
      setError("Bu e-postayla kayıtlı bir kullanıcı yok.");
      return;
    }
    // Kendini ya da zaten listedeki birini ekletme.
    if (members.some((m) => m.user_id === user.id)) {
      setBusy(false);
      setError("Bu kişi zaten listede (ya da sensin).");
      return;
    }

    const { error: insErr } = await supabase
      .from("page_members")
      .insert({ page_id: pageId, user_id: user.id, role });
    setBusy(false);

    if (insErr) {
      setError("Eklenemedi: " + insErr.message);
      return;
    }
    setEmail("");
    setMessage("Kişi eklendi.");
    await loadMembers();
  }

  async function changeRole(userId: string, next: Role) {
    setError(null);
    setMessage(null);
    const { error: err } = await supabase
      .from("page_members")
      .update({ role: next })
      .eq("page_id", pageId)
      .eq("user_id", userId);
    if (err) setError("Rol değiştirilemedi.");
    await loadMembers();
  }

  async function removeMember(userId: string) {
    setError(null);
    setMessage(null);
    const { error: err } = await supabase
      .from("page_members")
      .delete()
      .eq("page_id", pageId)
      .eq("user_id", userId);
    if (err) setError("Kaldırılamadı.");
    await loadMembers();
  }

  // Kuruculuğu bir üyeye devret. Biter bitmez eski kurucu "Sahip" olur.
  async function makeCreator(member: Member) {
    const name = member.display_name ?? member.email ?? "bu kişi";
    if (
      !window.confirm(
        `Kuruculuğu ${name} kişisine devretmek istiyor musun? Sen "Sahip" olarak kalırsın, ama kurucu o olur.`
      )
    )
      return;
    setError(null);
    setMessage(null);
    const { error: err } = await supabase.rpc("transfer_page_ownership", {
      p_page_id: pageId,
      p_new_owner: member.user_id,
    });
    if (err) {
      setError("Devredilemedi: " + err.message);
      return;
    }
    setOpen(false);
    // Sayfayı yeniden çek: artık kurucu sen değilsin, düğmeler değişir.
    router.refresh();
  }

  async function togglePublic(next: boolean) {
    setError(null);
    setMessage(null);
    const { error: err } = await supabase
      .from("pages")
      .update({ is_public: next })
      .eq("id", pageId);
    if (err) {
      setError("Herkese açık ayarı değiştirilemedi.");
      return;
    }
    setIsPublic(next);
  }

  async function copyLink() {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div ref={box} className="relative inline-block">
      <button
        type="button"
        onClick={() => {
          // Panel açılırken güncel listeyi yükle.
          if (!open) void loadMembers();
          setOpen((o) => !o);
        }}
        className="rounded-md bg-zinc-900 px-3 py-1 text-sm text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
      >
        Paylaş
      </button>

      {open && (
        <div className="absolute top-full right-0 z-40 mt-2 w-96 max-w-[90vw] rounded-lg border border-zinc-200 bg-white p-4 shadow-lg dark:border-zinc-700 dark:bg-zinc-950">
          <form onSubmit={addMember} className="flex gap-2">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="E-posta adresi"
              className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-transparent px-2 py-1 text-sm outline-none dark:border-zinc-700"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              className="rounded-md border border-zinc-300 bg-transparent px-1 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            >
              {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-zinc-900 px-3 py-1 text-sm text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
            >
              Ekle
            </button>
          </form>

          {error && (
            <p className="mt-2 text-sm text-red-600" role="alert">
              {error}
            </p>
          )}
          {message && <p className="mt-2 text-sm text-green-600">{message}</p>}

          {isCreator && (
            <p className="mt-2 text-xs text-zinc-500">
              Kuruculuğu devretmek için kişiyi önce ekle, sonra yanındaki
              &quot;Kurucu yap&quot;a bas.
            </p>
          )}

          <ul className="mt-3 flex flex-col gap-2">
            {members.map((m) => (
              <li key={m.user_id} className="flex items-center gap-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate">{m.display_name ?? m.email}</p>
                  {m.display_name && (
                    <p className="truncate text-xs text-zinc-500">{m.email}</p>
                  )}
                </div>
                {m.inherited ? (
                  <span className="max-w-44 text-right text-xs text-zinc-500">
                    {ROLE_LABELS[m.role as Role]}
                    <br />
                    {m.source_id ? (
                      // Erişimin geldiği üst sayfa bana görünüyorsa adı ve bağlantısı.
                      <>
                        üst sayfadan:{" "}
                        <Link
                          href={`/p/${m.source_id}`}
                          className="underline hover:text-zinc-700 dark:hover:text-zinc-300"
                        >
                          {m.source_title || "Başlıksız"}
                        </Link>
                      </>
                    ) : m.source_hidden ? (
                      // Görmediğim bir üst sayfa: adını göstermiyoruz.
                      "erişimin olmayan bir üst sayfadan"
                    ) : (
                      "üst sayfadan"
                    )}
                  </span>
                ) : m.role === "creator" ? (
                  <span className="text-xs text-zinc-500">Kurucu</span>
                ) : (
                  <>
                    <select
                      value={m.role}
                      onChange={(e) =>
                        void changeRole(m.user_id, e.target.value as Role)
                      }
                      className="rounded-md border border-zinc-300 bg-transparent px-1 py-0.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                    >
                      {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                    {isCreator && (
                      <button
                        type="button"
                        onClick={() => void makeCreator(m)}
                        className="text-xs text-zinc-600 hover:underline dark:text-zinc-300"
                      >
                        Kurucu yap
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void removeMember(m.user_id)}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Kaldır
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>

          <div className="mt-4 border-t border-zinc-200 pt-3 dark:border-zinc-700">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => void togglePublic(e.target.checked)}
              />
              Linki olan herkes görüntüleyebilir
            </label>
            {isPublic && (
              <button
                type="button"
                onClick={() => void copyLink()}
                className="mt-2 rounded-md border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
              >
                {copied ? "Kopyalandı" : "Linki kopyala"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
