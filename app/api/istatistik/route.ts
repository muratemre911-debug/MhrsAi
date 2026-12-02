// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 6 — Dashboard istatistikleri
// GET /api/istatistik   → tam metrik paketi (lib/istatistik.ts)
// `/panel` sayfası da aynı kaynağı doğrudan (HTTP atlamadan) kullanır.
// ─────────────────────────────────────────────────────────────────────────────

import { istatistikTopla } from "@/lib/istatistik";

export async function GET() {
  try {
    const veri = await istatistikTopla();
    return Response.json(veri);
  } catch (hata) {
    return Response.json(
      {
        hata: "İstatistikler toplanamadı.",
        detay: hata instanceof Error ? hata.message : String(hata),
      },
      { status: 500 },
    );
  }
}
