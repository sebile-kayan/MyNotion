/**
 * DOSYA: /login sayfası
 *
 * NE İŞE YARAR:
 *   Tarayıcıda /login adresi açılınca gösterilen sayfa.
 *   Sadece formu (login-form.tsx) sayfanın ortasına koyar.
 *
 * NOT:
 *   Next.js'te klasör adı = adres. app/login/page.tsx -> /login
 */
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <LoginForm />
    </main>
  );
}
