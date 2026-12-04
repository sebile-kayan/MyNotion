/**
 * DOSYA: Giriş, kayıt ve çıkış işlemleri
 *
 * NE İŞE YARAR:
 *   Formdaki düğmelere basınca yapılacak asıl işler burada. Bu kodlar
 *   sunucuda çalışır (şifre gibi bilgiler tarayıcıda dolaşmaz).
 *     login()   -> e-posta ve şifreyle giriş yapar.
 *     signup()  -> yeni hesap açar (şifre en az 8 karakter kontrolü dahil).
 *     signOut() -> çıkış yapar ve /login sayfasına döner.
 *
 * NOT:
 *   Aşağıdaki "use server" satırı, "bu dosyadaki fonksiyonlar sunucuda
 *   çalışsın" demektir. Silme.
 */
"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; info?: string } | undefined;

export async function login(
  _prev: AuthState,
  formData: FormData
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "E-posta ve şifre gerekli." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: "E-posta veya şifre hatalı." };
  }

  redirect("/");
}

export async function signup(
  _prev: AuthState,
  formData: FormData
): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "E-posta ve şifre gerekli." };
  }
  if (password.length < 8) {
    return { error: "Şifre en az 8 karakter olmalı." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { display_name: name || undefined } },
  });

  if (error) {
    return { error: error.message };
  }

  // Oturum yoksa Supabase e-posta doğrulaması istiyor demektir.
  if (!data.session) {
    return {
      info: "Kayıt oluştu. E-postana gelen doğrulama bağlantısına tıkla, sonra giriş yap.",
    };
  }

  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
