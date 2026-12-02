// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 5 (CRON) — İptalleri yedeklerle doldur
// Vercel Cron bu ucu çağırır (bkz. vercel.json).
//
// TODO:
//   1. SonX dakikada iptal edilen / no-show riski nedeniyle 'esnek' işaretli
//      slotları bul (randevu_slotlari.esnek, randevular.durum='iptal')
//   2. O branşın aktif yedeklerini sırala: aciliyet → konum yakınlığı →
//      kayıt zamanı (yedek_liste.kayit_zamani)
//   3. İlk N hastaya 'yedek_teklifi' bildirimi gönder, durum='teklif_gonderildi',
//      teklif_bitis_zamani ata (örn. 15 dk)
//   4. İlk onaylayan alır; diğer teklifler iptal edilir (teklif_randevu_id)
//
// NOT: Randevu iptal anında app/api/randevu/[id] bu mantığı anında da tetikleyebilir;
//      cron, kaçan olayları yakalayan güvenlik ağıdır.
// ─────────────────────────────────────────────────────────────────────────────

export async function GET(istek: Request) {
  if (process.env.CRON_SECRET) {
    const yetki = istek.headers.get("authorization");
    if (yetki !== `Bearer ${process.env.CRON_SECRET}`) {
      return Response.json({ hata: "Yetkisiz cron isteği" }, { status: 401 });
    }
  }

  return Response.json({
    ok: true,
    not: "TODO (Modül 5): iptal edilen slotlar yedek listedeki hastalara teklif edilecek.",
  });
}
