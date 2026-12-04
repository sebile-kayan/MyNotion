/**
 * DOSYA: Sitenin ortak çerçevesi
 *
 * NE İŞE YARAR:
 *   Tüm sayfaları (ana sayfa, /login, ileride açılacak tüm sayfalar)
 *   saran dış kabuk. Yazı tipini, genel stilleri ve tarayıcı sekmesindeki
 *   başlığı burası belirler.
 */
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MyNotion",
  description: "MyNotion - Next.js + Supabase ile yapılmış bir Notion klonu",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
