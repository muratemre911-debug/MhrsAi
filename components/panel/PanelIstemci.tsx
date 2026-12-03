"use client";

import { useMemo, useState } from "react";
import type { IstatistikPaketi } from "@/lib/istatistik";
import IstatistikKarti from "@/components/panel/IstatistikKarti";
import {
  ActivityIcon,
  BellIcon,
  CalendarIcon,
  ChartBarIcon,
  RefreshIcon,
  SearchIcon,
  ShieldCheckIcon,
  SparklesIcon,
  ZapIcon,
} from "@/components/ui/Ikonlar";

function yuzde(deger: number, basamak = 1): string {
  return new Intl.NumberFormat("tr-TR", {
    style: "percent",
    minimumFractionDigits: basamak,
    maximumFractionDigits: basamak,
  }).format(deger);
}

function sayi(deger: number): string {
  return new Intl.NumberFormat("tr-TR").format(deger);
}

function ayEtiketi(ay: string): string {
  return new Date(ay).toLocaleDateString("tr-TR", {
    month: "short",
    year: "2-digit",
  });
}

function YiginBar({
  parcalar,
}: {
  parcalar: Array<{ etiket: string; deger: number; renk: string; nokta: string }>;
}) {
  const toplam = parcalar.reduce((t, p) => t + p.deger, 0);
  return (
    <div>
      <div className="flex h-4 w-full overflow-hidden rounded-full bg-white/10 p-0.5">
        {parcalar
          .filter((p) => p.deger > 0)
          .map((p) => (
            <div
              key={p.etiket}
              className={`h-full first:rounded-l-full last:rounded-r-full ${p.renk}`}
              style={{ width: `${(p.deger / (toplam || 1)) * 100}%` }}
              title={`${p.etiket}: ${sayi(p.deger)}`}
            />
          ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-secondary">
        {parcalar.map((p) => (
          <span key={p.etiket} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${p.nokta}`} />
            <span>{p.etiket}:</span>
            <strong className="font-semibold text-ink-primary tabular-nums-clean">
              {sayi(p.deger)}
            </strong>
          </span>
        ))}
      </div>
    </div>
  );
}

type SiralamaAlani = "oran" | "aktif" | "gelmedi";

export default function PanelIstemci({
  baslangicVerisi,
}: {
  baslangicVerisi: IstatistikPaketi;
}) {
  const [veri, setVeri] = useState<IstatistikPaketi>(baslangicVerisi);
  const [yenileniyor, setYenileniyor] = useState(false);
  const [yenileHatasi, setYenileHatasi] = useState<string | null>(null);
  const [arama, setArama] = useState("");
  const [siralama, setSiralama] = useState<SiralamaAlani>("oran");

  async function veriyiYenile() {
    setYenileniyor(true);
    setYenileHatasi(null);
    try {
      const yanit = await fetch("/api/istatistik", { cache: "no-store" });
      if (!yanit.ok) throw new Error("Güncel veriler alınamadı.");
      const yeniVeri = (await yanit.json()) as IstatistikPaketi;
      setVeri(yeniVeri);
    } catch (e) {
      setYenileHatasi(e instanceof Error ? e.message : "Yenileme başarısız.");
    } finally {
      setYenileniyor(false);
    }
  }

  const aylik = useMemo(
    () => [...veri.aylikKurtarilan].reverse(),
    [veri.aylikKurtarilan],
  );
  const maxAy = Math.max(...aylik.map((a) => a.adet), 1);

  const teyitToplam =
    veri.bildirimler.teyit.evet +
    veri.bildirimler.teyit.iptal +
    veri.bildirimler.teyit.sureDoldu +
    veri.bildirimler.teyit.bekleyen;

  const filtrelenmisPoliklinikler = useMemo(() => {
    const q = arama.trim().toLocaleLowerCase("tr");
    return veri.poliklinikPerformans
      .filter((p) => (q ? p.brans.toLocaleLowerCase("tr").includes(q) : true))
      .sort((a, b) => {
        if (siralama === "aktif") return b.aktifRandevu - a.aktifRandevu;
        if (siralama === "gelmedi") return b.gelmemeSayisi - a.gelmemeSayisi;
        return (b.gelmemeOrani ?? 0) - (a.gelmemeOrani ?? 0);
      })
      .slice(0, 12);
  }, [veri.poliklinikPerformans, arama, siralama]);

  const maxKatsayi = Math.max(
    Math.abs(veri.model.sabit),
    ...veri.model.katsayilar.map((k) => Math.abs(k.deger)),
    0.5,
  );

  return (
    <div className="space-y-6">
      {/* ── Spatial Command Header ───────────────────────────────────────── */}
      <header className="glass-elevated flex flex-wrap items-center justify-between gap-4 rounded-[32px] p-6 sm:p-7">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse-soft" />
            <span className="text-xs font-semibold tracking-wider text-teal-400 uppercase">
              Başhekim & Yönetici Komuta Merkezi
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Canlı Sistem Analitiği
          </h1>
          <p className="mt-1 text-xs text-ink-secondary sm:text-sm">
            AI triyaj, no-show makine öğrenmesi, overbooking kapasitesi ve yedek
            liste kurtarma telemetrisi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            suppressHydrationWarning
            className="glass-pill rounded-full px-3.5 py-1.5 text-xs text-ink-secondary tabular-nums-clean"
          >
            Son güncelleme:{" "}
            {new Date(veri.olusturuldu).toLocaleTimeString("tr-TR")}
          </span>
          <button
            type="button"
            onClick={veriyiYenile}
            disabled={yenileniyor}
            className="glass-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-50"
          >
            <RefreshIcon
              className={`h-3.5 w-3.5 ${yenileniyor ? "animate-spin" : ""}`}
            />
            <span>{yenileniyor ? "Yenileniyor…" : "Canlı Yenile"}</span>
          </button>
        </div>
      </header>

      {yenileHatasi && (
        <div className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
          {yenileHatasi}
        </div>
      )}

      {/* ── 4 KPI Spotlight Cards ────────────────────────────────────────── */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <IstatistikKarti
          vurgu
          baslik="Bu ay yapay zekâ ile boş kalmaktan kurtarılan randevu"
          deger={sayi(veri.ozet.buAyKurtarilan)}
          rozet="Modül 5"
          ikon={<ZapIcon className="h-4 w-4 text-teal-400" />}
          altBilgi={`Toplamda ${sayi(veri.ozet.yedektenKurtarilan)} kurtarılan randevu`}
        />
        <IstatistikKarti
          baslik="Genel no-show (gelmedi) oranı"
          deger={yuzde(veri.ozet.gelmemOrani)}
          ikon={<ActivityIcon className="h-4 w-4 text-amber-400" />}
          ilerlemeYuzde={veri.ozet.gelmemOrani * 100}
          altBilgi={`${sayi(veri.ozet.riskliAktifRandevu)} aktif randevu %60+ risk altında`}
        />
        <IstatistikKarti
          baslik="Aktif / onaylı randevu"
          deger={sayi(veri.ozet.aktifRandevu)}
          ikon={<CalendarIcon className="h-4 w-4 text-sky-400" />}
          altBilgi={`${sayi(veri.ozet.overbookingSlot)} slot esnek overbooking'e açık`}
        />
        <IstatistikKarti
          baslik="No-show modeli (Test AUC)"
          deger={veri.model.aucTest.toFixed(3)}
          rozet={veri.model.surum}
          ikon={<ChartBarIcon className="h-4 w-4 text-violet-400" />}
          ilerlemeYuzde={veri.model.aucTest * 100}
          altBilgi={`Doğruluk ${yuzde(veri.model.dogruluk, 0)} · Eğitim AUC ${veri.model.aucEgitim.toFixed(3)}`}
        />
      </section>

      {/* ── Charts Row: Monthly Recovery + Triage & Confirmation ─────────── */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* Monthly Bar Chart */}
        <div className="glass-panel rounded-[30px] p-6 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink-primary">
                Yedekten Kurtarılan Randevular (Aylık)
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Kaynak: <code className="rounded bg-white/10 px-1.5 py-0.5">vw_yedekten_kurtarilan</code>
              </p>
            </div>
            <span className="glass-pill rounded-full px-3 py-1 text-xs font-semibold text-teal-400 tabular-nums-clean">
              Toplam {sayi(veri.ozet.yedektenKurtarilan)}
            </span>
          </div>

          {aylik.length === 0 ? (
            <p className="mt-10 text-center text-sm text-ink-muted">
              Henüz aylık kurtarma verisi yok.
            </p>
          ) : (
            <div className="mt-6 flex h-52 items-end gap-2.5 border-b border-hairline pb-3">
              {aylik.map((a) => {
                const yukseklik = Math.max((a.adet / maxAy) * 100, 6);
                const zirve = a.adet === maxAy;
                return (
                  <div
                    key={a.ay}
                    className="group flex flex-1 flex-col items-center gap-2"
                  >
                    <span className="text-[11px] font-semibold text-ink-primary tabular-nums-clean">
                      {sayi(a.adet)}
                    </span>
                    <div className="relative flex h-36 w-full items-end justify-center">
                      <div
                        className={`w-full max-w-[34px] rounded-t-2xl transition-all duration-300 group-hover:brightness-115 ${
                          zirve
                            ? "bg-gradient-to-t from-teal-500 via-cyan-400 to-sky-300 shadow-[0_0_24px_-4px_rgba(45,212,191,0.6)]"
                            : "bg-gradient-to-t from-teal-500/75 to-sky-400/80"
                        }`}
                        style={{ height: `${yukseklik}%` }}
                        title={`${ayEtiketi(a.ay)}: ${sayi(a.adet)} kurtarılan randevu`}
                      />
                    </div>
                    <span className="text-[10px] font-medium text-ink-muted">
                      {ayEtiketi(a.ay)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Triage + Confirmations + Waitlist Funnel */}
        <div className="glass-panel flex flex-col justify-between space-y-5 rounded-[30px] p-6 lg:col-span-6">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
                <SparklesIcon className="h-4 w-4 text-teal-400" />
                <span>AI Triyaj Aciliyet Dağılımı</span>
              </h2>
              <span className="text-xs text-ink-muted tabular-nums-clean">
                {sayi(veri.triyaj.toplam)} analiz
              </span>
            </div>
            <YiginBar
              parcalar={[
                {
                  etiket: "Normal",
                  deger: veri.triyaj.aciliyet.normal ?? 0,
                  renk: "bg-gradient-to-r from-emerald-400 to-teal-400",
                  nokta: "bg-emerald-400",
                },
                {
                  etiket: "Yüksek",
                  deger: veri.triyaj.aciliyet.yuksek ?? 0,
                  renk: "bg-gradient-to-r from-amber-400 to-orange-400",
                  nokta: "bg-amber-400",
                },
                {
                  etiket: "Acil",
                  deger: veri.triyaj.aciliyet.acil ?? 0,
                  renk: "bg-gradient-to-r from-rose-500 to-red-500",
                  nokta: "bg-rose-500",
                },
              ]}
            />
          </div>

          <div className="border-t border-hairline pt-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
                <BellIcon className="h-4 w-4 text-sky-400" />
                <span>24 Saat Teyit Yanıtları</span>
              </h2>
              <span className="text-xs text-ink-muted tabular-nums-clean">
                {sayi(teyitToplam)} bildirim
              </span>
            </div>
            <YiginBar
              parcalar={[
                {
                  etiket: "Evet",
                  deger: veri.bildirimler.teyit.evet,
                  renk: "bg-emerald-400",
                  nokta: "bg-emerald-400",
                },
                {
                  etiket: "İptal",
                  deger: veri.bildirimler.teyit.iptal,
                  renk: "bg-rose-400",
                  nokta: "bg-rose-400",
                },
                {
                  etiket: "Süre doldu",
                  deger: veri.bildirimler.teyit.sureDoldu,
                  renk: "bg-slate-400",
                  nokta: "bg-slate-400",
                },
                {
                  etiket: "Yanıt bekliyor",
                  deger: veri.bildirimler.teyit.bekleyen,
                  renk: "bg-sky-400",
                  nokta: "bg-sky-400",
                },
              ]}
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5 border-t border-hairline pt-4">
            <div className="glass-subtle rounded-2xl p-3 text-center">
              <p className="text-lg font-bold text-ink-primary tabular-nums-clean">
                {sayi(veri.yedekListe.bekleyen)}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Yedekte bekliyor
              </p>
            </div>
            <div className="glass-subtle rounded-2xl p-3 text-center">
              <p className="text-lg font-bold text-amber-300 tabular-nums-clean">
                {sayi(veri.yedekListe.teklifGonderilen)}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted">Aktif teklif</p>
            </div>
            <div className="glass-subtle rounded-2xl p-3 text-center">
              <p className="text-lg font-bold text-emerald-300 tabular-nums-clean">
                {sayi(veri.yedekListe.randevulandi)}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Randevuya dönüştü
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Interactive Poliklinik Performance Table ──────────────────────── */}
      <section className="glass-panel rounded-[30px] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-ink-primary">
              Poliklinik No-Show Performansı
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Kaynak:{" "}
              <code className="rounded bg-white/10 px-1.5 py-0.5">
                vw_poliklinik_performans
              </code>{" "}
              — yüksek oranlı branşlar overbooking politikalarını besler.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="glass-input flex items-center gap-2 rounded-full px-3.5 py-1.5">
              <SearchIcon className="h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                value={arama}
                onChange={(e) => setArama(e.target.value)}
                placeholder="Branş ara…"
                className="w-36 bg-transparent text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none"
              />
            </div>

            <div className="glass-subtle inline-flex rounded-full p-1 text-[11px]">
              {[
                { id: "oran", etiket: "Risk Oranı" },
                { id: "aktif", etiket: "Aktif" },
                { id: "gelmedi", etiket: "Gelmedi" },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSiralama(s.id as SiralamaAlani)}
                  className={`rounded-full px-3 py-1 font-medium transition ${
                    siralama === s.id
                      ? "glass-btn-primary"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {s.etiket}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-hairline text-left text-[11px] tracking-wider text-ink-muted uppercase">
                <th className="pb-3 pr-4 font-semibold">Branş</th>
                <th className="pb-3 pr-4 font-semibold">Aktif Randevu</th>
                <th className="pb-3 pr-4 font-semibold">Gelmedi</th>
                <th className="pb-3 pr-4 font-semibold">No-Show Oranı</th>
                <th className="pb-3 font-semibold">Risk Durumu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filtrelenmisPoliklinikler.map((p, idx) => {
                const oran = p.gelmemeOrani ?? 0;
                const riskYuksek = oran >= 0.25;
                const riskOrta = oran >= 0.16 && oran < 0.25;

                return (
                  <tr
                    key={`${p.brans}-${idx}`}
                    className="transition hover:bg-white/[0.04]"
                  >
                    <td className="py-3 pr-4 font-semibold text-ink-primary">
                      {p.brans}
                    </td>
                    <td className="py-3 pr-4 text-ink-secondary tabular-nums-clean">
                      {sayi(p.aktifRandevu)}
                    </td>
                    <td className="py-3 pr-4 text-ink-secondary tabular-nums-clean">
                      {sayi(p.gelmemeSayisi)}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        <div className="h-2 w-36 overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${
                              riskYuksek
                                ? "from-amber-400 to-rose-500"
                                : riskOrta
                                  ? "from-sky-400 to-amber-400"
                                  : "from-emerald-400 to-teal-400"
                            }`}
                            style={{ width: `${Math.min(100, oran * 100)}%` }}
                          />
                        </div>
                        <span className="font-semibold text-ink-primary tabular-nums-clean">
                          {yuzde(oran)}
                        </span>
                      </div>
                    </td>
                    <td className="py-3">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          riskYuksek
                            ? "border-rose-400/40 bg-rose-400/15 text-rose-300"
                            : riskOrta
                              ? "border-amber-400/40 bg-amber-400/15 text-amber-300"
                              : "border-emerald-400/40 bg-emerald-400/15 text-emerald-300"
                        }`}
                      >
                        {riskYuksek ? "Yüksek" : riskOrta ? "Orta" : "Düşük"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── MLOps & Logistic Regression Lab ──────────────────────────────── */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* Metrics & Confusion Matrix */}
        <div className="glass-panel rounded-[30px] p-6 lg:col-span-5">
          <h2 className="text-sm font-semibold text-ink-primary">
            No-Show Modeli ({veri.model.surum}) — Doğrulama Matrisi
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Sıfırdan eğitilmiş lojistik regresyon modelinin test seti başarımı.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="glass-subtle rounded-2xl p-3.5">
              <p className="text-[11px] text-ink-muted">AUC (Test / Eğitim)</p>
              <p className="mt-1 text-lg font-bold text-ink-primary tabular-nums-clean">
                {veri.model.aucTest.toFixed(3)} / {veri.model.aucEgitim.toFixed(3)}
              </p>
            </div>
            <div className="glass-subtle rounded-2xl p-3.5">
              <p className="text-[11px] text-ink-muted">Hassasiyet / Geri Çağırma</p>
              <p className="mt-1 text-lg font-bold text-ink-primary tabular-nums-clean">
                {yuzde(veri.model.hassasiyet, 0)} /{" "}
                {yuzde(veri.model.geriCagirma, 0)}
              </p>
            </div>
          </div>

          <div className="mt-4">
            <p className="mb-2 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
              Karışıklık Matrisi (Test Seti)
            </p>
            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-3">
                <p className="text-[10px] font-semibold text-emerald-300">
                  TP (Doğru Pozitif)
                </p>
                <p className="mt-1 text-xl font-bold text-ink-primary tabular-nums-clean">
                  {sayi(veri.model.karisiklik.tp)}
                </p>
              </div>
              <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3">
                <p className="text-[10px] font-semibold text-amber-300">
                  FP (Yanlış Pozitif)
                </p>
                <p className="mt-1 text-xl font-bold text-ink-primary tabular-nums-clean">
                  {sayi(veri.model.karisiklik.fp)}
                </p>
              </div>
              <div className="rounded-2xl border border-sky-400/30 bg-sky-500/10 p-3">
                <p className="text-[10px] font-semibold text-sky-300">
                  TN (Doğru Negatif)
                </p>
                <p className="mt-1 text-xl font-bold text-ink-primary tabular-nums-clean">
                  {sayi(veri.model.karisiklik.tn)}
                </p>
              </div>
              <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-3">
                <p className="text-[10px] font-semibold text-rose-300">
                  FN (Yanlış Negatif)
                </p>
                <p className="mt-1 text-xl font-bold text-ink-primary tabular-nums-clean">
                  {sayi(veri.model.karisiklik.fn)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Feature Coefficients Diverging Chart */}
        <div className="glass-panel rounded-[30px] p-6 lg:col-span-7">
          <h2 className="text-sm font-semibold text-ink-primary">
            Öğrenilen Özellik Katsayıları (Ham Uzay)
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Pozitif ağırlıklar no-show riskini artırır; negatif ağırlıklar
            hastanın randevuya gelme eğilimini güçlendirir.
          </p>

          <div className="mt-4 space-y-2.5">
            {[{ ozellik: "sabit (intercept)", deger: veri.model.sabit }, ...veri.model.katsayilar].map(
              (k) => {
                const oran = Math.min(100, (Math.abs(k.deger) / maxKatsayi) * 100);
                const pozitif = k.deger >= 0;
                return (
                  <div
                    key={k.ozellik}
                    className="grid grid-cols-12 items-center gap-3 text-xs"
                  >
                    <span className="col-span-5 truncate font-medium text-ink-secondary sm:col-span-4">
                      {k.ozellik}
                    </span>
                    <div className="col-span-5 flex h-2.5 items-center overflow-hidden rounded-full bg-white/10 sm:col-span-6">
                      <div
                        className={`h-full rounded-full ${
                          pozitif
                            ? "bg-gradient-to-r from-amber-400 to-rose-400"
                            : "bg-gradient-to-r from-teal-400 to-emerald-400"
                        }`}
                        style={{ width: `${Math.max(4, oran)}%` }}
                      />
                    </div>
                    <span
                      className={`col-span-2 text-right font-semibold tabular-nums-clean ${
                        pozitif ? "text-rose-300" : "text-emerald-300"
                      }`}
                    >
                      {pozitif ? "+" : ""}
                      {k.deger}
                    </span>
                  </div>
                );
              },
            )}
          </div>
        </div>
      </section>

      {/* ── Telemetry Strip ──────────────────────────────────────────────── */}
      <div className="glass-subtle flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3.5 text-xs text-ink-muted">
        <span className="flex flex-wrap items-center gap-2">
          <ShieldCheckIcon className="h-4 w-4 text-emerald-400" />
          <span>
            {sayi(veri.ozet.toplamHasta)} sentetik hasta ·{" "}
            {sayi(veri.ozet.toplamRandevu)} randevu ·{" "}
            {sayi(veri.ozet.gelecekSlot)} gelecek slot
          </span>
        </span>
        <span>
          Canlı AI triyaj: DeepSeek {sayi(veri.triyaj.canliModel.deepseek ?? 0)} /
          Kural {sayi(veri.triyaj.canliModel.kural ?? 0)} çağrı
        </span>
      </div>
    </div>
  );
}
