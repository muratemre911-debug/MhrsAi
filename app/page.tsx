import Link from "next/link";

const moduller = [
  {
    no: 1,
    ad: "Veri Yönetimi ve Sentetik Veri",
    aciklama:
      "KVKK nedeniyle gerçek veri kullanılmaz; binlerce hayali ama mantıklı hasta profili ve geçmiş kayıt üretir.",
  },
  {
    no: 2,
    ad: "Akıllı Semptom Analizi (AI Triyaj)",
    aciklama:
      "\"Gözlerimde kararma var, göğsüm sıkışıyor\" diyen hastayı Kardiyoloji'ye yönlendirir; acil tanır.",
  },
  {
    no: 3,
    ad: "Akıllı Çizelgeleme ve No-Show Tahmini",
    aciklama:
      "Hastanın randevuya gelmeme olasılığını hesaplar, riskli saatlere esnek (overbooking) slot tanımlar.",
  },
  {
    no: 4,
    ad: "İletişim ve Diyalog Otomasyonu",
    aciklama:
      "WhatsApp / Telegram / Web üzerinden doğal dille randevu alma, teyit ve iptal süreçlerini yürütür.",
  },
  {
    no: 5,
    ad: "İptal, Akıllı Sıra ve Yedek Liste",
    aciklama:
      "Boşa çıkan randevuları saniyeler içinde yedek listedeki en uygun hastaya teklif eder.",
  },
  {
    no: 6,
    ad: "Sistem Mimarisi, API ve Dashboard",
    aciklama:
      "Tüm modülleri birbirine bağlayan omurga; yöneticilere \"kurtarılan randevu\" gibi metrikler sunar.",
  },
];

export default function AnaSayfa() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <section className="text-center">
        <p className="text-sm font-semibold tracking-widest text-teal-600 uppercase">
          Tam Yığın: Next.js · Supabase · Vercel
        </p>
        <h1 className="mt-3 text-4xl font-bold sm:text-5xl">MHRS-AI</h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-slate-600">
          Yapay zekâ destekli randevu sistemi — AI triyaj, no-show tahmini,
          akıllı yedek liste ve diyalog otomasyonu.
        </p>
        <div className="mt-8 flex justify-center gap-4">
          <Link
            href="/sohbet"
            className="rounded-lg bg-teal-600 px-5 py-3 font-medium text-white transition hover:bg-teal-700"
          >
            Chatbot ile Randevu Al
          </Link>
          <Link
            href="/panel"
            className="rounded-lg border border-slate-300 bg-white px-5 py-3 font-medium transition hover:bg-slate-100"
          >
            Yönetim Paneli
          </Link>
        </div>
      </section>

      <section className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {moduller.map((m) => (
          <div
            key={m.no}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-teal-100 text-sm font-bold text-teal-700">
              {m.no}
            </span>
            <h2 className="mt-3 font-semibold">{m.ad}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {m.aciklama}
            </p>
          </div>
        ))}
      </section>

      <footer className="mt-16 text-center text-sm text-slate-500">
        Tüm hasta verileri sentetiktir · KVKK uyumlu demo
      </footer>
    </main>
  );
}
