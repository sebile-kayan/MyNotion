/**
 * DOSYA: Giriş / Kayıt formu (ekranda gördüğün kutular ve düğmeler)
 *
 * NE İŞE YARAR:
 *   E-posta, şifre ve (kayıtta) ad kutularını çizer. Alttaki bağlantıyla
 *   "Giriş yap" ve "Kayıt ol" modları arasında geçilir. Hata ya da bilgi
 *   mesajları da burada gösterilir.
 *   Düğmeye basınca asıl işi actions.ts'teki login() / signup() yapar.
 *
 * NOT:
 *   Aşağıdaki "use client" satırı, "bu dosya tarayıcıda çalışsın" demektir
 *   (çünkü tıklamalara tepki veriyor). Silme.
 */
"use client";

import { useActionState, useState } from "react";
import { login, signup, type AuthState } from "./actions";

export function LoginForm() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [loginState, loginAction, loginPending] = useActionState<
    AuthState,
    FormData
  >(login, undefined);
  const [signupState, signupAction, signupPending] = useActionState<
    AuthState,
    FormData
  >(signup, undefined);

  const isLogin = mode === "login";
  const state = isLogin ? loginState : signupState;
  const pending = isLogin ? loginPending : signupPending;

  const inputClass =
    "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-300";

  return (
    <form
      action={isLogin ? loginAction : signupAction}
      className="flex w-full max-w-sm flex-col gap-4"
    >
      <h1 className="text-2xl font-semibold">
        {isLogin ? "Giriş yap" : "Kayıt ol"}
      </h1>

      {!isLogin && (
        <input
          name="name"
          type="text"
          placeholder="Adın"
          autoComplete="name"
          className={inputClass}
        />
      )}

      <input
        name="email"
        type="email"
        placeholder="E-posta"
        autoComplete="email"
        required
        className={inputClass}
      />
      <input
        name="password"
        type="password"
        placeholder="Şifre (en az 8 karakter)"
        autoComplete={isLogin ? "current-password" : "new-password"}
        required
        className={inputClass}
      />

      {state?.error && (
        <p className="text-sm text-red-600" role="alert">
          {state.error}
        </p>
      )}
      {state?.info && (
        <p className="text-sm text-green-700 dark:text-green-400">
          {state.info}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pending ? "Bekleyin..." : isLogin ? "Giriş yap" : "Kayıt ol"}
      </button>

      <button
        type="button"
        onClick={() => setMode(isLogin ? "signup" : "login")}
        className="text-sm text-zinc-600 underline dark:text-zinc-400"
      >
        {isLogin
          ? "Hesabın yok mu? Kayıt ol"
          : "Zaten hesabın var mı? Giriş yap"}
      </button>
    </form>
  );
}
