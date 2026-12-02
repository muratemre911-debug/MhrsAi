"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabaseTarayici } from "@/lib/supabase/client";

export default function KaySayfasi() {
  const router = useRouter();
  const [form, setForm] = useState({
    ad: "",
    soyad: "",
    email: "",
    parola: "",
    dogumTarihi: "",
    cinsiyet: "E" as "E" | "K",
  });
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
      // Sunucu tarafı: auth hesabı + sentetik profil (TC/telefon) oluşturulur
      const yanit = await fetch("/api/kayit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const veri = (await yanit.json()) as { hata?: string };
      if (!yanit.ok) throw new Error(veri.hata ?? "Kayıt başarısız.");

      // Oturum aç
      const { error: girisHatasi } = await supabaseTarayici().auth.signInWithPassword({
        email: form.email,
        password: form.parola,
      });
      if (girisHatasi) {
        router.push("/giris");
        return;
      }
      router.push("/sohbet");
    } catch (e) {
      setHata(e instanceof Error ? e.message : "bilinmeyen hata");
    } finally {
      setGonderiliyor(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-bold">Kayıt Ol</h1>
        <p className="mt-1 text-sm text-slate-600">
          Kimlik bilgileri sentetik üretilir (demo); hiçbir gerçek veri toplanmaz.
        </p>

        <form onSubmit={kayitOl} className="mt-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ad" className="text-sm font-medium text-slate-700">Ad</label>
              <input
                id="ad"
                value={form.ad}
                onChange={(e) => alanGuncelle("ad", e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label htmlFor="soyad" className="text-sm font-medium text-slate-700">Soyad</label>
              <input
                id="soyad"
                value={form.soyad}
                onChange={(e) => alanGuncelle("soyad", e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                required
              />
            </div>
          </div>
          <div>
            <label htmlFor="kemail" className="text-sm font-medium text-slate-700">E-posta</label>
            <input
              id="kemail"
              type="email"
              value={form.email}
              onChange={(e) => alanGuncelle("email", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label htmlFor="kparola" className="text-sm font-medium text-slate-700">
              Parola (en az 8 karakter)
            </label>
            <input
              id="kparola"
              type="password"
              value={form.parola}
              onChange={(e) => alanGuncelle("parola", e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              minLength={8}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="dogum" className="text-sm font-medium text-slate-700">Doğum tarihi</label>
              <input
                id="dogum"
                type="date"
                value={form.dogumTarihi}
                onChange={(e) => alanGuncelle("dogumTarihi", e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label htmlFor="cinsiyet" className="text-sm font-medium text-slate-700">Cinsiyet</label>
              <select
                id="cinsiyet"
                value={form.cinsiyet}
                onChange={(e) => alanGuncelle("cinsiyet", e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              >
                <option value="E">E</option>
                <option value="K">K</option>
              </select>
            </div>
          </div>

          {hata && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{hata}</p>
          )}

          <button
            type="submit"
            disabled={gonderiliyor}
            className="w-full rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-50"
          >
            {gonderiliyor ? "Hesap oluşturuluyor…" : "Hesap Oluştur"}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-slate-600">
          Hesabınız var mı?{" "}
          <Link href="/giris" className="font-medium text-teal-700 hover:underline">
            Giriş yapın
          </Link>
        </p>
      </div>
    </main>
  );
}
