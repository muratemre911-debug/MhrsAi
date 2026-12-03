import Link from "next/link";
import {
  ActivityIcon,
  ArrowRightIcon,
  BellIcon,
  CalendarIcon,
  ChartBarIcon,
  LayersIcon,
  ShieldCheckIcon,
  SparklesIcon,
  ZapIcon,
} from "@/components/ui/Ikonlar";

const AKIS_ADIMLARI = [
  {
    no: "01",
    baslik: "Semptom Yaz",
    ozet: "Doğal dilde şikayetinizi yazın; tıbbi terim bilmeniz gerekmez.",
  },
  {
    no: "02",
    baslik: "AI Triyaj",
    ozet: "Yapay zekâ + kural ağı branşı ve aciliyeti saniyede belirler.",
  },
  {
    no: "03",
    baslik: "No-Show Koruması",
    ozet: "Lojistik regresyon riski ölçer; yüksek riskte esnek çifte slot açar.",
  },
  {
    no: "04",
    baslik: "Anında Kurtarma",
    ozet: "İptal olan randevular yedek listedeki en uygun hastaya otomatik teklif edilir.",
  },
];

const MODULLER = [
  {
    no: 1,
    rozet: "KVKK · Sentetik",
    ad: "Veri Yönetimi ve Sentetik Veri",
    aciklama:
      "Gerçek hasta verisi kullanılmaz; binlerce tutarlı profil, geçmiş randevu ve poliklinik kaydı üretir.",
    etiket: "2.000+ sentetik hasta profili",
    vurgu: "from-teal-400/20 to-emerald-400/5",
    ikonRenk: "text-teal-300",
    genis: false,
    ikon: ShieldCheckIcon,
  },
  {
    no: 2,
    rozet: "Yapay Zekâ · Triyaj",
    ad: "Akıllı Semptom Analizi (AI Triyaj)",
    aciklama:
      "\"Gözlerimde kararma var, göğsüm sıkışıyor\" diyen hastayı Kardiyoloji veya Acil Servise güven skoruyla yönlendirir.",
    etiket: "3 kademeli aciliyet · 112 güvenlik ağı",
    vurgu: "from-sky-400/25 to-cyan-400/5",
    ikonRenk: "text-sky-300",
    genis: true,
    ikon: SparklesIcon,
  },
  {
    no: 3,
    rozet: "ML · Overbooking",
    ad: "Akıllı Çizelgeleme ve No-Show Tahmini",
    aciklama:
      "Hava durumu, mesafe ve geçmiş gelmeme örüntüleriyle olasılık hesaplar; %60+ riskte esnek slot tanımlar.",
    etiket: "Gerçek zamanlı risk kalibrasyonu",
    vurgu: "from-indigo-400/25 to-violet-400/5",
    ikonRenk: "text-indigo-300",
    genis: true,
    ikon: ActivityIcon,
  },
  {
    no: 4,
    rozet: "Çok Kanallı Diyalog",
    ad: "İletişim ve Diyalog Otomasyonu",
    aciklama:
      "Web, WhatsApp ve Telegram uyumlu akışla randevu alma, 24 saat önce teyit ve anında iptal işlemlerini yürütür.",
    etiket: "Evet / İptal tek dokunuş yanıt",
    vurgu: "from-cyan-400/20 to-teal-400/5",
    ikonRenk: "text-cyan-300",
    genis: false,
    ikon: BellIcon,
  },
  {
    no: 5,
    rozet: "Akıllı Sıra Motoru",
    ad: "İptal, Akıllı Sıra ve Yedek Liste",
    aciklama:
      "Boşa çıkan slotları aciliyet, konum ve bekleme süresine göre sıralayıp saniyeler içinde yedek hastaya teklif eder.",
    etiket: "İlk onaylayan randevuyu alır",
    vurgu: "from-amber-400/20 to-orange-400/5",
    ikonRenk: "text-amber-300",
    genis: false,
    ikon: ZapIcon,
  },
  {
    no: 6,
    rozet: "Canlı Telemetri",
    ad: "Sistem Mimarisi, API ve Dashboard",
    aciklama:
      "Tüm modülleri birbirine bağlayan omurga; başhekim ve yöneticilere \"kurtarılan randevu\" dahil canlı metrikler sunar.",
    etiket: "Anlık hastane ve randevu analitiği",
    vurgu: "from-violet-400/25 to-fuchsia-400/5",
    ikonRenk: "text-violet-300",
    genis: false,
    ikon: ChartBarIcon,
  },
];

