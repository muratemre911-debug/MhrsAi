"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabaseTarayici } from "@/lib/supabase/client";

export default function GirSayfasi() {
  const router = useRouter();
  const [email, setEmail] = useState("ahmet@mhrs-demo.local");
  const [parola, setParola] = useState("Demo1234!");
  const [hata, setHata] = useState<string | null>(null);
  const [gonderiliyor, setGonderiliyor] = useState(false);

  async function girisYap(olay: React.FormEvent) {
    olay.preventDefault();
    setHata(null);
    setGonderiliyor(true);
    const { error } = await supabaseTarayici().auth.signInWithPassword({
      email,
      password: parola,
    });
    setGonderiliyor(false);
    if (error) {
      setHata(error.message);
      return;
    }
    router.push("/sohbet");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-bold">Giriş Yap</h1>
        <p className="mt-1 text-sm text-slate-600">
          Randevu almak, yedek listeye kaydolmak ve randevularınızı görmek için.
        </p>

        <form onSubmit={girisYap} className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="text-sm font-medium text-slate-700">
              E-posta
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label htmlFor="parola" className="text-sm font-medium text-slate-700">
              Parola
            </label>
            <input
              id="parola"
              type="password"
              value={parola}
              onChange={(e) => setParola(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              required
            />
          </div>

          {hata && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{hata}</p>
          )}

          <button
            type="submit"
            disabled={gonderiliyor}
            className="w-full rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-50"
          >
            {gonderiliyor ? "Giriş yapılıyor…" : "Giriş Yap"}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-slate-600">
          Hesabınız yok mu?{" "}
          <Link href="/kayit" className="font-medium text-teal-700 hover:underline">
            Kayıt olun
          </Link>
        </p>
      </div>

      <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white/60 p-4 text-center text-xs text-slate-500">
        <p className="font-semibold text-slate-600">Demo hesapları (sentetik veri)</p>
        <p className="mt-1">ahmet@mhrs-demo.local · fatma@mhrs-demo.local · demo5@mhrs-demo.local</p>
        <p>parola: <code className="rounded bg-slate-100 px-1">Demo1234!</code> — üretimde kullanmayın</p>
      </div>
    </main>
  );
}
