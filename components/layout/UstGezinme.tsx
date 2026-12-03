"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabaseTarayici } from "@/lib/supabase/client";
import {
  CalendarIcon,
  ChartBarIcon,
  CloseIcon,
  LogInIcon,
  LogOutIcon,
  MarkaLogosu,
  MenuIcon,
  MoonIcon,
  SparklesIcon,
  SunIcon,
} from "@/components/ui/Ikonlar";

interface KimlikBilgisi {
  giris: boolean;
  hasta: {
    id: number;
    ad: string;
    soyad: string;
    kanal: string;
  } | null;
}

const GEZINME_OGELERI = [
  { href: "/", etiket: "Keşfet", ikon: SparklesIcon },
  { href: "/sohbet", etiket: "AI Asistan", ikon: SparklesIcon },
  { href: "/randevularim", etiket: "Randevularım", ikon: CalendarIcon },
  { href: "/panel", etiket: "Yönetim Paneli", ikon: ChartBarIcon },
];

export default function UstGezinme() {
  const pathname = usePathname();
  const router = useRouter();
  const [tema, setTema] = useState<"dark" | "light">("dark");
  const [kimlik, setKimlik] = useState<KimlikBilgisi>({ giris: false, hasta: null });
  const [kimlikYukleniyor, setKimlikYukleniyor] = useState(true);
  const [menuAcik, setMenuAcik] = useState(false);

  const kimligiYenile = useCallback(async () => {
    try {
      const yanit = await fetch("/api/ben", { cache: "no-store" });
      if (!yanit.ok) {
        setKimlik({ giris: false, hasta: null });
        return;
      }
      const veri = (await yanit.json()) as KimlikBilgisi;
      setKimlik(veri);
    } catch {
      setKimlik({ giris: false, hasta: null });
    } finally {
      setKimlikYukleniyor(false);
    }
  }, []);

  useEffect(() => {
    const mevcut = document.documentElement.dataset.theme;
    setTema(mevcut === "light" ? "light" : "dark");
    void kimligiYenile();

    const sb = supabaseTarayici();
    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange(() => {
      void kimligiYenile();
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [kimligiYenile]);

  useEffect(() => {
    setMenuAcik(false);
    void kimligiYenile();
  }, [pathname, kimligiYenile]);

  function temaDegistir() {
    const yeniTema = tema === "dark" ? "light" : "dark";
    setTema(yeniTema);
    document.documentElement.dataset.theme = yeniTema;
    try {
      localStorage.setItem("mhrs-theme", yeniTema);
    } catch {
      // ignore storage failure
    }
  }

  async function cikisYap() {
    await supabaseTarayici().auth.signOut();
    setKimlik({ giris: false, hasta: null });
    router.refresh();
  }

  const basHarfler = kimlik.hasta
    ? `${kimlik.hasta.ad.charAt(0)}${kimlik.hasta.soyad.charAt(0)}`.toUpperCase()
    : "";

  return (
    <header className="sticky top-3 z-50 mx-auto w-full max-w-7xl px-4 sm:px-6">
      <div className="glass-nav flex items-center justify-between gap-3 rounded-full px-3 py-2 sm:px-4">
        {/* Brand */}
        <Link
          href="/"
          className="group flex items-center gap-2.5 rounded-full px-1.5 py-1 transition"
        >
          <MarkaLogosu className="h-8 w-8 transition-transform duration-300 group-hover:scale-105" />
          <div className="flex items-center gap-2">
            <span className="text-[15px] font-semibold tracking-tight text-ink-primary">
              MHRS<span className="text-teal-400">·</span>AI
            </span>
          </div>
        </Link>

        {/* Center Segmented Nav */}
        <nav
          aria-label="Ana gezinme"
          className="glass-subtle hidden items-center gap-1 rounded-full p-1 lg:flex"
        >
          {GEZINME_OGELERI.map((oge) => {
            const aktif =
              oge.href === "/"
                ? pathname === "/"
                : pathname.startsWith(oge.href);
            const Ikon = oge.ikon;
            return (
              <Link
                key={oge.href}
                href={oge.href}
                className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200 ${
                  aktif
                    ? "glass-btn-primary shadow-sm"
                    : "text-ink-secondary hover:bg-white/10 hover:text-ink-primary"
                }`}
              >
                <Ikon className="h-3.5 w-3.5" />
                <span>{oge.etiket}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={temaDegistir}
            aria-label={tema === "dark" ? "Açık kristal temaya geç" : "Koyu uzay temasına geç"}
            title={tema === "dark" ? "Açık Kristal Tema" : "Koyu Uzay Teması"}
            className="glass-pill flex h-9 w-9 items-center justify-center rounded-full text-ink-secondary transition hover:scale-105 hover:text-ink-primary"
          >
            {tema === "dark" ? (
              <SunIcon className="h-4 w-4 text-amber-300" />
            ) : (
              <MoonIcon className="h-4 w-4 text-sky-600" />
            )}
          </button>

          {!kimlikYukleniyor && kimlik.hasta ? (
            <div className="hidden items-center gap-1.5 sm:flex">
              <Link
                href="/randevularim"
                className="glass-pill flex items-center gap-2 rounded-full py-1 pr-3 pl-1.5 transition hover:border-teal-400/50"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-sky-500 text-[11px] font-bold text-white shadow-inner">
                  {basHarfler}
                </span>
                <span className="max-w-[130px] truncate text-xs font-medium text-ink-primary">
                  {kimlik.hasta.ad} {kimlik.hasta.soyad}
                </span>
              </Link>
              <button
                type="button"
                onClick={cikisYap}
                aria-label="Çıkış yap"
                title="Çıkış Yap"
                className="glass-pill flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition hover:text-rose-400"
              >
                <LogOutIcon className="h-4 w-4" />
              </button>
            </div>
          ) : !kimlikYukleniyor ? (
            <Link
              href="/giris"
              className="glass-btn-primary hidden items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold sm:inline-flex"
            >
              <LogInIcon className="h-3.5 w-3.5" />
              <span>Giriş Yap</span>
            </Link>
          ) : (
            <div className="glass-pill hidden h-9 w-24 animate-pulse rounded-full sm:block" />
          )}

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMenuAcik((o) => !o)}
            aria-label="Menüyü aç veya kapat"
            className="glass-pill flex h-9 w-9 items-center justify-center rounded-full text-ink-primary lg:hidden"
          >
            {menuAcik ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </div>

      {/* Mobile Glass Popover */}
      {menuAcik && (
        <div className="glass-popover animate-fade-in-up mt-2.5 rounded-3xl p-3 lg:hidden">
          <nav className="grid gap-1.5">
            {GEZINME_OGELERI.map((oge) => {
              const aktif =
                oge.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(oge.href);
              const Ikon = oge.ikon;
              return (
                <Link
                  key={oge.href}
                  href={oge.href}
                  className={`flex items-center justify-between rounded-2xl px-4 py-2.5 text-sm font-medium transition ${
                    aktif
                      ? "glass-btn-primary"
                      : "glass-subtle text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Ikon className="h-4 w-4" />
                    {oge.etiket}
                  </span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-3 border-t border-hairline pt-3">
            {kimlik.hasta ? (
              <div className="flex items-center justify-between gap-2">
                <Link
                  href="/randevularim"
                  className="glass-subtle flex flex-1 items-center gap-2.5 rounded-2xl px-3 py-2"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-sky-500 text-xs font-bold text-white">
                    {basHarfler}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink-primary">
                      {kimlik.hasta.ad} {kimlik.hasta.soyad}
                    </p>
                    <p className="text-[11px] text-ink-muted">Hasta Merkezi</p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={cikisYap}
                  className="glass-btn-danger rounded-2xl px-3.5 py-2 text-xs font-semibold"
                >
                  Çıkış
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/giris"
                  className="glass-btn-primary rounded-2xl px-4 py-2.5 text-center text-xs font-semibold"
                >
                  Giriş Yap
                </Link>
                <Link
                  href="/kayit"
                  className="glass-btn-secondary rounded-2xl px-4 py-2.5 text-center text-xs font-semibold"
                >
                  Kayıt Ol
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
