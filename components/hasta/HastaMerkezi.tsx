"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabaseTarayici } from "@/lib/supabase/client";
import { tarihSaatTR, yuzdeTR } from "@/lib/utils";
import {
  ActivityIcon,
  AlertTriangleIcon,
  ArrowRightIcon,
  BellIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  CloudIcon,
  LogInIcon,
  RefreshIcon,
  SparklesIcon,
  XCircleIcon,
  ZapIcon,
} from "@/components/ui/Ikonlar";

// ── Tipler ───────────────────────────────────────────────────────────────────

interface KimlikBilgisi {
  giris: boolean;
  hasta: { id: number; ad: string; soyad: string; kanal: string } | null;
}

interface RandevuOgesi {
  id: number;
  durum: string;
  brans: string | null;
  doktor: string | null;
  zaman: string | null;
  no_show_olasiligi: number | null;
  kaynak: string;
  hava: string | null;
}

interface YedekSatiri {
  id: number;
  aciliyet: string;
  durum: string;
  sikayet: string | null;
  kayit_zamani: string;
  teklif_bitis_zamani: string | null;
  branslar: { ad: string } | null;
  hastaneler: { ad: string } | null;
}

interface BildirimSatiri {
  id: number;
  kanal: string;
  tur: string;
  mesaj_metni: string;
  yanit: string | null;
  gonderim_zamani: string;
  yanit_zamani: string | null;
}

interface ReferansSecenek {
  id: number;
  ad: string;
  il?: string;
}

type Sekme = "randevular" | "yedek" | "bildirimler";

const DURUM_STILI: Record<string, { etiket: string; sinif: string }> = {
  aktif: {
    etiket: "Aktif",
    sinif: "border-sky-400/35 bg-sky-400/15 text-sky-300",
  },
  onaylandi: {
    etiket: "Onaylandı",
    sinif: "border-emerald-400/35 bg-emerald-400/15 text-emerald-300",
  },
  iptal: {
    etiket: "İptal",
    sinif: "border-slate-400/25 bg-slate-400/10 text-ink-muted",
  },
  gelmedi: {
    etiket: "Gelmedi",
    sinif: "border-rose-400/35 bg-rose-400/15 text-rose-300",
  },
  tamamlandi: {
    etiket: "Tamamlandı",
    sinif: "border-teal-400/35 bg-teal-400/15 text-teal-300",
  },
};

const YEDEK_DURUM_STILI: Record<string, { etiket: string; sinif: string }> = {
  bekliyor: {
    etiket: "Sırada Bekliyor",
    sinif: "border-sky-400/35 bg-sky-400/15 text-sky-300",
  },
  teklif_gonderildi: {
    etiket: "Teklif Gönderildi",
    sinif: "border-amber-400/45 bg-amber-400/20 text-amber-300",
  },
  randevulandi: {
    etiket: "Randevuya Dönüştü",
    sinif: "border-emerald-400/35 bg-emerald-400/15 text-emerald-300",
  },
  cikarildi: {
    etiket: "Çıkarıldı",
    sinif: "border-slate-400/25 bg-slate-400/10 text-ink-muted",
  },
};

const BILDIRIM_TURU: Record<string, string> = {
  hatirlatma: "Hatırlatma",
  teyit: "24 Saat Teyit",
  yedek_teklifi: "Yedek Teklifi",
  acil_uyari: "Acil Uyarı",
};

