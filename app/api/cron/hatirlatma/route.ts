// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 4 (CRON) — Randevudan ~24 saat önce hatırlatma/teyit mesajı
// Vercel Cron bu ucu çağırır (bkz. vercel.json).
//
// TODO:
//   1. sonraki 24-25 saat içinde slot_zamanı olan AKTİF randevuları bul
//   2. her biri için hastalar.tercih_edilen_kanal'dan kanal seç
//   3. "Yarın 14:00'te randevunuz var. Gelecek misiniz? (Evet / İptal)"
//      mesajını bildirimler tablosuna yaz
//
// NOT: Vercel Hobby planı cron sıklığını kısıtlar (günde 1). Sık çalıştırma
//      gerekiyorsa Pro plan veya harici zamanlayıcı (cron-job.org vb.) kullanın.
// ─────────────────────────────────────────────────────────────────────────────

export async function GET(istek: Request) {
  // Vercel, CRON_SECRET varsa "Authorization: Bearer ..." başlığıyla çağırır.
  if (process.env.CRON_SECRET) {
    const yetki = istek.headers.get("authorization");
    if (yetki !== `Bearer ${process.env.CRON_SECRET}`) {
      return Response.json({ hata: "Yetkisiz cron isteği" }, { status: 401 });
    }
  }

  return Response.json({
    ok: true,
    not: "TODO (Modül 4): 24 saat içinde randevusu olan hastalara teyit mesajı gönderilecek.",
  });
}
