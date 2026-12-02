// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 2 — Akıllı Semptom Analizi ve Poliklinik Yönlendirme (AI Triyaj)
// POST /api/triyaj   { sikayet: string }
//
// TODO:
//   1. lib/ai/triyaj.ts içindeki sınıflandırıcıyı çağır
//   2. Sonucu semptom_analizleri tablosuna kaydet
//   3. aciliyet='acil' ise randevu önerme, acil servis uyarısı döndür
// ─────────────────────────────────────────────────────────────────────────────

export async function POST() {
  return Response.json(
    {
      hata: "Henüz uygulanmadı",
      modul: "Modül 2 — AI Triyaj",
      planlananYanit: {
        onerilenBrans: "Kardiyoloji",
        aciliyet: "yuksek",
        guvenSkoru: 0.87,
        acilUyariMetni: null,
      },
    },
    { status: 501 },
  );
}
