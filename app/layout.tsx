import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import OrtamArkaPlani from "@/components/ui/OrtamArkaPlani";
import UstGezinme from "@/components/layout/UstGezinme";

export const metadata: Metadata = {
  title: {
    default: "MHRS-AI · Akıllı Sağlık & Randevu Sistemi",
    template: "%s · MHRS-AI",
  },
  description:
    "Yapay zekâ destekli akıllı sağlık ve randevu sistemi: AI triyaj, no-show tahmini, chatbot asistan ve akıllı yedek liste otomasyonu.",
};

const TEMA_BASLANGIC_SCRIPT = `(function(){try{var t=localStorage.getItem("mhrs-theme");document.documentElement.dataset.theme=t==="light"?"light":"dark";}catch(e){document.documentElement.dataset.theme="dark";}})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: TEMA_BASLANGIC_SCRIPT }} />
      </head>
      <body className="relative flex min-h-screen flex-col overflow-x-hidden antialiased">
        <OrtamArkaPlani />
        <UstGezinme />
        <div className="relative z-10 flex-1">{children}</div>
        <footer className="relative z-10 mx-auto mt-14 w-full max-w-7xl px-4 pb-8 sm:px-6">
          <div className="glass-subtle flex flex-col items-center justify-between gap-4 rounded-3xl px-6 py-4 text-xs text-ink-muted sm:flex-row">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]" />
              <span>
                Tüm hasta profilleri ve randevular sentetiktir · KVKK uyumlu demo ortamı
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-medium text-ink-secondary">
              <Link href="/sohbet" className="transition hover:text-teal-400">
                AI Asistan
              </Link>
              <Link href="/randevularim" className="transition hover:text-teal-400">
                Hasta Merkezi
              </Link>
              <Link href="/panel" className="transition hover:text-teal-400">
                Yönetim Paneli
              </Link>
              <Link href="/giris" className="transition hover:text-teal-400">
                Giriş
              </Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