export default function AnaSayfa() {
  return (
    <main className="mx-auto max-w-7xl px-4 pt-8 pb-10 sm:px-6 sm:pt-12">
      {/* ── Spatial Hero ─────────────────────────────────────────────────── */}
      <section className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-7">
          <div className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-ink-secondary">
            <span className="h-2 w-2 rounded-full bg-teal-400 animate-pulse-soft" />
            <span>Akıllı Triyaj · No-Show Tahmini · Canlı Yedek Motoru</span>
          </div>

          <h1 className="text-gradient-hero mt-5 text-4xl leading-[1.08] font-bold tracking-tight sm:text-5xl lg:text-6xl">
            Sağlıkta Yapay Zekâ Çağı.
            <span className="block">Sıfır Boş Randevu.</span>
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink-secondary sm:text-lg">
            Semptomdan doğru polikliniğe saniyeler içinde triyaj, makine
            öğrenmesi ile no-show tahmini ve iptal anında devreye giren akıllı
            yedek liste motoru — hepsi tek ve akışkan bir sağlık deneyiminde.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/sohbet"
              className="glass-btn-primary inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-semibold"
            >
              <SparklesIcon className="h-4 w-4" />
              <span>AI Asistan ile Randevu Al</span>
              <ArrowRightIcon className="h-4 w-4" />
            </Link>

            <Link
              href="/panel"
              className="glass-btn-secondary inline-flex items-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-semibold"
            >
              <ChartBarIcon className="h-4 w-4 text-sky-400" />
              <span>Yönetim Paneli</span>
            </Link>

            <Link
              href="/randevularim"
              className="glass-btn-secondary inline-flex items-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-semibold"
            >
              <CalendarIcon className="h-4 w-4 text-teal-400" />
              <span>Hasta Merkezi</span>
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-3 gap-3 sm:max-w-lg">
            <div className="glass-subtle rounded-2xl px-4 py-3">
              <p className="text-[11px] font-medium text-ink-muted">AI Triyaj</p>
              <p className="mt-1 text-lg font-bold text-ink-primary tabular-nums-clean">
                &lt; 1.2 sn
              </p>
            </div>
            <div className="glass-subtle rounded-2xl px-4 py-3">
              <p className="text-[11px] font-medium text-ink-muted">Overbooking Eşiği</p>
              <p className="mt-1 text-lg font-bold text-teal-400 tabular-nums-clean">
                %60+ Risk
              </p>
            </div>
            <div className="glass-subtle rounded-2xl px-4 py-3">
              <p className="text-[11px] font-medium text-ink-muted">Yedek Motoru</p>
              <p className="mt-1 text-lg font-bold text-sky-400 tabular-nums-clean">
                Anlık Teklif
              </p>
            </div>
          </div>
        </div>

        {/* ── Layered Floating Glass Preview Stack ───────────────────────── */}
        <div className="relative lg:col-span-5">
          <div className="glass-elevated relative overflow-hidden rounded-[32px] p-5 sm:p-6">
            <div className="pointer-events-none absolute -top-20 -right-16 h-48 w-48 rounded-full bg-teal-400/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-20 -left-12 h-48 w-48 rounded-full bg-sky-400/20 blur-3xl" />

            <div className="relative space-y-3.5">
              {/* Widget 1: Triyaj */}
              <div className="glass-panel rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300">
                    <SparklesIcon className="h-3.5 w-3.5" />
                    AI Triyaj Analizi
                  </span>
                  <span className="rounded-full border border-amber-400/35 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                    Yüksek Öncelik
                  </span>
                </div>
                <p className="mt-2 text-xs text-ink-secondary">
                  “Merdiven çıkarken göğsüm sıkışıyor ve nefesim daralıyor.”
                </p>
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink-primary">
                    Kardiyoloji Polikliniği
                  </span>
                  <span className="text-ink-muted tabular-nums-clean">Güven %96</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div className="h-full w-[96%] rounded-full bg-gradient-to-r from-teal-400 to-sky-400" />
                </div>
              </div>

              {/* Widget 2: No-Show Gauge */}
              <div className="glass-panel rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                    <ActivityIcon className="h-3.5 w-3.5" />
                    No-Show Tahmin Motoru
                  </span>
                  <span className="rounded-full border border-teal-400/35 bg-teal-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-teal-300">
                    Esnek Slot Açıldı
                  </span>
                </div>
                <div className="mt-3 flex items-end justify-between">
                  <div>
                    <p className="text-[11px] text-ink-muted">Gelmeme Olasılığı</p>
                    <p className="text-2xl font-bold text-ink-primary tabular-nums-clean">
                      %68,4
                    </p>
                  </div>
                  <p className="text-right text-[11px] text-ink-secondary">
                    Yağmurlu hava + geçmiş örüntü
                    <span className="block font-semibold text-teal-300">
                      Kapasite 1 → 2 (Overbooking)
                    </span>
                  </p>
                </div>
              </div>

              {/* Widget 3: Waitlist Recovery */}
              <div className="glass-subtle rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <ZapIcon className="h-3.5 w-3.5" />
                    Yedek Liste Kurtarma
                  </span>
                  <span className="text-[11px] text-ink-muted">Canlı Tetik</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                  İptal edilen randevu{" "}
                  <strong className="text-ink-primary">sıradaki en acil hastaya</strong>{" "}
                  otomatik teklif edildi ve onaylandı.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 4-Step Spatial Flow Strip ────────────────────────────────────── */}
      <section className="mt-14">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {AKIS_ADIMLARI.map((adim) => (
            <div
              key={adim.no}
              className="glass-panel rounded-3xl p-5 transition duration-300 hover:-translate-y-0.5"
            >
              <div className="flex items-center justify-between">
                <span className="glass-pill rounded-full px-2.5 py-0.5 text-[11px] font-bold text-teal-400 tabular-nums-clean">
                  ADIM {adim.no}
                </span>
                <LayersIcon className="h-4 w-4 text-ink-muted" />
              </div>
              <h2 className="mt-3 text-base font-semibold text-ink-primary">
                {adim.baslik}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                {adim.ozet}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Apple Bento Grid (6 Modules) ─────────────────────────────────── */}
      <section className="mt-16">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-widest text-teal-400 uppercase">
              Uçtan Uca Mimari
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
              6 Entegre Yapay Zekâ Modülü
            </h2>
          </div>
          <Link
            href="/sohbet"
            className="glass-pill inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-ink-primary transition hover:border-teal-400/50"
          >
            <span>Canlı Deneyimle</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-6">
          {MODULLER.map((m) => {
            const Ikon = m.ikon;
            return (
              <div
                key={m.no}
                className={`glass-panel group relative overflow-hidden rounded-[28px] p-6 transition duration-300 hover:-translate-y-1 ${
                  m.genis ? "md:col-span-3" : "md:col-span-3 lg:col-span-2"
                }`}
              >
                <div
                  className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${m.vurgu} opacity-65 transition-opacity duration-300 group-hover:opacity-100`}
                />
                <div className="relative flex h-full flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="glass-pill inline-flex h-10 w-10 items-center justify-center rounded-2xl">
                        <Ikon className={`h-5 w-5 ${m.ikonRenk}`} />
                      </span>
                      <span className="glass-subtle rounded-full px-2.5 py-1 text-[11px] font-medium text-ink-muted">
                        Modül 0{m.no} · {m.rozet}
                      </span>
                    </div>
                    <h3 className="mt-5 text-lg font-semibold text-ink-primary">
                      {m.ad}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                      {m.aciklama}
                    </p>
                  </div>

                  <div className="mt-5 border-t border-hairline pt-3 text-xs font-medium text-ink-muted">
                    {m.etiket}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Bottom Spatial CTA ───────────────────────────────────────────── */}
      <section className="mt-16">
        <div className="glass-elevated relative overflow-hidden rounded-[34px] p-8 sm:p-10">
          <div className="pointer-events-none absolute -top-24 right-10 h-60 w-60 rounded-full bg-teal-400/20 blur-3xl" />
          <div className="relative flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-widest text-teal-400 uppercase">
                Hemen Başlayın
              </p>
              <h2 className="mt-2 text-2xl font-bold text-ink-primary sm:text-3xl">
                Demo hesaplarıyla saniyeler içinde tam akışı test edin.
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                Şikayet yazarak AI triyajı deneyin, yüksek no-show riskli bir
                slotu inceleyin, randevunuzu iptal edip yedek listenin otomatik
                devreye girişini izleyin.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/giris"
                className="glass-btn-primary rounded-2xl px-6 py-3 text-sm font-semibold"
              >
                Demo ile Giriş Yap
              </Link>
              <Link
                href="/panel"
                className="glass-btn-secondary rounded-2xl px-6 py-3 text-sm font-semibold"
              >
                Canlı Analitiği Aç
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
