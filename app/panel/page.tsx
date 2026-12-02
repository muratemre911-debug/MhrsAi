// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 6 — Yönetim Paneli (canlı analitik)
// Veri: lib/istatistik.ts → vw_* görünümleri + model metrikleri.
// Sunucu bileşenidir; her istekte güncel okur (force-dynamic).
// ─────────────────────────────────────────────────────────────────────────────

import IstatistikKarti from "@/components/panel/IstatistikKarti";
import { istatistikTopla, type IstatistikPaketi } from "@/lib/istatistik";

export const dynamic = "force-dynamic";
export const metadata = { title: "Yönetim Paneli" };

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

/** Yatay yığılmış oran çubuğu + gösterge */
function YiginBar({
  parcalar,
}: {
  parcalar: Array<{ etiket: string; deger: number; renk: string }>;
}) {
  const toplam = parcalar.reduce((t, p) => t + p.deger, 0);
  return (
    <div>
      <div className="flex h-6 w-full overflow-hidden rounded-lg bg-slate-100">
        {parcalar
          .filter((p) => p.deger > 0)
          .map((p) => (
            <div
              key={p.etiket}
              className={p.renk}
              style={{ width: `${(p.deger / (toplam || 1)) * 100}%` }}
              title={`${p.etiket}: ${p.deger}`}
            />
          ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        {parcalar.map((p) => (
          <span key={p.etiket} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-sm ${p.renk}`} />
            {p.etiket}: <strong className="font-semibold">{sayi(p.deger)}</strong>
          </span>
        ))}
      </div>
    </div>
  );
}

export default async function PanelSayfasi() {
  let veri: IstatistikPaketi | null = null;
  let hata: string | null = null;
  try {
    veri = await istatistikTopla();
  } catch (e) {
    hata = e instanceof Error ? e.message : "bilinmeyen hata";
  }

  if (!veri) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-12">
        <h1 className="text-2xl font-bold">Yönetim Paneli</h1>
        <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">
          <p className="font-semibold">İstatistikler okunamadı</p>
          <p className="mt-1 text-sm">{hata}</p>
          <p className="mt-2 text-sm text-red-600/70">
            .env.local anahtarlarını ve şemayı kontrol edin (npm run db:kur).
          </p>
        </div>
      </main>
    );
  }

  const aylik = [...veri.aylikKurtarilan].reverse(); // eski → yeni
  const maxAy = Math.max(...aylik.map((a) => a.adet), 1);
  const enKotu10 = veri.poliklinikPerformans.slice(0, 10);
  const teyitToplam =
    veri.bildirimler.teyit.evet +
    veri.bildirimler.teyit.iptal +
    veri.bildirimler.teyit.sureDoldu +
    veri.bildirimler.teyit.bekleyen;

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Yönetim Paneli</h1>
          <p className="mt-1 text-sm text-slate-600">
            Başhekim / yönetici görünümü — Modül 6 analitik. Veri her görüntülemede
            canlı okunur.
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500">
          güncellendi: {new Date(veri.olusturuldu).toLocaleTimeString("tr-TR")}
        </span>
      </header>

      {/* Öne çıkan metrik kartları */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <IstatistikKarti
          vurgu
          baslik="Bu ay yapay zekâ sayesinde boş kalmaktan kurtarılan randevu"
          deger={sayi(veri.ozet.buAyKurtarilan)}
          altBilgi={`toplamda ${sayi(veri.ozet.yedektenKurtarilan)} randevu (yedek liste motoru)`}
        />
        <IstatistikKarti
          baslik="No-show (gelmedi) oranı"
          deger={yuzde(veri.ozet.gelmemOrani)}
          altBilgi={`${sayi(veri.ozet.riskliAktifRandevu)} aktif randevu %60+ risk altında`}
        />
        <IstatistikKarti
          baslik="Aktif / onaylı randevu"
          deger={sayi(veri.ozet.aktifRandevu)}
          altBilgi={`${sayi(veri.ozet.overbookingSlot)} slot overbooking'e açık`}
        />
        <IstatistikKarti
          baslik="No-show modeli (test AUC)"
          deger={veri.model.aucTest.toFixed(3)}
          altBilgi={`${veri.model.surum} · doğruluk ${yuzde(veri.model.dogruluk, 0)}`}
        />
      </section>

      {/* Grafik satırı */}
      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-sm font-semibold text-slate-700">
            Yedekten kurtarılan randevular (aylık)
          </h2>
          {aylik.length === 0 ? (
            <p className="text-sm text-slate-400">Henüz veri yok.</p>
          ) : (
            <div className="flex h-44 items-end gap-3">
              {aylik.map((a) => (
                <div key={a.ay} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="text-xs font-semibold text-teal-700">{sayi(a.adet)}</span>
                  <div
                    className="w-full rounded-t-md bg-gradient-to-t from-teal-500 to-teal-300"
                    style={{ height: `${Math.max((a.adet / maxAy) * 100, 4)}%` }}
                  />
                  <span className="text-[10px] text-slate-500">{ayEtiketi(a.ay)}</span>
                </div>
              ))}
            </div>
          )}
          <p className="mt-3 text-xs text-slate-500">
            Kaynak: <code className="rounded bg-slate-100 px-1">vw_yedekten_kurtarilan</code> —
            randevuları iptal sonrası yedek sistemden doldurulanlar.
          </p>
        </div>

        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
          <div>
            <h2 className="mb-3 text-sm font-semibold text-slate-700">
              AI triyaj aciliyet dağılımı ({sayi(veri.triyaj.toplam)} analiz)
            </h2>
            <YiginBar
              parcalar={[
                { etiket: "Normal", deger: veri.triyaj.aciliyet.normal ?? 0, renk: "bg-emerald-400" },
                { etiket: "Yüksek", deger: veri.triyaj.aciliyet.yuksek ?? 0, renk: "bg-amber-400" },
                { etiket: "Acil", deger: veri.triyaj.aciliyet.acil ?? 0, renk: "bg-red-500" },
              ]}
            />
          </div>
          <div>
            <h2 className="mb-3 text-sm font-semibold text-slate-700">
              Teyit yanıtları ({sayi(teyitToplam)} bildirim)
            </h2>
            <YiginBar
              parcalar={[
                { etiket: "Evet", deger: veri.bildirimler.teyit.evet, renk: "bg-emerald-400" },
                { etiket: "İptal", deger: veri.bildirimler.teyit.iptal, renk: "bg-red-400" },
                { etiket: "Süre doldu", deger: veri.bildirimler.teyit.sureDoldu, renk: "bg-slate-400" },
                { etiket: "Yanıt bekliyor", deger: veri.bildirimler.teyit.bekleyen, renk: "bg-sky-300" },
              ]}
            />
          </div>
          <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center text-xs">
            <div>
              <p className="font-semibold text-slate-700">{sayi(veri.yedekListe.bekleyen)}</p>
              <p className="text-slate-500">yedek listede bekliyor</p>
            </div>
            <div>
              <p className="font-semibold text-slate-700">{sayi(veri.yedekListe.teklifGonderilen)}</p>
              <p className="text-slate-500">aktif teklif</p>
            </div>
            <div>
              <p className="font-semibold text-slate-700">{sayi(veri.yedekListe.randevulandi)}</p>
              <p className="text-slate-500">yedekten randevuya dönüştü</p>
            </div>
          </div>
        </div>
      </section>

      {/* Poliklinik performansı */}
      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-1 text-sm font-semibold text-slate-700">
          Poliklinik no-show performansı (en yüksekten)
        </h2>
        <p className="mb-4 text-xs text-slate-500">
          Kaynak: <code className="rounded bg-slate-100 px-1">vw_poliklinik_performans</code> —
          gelecekte bu oranlar Modül 3'ün overbooking kararlarını besler.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-400">
                <th className="pb-2 pr-4 font-medium">Branş</th>
                <th className="pb-2 pr-4 font-medium">Aktif randevu</th>
                <th className="pb-2 pr-4 font-medium">Gelmedi</th>
                <th className="pb-2 pr-4 font-medium">No-show oranı</th>
              </tr>
            </thead>
            <tbody>
              {enKotu10.map((p) => (
                <tr key={p.brans} className="border-b border-slate-100 last:border-0">
                  <td className="py-2.5 pr-4 font-medium text-slate-700">{p.brans}</td>
                  <td className="py-2.5 pr-4 text-slate-600">{sayi(p.aktifRandevu)}</td>
                  <td className="py-2.5 pr-4 text-slate-600">{sayi(p.gelmemeSayisi)}</td>
                  <td className="py-2.5 pr-4">
                    <div className="flex items-center gap-3">
                      <div className="h-2 w-36 overflow-hidden rounded bg-slate-100">
                        <div
                          className="h-2 rounded bg-gradient-to-r from-amber-400 to-red-500"
                          style={{ width: `${(p.gelmemeOrani ?? 0) * 100}%` }}
                        />
                      </div>
                      <span className="font-semibold text-slate-700">
                        {yuzde(p.gelmemeOrani ?? 0)}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Model detayı */}
      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-sm font-semibold text-slate-700">
            No-show modeli ({veri.model.surum}) — test metrikleri
          </h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">AUC (test / eğitim)</p>
              <p className="mt-1 font-bold">
                {veri.model.aucTest.toFixed(3)} / {veri.model.aucEgitim.toFixed(3)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Hassasiyet / Geri çağırma</p>
              <p className="mt-1 font-bold">
                {yuzde(veri.model.hassasiyet, 0)} / {yuzde(veri.model.geriCagirma, 0)}
              </p>
            </div>
          </div>
          <p className="mt-4 text-xs text-slate-500">
            Karışıklık matrisi (test): TP={veri.model.karisiklik.tp} FP=
            {veri.model.karisiklik.fp} TN={veri.model.karisiklik.tn} FN=
            {veri.model.karisiklik.fn}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-1 text-sm font-semibold text-slate-700">
            Öğrenilen katsayılar (ham uzay)
          </h2>
          <p className="mb-3 text-xs text-slate-500">
            Modelin sentetik veri üreticisinin "gerçek" sürecini geri kazandığının
            kanıtı — gecmiş gelmeme ve yağmur en güçlü sinyaller.
          </p>
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-slate-500">
              <span>sabit</span>
              <span className={veri.model.sabit >= 0 ? "text-emerald-600" : "text-red-600"}>
                {veri.model.sabit >= 0 ? "+" : ""}
                {veri.model.sabit}
              </span>
            </div>
            {veri.model.katsayilar.map((k) => (
              <div key={k.ozellik} className="flex justify-between text-xs">
                <span className="text-slate-600">{k.ozellik}</span>
                <span className={k.deger >= 0 ? "font-semibold text-emerald-600" : "font-semibold text-red-600"}>
                  {k.deger >= 0 ? "+" : ""}
                  {k.deger}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Alt bilgi */}
      <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          {sayi(veri.ozet.toplamHasta)} sentetik hasta · {sayi(veri.ozet.toplamRandevu)} randevu ·{" "}
          {sayi(veri.ozet.gelecekSlot)} gelecek slot · canlı AI kullanımı:{" "}
          DeepSeek {sayi(veri.triyaj.canliModel.deepseek ?? 0)} / kural{" "}
          {sayi(veri.triyaj.canliModel.kural ?? 0)} çağrı
        </span>
        <span>Tüm veriler sentetiktir · KVKK uyumlu demo</span>
      </footer>
    </main>
  );
}
