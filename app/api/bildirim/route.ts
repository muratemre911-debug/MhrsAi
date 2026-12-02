// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 4 — Bildirim gönderimi
// POST /api/bildirim   { hastaId, kanal, tur, mesaj, randevuId? }
//
// TODO: bildirimler tablosuna yaz; WhatsApp/Telegram sağlayıcısı eklenince
//   gerçek kanala da teslim et (şimdilik kayıt + log yeterli).
// ─────────────────────────────────────────────────────────────────────────────

export async function POST() {
  return Response.json(
    { hata: "Henüz uygulanmadı", modul: "Modül 4 — bildirim gönderimi" },
    { status: 501 },
  );
}
