"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabaseTarayici } from "@/lib/supabase/client";
import { tarihSaatTR, yuzdeTR } from "@/lib/utils";
import {
  ActivityIcon,
  AlertTriangleIcon,
  ArrowRightIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  CloudIcon,
  LogInIcon,
  RefreshIcon,
  SendIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UserIcon,
  ZapIcon,
} from "@/components/ui/Ikonlar";

// ── API Tipleri ──────────────────────────────────────────────────────────────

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
  bransId?: number;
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
  | { tur: "triyaj"; veri: TriyajYaniti; sikayet: string }
  | {
      tur: "slotlar";
      veri: MusaitSlotYaniti;
      bransId?: number;
      bransAdi?: string;
      aciliyet?: TriyajYaniti["aciliyet"];
      sikayet?: string;
    }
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

// ── Sabitler ─────────────────────────────────────────────────────────────────

const HIZLI_SIKAYETLER = [
  {
    etiket: "Kardiyoloji / Yüksek",
    metin: "Merdiven çıkarken göğsüm sıkışıyor ve çabuk yoruluyorum.",
  },
  {
    etiket: "KBB / Normal",
    metin: "Üç gündür kulağımda uğultu ve hafif işitme azalması var.",
  },
  {
    etiket: "Göz / Normal",
    metin: "Sağ gözümde yanma, bulanık görme ve kızarıklık başladı.",
  },
  {
    etiket: "Acil Senaryo",
    metin: "Şiddetli göğüs ağrım sol koluma vuruyor ve nefes alamıyorum.",
  },
];

const HAVA_SECENEKLERI = [
  { deger: "", etiket: "Varsayılan" },
  { deger: "Açık", etiket: "Açık" },
  { deger: "Yağmurlu", etiket: "Yağmurlu" },
  { deger: "Karlı", etiket: "Karlı" },
];

const ACILIYET_STILI: Record<
  TriyajYaniti["aciliyet"],
  { etiket: string; cerceve: string; rozet: string; bar: string }
