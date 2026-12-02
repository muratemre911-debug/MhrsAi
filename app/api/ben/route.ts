// ─────────────────────────────────────────────────────────────────────────────
// OTURUM — "Ben kimim?" ucu
// GET /api/ben   → { giris: boolean, hasta: {...} | null }
//
// Tarayıcı, /sohbet arayüzünün kimlik çubuğu için kullanır.
// ─────────────────────────────────────────────────────────────────────────────

import { oturum } from "@/lib/oturum";

export async function GET(istek: Request) {
  const { uid, aktifHasta, girisYapmis } = await oturum(istek);

  return Response.json({
    giris: girisYapmis && aktifHasta !== null,
    uid,
    hasta: aktifHasta
      ? {
          id: aktifHasta.id,
          ad: aktifHasta.ad,
          soyad: aktifHasta.soyad,
          kanal: aktifHasta.tercih_edilen_kanal,
        }
      : null,
  });
}
