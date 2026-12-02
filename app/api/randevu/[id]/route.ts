// ─────────────────────────────────────────────────────────────────────────────
// RANDEVU İPTAL / DURUM GÜNCELLEME
// PATCH  /api/randevu/[id]   → { durum: 'iptal', nedeni: 'hasta istegi' }
//
// TODO:
//   Randevu iptal edildiğinde Modül 5 motorunu tetikle:
//   boşalan slot için yedek_liste'de aciliyet + konuma göre en uygun hastaya
//   'yedek_teklifi' bildirimi gönder (cron/yedek-doldur da aynı mantığı tarar).
// ─────────────────────────────────────────────────────────────────────────────

export async function PATCH(
  _istek: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return Response.json(
    { hata: "Henüz uygulanmadı", modul: `Randevu güncelleme (id=${id})` },
    { status: 501 },
  );
}
