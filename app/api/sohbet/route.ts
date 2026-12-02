// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 4 — Chatbot diyalog günlüğü [OTURUM]
// POST /api/sohbet   { oturum, rol, nijet?, icerik }
//
// hasta_id OTURUMDAN gelir; misafir istekler sessizce reddedilir
// (arayüzde günlük "fire-and-forget" olduğundan akış bozulmaz).
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseAdmin } from "@/lib/supabase/admin";
import { oturum } from "@/lib/oturum";

interface SohbetGovdesi {
  oturum?: string;
  rol?: string;
  nijet?: string | null;
  icerik?: string;
}

export async function POST(istek: Request) {
  const { aktifHasta } = await oturum(istek);
  if (!aktifHasta) {
    // Misafir diyalogları kayıtsız — akışı bozmamak için sessiz yanıt
    return Response.json({ hata: "Günlük yalnız giriş yapmış oturumlar için tutulur." }, { status: 401 });
  }

  let govde: SohbetGovdesi;
  try {
    govde = (await istek.json()) as SohbetGovdesi;
  } catch {
    return Response.json({ hata: "Geçersiz JSON gövde" }, { status: 400 });
  }

  const oturumNo = (govde.oturum ?? "").trim();
  const icerik = (govde.icerik ?? "").trim();
  const rol = govde.rol === "hasta" || govde.rol === "asistan" ? govde.rol : null;

  if (oturumNo.length < 8 || oturumNo.length > 64 || !rol || icerik.length === 0 || icerik.length > 1000) {
    return Response.json(
      { hata: "oturum (8-64), rol (hasta|asistan) ve icerik (1-1000) zorunlu." },
      { status: 400 },
    );
  }

  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from("sohbet_mesajlari")
    .insert({
      oturum_kimligi: oturumNo,
      hasta_id: aktifHasta.id,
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
