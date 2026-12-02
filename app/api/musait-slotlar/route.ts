// ─────────────────────────────────────────────────────────────────────────────
// BOŞ SLOT SORGUSU — Modül 3'ün çizelge motoru için veri kaynağı
// GET /api/musait-slotlar?brans=1&hastane=1&tarih=2026-12-05
//
// TODO:
//   randevu_slotlari tablosunda, randevular tablosunda AKTİF randevusu
//   olmayan (veya kapasitesi dolmamış) slotları poliklinik + branş filtresiyle
//   listele. vw_poliklinik_performans görünümü doluluk özetleri için kullanılabilir.
// ─────────────────────────────────────────────────────────────────────────────

export async function GET() {
  return Response.json(
    { hata: "Henüz uygulanmadı", modul: "Boş slot sorgusu (Modül 3 altyapısı)" },
    { status: 501 },
  );
}
