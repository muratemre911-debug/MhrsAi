export const metadata = { title: "Yönetim Paneli" };

const planlananKartlar = [
  "Bu ay yapay zekâ sayesinde boş kalmaktan kurtarılan randevu sayısı",
  "Poliklinik bazlı no-show (gelmedi) oranları",
  "AI triyajın önerdiği branş dağılımı",
  "Yedek listeden doldurulan slot sayısı (kaynak: yedek_sistem)",
];

export default function PanelSayfasi() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <header className="mb-8">
        <h1 className="text-2xl font-bold">Yönetim Paneli</h1>
        <p className="mt-1 text-sm text-slate-600">
          Başhekim / yönetici görünümü — Modül 6 analitik grafikleri.
        </p>
      </header>

      {/* TODO (Modül 6): veriler app/api/istatistik ucundan beslenecek.
          Supabase görünümleri hazır: vw_yedekten_kurtarilan,
          vw_poliklinik_performans, vw_hasta_davranis */}
      <div className="grid gap-4 sm:grid-cols-2">
        {planlananKartlar.map((baslik) => (
          <div
            key={baslik}
            className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-slate-500"
          >
            <p className="text-sm">{baslik}</p>
            <p className="mt-3 text-3xl font-bold text-slate-300">—</p>
          </div>
        ))}
      </div>
    </main>
  );
}