export default function HastaMerkezi() {
  const [kimlik, setKimlik] = useState<KimlikBilgisi | null>(null);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [sekme, setSekme] = useState<Sekme>("randevular");
  const [randevuFiltre, setRandevuFiltre] = useState<"gelecek" | "tumu">("gelecek");

  const [randevular, setRandevular] = useState<RandevuOgesi[]>([]);
  const [yedekler, setYedekler] = useState<YedekSatiri[]>([]);
  const [bildirimler, setBildirimler] = useState<BildirimSatiri[]>([]);
  const [branslar, setBranslar] = useState<ReferansSecenek[]>([]);
  const [hastaneler, setHastaneler] = useState<ReferansSecenek[]>([]);

  const [mesajBanner, setMesajBanner] = useState<{
    tur: "basari" | "hata";
    metin: string;
  } | null>(null);
  const [iptalOnayId, setIptalOnayId] = useState<number | null>(null);
  const [islemId, setIslemId] = useState<string | null>(null);

  // Yedek liste formu
  const [yedekForm, setYedekForm] = useState({
    bransId: "",
    hastaneId: "",
    aciliyet: "normal",
    sikayet: "",
  });
  const [yedekGonderiliyor, setYedekGonderiliyor] = useState(false);

  const verileriYukle = useCallback(async () => {
    setYukleniyor(true);
    try {
      const benYanit = await fetch("/api/ben", { cache: "no-store" });
      const benVeri = (await benYanit.json()) as KimlikBilgisi;
      setKimlik(benVeri);

      if (!benVeri.hasta) {
        setRandevular([]);
        setYedekler([]);
        setBildirimler([]);
        return;
      }

      const sb = supabaseTarayici();

      const [randevuRes, yedekRes, bildirimRes, bransRes, hastaneRes] =
        await Promise.all([
          fetch("/api/randevu", { cache: "no-store" }),
          sb
            .from("yedek_liste")
            .select(
              "id, aciliyet, durum, sikayet, kayit_zamani, teklif_bitis_zamani, branslar(ad), hastaneler(ad)",
            )
            .order("id", { ascending: false })
            .limit(30),
          sb
            .from("bildirimler")
            .select(
              "id, kanal, tur, mesaj_metni, yanit, gonderim_zamani, yanit_zamani",
            )
            .order("id", { ascending: false })
            .limit(40),
          sb.from("branslar").select("id, ad").eq("aktif", true).order("ad"),
          sb
            .from("hastaneler")
            .select("id, ad, il")
            .eq("aktif", true)
            .order("ad"),
        ]);

      if (randevuRes.ok) {
        const rv = (await randevuRes.json()) as { randevular?: RandevuOgesi[] };
        setRandevular(rv.randevular ?? []);
      }

      if (!yedekRes.error && yedekRes.data) {
        setYedekler(yedekRes.data as unknown as YedekSatiri[]);
      }
      if (!bildirimRes.error && bildirimRes.data) {
        setBildirimler(bildirimRes.data as unknown as BildirimSatiri[]);
      }
      if (!bransRes.error && bransRes.data) {
        const bListe = bransRes.data as ReferansSecenek[];
        setBranslar(bListe);
        setYedekForm((onceki) =>
          onceki.bransId || bListe.length === 0
            ? onceki
            : { ...onceki, bransId: String(bListe[0].id) },
        );
      }
      if (!hastaneRes.error && hastaneRes.data) {
        setHastaneler(hastaneRes.data as ReferansSecenek[]);
      }
    } catch {
      setMesajBanner({
        tur: "hata",
        metin: "Hasta verileri alınırken bir bağlantı hatası oluştu.",
      });
    } finally {
      setYukleniyor(false);
    }
  }, []);

  useEffect(() => {
    void verileriYukle();
  }, [verileriYukle]);

  const filtrelenmisRandevular = useMemo(() => {
    if (randevuFiltre === "tumu") return randevular;
    const simdi = Date.now();
    return randevular.filter((r) => {
      const aktifDurum = r.durum === "aktif" || r.durum === "onaylandi";
      const gelecekMi = r.zaman ? new Date(r.zaman).getTime() >= simdi : true;
      return aktifDurum && gelecekMi;
    });
  }, [randevular, randevuFiltre]);

  const bekleyenBildirimSayisi = useMemo(
    () =>
      bildirimler.filter(
        (b) =>
          b.yanit === null &&
          (b.tur === "teyit" || b.tur === "yedek_teklifi"),
      ).length,
    [bildirimler],
  );

  // ── İşlemler ───────────────────────────────────────────────────────────────

  async function randevuIptalEt(randevuId: number) {
    setIslemId(`iptal-${randevuId}`);
    setIptalOnayId(null);
    setMesajBanner(null);

    try {
      const yanit = await fetch(`/api/randevu/${randevuId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          durum: "iptal",
          nedeni: "Hasta merkezi üzerinden iptal",
        }),
      });
      const veri = (await yanit.json()) as { mesaj?: string; hata?: string };
      if (!yanit.ok) throw new Error(veri.hata ?? "Randevu iptal edilemedi.");

      setMesajBanner({
        tur: "basari",
        metin: veri.mesaj ?? "Randevu iptal edildi ve yedek motoru çalıştırıldı.",
      });
      await verileriYukle();
    } catch (e) {
      setMesajBanner({
        tur: "hata",
        metin: e instanceof Error ? e.message : "İptal başarısız oldu.",
      });
    } finally {
      setIslemId(null);
    }
  }

  async function bildirimYanitla(bildirimId: number, yanitMetni: "EVET" | "İPTAL") {
    setIslemId(`bildirim-${bildirimId}`);
    setMesajBanner(null);

    try {
      const yanit = await fetch(`/api/bildirim/${bildirimId}/yanit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ yanit: yanitMetni }),
      });
      const veri = (await yanit.json()) as { mesaj?: string; hata?: string };
      if (!yanit.ok) throw new Error(veri.hata ?? "Yanıt işlenemedi.");

      setMesajBanner({
        tur: "basari",
        metin: veri.mesaj ?? "Yanıtınız başarıyla kaydedildi.",
      });
      await verileriYukle();
    } catch (e) {
      setMesajBanner({
        tur: "hata",
        metin: e instanceof Error ? e.message : "Bildirim yanıtlanamadı.",
      });
    } finally {
      setIslemId(null);
    }
  }

  async function yedekKaydiOlustur(olay: React.FormEvent) {
    olay.preventDefault();
    if (!yedekForm.bransId) return;
    setYedekGonderiliyor(true);
    setMesajBanner(null);

    try {
      const yanit = await fetch("/api/yedek-liste", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bransId: Number(yedekForm.bransId),
          ...(yedekForm.hastaneId
            ? { hastaneId: Number(yedekForm.hastaneId) }
            : {}),
          aciliyet: yedekForm.aciliyet,
          ...(yedekForm.sikayet.trim()
            ? { sikayet: yedekForm.sikayet.trim() }
            : {}),
        }),
      });
      const veri = (await yanit.json()) as { mesaj?: string; hata?: string };
      if (!yanit.ok) throw new Error(veri.hata ?? "Yedek kaydı oluşturulamadı.");

      setYedekForm((onceki) => ({ ...onceki, sikayet: "" }));
      setMesajBanner({
        tur: "basari",
        metin: veri.mesaj ?? "Yedek listeye eklendiniz.",
      });
      await verileriYukle();
    } catch (e) {
      setMesajBanner({
        tur: "hata",
        metin: e instanceof Error ? e.message : "Kayıt oluşturulamadı.",
      });
    } finally {
      setYedekGonderiliyor(false);
    }
  }

  // ── Yükleniyor / Misafir Durumu ────────────────────────────────────────────

  if (yukleniyor && !kimlik) {
    return (
      <div className="space-y-4">
        <div className="glass-panel h-32 animate-pulse rounded-[30px]" />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="glass-panel h-48 animate-pulse rounded-[28px]" />
          <div className="glass-panel h-48 animate-pulse rounded-[28px]" />
        </div>
      </div>
    );
  }

  if (!kimlik?.hasta) {
    return (
      <section className="mx-auto max-w-xl pt-8">
        <div className="glass-elevated rounded-[34px] p-8 text-center sm:p-10">
          <div className="glass-pill mx-auto flex h-14 w-14 items-center justify-center rounded-2xl">
            <CalendarIcon className="h-7 w-7 text-teal-400" />
          </div>
          <h1 className="mt-5 text-2xl font-bold text-ink-primary">
            Hasta Merkezine Giriş Yapın
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
            Aktif randevularınızı yönetmek, tek dokunuşla iptal edip yedek liste
            motorunu izlemek, yedek sırasına yazılmak ve teyit bildirimlerini
            yanıtlamak için oturum açın.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href="/giris"
              className="glass-btn-primary inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-semibold"
            >
              <LogInIcon className="h-4 w-4" />
              <span>Giriş Yap (Demo Hesaplar)</span>
            </Link>
            <Link
              href="/kayit"
              className="glass-btn-secondary rounded-2xl px-6 py-3 text-sm font-semibold"
            >
              Yeni Hesap Oluştur
            </Link>
          </div>
        </div>
      </section>
    );
  }

  // ── Giriş Yapmış Hasta Merkezi ─────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Hasta Üst Profil Kartı */}
      <section className="glass-elevated rounded-[32px] p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-400 to-sky-500 text-lg font-bold text-white shadow-lg">
              {kimlik.hasta.ad.charAt(0)}
              {kimlik.hasta.soyad.charAt(0)}
            </div>
            <div>
              <p className="text-xs font-semibold tracking-wider text-teal-400 uppercase">
                Kişisel Sağlık Alanı
              </p>
              <h1 className="text-2xl font-bold text-ink-primary">
                {kimlik.hasta.ad} {kimlik.hasta.soyad}
              </h1>
              <p className="mt-0.5 text-xs text-ink-muted">
                Tercih edilen iletişim kanalı:{" "}
                <span className="font-semibold text-ink-secondary uppercase">
                  {kimlik.hasta.kanal}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => verileriYukle()}
              disabled={yukleniyor}
              className="glass-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
            >
              <RefreshIcon className={`h-3.5 w-3.5 ${yukleniyor ? "animate-spin" : ""}`} />
              <span>Yenile</span>
            </button>
            <Link
              href="/sohbet"
              className="glass-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
            >
              <SparklesIcon className="h-3.5 w-3.5" />
              <span>Yeni Randevu Al</span>
            </Link>
          </div>
        </div>

        {/* Özet Sayaçlar */}
        <div className="mt-6 grid grid-cols-3 gap-3">
          <div className="glass-subtle rounded-2xl px-4 py-3">
            <p className="text-[11px] text-ink-muted">Toplam Randevu</p>
            <p className="mt-1 text-xl font-bold text-ink-primary tabular-nums-clean">
              {randevular.length}
            </p>
          </div>
          <div className="glass-subtle rounded-2xl px-4 py-3">
            <p className="text-[11px] text-ink-muted">Yedek Kaydı</p>
            <p className="mt-1 text-xl font-bold text-amber-300 tabular-nums-clean">
              {yedekler.length}
            </p>
          </div>
          <div className="glass-subtle rounded-2xl px-4 py-3">
            <p className="text-[11px] text-ink-muted">Yanıt Bekleyen Onay</p>
            <p className="mt-1 text-xl font-bold text-teal-400 tabular-nums-clean">
              {bekleyenBildirimSayisi}
            </p>
          </div>
        </div>
      </section>

      {/* Bildirim / Sonuç Banner'ı */}
      {mesajBanner && (
        <div
          className={`animate-fade-in-up flex items-center justify-between gap-3 rounded-2xl border px-5 py-3.5 text-sm backdrop-blur-xl ${
            mesajBanner.tur === "basari"
              ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-100"
              : "border-rose-400/45 bg-rose-500/15 text-rose-100"
          }`}
        >
          <span className="flex items-center gap-2">
            {mesajBanner.tur === "basari" ? (
              <CheckCircleIcon className="h-4 w-4 shrink-0 text-emerald-300" />
            ) : (
              <AlertTriangleIcon className="h-4 w-4 shrink-0 text-rose-300" />
            )}
            <span>{mesajBanner.metin}</span>
          </span>
          <button
            type="button"
            onClick={() => setMesajBanner(null)}
            className="text-xs opacity-75 hover:opacity-100"
          >
            Kapat
          </button>
        </div>
      )}

      {/* Segmented iOS 27 Glass Tab Control */}
      <div className="glass-panel inline-flex flex-wrap gap-1.5 rounded-full p-1.5">
        <button
          type="button"
          onClick={() => setSekme("randevular")}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
            sekme === "randevular"
              ? "glass-btn-primary"
              : "text-ink-secondary hover:text-ink-primary"
          }`}
        >
          <CalendarIcon className="h-3.5 w-3.5" />
          <span>Randevularım ({randevular.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSekme("yedek")}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
            sekme === "yedek"
              ? "glass-btn-primary"
              : "text-ink-secondary hover:text-ink-primary"
          }`}
        >
          <ZapIcon className="h-3.5 w-3.5" />
          <span>Yedek Listem ({yedekler.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSekme("bildirimler")}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
            sekme === "bildirimler"
              ? "glass-btn-primary"
              : "text-ink-secondary hover:text-ink-primary"
          }`}
        >
          <BellIcon className="h-3.5 w-3.5" />
          <span>Bildirimler & Onaylar</span>
          {bekleyenBildirimSayisi > 0 && (
            <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
              {bekleyenBildirimSayisi}
            </span>
          )}
        </button>
      </div>

      {/* ── SEKME 1: Randevularım ─────────────────────────────────────────── */}
      {sekme === "randevular" && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-ink-primary">
              Randevu Biletleri
            </h2>
            <div className="glass-subtle inline-flex rounded-full p-1 text-xs">
              <button
                type="button"
                onClick={() => setRandevuFiltre("gelecek")}
                className={`rounded-full px-3 py-1 font-medium transition ${
                  randevuFiltre === "gelecek"
                    ? "glass-btn-primary"
                    : "text-ink-secondary"
                }`}
              >
                Aktif & Gelecek
              </button>
              <button
                type="button"
                onClick={() => setRandevuFiltre("tumu")}
                className={`rounded-full px-3 py-1 font-medium transition ${
                  randevuFiltre === "tumu"
                    ? "glass-btn-primary"
                    : "text-ink-secondary"
                }`}
              >
                Tüm Geçmiş ({randevular.length})
              </button>
            </div>
          </div>

          {filtrelenmisRandevular.length === 0 ? (
            <div className="glass-panel rounded-[28px] p-8 text-center">
              <p className="text-sm text-ink-secondary">
                Bu görünümde gösterilecek randevu bulunamadı.
              </p>
              <Link
                href="/sohbet"
                className="glass-btn-primary mt-4 inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-semibold"
              >
                <span>AI Asistan ile Randevu Planla</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filtrelenmisRandevular.map((r) => {
                const durumBilgisi = DURUM_STILI[r.durum] ?? {
                  etiket: r.durum,
                  sinif: "border-white/20 bg-white/10 text-ink-secondary",
                };
                const gelecekMi = r.zaman
                  ? new Date(r.zaman).getTime() > Date.now()
                  : false;
                const iptalEdilebilir =
                  gelecekMi && (r.durum === "aktif" || r.durum === "onaylandi");
                const risk = r.no_show_olasiligi ?? 0;

                return (
                  <article
                    key={r.id}
                    className="glass-panel flex flex-col justify-between rounded-[28px] p-5 transition hover:-translate-y-0.5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="text-[11px] font-medium text-ink-muted">
                            Randevu #{r.id} · {r.kaynak}
                          </span>
                          <h3 className="mt-0.5 text-lg font-bold text-ink-primary">
                            {r.brans ?? "Poliklinik"}
                          </h3>
                          <p className="text-xs text-ink-secondary">
                            {r.doktor ?? "Hekim bilgisi yok"}
                          </p>
                        </div>
                        <span
                          className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${durumBilgisi.sinif}`}
                        >
                          {durumBilgisi.etiket}
                        </span>
                      </div>

                      <div className="glass-subtle mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs">
                        <span className="flex items-center gap-1.5 font-semibold text-ink-primary">
                          <ClockIcon className="h-4 w-4 text-teal-400" />
                          {r.zaman ? tarihSaatTR(r.zaman) : "—"}
                        </span>
                        {r.hava && (
                          <span className="flex items-center gap-1 text-ink-muted">
                            <CloudIcon className="h-3.5 w-3.5 text-sky-400" />
                            {r.hava}
                          </span>
                        )}
                      </div>

                      {r.no_show_olasiligi !== null && (
                        <div className="mt-3.5">
                          <div className="flex items-center justify-between text-[11px] text-ink-muted">
                            <span className="flex items-center gap-1">
                              <ActivityIcon className="h-3.5 w-3.5 text-sky-400" />
                              No-Show Risk Skoru
                            </span>
                            <span className="font-semibold text-ink-primary tabular-nums-clean">
                              {yuzdeTR(risk)}
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${
                                risk >= 0.6
                                  ? "from-amber-400 to-rose-400"
                                  : "from-emerald-400 to-teal-400"
                              }`}
                              style={{ width: `${Math.min(100, Math.max(6, risk * 100))}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {iptalEdilebilir && (
                      <div className="mt-4 border-t border-hairline pt-3.5">
                        {iptalOnayId === r.id ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-rose-300">
                              İptal edilsin mi? (Yedek motoru tetiklenir)
                            </span>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => randevuIptalEt(r.id)}
                                disabled={islemId === `iptal-${r.id}`}
                                className="glass-btn-danger rounded-xl px-3 py-1.5 text-xs font-semibold"
                              >
                                Evet, İptal Et
                              </button>
                              <button
                                type="button"
                                onClick={() => setIptalOnayId(null)}
                                className="glass-pill rounded-xl px-3 py-1.5 text-xs text-ink-secondary"
                              >
                                Vazgeç
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setIptalOnayId(r.id)}
                            className="glass-btn-danger inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                          >
                            <XCircleIcon className="h-3.5 w-3.5" />
                            <span>Randevuyu İptal Et</span>
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ── SEKME 2: Yedek Listem ─────────────────────────────────────────── */}
      {sekme === "yedek" && (
        <section className="grid gap-5 lg:grid-cols-12">
          <div className="glass-panel rounded-[28px] p-6 lg:col-span-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-primary">
              <ZapIcon className="h-4 w-4 text-amber-400" />
              <span>Akıllı Yedek Sırasına Yazıl</span>
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
              İstediğiniz branşta boş yer yoksa sıraya girin. Herhangi bir hasta
              randevusunu iptal ettiği anda sistem aciliyet ve konuma göre size
              öncelikli teklif gönderir.
            </p>

            <form onSubmit={yedekKaydiOlustur} className="mt-5 space-y-3.5">
              <div>
                <label className="text-xs font-medium text-ink-secondary">
                  Poliklinik Branşı
                </label>
                <select
                  value={yedekForm.bransId}
                  onChange={(e) =>
                    setYedekForm((o) => ({ ...o, bransId: e.target.value }))
                  }
                  className="glass-input mt-1.5 w-full rounded-2xl px-3.5 py-2.5 text-sm"
                  required
                >
                  {branslar.map((b) => (
                    <option key={b.id} value={b.id} className="bg-slate-900 text-white">
                      {b.ad}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-ink-secondary">
                  Hastane Tercihi (Opsiyonel)
                </label>
                <select
                  value={yedekForm.hastaneId}
                  onChange={(e) =>
                    setYedekForm((o) => ({ ...o, hastaneId: e.target.value }))
                  }
                  className="glass-input mt-1.5 w-full rounded-2xl px-3.5 py-2.5 text-sm"
                >
                  <option value="" className="bg-slate-900 text-white">
                    Herhangi bir uygun hastane
                  </option>
                  {hastaneler.map((h) => (
                    <option key={h.id} value={h.id} className="bg-slate-900 text-white">
                      {h.ad} {h.il ? `(${h.il})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-ink-secondary">
                  Aciliyet Seviyesi
                </label>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {[
                    { deger: "normal", etiket: "Normal" },
                    { deger: "yuksek", etiket: "Yüksek" },
                    { deger: "acil", etiket: "Acil" },
                  ].map((opt) => (
                    <button
                      key={opt.deger}
                      type="button"
                      onClick={() =>
                        setYedekForm((o) => ({ ...o, aciliyet: opt.deger }))
                      }
                      className={`rounded-xl py-2 text-xs font-semibold transition ${
                        yedekForm.aciliyet === opt.deger
                          ? "glass-btn-primary"
                          : "glass-subtle text-ink-secondary"
                      }`}
                    >
                      {opt.etiket}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-ink-secondary">
                  Kısa Şikayet Notu (Opsiyonel)
                </label>
                <textarea
                  rows={2}
                  value={yedekForm.sikayet}
                  onChange={(e) =>
                    setYedekForm((o) => ({ ...o, sikayet: e.target.value }))
                  }
                  placeholder="Örn. Kontrol muayenesi için erken tarih bekliyorum."
                  className="glass-input mt-1.5 w-full rounded-2xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={yedekGonderiliyor || !yedekForm.bransId}
                className="glass-btn-primary w-full rounded-2xl px-4 py-3 text-xs font-semibold disabled:opacity-50"
              >
                {yedekGonderiliyor
                  ? "Kaydediliyor…"
                  : "Yedek Sırasına Kaydol"}
              </button>
            </form>
          </div>

          <div className="space-y-3 lg:col-span-7">
            <h2 className="text-base font-semibold text-ink-primary">
              Mevcut Yedek Kayıtlarım
            </h2>

            {yedekler.length === 0 ? (
              <div className="glass-panel rounded-[28px] p-8 text-center text-sm text-ink-secondary">
                Henüz aktif veya geçmiş yedek liste kaydınız yok.
              </div>
            ) : (
              yedekler.map((y) => {
                const durum = YEDEK_DURUM_STILI[y.durum] ?? {
                  etiket: y.durum,
                  sinif: "border-white/20 bg-white/10 text-ink-secondary",
                };
                return (
                  <div
                    key={y.id}
                    className="glass-panel rounded-[26px] p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-base font-semibold text-ink-primary">
                          {y.branslar?.ad ?? "Branş"}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {y.hastaneler?.ad ?? "Herhangi bir hastane"} ·{" "}
                          {tarihSaatTR(y.kayit_zamani)}
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${durum.sinif}`}
                      >
                        {durum.etiket}
                      </span>
                    </div>
                    {y.sikayet && (
                      <p className="mt-2.5 text-xs text-ink-secondary">
                        “{y.sikayet}”
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                      <span className="glass-pill rounded-full px-2.5 py-0.5 uppercase">
                        Aciliyet: {y.aciliyet}
                      </span>
                      {y.teklif_bitis_zamani && (
                        <span>
                          Teklif bitiş: {tarihSaatTR(y.teklif_bitis_zamani)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* ── SEKME 3: Bildirimler & Onaylar ────────────────────────────────── */}
      {sekme === "bildirimler" && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink-primary">
              Bildirim & Teklif Kutusu
            </h2>
            <span className="text-xs text-ink-muted">
              Son {bildirimler.length} kayıt
            </span>
          </div>

          {bildirimler.length === 0 ? (
            <div className="glass-panel rounded-[28px] p-8 text-center text-sm text-ink-secondary">
              Henüz hesabınıza gönderilmiş bir bildirim bulunmuyor.
            </div>
          ) : (
            <div className="grid gap-3.5">
              {bildirimler.map((b) => {
                const yanitlanabilir =
                  b.yanit === null &&
                  (b.tur === "teyit" || b.tur === "yedek_teklifi");
                const mesgulBu = islemId === `bildirim-${b.id}`;

                return (
                  <div
                    key={b.id}
                    className={`glass-panel rounded-[26px] p-5 ${
                      yanitlanabilir ? "border-amber-400/45" : ""
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="glass-pill rounded-full px-3 py-0.5 text-[11px] font-semibold text-teal-300">
                          {BILDIRIM_TURU[b.tur] ?? b.tur}
                        </span>
                        <span className="text-[11px] text-ink-muted uppercase">
                          {b.kanal}
                        </span>
                      </div>
                      <span className="text-[11px] text-ink-muted">
                        {tarihSaatTR(b.gonderim_zamani)}
                      </span>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-ink-primary">
                      {b.mesaj_metni}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3">
                      {b.yanit ? (
                        <span className="glass-subtle rounded-full px-3 py-1 text-xs font-medium text-ink-secondary">
                          Yanıtınız: <strong className="text-ink-primary">{b.yanit}</strong>
                        </span>
                      ) : yanitlanabilir ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => bildirimYanitla(b.id, "EVET")}
                            disabled={mesgulBu}
                            className="glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
                          >
                            <CheckCircleIcon className="h-3.5 w-3.5" />
                            <span>Onayla (EVET)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => bildirimYanitla(b.id, "İPTAL")}
                            disabled={mesgulBu}
                            className="glass-btn-danger inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
                          >
                            <XCircleIcon className="h-3.5 w-3.5" />
                            <span>Reddet / İptal Et</span>
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-ink-muted">
                          Bilgilendirme mesajı
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
