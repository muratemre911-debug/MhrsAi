import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "MHRS-AI · Akıllı Randevu Sistemi",
    template: "%s · MHRS-AI",
  },
  description:
    "Yapay zekâ destekli randevu sistemi: AI triyaj, no-show tahmini, chatbot asistan ve yedek liste otomasyonu.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
