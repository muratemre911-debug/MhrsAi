// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 4 — Chatbot diyalog günlüğü
// POST /api/sohbet   { oturum, hastaId?, rol, nijet?, icerik }
//
// UI'dan "fire-and-forget" çağrılır: sohbet aksın diye hata durumunda bile
// akışı engellemez. Kayıtlar Modül 6'nın diyalog analitiği için birikir.
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseSunucu } from "@/lib/supabase/server";

interface SohbetGovdesi {
  oturum?: string;
  hastaId?: number;
  rol?: string;
  nijet?: string | null;
  icerik?: string;
}

export async function POST(istek: Request) {
  let govde: SohbetGovdesi;
  try {
    govde = (await istek.json()) as SohbetGovdesi;
  } catch {
    return Response.json({ hata: "Geçersiz JSON gövde" }, { status: 400 });
  }

  const oturum = (govde.oturum ?? "").trim();
  const icerik = (govde.icerik ?? "").trim();
  const rol = govde.rol === "hasta" || govde.rol === "asistan" ? govde.rol : null;

  if (oturum.length < 8 || oturum.length > 64 || !rol || icerik.length === 0 || icerik.length > 1000) {
    return Response.json({ hata: "oturum (8-64), rol (hasta|asistan) ve icerik (1-1000) zorunlu." }, { status: 400 });
  }

  const sb = supabaseSunucu();
  const { data, error } = await sb
    .from("sohbet_mesajlari")
    .insert({
      oturum_kimligi: oturum,
      hasta_id: typeof govde.hastaId === "number" ? govde.hastaId : null,
      rol,
      nijet: govde.nijet ? govde.nijet.slice(0, 40) : null,
      icerik,
    })
    .select("id")
    .limit(1);

  if (error || !data || data.length === 0) {
    return Response.json({ hata: error?.message ?? "Sohbet kaydı yazılamadı." }, { status: 500 });
  }
  return Response.json({ ok: true, id: data[0].id }, { status: 201 });
}
