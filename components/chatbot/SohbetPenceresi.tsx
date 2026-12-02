"use client";

// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 2/3/4 — Chatbot sohbet penceresi (tam akış)
//
//   şikayet ──► /api/triyaj (AI triyaj + acil tespiti)
//        └─► [Uygun randevuları göster] ──► /api/musait-slotlar
//               └─► slot seç ──► /api/randevu (kaynak: chatbot; no-show tahmini
//                                  + overbooking otomatik işler)
//                    └─► [Randevularımı göster] ──► GET /api/randevu?hastaId
//
// Her adım POST /api/sohbet ile sohbet_mesajlari tablosuna günlüklenir
// (nijet etiketleriyle) — Modül 6 diyalog analitiğinin kaynağı.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { supabaseTarayici } from "@/lib/supabase/client";
import { tarihSaatTR, yuzdeTR } from "@/lib/utils";

// ── API tipleri ──────────────────────────────────────────────────────────────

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

interface SlotOgesi {
  slotId: number;
  zaman: string;
  brans: string | null;
  hastane: string | null;
  doktor: string | null;
  kalan: number;
}

interface MusaitSlotYaniti {
  adet: number;
  slotlar: SlotOgesi[];
  mesaj?: string;
  hata?: string;
}

interface RandevuOlusturmaYaniti {
  randevu: { id: number; durum: string };
  noShowOlasiligi: number;
  overbooking: boolean;
  esik: number;
  mesaj: string;
  hata?: string;
}

interface RandevuListesiYaniti {
  adet: number;
  randevular: Array<{
    id: number;
    durum: string;
    brans: string | null;
    doktor: string | null;
    zaman: string | null;
    no_show_olasiligi: number | null;
    kaynak: string;
  }>;
  hata?: string;
}

type Kart =
  | { tur: "triyaj"; veri: TriyajYaniti }
  | { tur: "slotlar"; veri: MusaitSlotYaniti }
  | { tur: "randevu"; veri: RandevuOlusturmaYaniti }
  | { tur: "randevular"; veri: RandevuListesiYaniti };

interface Mesaj {
  rol: "hasta" | "asistan";
  icerik: string;
  kart?: Kart;
}

interface KimlikYaniti {
  giris: boolean;
  hasta: { id: number; ad: string; soyad: string; kanal: string } | null;
}

// ── Görünüm sabitleri ────────────────────────────────────────────────────────

const ACILYET_STILI: Record<
  TriyajYaniti["aciliyet"],
  { etiket: string; kutu: string; yazi: string }
> = {
  normal: {
    etiket: "Normal",
    kutu: "bg-emerald-50 border-emerald-200",
    yazi: "bg-emerald-100 text-emerald-700",
  },
  yuksek: {
    etiket: "Yüksek öncelik",
    kutu: "bg-amber-50 border-amber-200",
    yazi: "bg-amber-100 text-amber-700",
  },
  acil: {
    etiket: "ACİL",
    kutu: "bg-red-50 border-red-200",
    yazi: "bg-red-100 text-red-700",
  },
};

const DURUM_ETIKETI: Record<string, string> = {
  aktif: "Aktif",
  onaylandi: "Onaylandı",
  iptal: "İptal",
  gelmedi: "Gelmedi",
  tamamlandi: "Tamamlandı",
};
const DURUM_STILI: Record<string, string> = {
  aktif: "bg-sky-100 text-sky-700",
  onaylandi: "bg-emerald-100 text-emerald-700",
  iptal: "bg-slate-200 text-slate-500",
  gelmedi: "bg-red-100 text-red-700",
  tamamlandi: "bg-emerald-100 text-emerald-700",
};

// ── Bileşen ──────────────────────────────────────────────────────────────────

