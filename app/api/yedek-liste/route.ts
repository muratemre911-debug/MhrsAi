// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 5 — Yedek Liste
// GET  /api/yedek-liste?brans=1          → branşın aktif yedek sırası (admin görünümü)
// POST /api/yedek-liste                  → { hastaId, bransId, aciliyet, sikayet }
//
// TODO (POST): hasta daha önce aynı branşta aktif yedeği var mı kontrol et
//   (yedek_aktif_tekil_idx bunu veritabanında garanti eder), sonra kayıt oluştur.
// TODO (GET): aciliyet + kayıt zamanına göre sıralı listeyi döndür.
// ─────────────────────────────────────────────────────────────────────────────

export async function GET() {
  return Response.json(
    { hata: "Henüz uygulanmadı", modul: "Modül 5 — yedek sırası" },
    { status: 501 },
  );
}

export async function POST() {
  return Response.json(
    { hata: "Henüz uygulanmadı", modul: "Modül 5 — yedeğe yazılma" },
    { status: 501 },
  );
}
