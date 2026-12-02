// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 6 — Dashboard istatistikleri
// GET /api/istatistik?ay=2026-12
//
// TODO: Supabase görünümlerinden besle:
//   - vw_yedekten_kurtarilan  → "boş kalmaktan kurtarılan randevu" metriği
//   - vw_poliklinik_performans→ poliklinik no-show oranları
//   - vw_hasta_davranis       → en riskli hasta profilleri
// ─────────────────────────────────────────────────────────────────────────────

export async function GET() {
  return Response.json(
    { hata: "Henüz uygulanmadı", modul: "Modül 6 — dashboard istatistikleri" },
    { status: 501 },
  );
}