export default function SohbetPenceresi() {
  const oturum = useMemo(() => crypto.randomUUID(), []);
  const [mesajlar, setMesajlar] = useState<Mesaj[]>([
    {
      rol: "asistan",
      icerik:
        "Merhaba! Şikayetinizi yazın; sizi doğru poliklinik branşına yönlendireyim. Giriş yaparsanız randevuyu da hemen buradan alabilirsiniz.",
    },
  ]);
  const [giris, setGiris] = useState("");
  const [mesgul, setMesgul] = useState(false);
  const [kimlik, setKimlik] = useState<KimlikYaniti>({ giris: false, hasta: null });
  const [secilenSlotlar, setSecilenSlotlar] = useState<Record<number, number>>({});
  const [rezerveSlotlar, setRezerveSlotlar] = useState<Set<number>>(new Set());
  const kaydirmaRef = useRef<HTMLDivElement>(null);

  const kimligiYenile = () => {
    fetch("/api/ben")
      .then((r) => r.json())
      .then((v: KimlikYaniti) => setKimlik(v))
      .catch(() => setKimlik({ giris: false, hasta: null }));
  };

  useEffect(() => {
    kimligiYenile();
  }, []);

  useEffect(() => {
    kaydirmaRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mesajlar, mesgul]);

  // ── Yardımcılar ──

  async function mesajEkle(m: Mesaj) {
    setMesajlar((onceki) => [...onceki, m]);
  }

  async function gunlukle(rol: "hasta" | "asistan", nijet: string | null, icerik: string) {
    try {
      await fetch("/api/sohbet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          oturum,
          rol,
          nijet,
          icerik: icerik.slice(0, 1000),
        }),
      });
    } catch {
      // Günlük hatası sohbet akışını bozmaz (misafirler kayıtsız triyaj alır)
    }
  }

  async function hataBalonu(metin: string) {
    await mesajEkle({ rol: "asistan", icerik: `Bir sorun oluştu: ${metin}` });
  }

  // ── Akış adımları ──

  async function gonder() {
    const metin = giris.trim();
    if (!metin || mesgul) return;

    setGiris("");
    setMesgul(true);
    await mesajEkle({ rol: "hasta", icerik: metin });
    void gunlukle("hasta", "triyaj", metin);

    try {
      const yanit = await fetch("/api/triyaj", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sikayet: metin }),
      });
      const veri = (await yanit.json()) as TriyajYaniti;
      if (!yanit.ok) throw new Error(veri.hata ?? "Triyaj başarısız oldu.");
      await mesajEkle({ rol: "asistan", icerik: veri.mesaj, kart: { tur: "triyaj", veri } });
      void gunlukle("asistan", null, veri.mesaj);
    } catch (hata) {
      await hataBalonu(hata instanceof Error ? hata.message : "bilinmeyen hata");
    } finally {
      setMesgul(false);
    }
  }

  async function slotlariGoster(bransId: number, bransAdi: string) {
    setMesgul(true);
    const bekleme = `${bransAdi} için uygun randevuları kontrol ediyorum…`;
    await mesajEkle({ rol: "asistan", icerik: bekleme });
    void gunlukle("asistan", "slot_sorgu", bekleme);

    try {
      const yanit = await fetch(`/api/musait-slotlar?bransId=${bransId}&adet=5`);
      const veri = (await yanit.json()) as MusaitSlotYaniti;
      if (!yanit.ok) throw new Error(veri.hata ?? "Slotlar alınamadı.");
      const icerik =
        veri.slotlar.length > 0
          ? `${veri.adet} uygun randevu buldum — birini seçip hemen alabilirsiniz:`
          : "Önümüzdeki 7 günde uygun randevu görünmüyor; dilerseniz yedek listeye kaydolun.";
      await mesajEkle({ rol: "asistan", icerik, kart: { tur: "slotlar", veri } });
      void gunlukle("asistan", null, icerik);
    } catch (hata) {
      await hataBalonu(hata instanceof Error ? hata.message : "bilinmeyen hata");
    } finally {
      setMesgul(false);
    }
  }

  async function randevuAl(mesajIndex: number) {
    const slotId = secilenSlotlar[mesajIndex];
    if (!slotId || mesgul) return;

    if (!kimlik.hasta) {
      const uyari =
        "Randevu alabilmek için giriş yapmalısınız. Sağ üstteki 'Giriş' bağlantısını kullanabilirsiniz — demo hesapları da orada listeleniyor.";
      await mesajEkle({ rol: "asistan", icerik: uyari });
      void gunlukle("asistan", null, uyari);
      return;
    }

    setMesgul(true);
    try {
      const yanit = await fetch("/api/randevu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slotId }), // hastaId oturumdan gelir
      });
      const veri = (await yanit.json()) as RandevuOlusturmaYaniti;
      if (!yanit.ok) throw new Error(veri.hata ?? "Randevu alınamadı.");
      setRezerveSlotlar((onceki) => new Set(onceki).add(slotId));
      await mesajEkle({ rol: "asistan", icerik: veri.mesaj, kart: { tur: "randevu", veri } });
      void gunlukle("asistan", "randevu_alma", veri.mesaj);
    } catch (hata) {
      await hataBalonu(hata instanceof Error ? hata.message : "bilinmeyen hata");
    } finally {
      setMesgul(false);
    }
  }

  async function randevularimiGoster() {
    if (!kimlik.hasta) {
      const uyari = "Randevularınızı görebilmek için giriş yapın (sağ üstteki 'Giriş' bağlantısı).";
      await mesajEkle({ rol: "asistan", icerik: uyari });
      void gunlukle("asistan", null, uyari);
      return;
    }
    setMesgul(true);
    try {
      const yanit = await fetch("/api/randevu"); // oturum sahibinin randevuları
      const veri = (await yanit.json()) as RandevuListesiYaniti;
      if (!yanit.ok) throw new Error(veri.hata ?? "Randevular alınamadı.");
      await mesajEkle({
        rol: "asistan",
        icerik: `Kayıtlı ${veri.adet} randevunuzu buldum:`,
        kart: { tur: "randevular", veri },
      });
      void gunlukle("asistan", "randevu_sorgu", `Randevularımı göster (${veri.adet})`);
    } catch (hata) {
      await hataBalonu(hata instanceof Error ? hata.message : "bilinmeyen hata");
    } finally {
      setMesgul(false);
    }
  }

  // ── Kartlar ──

  function TriyajKarti({ veri }: { veri: TriyajYaniti }) {
    return (
      <div className={`mt-2 rounded-xl border p-3 text-sm ${ACILYET_STILI[veri.aciliyet].kutu}`}>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="rounded-full bg-white px-2 py-0.5 font-medium text-slate-600">
            {veri.onerilenBrans?.ad ?? "—"}
          </span>
          <span className={`rounded-full px-2 py-0.5 font-semibold ${ACILYET_STILI[veri.aciliyet].yazi}`}>
            {ACILYET_STILI[veri.aciliyet].etiket}
          </span>
          <span className="rounded-full bg-white px-2 py-0.5 text-slate-500">
            güven {yuzdeTR(veri.guvenSkoru)}
          </span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-500">
            {veri.yontem === "deepseek" ? "DeepSeek-V4.1-Flash" : "kural tabanlı"}
          </span>
        </div>
        {veri.aciliyet !== "acil" && veri.onerilenBrans && (
          <button
            onClick={() => slotlariGoster(veri.onerilenBrans!.id, veri.onerilenBrans!.ad)}
            disabled={mesgul}
            className="mt-2.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-teal-700 disabled:opacity-50"
          >
            📅 Uygun randevuları göster
          </button>
        )}
      </div>
    );
  }

  function SlotlarKarti({ veri, mesajIndex }: { veri: MusaitSlotYaniti; mesajIndex: number }) {
    if (veri.slotlar.length === 0) return null;
    return (
      <div className="mt-2 space-y-1.5 rounded-xl border border-slate-200 bg-white p-3 text-sm">
        {veri.slotlar.map((s) => {
          const alindi = rezerveSlotlar.has(s.slotId);
          const secili = secilenSlotlar[mesajIndex] === s.slotId;
          return (
            <button
              key={s.slotId}
              onClick={() =>
                !alindi &&
                setSecilenSlotlar((o) => ({ ...o, [mesajIndex]: s.slotId }))
              }
              disabled={alindi}
              className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition ${
                alindi
                  ? "border-slate-200 bg-slate-100 text-slate-400"
                  : secili
                    ? "border-teal-500 bg-teal-50 ring-1 ring-teal-500"
                    : "border-slate-200 hover:border-teal-300"
              }`}
            >
              <span className="font-medium text-slate-700">{tarihSaatTR(s.zaman)}</span>
              <span className="text-slate-500">
                {s.doktor ?? "—"} · {s.hastane ?? "—"}
              </span>
              <span className={`rounded-full px-2 py-0.5 ${alindi ? "bg-slate-200" : "bg-emerald-100 text-emerald-700"}`}>
                {alindi ? "Alındı" : `kalan ${s.kalan}`}
              </span>
            </button>
          );
        })}
        <button
          onClick={() => randevuAl(mesajIndex)}
          disabled={mesgul || !secilenSlotlar[mesajIndex]}
          className="mt-1 w-full rounded-lg bg-teal-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-teal-700 disabled:opacity-50"
        >
          ✅ Seçilen saate randevu al
        </button>
      </div>
    );
  }

  function RandevuKarti({ veri }: { veri: RandevuOlusturmaYaniti }) {
    return (
      <div className="mt-2 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="rounded-full bg-white px-2 py-0.5 font-medium text-slate-600">
            no-show olasılığı {yuzdeTR(veri.noShowOlasiligi)}
          </span>
          {veri.overbooking && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-700">
              ⚡ overbooking: slot çifte randevuya açıldı
            </span>
          )}
        </div>
        <button
          onClick={randevularimiGoster}
          disabled={mesgul}
          className="mt-2.5 rounded-lg border border-teal-600 px-3 py-1.5 text-xs font-medium text-teal-700 transition hover:bg-teal-100 disabled:opacity-50"
        >
          📋 Randevularımı göster
        </button>
      </div>
    );
  }

  function RandevularKarti({ veri }: { veri: RandevuListesiYaniti }) {
    return (
      <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 text-xs">
        {veri.randevular.map((r) => (
          <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
            <div className="min-w-0">
              <div className="font-medium text-slate-700">
                {r.zaman ? tarihSaatTR(r.zaman) : "—"} · {r.brans ?? "—"}
              </div>
              <div className="truncate text-slate-500">{r.doktor ?? "—"}</div>
            </div>
            <span className={`shrink-0 rounded-full px-2 py-0.5 ${DURUM_STILI[r.durum] ?? "bg-slate-100"}`}>
              {DURUM_ETIKETI[r.durum] ?? r.durum}
            </span>
          </div>
        ))}
      </div>
    );
  }

  // ── Ana render ──

  async function cikisYap() {
    await supabaseTarayici().auth.signOut();
    setKimlik({ giris: false, hasta: null });
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5">
        <span className="text-sm font-semibold text-slate-700">MHRS-AI Asistan</span>
        <div className="flex items-center gap-2">
          {kimlik.hasta ? (
            <>
              <button
                onClick={randevularimiGoster}
                disabled={mesgul}
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
              >
                📋 Randevularım
              </button>
              <span className="rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-700">
                👤 {kimlik.hasta.ad} {kimlik.hasta.soyad}
              </span>
              <button
                onClick={cikisYap}
                className="rounded-lg px-2 py-1 text-xs text-slate-400 transition hover:text-slate-600"
              >
                Çıkış
              </button>
            </>
          ) : (
            <Link
              href="/giris"
              className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-teal-700"
            >
              Giriş / Kayıt
            </Link>
          )}
        </div>
      </div>

      <div className="min-h-[340px] flex-1 space-y-3 overflow-y-auto p-4">
        {mesajlar.map((m, i) => (
          <div key={i} className={`flex ${m.rol === "hasta" ? "justify-end" : "justify-start"}`}>
            <div className="max-w-[88%]">
              <div
                className={`rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  m.rol === "hasta"
                    ? "bg-teal-600 text-white"
                    : m.kart?.tur === "triyaj" && m.kart.veri.aciliyet === "acil"
                      ? "bg-red-50 font-semibold text-red-700"
                      : "bg-slate-100 text-slate-700"
                }`}
              >
                {m.rol === "asistan" && m.kart?.tur === "triyaj" && m.kart.veri.aciliyet === "acil"
                  ? `⚠️ ${m.icerik}`
                  : m.icerik}
              </div>
              {m.kart?.tur === "triyaj" && <TriyajKarti veri={m.kart.veri} />}
              {m.kart?.tur === "slotlar" && <SlotlarKarti veri={m.kart.veri} mesajIndex={i} />}
              {m.kart?.tur === "randevu" && <RandevuKarti veri={m.kart.veri} />}
              {m.kart?.tur === "randevular" && <RandevularKarti veri={m.kart.veri} />}
            </div>
          </div>
        ))}
        {mesgul && (
          <div className="rounded-xl bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500">
            Asistan değerlendiriyor…
          </div>
        )}
        <div ref={kaydirmaRef} />
      </div>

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
          disabled={mesgul}
        />
        <button
          onClick={gonder}
          disabled={mesgul || giris.trim().length === 0}
          className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Gönder
        </button>
      </div>
    </div>
  );
}
