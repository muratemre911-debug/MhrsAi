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
} from "@/components/ui/Ikonlar";

export default function KayitSayfasi() {
  const router = useRouter();
  const [form, setForm] = useState({
    ad: "",
    soyad: "",
    email: "",
    parola: "",
    dogumTarihi: "",
    cinsiyet: "E" as "E" | "K",
  });
  const [parolaGoster, setParolaGoster] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [gonderiliyor, setGonderiliyor] = useState(false);

  function alanGuncelle(ad: keyof typeof form, deger: string) {
    setForm((o) => ({ ...o, [ad]: deger }));
  }

  async function kayitOl(olay: React.FormEvent) {
    olay.preventDefault();
    setHata(null);
    setGonderiliyor(true);
    try {
      const yanit = await fetch("/api/kayit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const veri = (await yanit.json()) as { hata?: string };
      if (!yanit.ok) throw new Error(veri.hata ?? "Kayıt başarısız.");

      const { error: girisHatasi } =
        await supabaseTarayici().auth.signInWithPassword({
          email: form.email,
          password: form.parola,
        });
      if (girisHatasi) {
        router.push("/giris");
        return;
      }
      router.push("/sohbet");
      router.refresh();
    } catch (e) {
      setHata(e instanceof Error ? e.message : "bilinmeyen hata");
    } finally {
      setGonderiliyor(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[calc(100vh-11rem)] max-w-lg flex-col justify-center px-4 py-10 sm:px-6">
      <div className="glass-elevated relative overflow-hidden rounded-[34px] p-7 sm:p-9">
        <div className="pointer-events-none absolute -top-20 -left-16 h-48 w-48 rounded-full bg-sky-400/20 blur-3xl" />

        <div className="relative">
          <div className="flex items-center gap-3">
            <MarkaLogosu className="h-10 w-10" />
            <div>
              <p className="text-[11px] font-semibold tracking-widest text-teal-400 uppercase">
                Sentetik Profil
              </p>
              <h1 className="text-2xl font-bold text-ink-primary">
                Hesap Oluştur
              </h1>
            </div>
          </div>

          <div className="glass-subtle mt-4 flex items-start gap-2.5 rounded-2xl p-3 text-xs text-ink-secondary">
            <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              TC Kimlik No ve telefon sunucu tarafında sentetik olarak üretilir;
              hiçbir gerçek kimlik verisi toplanmaz.
            </span>
          </div>

          <form onSubmit={kayitOl} className="mt-6 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="ad"
                  className="text-xs font-medium text-ink-secondary"
                >
                  Ad
                </label>
                <input
                  id="ad"
                  value={form.ad}
                  onChange={(e) => alanGuncelle("ad", e.target.value)}
                  placeholder="Örn. Zeynep"
                  className="glass-input mt-1.5 w-full rounded-2xl px-3.5 py-2.5 text-sm"
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="soyad"
                  className="text-xs font-medium text-ink-secondary"
                >
                  Soyad
                </label>
                <input
                  id="soyad"
                  value={form.soyad}
                  onChange={(e) => alanGuncelle("soyad", e.target.value)}
                  placeholder="Örn. Kaya"
                  className="glass-input mt-1.5 w-full rounded-2xl px-3.5 py-2.5 text-sm"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="kemail"
                className="text-xs font-medium text-ink-secondary"
              >
                E-posta Adresi
              </label>
              <input
                id="kemail"
                type="email"
                value={form.email}
                onChange={(e) => alanGuncelle("email", e.target.value)}
                placeholder="zeynep@ornek.local"
                className="glass-input mt-1.5 w-full rounded-2xl px-4 py-2.5 text-sm"
                required
              />
            </div>

            <div>
              <label
                htmlFor="kparola"
                className="text-xs font-medium text-ink-secondary"
              >
                Parola (en az 8 karakter)
              </label>
              <div className="relative mt-1.5">
                <input
                  id="kparola"
                  type={parolaGoster ? "text" : "password"}
                  value={form.parola}
                  onChange={(e) => alanGuncelle("parola", e.target.value)}
                  className="glass-input w-full rounded-2xl py-2.5 pr-11 pl-4 text-sm"
                  minLength={8}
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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="dogum"
                  className="text-xs font-medium text-ink-secondary"
                >
                  Doğum Tarihi
                </label>
                <input
                  id="dogum"
                  type="date"
                  value={form.dogumTarihi}
                  onChange={(e) => alanGuncelle("dogumTarihi", e.target.value)}
                  className="glass-input mt-1.5 w-full rounded-2xl px-3.5 py-2.5 text-sm"
                  required
                />
              </div>
              <div>
                <span className="text-xs font-medium text-ink-secondary">
                  Cinsiyet
                </span>
                <div className="glass-subtle mt-1.5 grid grid-cols-2 gap-1 rounded-2xl p-1">
                  <button
                    type="button"
                    onClick={() => alanGuncelle("cinsiyet", "E")}
                    className={`rounded-xl py-2 text-xs font-semibold transition ${
                      form.cinsiyet === "E"
                        ? "glass-btn-primary"
                        : "text-ink-secondary hover:text-ink-primary"
                    }`}
                  >
                    Erkek (E)
                  </button>
                  <button
                    type="button"
                    onClick={() => alanGuncelle("cinsiyet", "K")}
                    className={`rounded-xl py-2 text-xs font-semibold transition ${
                      form.cinsiyet === "K"
                        ? "glass-btn-primary"
                        : "text-ink-secondary hover:text-ink-primary"
                    }`}
                  >
                    Kadın (K)
                  </button>
                </div>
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
              <span>
                {gonderiliyor ? "Hesap oluşturuluyor…" : "Hesap Oluştur ve Devam Et"}
              </span>
              {!gonderiliyor && <ArrowRightIcon className="h-4 w-4" />}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-ink-secondary">
            Zaten hesabınız var mı?{" "}
            <Link
              href="/giris"
              className="font-semibold text-teal-400 transition hover:underline"
            >
              Giriş yapın
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
