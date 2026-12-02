// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 6 — Panel istatistik kartı
// ─────────────────────────────────────────────────────────────────────────────

export default function IstatistikKarti({
  baslik,
  deger,
  altBilgi,
  vurgu = false,
}: {
  baslik: string;
  deger: string;
  altBilgi?: string;
  /** öne çıkan metrik (spesifikasyondaki 'kurtarılan randevu' kartı) */
  vurgu?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-6 shadow-sm ${
        vurgu
          ? "border-teal-300 bg-gradient-to-br from-teal-50 to-white"
          : "border-slate-200 bg-white"
      }`}
    >
      <p className="text-sm text-slate-600">{baslik}</p>
      <p
        className={`mt-2 text-4xl font-bold tracking-tight ${
          vurgu ? "text-teal-700" : "text-slate-900"
        }`}
      >
        {deger}
      </p>
      {altBilgi && <p className="mt-1.5 text-xs text-slate-500">{altBilgi}</p>}
    </div>
  );
}
