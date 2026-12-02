// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 6 — Panel istatistik kartı (yer tutucu)
//
// TODO: app/api/istatistik ucundan gelen veriyle doldurulacak.
//   başlık (örn. "Bu ay kurtarılan randevu") + değer + trend ok'u gösterir.
// ─────────────────────────────────────────────────────────────────────────────

export default function IstatistikKarti({
  baslik,
  deger,
}: {
  baslik: string;
  deger: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <p className="text-sm text-slate-600">{baslik}</p>
      <p className="mt-2 text-3xl font-bold text-teal-700">{deger}</p>
    </div>
  );
}
