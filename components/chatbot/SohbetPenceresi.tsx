"use client";

// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 2/4 — Chatbot sohbet penceresi
// Şu an triyaj akışı canlı: şikayet → /api/triyaj → branş önerisi / acil uyarı.
// Modül 4'te randevu alma + teyit adımları bu diyaloğun devamına eklenecek.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from "react";
import { supabaseTarayici } from "@/lib/supabase/client";
import { yuzdeTR } from "@/lib/utils";

interface TriyajYaniti {
  onerilenBrans: { id: number; ad: string } | null;
  aciliyet: "normal" | "yuksek" | "acil";
  guvenSkoru: number;
  gerekce: string;
  yontem: "deepseek" | "kural";
  acilUyariMetni: string | null;
  musaitSlotSayisi: number;
  mesaj: string;
  hata?: string;
}

interface Mesaj {
  rol: "hasta" | "asistan";
  icerik: string;
  sonuc?: TriyajYaniti;
}

interface DemoHasta {
  id: number;
  ad: string;
  soyad: string;
}

const ACILYET_STILI: Record<
  TriyajYaniti["aciliyet"],
  { etiket: string; kutu: string; yazı: string }
> = {
  normal: {
    etiket: "Normal",
    kutu: "bg-emerald-50 border-emerald-200",
    yazı: "bg-emerald-100 text-emerald-700",
  },
  yuksek: {
    etiket: "Yüksek öncelik",
    kutu: "bg-amber-50 border-amber-200",
    yazı: "bg-amber-100 text-amber-700",
  },
  acil: {
    etiket: "ACİL",
    kutu: "bg-red-50 border-red-200",
    yazı: "bg-red-100 text-red-700",
  },
};

export default function SohbetPenceresi() {
  const [mesajlar, setMesajlar] = useState<Mesaj[]>([
    {
      rol: "asistan",
      icerik:
        "Merhaba! Şikayetinizi yazın; sizi doğru poliklinik branşına yönlendireyim. Acil bir durum tespit edersem hemen uyarırım.",
    },
  ]);
  const [giris, setGiris] = useState("");
  const [gonderiliyor, setGonderiliyor] = useState(false);
  const [demoHastalar, setDemoHastalar] = useState<DemoHasta[]>([]);
  const [seciliHasta, setSeciliHasta] = useState("");
  const kaydirmaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Demo kimlikleri (sentetik veri) — anonim kullanım da mümkün
    supabaseTarayici()
      .from("hastalar")
      .select("id, ad, soyad")
      .order("id")
      .limit(5)
      .then(({ data }) => setDemoHastalar((data as DemoHasta[] | null) ?? []));
  }, []);

  useEffect(() => {
    kaydirmaRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mesajlar, gonderiliyor]);

  async function gonder() {
    const metin = giris.trim();
    if (!metin || gonderiliyor) return;

    setGiris("");
    setMesajlar((onceki) => [...onceki, { rol: "hasta", icerik: metin }]);
    setGonderiliyor(true);

    try {
      const yanit = await fetch("/api/triyaj", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sikayet: metin,
          ...(seciliHasta ? { hastaId: Number(seciliHasta) } : {}),
        }),
      });
      const veri = (await yanit.json()) as TriyajYaniti;
      if (!yanit.ok) throw new Error(veri.hata ?? "Triyaj başarısız oldu.");
      setMesajlar((onceki) => [
        ...onceki,
        { rol: "asistan", icerik: veri.mesaj, sonuc: veri },
      ]);
    } catch (hata) {
      setMesajlar((onceki) => [
        ...onceki,
        {
          rol: "asistan",
          icerik: `Bir sorun oluştu: ${hata instanceof Error ? hata.message : "bilinmeyen hata"}`,
        },
      ]);
    } finally {
      setGonderiliyor(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {/* Üst çubuk: başlık + demo kimliği */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5">
        <span className="text-sm font-semibold text-slate-700">
          MHRS-AI Asistan
        </span>
        <select
          value={seciliHasta}
          onChange={(olay) => setSeciliHasta(olay.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm text-slate-600"
          aria-label="Demo kimliği seçin"
        >
          <option value="">👤 Misafir (anonim)</option>
          {demoHastalar.map((h) => (
            <option key={h.id} value={String(h.id)}>
              {h.ad} {h.soyad}
            </option>
          ))}
        </select>
      </div>

      {/* Mesaj akışı */}
      <div className="min-h-[340px] flex-1 space-y-3 overflow-y-auto p-4">
        {mesajlar.map((m, i) => (
          <div
            key={i}
            className={`flex ${m.rol === "hasta" ? "justify-end" : "justify-start"}`}
          >
            {m.rol === "asistan" && m.sonuc ? (
              <div
                className={`max-w-[85%] rounded-xl border p-3.5 text-sm leading-relaxed ${
                  ACILYET_STILI[m.sonuc.aciliyet].kutu
                }`}
              >
                {m.sonuc.aciliyet === "acil" ? (
                  <p className="font-semibold text-red-700">
                    ⚠️ {m.icerik}
                  </p>
                ) : (
                  <p>{m.icerik}</p>
                )}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="rounded-full bg-white px-2 py-0.5 font-medium text-slate-600">
                    {m.sonuc.onerilenBrans?.ad ?? "—"}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-semibold ${ACILYET_STILI[m.sonuc.aciliyet].yazı}`}
                  >
                    {ACILYET_STILI[m.sonuc.aciliyet].etiket}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-slate-500">
                    güven {yuzdeTR(m.sonuc.guvenSkoru)}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-500">
                    {m.sonuc.yontem === "deepseek"
                      ? "DeepSeek-V4.1-Flash"
                      : "kural tabanlı"}
                  </span>
                </div>
              </div>
            ) : (
              <div
                className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  m.rol === "hasta"
                    ? "bg-teal-600 text-white"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                {m.icerik}
              </div>
            )}
          </div>
        ))}

        {gonderiliyor && (
          <div className="rounded-xl bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500">
            Asistan değerlendiriyor…
          </div>
        )}
        <div ref={kaydirmaRef} />
      </div>

      {/* Giriş */}
      <div className="flex gap-2 border-t border-slate-200 p-3">
        <input
          type="text"
          value={giris}
          onChange={(olay) => setGiris(olay.target.value)}
          onKeyDown={(olay) => {
            if (olay.key === "Enter") gonder();
          }}
          placeholder="Şikayetinizi yazın… (örn. Merdiven çıkarken göğsüm sıkışıyor)"
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
          disabled={gonderiliyor}
        />
        <button
          onClick={gonder}
          disabled={gonderiliyor || giris.trim().length === 0}
          className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Gönder
        </button>
      </div>
    </div>
  );
}