> = {
  normal: {
    etiket: "Normal Öncelik",
    cerceve: "border-emerald-400/30 bg-emerald-500/10",
    rozet: "border-emerald-400/40 bg-emerald-400/20 text-emerald-300",
    bar: "from-emerald-400 to-teal-400",
  },
  yuksek: {
    etiket: "Yüksek Öncelik",
    cerceve: "border-amber-400/35 bg-amber-500/10",
    rozet: "border-amber-400/45 bg-amber-400/20 text-amber-300",
    bar: "from-amber-400 to-orange-400",
  },
  acil: {
    etiket: "ACİL DURUM",
    cerceve: "border-rose-500/50 bg-rose-500/15",
    rozet: "border-rose-400/55 bg-rose-500/25 text-rose-200",
    bar: "from-rose-500 to-red-500",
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
  aktif: "border-sky-400/35 bg-sky-400/15 text-sky-300",
  onaylandi: "border-emerald-400/35 bg-emerald-400/15 text-emerald-300",
  iptal: "border-slate-400/25 bg-slate-400/10 text-ink-muted",
  gelmedi: "border-rose-400/35 bg-rose-400/15 text-rose-300",
  tamamlandi: "border-teal-400/35 bg-teal-400/15 text-teal-300",
};

const ILK_MESAJ: Mesaj = {
  rol: "asistan",
  icerik:
    "Merhaba! Ben MHRS-AI Klinik Asistanınız. Şikayetinizi doğal dille yazın; sizi en doğru polikliniğe yönlendireyim, uygun saatleri listeleyeyim ve tek dokunuşla randevunuzu oluşturayım.",
};

export default function SohbetPenceresi() {
  const oturumRef = useRef<string>("");
  const [mesajlar, setMesajlar] = useState<Mesaj[]>([ILK_MESAJ]);
  const [giris, setGiris] = useState("");
  const [mesgul, setMesgul] = useState(false);
  const [kimlik, setKimlik] = useState<KimlikYaniti>({ giris: false, hasta: null });
  const [secilenSlotlar, setSecilenSlotlar] = useState<Record<number, number>>({});
  const [havaSecimleri, setHavaSecimleri] = useState<Record<number, string>>({});
  const [rezerveSlotlar, setRezerveSlotlar] = useState<Set<number>>(new Set());
  const [yedekKayitliBranslar, setYedekKayitliBranslar] = useState<Set<number>>(new Set());
  const [iptalOnayId, setIptalOnayId] = useState<number | null>(null);
  const [iptalEdilenIdler, setIptalEdilenIdler] = useState<Set<number>>(new Set());
  const mesajAkisiRef = useRef<HTMLDivElement>(null);

  const kimligiYenile = useCallback(async () => {
    try {
      const r = await fetch("/api/ben", { cache: "no-store" });
      const v = (await r.json()) as KimlikYaniti;
      setKimlik(v);
    } catch {
      setKimlik({ giris: false, hasta: null });
    }
  }, []);

  useEffect(() => {
    oturumRef.current = crypto.randomUUID();
    void kimligiYenile();
    const {
      data: { subscription },
    } = supabaseTarayici().auth.onAuthStateChange(() => {
      void kimligiYenile();
    });
    return () => subscription.unsubscribe();
  }, [kimligiYenile]);

  useEffect(() => {
    if (mesajlar.length <= 1 && !mesgul) return;
    const el = mesajAkisiRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  }, [mesajlar, mesgul]);

  function mesajEkle(m: Mesaj) {
    setMesajlar((onceki) => [...onceki, m]);
  }

  async function gunlukle(rol: "hasta" | "asistan", nijet: string | null, icerik: string) {
    if (!oturumRef.current) return;
    try {
      await fetch("/api/sohbet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          oturum: oturumRef.current,
          rol,
          nijet,
          icerik: icerik.slice(0, 1000),
        }),
      });
    } catch {
      // Misafir oturumlarda sessiz geçer
    }
  }

  function hataBalonu(metin: string) {
    mesajEkle({ rol: "asistan", icerik: `Bir sorun oluştu: ${metin}` });
  }

  function yeniSohbetBaslat() {
    oturumRef.current = crypto.randomUUID();
    setMesajlar([ILK_MESAJ]);
    setSecilenSlotlar({});
    setHavaSecimleri({});
    setIptalOnayId(null);
  }

  // ── Akış Adımları ──────────────────────────────────────────────────────────

  async function gonder(ozelMetin?: string) {
    const metin = (ozelMetin ?? giris).trim();
    if (!metin || mesgul) return;

    if (!ozelMetin) setGiris("");
    setMesgul(true);
    mesajEkle({ rol: "hasta", icerik: metin });
    void gunlukle("hasta", "triyaj", metin);

    try {
      const yanit = await fetch("/api/triyaj", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sikayet: metin }),
      });
      const veri = (await yanit.json()) as TriyajYaniti;
      if (!yanit.ok) throw new Error(veri.hata ?? "Triyaj başarısız oldu.");
      mesajEkle({
        rol: "asistan",
        icerik: veri.mesaj,
        kart: { tur: "triyaj", veri, sikayet: metin },
      });
      void gunlukle("asistan", null, veri.mesaj);
    } catch (hata) {
      hataBalonu(hata instanceof Error ? hata.message : "bilinmeyen hata");
    } finally {
      setMesgul(false);
    }
  }

  async function slotlariGoster(
    bransId: number,
    bransAdi: string,
    aciliyet: TriyajYaniti["aciliyet"] = "normal",
    sikayet = "",
  ) {
    if (mesgul) return;
    setMesgul(true);
    const bekleme = `${bransAdi} polikliniği için önümüzdeki 7 günün boş saatlerini tarıyorum…`;
    mesajEkle({ rol: "asistan", icerik: bekleme });
    void gunlukle("asistan", "slot_sorgu", bekleme);

    try {
      const yanit = await fetch(`/api/musait-slotlar?bransId=${bransId}&adet=5`);
      const veri = (await yanit.json()) as MusaitSlotYaniti;
      if (!yanit.ok) throw new Error(veri.hata ?? "Slotlar alınamadı.");
      const icerik =
        veri.slotlar.length > 0
          ? `${bransAdi} için ${veri.adet} uygun slot buldum. Bir saat seçip hava durumu senaryosuyla test ederek randevunuzu onaylayabilirsiniz:`
          : `${bransAdi} için önümüzdeki 7 günde uygun slot kalmamış görünüyor. Akıllı yedek listeye kaydolarak iptal edilen ilk slotu öncelikli yakalayabilirsiniz.`;
      mesajEkle({
        rol: "asistan",
        icerik,
        kart: { tur: "slotlar", veri, bransId, bransAdi, aciliyet, sikayet },
      });
      void gunlukle("asistan", null, icerik);
    } catch (hata) {
      hataBalonu(hata instanceof Error ? hata.message : "bilinmeyen hata");
    } finally {
      setMesgul(false);
    }
  }

  async function randevuAl(mesajIndex: number) {
    const slotId = secilenSlotlar[mesajIndex];
    if (!slotId || mesgul) return;

    if (!kimlik.hasta) {
      const uyari =
        "Randevu oluşturmak için giriş yapmanız gerekiyor. Sağdaki panelden veya üst menüdeki 'Giriş Yap' butonundan demo hesabıyla saniyeler içinde oturum açabilirsiniz.";
      mesajEkle({ rol: "asistan", icerik: uyari });
      void gunlukle("asistan", null, uyari);
      return;
    }

    setMesgul(true);
    const havaDurumu = havaSecimleri[mesajIndex] || undefined;

    try {
      const yanit = await fetch("/api/randevu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slotId, ...(havaDurumu ? { havaDurumu } : {}) }),
      });
      const veri = (await yanit.json()) as RandevuOlusturmaYaniti;
      if (!yanit.ok) throw new Error(veri.hata ?? "Randevu alınamadı.");
      setRezerveSlotlar((onceki) => new Set(onceki).add(slotId));
      mesajEkle({
        rol: "asistan",
        icerik: veri.mesaj,
        kart: { tur: "randevu", veri },
      });
      void gunlukle("asistan", "randevu_alma", veri.mesaj);
    } catch (hata) {
      hataBalonu(hata instanceof Error ? hata.message : "bilinmeyen hata");
    } finally {
      setMesgul(false);
    }
  }

  async function yedekListeyeKaydol(
    bransId: number,
    bransAdi: string,
    aciliyet: TriyajYaniti["aciliyet"],
    sikayet: string,
  ) {
    if (mesgul) return;
    if (!kimlik.hasta) {
      const uyari =
        "Akıllı yedek listeye kaydolmak için önce oturum açmalısınız.";
      mesajEkle({ rol: "asistan", icerik: uyari });
      return;
    }

    setMesgul(true);
    try {
      const yanit = await fetch("/api/yedek-liste", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bransId, aciliyet, sikayet }),
      });
      const veri = (await yanit.json()) as { mesaj?: string; hata?: string };
      if (!yanit.ok) throw new Error(veri.hata ?? "Yedek kaydı başarısız.");
      setYedekKayitliBranslar((prev) => new Set(prev).add(bransId));
      mesajEkle({
        rol: "asistan",
        icerik: `${bransAdi} branşı için yedek sırasına eklendiniz: ${veri.mesaj ?? ""}`,
      });
    } catch (hata) {
      hataBalonu(hata instanceof Error ? hata.message : "bilinmeyen hata");
    } finally {
      setMesgul(false);
    }
  }

  async function randevularimiGoster() {
    if (mesgul) return;
    if (!kimlik.hasta) {
      mesajEkle({
        rol: "asistan",
        icerik: "Kayıtlı randevularınızı görmek için lütfen giriş yapın.",
      });
      return;
    }

    setMesgul(true);
    try {
      const yanit = await fetch("/api/randevu", { cache: "no-store" });
      const veri = (await yanit.json()) as RandevuListesiYaniti;
      if (!yanit.ok) throw new Error(veri.hata ?? "Randevular alınamadı.");
      mesajEkle({
        rol: "asistan",
        icerik:
          veri.adet > 0
            ? `Hesabınıza kayıtlı ${veri.adet} randevu bulundu:`
            : "Henüz kayıtlı randevunuz bulunmuyor.",
        kart: { tur: "randevular", veri },
      });
      void gunlukle("asistan", "randevu_sorgu", `Randevularımı göster (${veri.adet})`);
    } catch (hata) {
      hataBalonu(hata instanceof Error ? hata.message : "bilinmeyen hata");
    } finally {
      setMesgul(false);
    }
  }

  async function randevuIptalEt(randevuId: number) {
    if (mesgul) return;
    setMesgul(true);
    setIptalOnayId(null);
    try {
      const yanit = await fetch(`/api/randevu/${randevuId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ durum: "iptal", nedeni: "Chatbot üzerinden hasta iptali" }),
      });
      const veri = (await yanit.json()) as { mesaj?: string; hata?: string };
      if (!yanit.ok) throw new Error(veri.hata ?? "İptal işlemi başarısız.");
      setIptalEdilenIdler((prev) => new Set(prev).add(randevuId));
      mesajEkle({
        rol: "asistan",
        icerik: veri.mesaj ?? "Randevu iptal edildi ve yedek liste tarandı.",
      });
    } catch (hata) {
      hataBalonu(hata instanceof Error ? hata.message : "bilinmeyen hata");
    } finally {
      setMesgul(false);
    }
  }

  // ── Gömülü Kart Bileşenleri ────────────────────────────────────────────────

  function TriyajKarti({ veri, sikayet }: { veri: TriyajYaniti; sikayet: string }) {
    const stil = ACILIYET_STILI[veri.aciliyet];
    const bransId = veri.onerilenBrans?.id;
    const yedekKayitli = bransId ? yedekKayitliBranslar.has(bransId) : false;

    return (
      <div className={`mt-2.5 rounded-2xl border p-4 backdrop-blur-xl ${stil.cerceve}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="glass-pill rounded-full px-3 py-1 text-xs font-semibold text-ink-primary">
              {veri.onerilenBrans?.ad ?? "Belirlenemedi"}
            </span>
            <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${stil.rozet}`}>
              {stil.etiket}
            </span>
          </div>
          <span className="glass-subtle rounded-full px-2.5 py-0.5 text-[11px] text-ink-muted">
            {veri.yontem === "deepseek" ? "DeepSeek-V4.1-Flash" : "Kural Ağı"}
          </span>
        </div>

        {/* Güven Barı */}
        <div className="mt-3">
          <div className="flex items-center justify-between text-[11px] text-ink-secondary">
            <span>Triyaj Güven Skoru</span>
            <span className="font-semibold tabular-nums-clean">
              {yuzdeTR(veri.guvenSkoru)}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full bg-gradient-to-r ${stil.bar}`}
              style={{ width: `${Math.min(100, Math.max(8, veri.guvenSkoru * 100))}%` }}
            />
          </div>
        </div>

        {veri.aciliyet === "acil" ? (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-rose-400/40 bg-rose-500/20 p-3 text-xs text-rose-100">
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
            <div>
              <p className="font-semibold">Acil Müdahale Önerisi</p>
              <p className="mt-0.5 opacity-90">
                Acil bulgular tespit edildiğinde poliklinik randevusu açılmaz.
                Lütfen derhal <strong>112 Acil</strong> ile iletişime geçin veya en
                yakın Acil Servise başvurun.
              </p>
            </div>
          </div>
        ) : (
          veri.onerilenBrans && (
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  slotlariGoster(
                    veri.onerilenBrans!.id,
                    veri.onerilenBrans!.ad,
                    veri.aciliyet,
                    sikayet,
                  )
                }
                disabled={mesgul}
                className="glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
              >
                <CalendarIcon className="h-3.5 w-3.5" />
                <span>
                  Uygun Randevuları Göster ({veri.musaitSlotSayisi} boş)
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  yedekListeyeKaydol(
                    veri.onerilenBrans!.id,
                    veri.onerilenBrans!.ad,
                    veri.aciliyet,
                    sikayet,
                  )
                }
                disabled={mesgul || yedekKayitli}
                className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium disabled:opacity-50"
              >
                <ZapIcon className="h-3.5 w-3.5 text-amber-400" />
                <span>
                  {yedekKayitli ? "Yedek Sıradasınız" : "Yedek Listeye Yazıl"}
                </span>
              </button>
            </div>
          )
        )}
      </div>
    );
  }

  function SlotlarKarti({
    kart,
    mesajIndex,
  }: {
    kart: Extract<Kart, { tur: "slotlar" }>;
    mesajIndex: number;
  }) {
    const { veri, bransId, bransAdi, aciliyet = "normal", sikayet = "" } = kart;
    const seciliHava = havaSecimleri[mesajIndex] ?? "";

    if (veri.slotlar.length === 0) {
      return bransId && bransAdi ? (
        <div className="glass-subtle mt-2.5 rounded-2xl p-3.5">
          <button
            type="button"
            onClick={() => yedekListeyeKaydol(bransId, bransAdi, aciliyet, sikayet)}
            disabled={mesgul || yedekKayitliBranslar.has(bransId)}
            className="glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
          >
            <ZapIcon className="h-3.5 w-3.5" />
            <span>
              {yedekKayitliBranslar.has(bransId)
                ? "Yedek Sırasına Kaydedildi"
                : `${bransAdi} Yedek Listesine Katıl`}
            </span>
          </button>
        </div>
      ) : null;
    }

    return (
      <div className="glass-panel mt-2.5 space-y-2.5 rounded-2xl p-3.5">
        <div className="space-y-1.5">
          {veri.slotlar.map((s) => {
            const alindi = rezerveSlotlar.has(s.slotId);
            const secili = secilenSlotlar[mesajIndex] === s.slotId;
            return (
              <button
                key={s.slotId}
                type="button"
                onClick={() =>
                  !alindi &&
                  setSecilenSlotlar((o) => ({ ...o, [mesajIndex]: s.slotId }))
                }
                disabled={alindi}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                  alindi
                    ? "border-white/10 bg-white/5 text-ink-muted opacity-60"
                    : secili
                      ? "border-teal-400/70 bg-teal-400/15 shadow-[0_0_24px_-8px_rgba(45,212,191,0.5)]"
                      : "glass-subtle hover:border-teal-400/40"
                }`}
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-semibold text-ink-primary">
                    <ClockIcon className="h-3.5 w-3.5 text-teal-400" />
                    <span>{tarihSaatTR(s.zaman)}</span>
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-ink-secondary">
                    {s.doktor ?? "—"} · {s.hastane ?? "—"}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    alindi
                      ? "border-white/15 bg-white/10 text-ink-muted"
                      : "border-emerald-400/35 bg-emerald-400/15 text-emerald-300"
                  }`}
                >
                  {alindi ? "Alındı" : `${s.kalan} boş`}
                </span>
              </button>
            );
          })}
        </div>

        {/* Hava Durumu Simülasyonu (No-Show Tahmini İçin) */}
        <div className="border-t border-hairline pt-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1 text-[11px] text-ink-muted">
              <CloudIcon className="h-3.5 w-3.5 text-sky-400" />
              Hava durumu sinyali:
            </span>
            <div className="flex flex-wrap gap-1">
              {HAVA_SECENEKLERI.map((h) => (
                <button
                  key={h.etiket}
                  type="button"
                  onClick={() =>
                    setHavaSecimleri((o) => ({ ...o, [mesajIndex]: h.deger }))
                  }
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                    seciliHava === h.deger
                      ? "glass-btn-primary"
                      : "glass-subtle text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {h.etiket}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => randevuAl(mesajIndex)}
          disabled={mesgul || !secilenSlotlar[mesajIndex]}
          className="glass-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
        >
          <CheckCircleIcon className="h-4 w-4" />
          <span>Seçilen Saate Randevuyu Onayla</span>
        </button>
      </div>
    );
  }

  function RandevuKarti({ veri }: { veri: RandevuOlusturmaYaniti }) {
    const riskYuzde = Math.min(100, Math.max(0, veri.noShowOlasiligi * 100));
    const yuksekRisk = veri.overbooking || veri.noShowOlasiligi >= veri.esik;

    return (
      <div className="glass-elevated mt-2.5 rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300">
            <CheckCircleIcon className="h-4 w-4" />
            Randevu Bileti #{veri.randevu.id}
          </span>
          {veri.overbooking && (
            <span className="rounded-full border border-amber-400/45 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
              Esnek Overbooking Aktif
            </span>
          )}
        </div>

        <div className="mt-3">
          <div className="flex items-center justify-between text-[11px] text-ink-secondary">
            <span>ML No-Show Olasılığı (Eşik: {yuzdeTR(veri.esik, 0)})</span>
            <span
              className={`font-semibold tabular-nums-clean ${
                yuksekRisk ? "text-amber-300" : "text-emerald-300"
              }`}
            >
              {yuzdeTR(veri.noShowOlasiligi)}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full bg-gradient-to-r ${
                yuksekRisk
                  ? "from-amber-400 to-rose-400"
                  : "from-emerald-400 to-teal-400"
              }`}
              style={{ width: `${Math.max(6, riskYuzde)}%` }}
            />
          </div>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={randevularimiGoster}
            disabled={mesgul}
            className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
          >
            <CalendarIcon className="h-3.5 w-3.5 text-teal-400" />
            <span>Randevularımı Göster</span>
          </button>
          <Link
            href="/randevularim"
            className="glass-pill inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium text-ink-secondary transition hover:text-ink-primary"
          >
            <span>Hasta Merkezi</span>
            <ArrowRightIcon className="h-3 w-3" />
          </Link>
        </div>
      </div>
    );
  }

  function RandevularKarti({ veri }: { veri: RandevuListesiYaniti }) {
    if (veri.randevular.length === 0) return null;
    return (
      <div className="glass-panel mt-2.5 max-h-72 space-y-2 overflow-y-auto rounded-2xl p-3">
        {veri.randevular.map((r) => {
          const iptalEdildi = iptalEdilenIdler.has(r.id) || r.durum === "iptal";
          const gelecekMi = r.zaman ? new Date(r.zaman).getTime() > Date.now() : false;
          const iptalEdilebilir =
            !iptalEdildi &&
            gelecekMi &&
            (r.durum === "aktif" || r.durum === "onaylandi");

          return (
            <div
              key={r.id}
              className="glass-subtle flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs"
            >
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink-primary">
                  {r.zaman ? tarihSaatTR(r.zaman) : "—"} · {r.brans ?? "—"}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-ink-secondary">
                  {r.doktor ?? "—"}
                  {r.no_show_olasiligi !== null && (
                    <span className="ml-2 text-ink-muted">
                      · Risk {yuzdeTR(r.no_show_olasiligi)}
                    </span>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    iptalEdildi
                      ? DURUM_STILI.iptal
                      : (DURUM_STILI[r.durum] ?? "border-white/20 bg-white/10 text-ink-secondary")
                  }`}
                >
                  {iptalEdildi ? "İptal" : (DURUM_ETIKETI[r.durum] ?? r.durum)}
                </span>

                {iptalEdilebilir &&
                  (iptalOnayId === r.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => randevuIptalEt(r.id)}
                        disabled={mesgul}
                        className="glass-btn-danger rounded-lg px-2 py-1 text-[11px] font-semibold"
                      >
                        Onayla
                      </button>
                      <button
                        type="button"
                        onClick={() => setIptalOnayId(null)}
                        className="glass-pill rounded-lg px-2 py-1 text-[11px] text-ink-muted"
                      >
                        Vazgeç
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIptalOnayId(r.id)}
                      className="glass-pill rounded-lg px-2.5 py-1 text-[11px] font-medium text-rose-300 transition hover:border-rose-400/50"
                    >
                      İptal Et
                    </button>
                  ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* ── Main Spatial Chat Window ─────────────────────────────────────── */}
      <section className="glass-elevated flex h-[calc(100vh-11.5rem)] min-h-[560px] flex-col overflow-hidden rounded-[32px] lg:col-span-8">
        {/* Chat Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="glass-pill flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-400/25 to-sky-400/20">
              <SparklesIcon className="h-5 w-5 text-teal-300" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-ink-primary sm:text-base">
                MHRS-AI Klinik Asistan
              </h1>
              <p className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse-soft" />
                DeepSeek-V4.1-Flash · Triyaj & Randevu Motoru Hazır
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={randevularimiGoster}
              disabled={mesgul}
              className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium disabled:opacity-50"
            >
              <CalendarIcon className="h-3.5 w-3.5 text-teal-400" />
              <span>Randevularım</span>
            </button>
            <button
              type="button"
              onClick={yeniSohbetBaslat}
              disabled={mesgul}
              title="Yeni sohbet başlat"
              className="glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs text-ink-secondary transition hover:text-ink-primary"
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Yeni</span>
            </button>
          </div>
        </div>

        {/* Message Feed */}
        <div ref={mesajAkisiRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
          {mesajlar.map((m, i) => {
            const acilMi =
              m.rol === "asistan" &&
              m.kart?.tur === "triyaj" &&
              m.kart.veri.aciliyet === "acil";
            return (
              <div
                key={i}
                className={`animate-fade-in-up flex ${
                  m.rol === "hasta" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[82%] ${
                    m.rol === "hasta" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`rounded-3xl px-4 py-3 text-sm leading-relaxed ${
                      m.rol === "hasta"
                        ? "glass-btn-primary rounded-br-lg shadow-md"
                        : acilMi
                          ? "border border-rose-400/50 bg-rose-500/20 font-medium text-rose-100 rounded-bl-lg"
                          : "glass-panel rounded-bl-lg text-ink-primary"
                    }`}
                  >
                    {acilMi ? `Acil Uyarı: ${m.icerik}` : m.icerik}
                  </div>

                  {m.kart?.tur === "triyaj" && (
                    <TriyajKarti veri={m.kart.veri} sikayet={m.kart.sikayet} />
                  )}
                  {m.kart?.tur === "slotlar" && (
                    <SlotlarKarti kart={m.kart} mesajIndex={i} />
                  )}
                  {m.kart?.tur === "randevu" && (
                    <RandevuKarti veri={m.kart.veri} />
                  )}
                  {m.kart?.tur === "randevular" && (
                    <RandevularKarti veri={m.kart.veri} />
                  )}
                </div>
              </div>
            );
          })}

          {mesgul && (
            <div className="flex justify-start">
              <div className="glass-panel inline-flex items-center gap-2 rounded-3xl rounded-bl-lg px-4 py-3 text-xs text-ink-secondary">
                <span className="flex items-center gap-1">
                  <span className="typing-dot h-1.5 w-1.5 rounded-full bg-teal-400" />
                  <span
                    className="typing-dot h-1.5 w-1.5 rounded-full bg-sky-400"
                    style={{ animationDelay: "0.18s" }}
                  />
                  <span
                    className="typing-dot h-1.5 w-1.5 rounded-full bg-indigo-400"
                    style={{ animationDelay: "0.36s" }}
                  />
                </span>
                <span>Klinik asistan değerlendiriyor…</span>
              </div>
            </div>
          )}
        </div>

        {/* Quick Prompts + Floating Composer */}
        <div className="border-t border-hairline px-4 pt-3 pb-4 sm:px-5">
          <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-1">
            {HIZLI_SIKAYETLER.map((ornek) => (
              <button
                key={ornek.etiket}
                type="button"
                disabled={mesgul}
                onClick={() => gonder(ornek.metin)}
                className="glass-pill shrink-0 rounded-full px-3 py-1 text-[11px] font-medium text-ink-secondary transition hover:border-teal-400/50 hover:text-ink-primary disabled:opacity-50"
              >
                {ornek.etiket}
              </button>
            ))}
          </div>

          <div className="glass-input flex items-center gap-2 rounded-full p-1.5 pl-4">
            <input
              type="text"
              value={giris}
              onChange={(olay) => setGiris(olay.target.value)}
              onKeyDown={(olay) => {
                if (olay.key === "Enter") void gonder();
              }}
              placeholder="Şikayetinizi yazın… (örn. Merdiven çıkarken göğsüm sıkışıyor)"
              className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
              disabled={mesgul}
            />
            <button
              type="button"
              onClick={() => gonder()}
              disabled={mesgul || giris.trim().length === 0}
              aria-label="Mesaj gönder"
              className="glass-btn-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-45"
            >
              <SendIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* ── Side Spatial Inspector ───────────────────────────────────────── */}
      <aside className="space-y-4 lg:col-span-4">
        {/* Session Card */}
        <div className="glass-panel rounded-[28px] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider text-ink-muted uppercase">
              Hasta Oturumu
            </span>
            <span
              className={`h-2 w-2 rounded-full ${
                kimlik.hasta ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
          </div>

          {kimlik.hasta ? (
            <div className="mt-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-400 to-sky-500 text-sm font-bold text-white shadow-lg">
                  {kimlik.hasta.ad.charAt(0)}
                  {kimlik.hasta.soyad.charAt(0)}
                </div>
                <div>
                  <p className="text-sm font-semibold text-ink-primary">
                    {kimlik.hasta.ad} {kimlik.hasta.soyad}
                  </p>
                  <p className="text-xs text-ink-muted">
                    Tercih edilen kanal:{" "}
                    <span className="font-medium text-teal-400 uppercase">
                      {kimlik.hasta.kanal}
                    </span>
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <Link
                  href="/randevularim"
                  className="glass-btn-primary rounded-2xl px-3 py-2.5 text-center text-xs font-semibold"
                >
                  Hasta Merkezi
                </Link>
                <button
                  type="button"
                  onClick={randevularimiGoster}
                  disabled={mesgul}
                  className="glass-btn-secondary rounded-2xl px-3 py-2.5 text-xs font-semibold disabled:opacity-50"
                >
                  Listeyi Getir
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3">
              <div className="flex items-center gap-2.5 text-sm font-medium text-ink-primary">
                <UserIcon className="h-4 w-4 text-amber-400" />
                <span>Misafir Modu</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                Şikayet analizi (AI triyaj) ve boş slot taraması misafir olarak
                çalışır. Randevu almak ve yedek sırasına girmek için giriş yapın.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Link
                  href="/giris"
                  className="glass-btn-primary inline-flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-semibold"
                >
                  <LogInIcon className="h-3.5 w-3.5" />
                  <span>Giriş Yap</span>
                </Link>
                <Link
                  href="/kayit"
                  className="glass-btn-secondary rounded-2xl px-3 py-2.5 text-center text-xs font-semibold"
                >
                  Kayıt Ol
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Live Pipeline Explainer */}
        <div className="glass-panel rounded-[28px] p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <ActivityIcon className="h-4 w-4 text-teal-400" />
            <span>Sohbet İçi Canlı Motorlar</span>
          </h2>
          <div className="mt-3.5 space-y-3 text-xs text-ink-secondary">
            <div className="glass-subtle rounded-2xl p-3">
              <p className="font-semibold text-ink-primary">1. AI Semptom Triyajı</p>
              <p className="mt-1 leading-relaxed">
                Branş eşleştirir, aciliyet ve güven skoru üretir; acil vakaları
                randevu yerine 112 uyarısına çevirir.
              </p>
            </div>
            <div className="glass-subtle rounded-2xl p-3">
              <p className="font-semibold text-ink-primary">
                2. No-Show + Overbooking
              </p>
              <p className="mt-1 leading-relaxed">
                Randevu onaylandığında ML modeli gelmeme olasılığını hesaplar;
                %60+ riskte slotu çifte kapasiteye açar.
              </p>
            </div>
            <div className="glass-subtle rounded-2xl p-3">
              <p className="font-semibold text-ink-primary">
                3. Anında İptal → Yedek Tetik
              </p>
              <p className="mt-1 leading-relaxed">
                Sohbet içinden randevu iptal ettiğiniz anda Modül 5 yedek listedeki
                uygun hastalara otomatik teklif gönderir.
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2 text-[11px] text-ink-muted">
            <ShieldCheckIcon className="h-4 w-4 text-emerald-400" />
            <span>Diyaloglar KVKK sentetik oturum günlüğüne işlenir.</span>
          </div>
        </div>
      </aside>
    </div>
  );
}
