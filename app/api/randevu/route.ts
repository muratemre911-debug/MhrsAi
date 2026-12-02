// ─────────────────────────────────────────────────────────────────────────────
// RANDEVULAR — listeleme ve oluşturma
// GET  /api/randevu?hastaId=1            → hastanın randevuları (geçmiş dahil)
// POST /api/randevu                      → { hastaId, slotId } ile randevu oluştur
//
// TODO (POST):
//   1. Slot müsait mi kontrol et (kapasite trigger'ı zaten koruma sağlıyor)
//   2. lib/ai/noShowTahmini.ts ile no-show olasılığı hesapla → randevuya yaz
//   3. Olasılık yüksekse slot'u 'esnek' işaretle (overbooking — Modül 3)
//   4. Kaynak 'web' | 'chatbot' | 'yedek_sistem' olarak kaydet (Modül 6 metriği)
// ─────────────────────────────────────────────────────────────────────────────

export async function GET() {
  return Response.json(
    { hata: "Henüz uygulanmadı", modul: "Randevu listeleme" },
    { status: 501 },
  );
}

export async function POST() {
  return Response.json(
    { hata: "Henüz uygulanmadı", modul: "Randevu oluşturma (Modül 3/4)" },
    { status: 501 },
  );
}
