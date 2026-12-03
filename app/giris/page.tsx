"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabaseTarayici } from "@/lib/supabase/client";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  MarkaLogosu,
  ShieldCheckIcon,
  SparklesIcon,
} from "@/components/ui/Ikonlar";

const DEMO_HESAPLAR = [
  { ad: "Ahmet Yılmaz", eposta: "ahmet@mhrs-demo.local", etiket: "Ana Demo" },
  { ad: "Fatma Demir", eposta: "fatma@mhrs-demo.local", etiket: "Hasta B" },
  { ad: "Demo Hesap 5", eposta: "demo5@mhrs-demo.local", etiket: "Test 5" },
  { ad: "Demo Hesap 6", eposta: "demo6@mhrs-demo.local", etiket: "Test 6" },
];

export default function GirisSayfasi() {
  const router = useRouter();
  const [email, setEmail] = useState("ahmet@mhrs-demo.local");
  const [parola, setParola] = useState("Demo1234!");
  const [parolaGoster, setParolaGoster] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [gonderiliyor, setGonderiliyor] = useState(false);

  async function oturumAc(seciliEmail: string, seciliParola: string) {
    setHata(null);
    setGonderiliyor(true);
    const { error } = await supabaseTarayici().auth.signInWithPassword({
      email: seciliEmail,
      password: seciliParola,
    });
    setGonderiliyor(false);
    if (error) {
      setHata(error.message);
      return;
    }
    router.push("/sohbet");
    router.refresh();
  }

  async function girisYap(olay: React.FormEvent) {
    olay.preventDefault();
    await oturumAc(email, parola);
  }

  return (
    <main className="mx-auto flex min-h-[calc(100vh-11rem)] max-w-lg flex-col justify-center px-4 py-10 sm:px-6">
      <div className="glass-elevated relative overflow-hidden rounded-[34px] p-7 sm:p-9">
        <div className="pointer-events-none absolute -top-20 -right-16 h-48 w-48 rounded-full bg-teal-400/20 blur-3xl" />

        <div className="relative">
          <div className="flex items-center gap-3">
            <MarkaLogosu className="h-10 w-10" />
            <div>
              <p className="text-[11px] font-semibold tracking-widest text-teal-400 uppercase">
                MHRS-AI Oturum
              </p>
              <h1 className="text-2xl font-bold text-ink-primary">Giriş Yap</h1>
            </div>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
            Randevu oluşturmak, akıllı yedek listeye katılmak ve bildirimleri
            yönetmek için hesabınıza bağlanın.
          </p>

          <form onSubmit={girisYap} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="email"
                className="text-xs font-medium text-ink-secondary"
              >
                E-posta Adresi
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="glass-input mt-1.5 w-full rounded-2xl px-4 py-3 text-sm"
                required
              />
            </div>

            <div>
              <label
                htmlFor="parola"
                className="text-xs font-medium text-ink-secondary"
              >
                Parola
              </label>
              <div className="relative mt-1.5">
                <input
                  id="parola"
                  type={parolaGoster ? "text" : "password"}
                  value={parola}
                  onChange={(e) => setParola(e.target.value)}
                  className="glass-input w-full rounded-2xl py-3 pr-11 pl-4 text-sm"
                  required
                />
                <button
                  type="button"
                  onClick={() => setParolaGoster((o) => !o)}
                  aria-label={parolaGoster ? "Parolayı gizle" : "Parolayı göster"}
                  className="absolute inset-y-0 right-3 flex items-center text-ink-muted transition hover:text-ink-primary"
                >
                  {parolaGoster ? (
                    <EyeOffIcon className="h-4 w-4" />
                  ) : (
                    <EyeIcon className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {hata && (
              <div className="flex items-start gap-2 rounded-2xl border border-rose-400/45 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
                <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                <span>{hata}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={gonderiliyor}
              className="glass-btn-primary flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-semibold disabled:opacity-50"
            >
              <span>{gonderiliyor ? "Giriş yapılıyor…" : "Giriş Yap"}</span>
              {!gonderiliyor && <ArrowRightIcon className="h-4 w-4" />}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-ink-secondary">
            Hesabınız yok mu?{" "}
            <Link
              href="/kayit"
              className="font-semibold text-teal-400 transition hover:underline"
            >
              Sentetik Hesap Oluşturun
            </Link>
          </p>
        </div>
      </div>

      {/* 1-Click Demo Account Selector */}
      <div className="glass-panel mt-4 rounded-[28px] p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
            <SparklesIcon className="h-3.5 w-3.5 text-teal-400" />
            Tek Dokunuşla Demo Hesapları
          </span>
          <span className="glass-subtle rounded-full px-2.5 py-0.5 text-[10px] text-ink-muted">
            Parola: Demo1234!
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          {DEMO_HESAPLAR.map((h) => (
            <button
              key={h.eposta}
              type="button"
              disabled={gonderiliyor}
              onClick={() => {
                setEmail(h.eposta);
                setParola("Demo1234!");
                void oturumAc(h.eposta, "Demo1234!");
              }}
              className={`glass-subtle flex flex-col items-start rounded-2xl px-3.5 py-2.5 text-left transition hover:border-teal-400/50 disabled:opacity-50 ${
                email === h.eposta ? "border-teal-400/60 bg-teal-400/10" : ""
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="text-xs font-semibold text-ink-primary">
                  {h.ad}
                </span>
                <span className="text-[10px] text-teal-400">{h.etiket}</span>
              </div>
              <span className="mt-0.5 w-full truncate text-[11px] text-ink-muted">
                {h.eposta}
              </span>
            </button>
          ))}
        </div>

        <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-ink-muted">
          <ShieldCheckIcon className="h-3.5 w-3.5 text-emerald-400" />
          <span>Sentetik demo profilleri — üretimde gerçek veri kullanılmaz</span>
        </p>
      </div>
    </main>
  );
}
