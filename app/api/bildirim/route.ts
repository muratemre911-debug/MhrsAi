// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 4 — Bildirim gönderimi
// POST /api/bildirim   { hastaId, kanal?, tur, mesaj, randevuId? }
//
// Kanal sağlayıcısı (WhatsApp/Telegram) eklendiğinde gerçek teslim de buradan
// zincirlenecek; şimdilik kayıt + denetim yeterli.
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseAdmin } from "@/lib/supabase/admin";
import { makineSifresiDogrula } from "@/lib/oturum";

interface BildirimGovdesi {
  hastaId?: number;
  kanal?: string;
  tur?: string;
  mesaj?: string;
  randevuId?: number;
}

const GECERLI_TURLER = ["hatirlatma", "teyit", "yedek_teklifi", "acil_uyari"] as const;
const GECERLI_KANALLAR = ["web", "whatsapp", "telegram", "sms"] as const;

export async function POST(istek: Request) {
  // Sistem ucu: kanal entegrasyonları/webhook'lar ve iç işlemler makine anahtarıyla çağırır
  if (!makineSifresiDogrula(istek)) {
    return Response.json({ hata: "Bu uç makine anahtarı gerektirir." }, { status: 401 });
  }

  let govde: BildirimGovdesi;
  try {
    govde = (await istek.json()) as BildirimGovdesi;
  } catch {
    return Response.json({ hata: "Geçersiz JSON gövde" }, { status: 400 });
  }

  const hastaId = Number(govde.hastaId);
  const mesaj = (govde.mesaj ?? "").trim();
  const tur = (GECERLI_TURLER as readonly string[]).includes(govde.tur ?? "")
    ? (govde.tur as (typeof GECERLI_TURLER)[number])
    : null;
  const kanal = (GECERLI_KANALLAR as readonly string[]).includes(govde.kanal ?? "")
    ? (govde.kanal as (typeof GECERLI_KANALLAR)[number])
    : "web";

  if (!Number.isInteger(hastaId) || hastaId <= 0 || !tur || mesaj.length === 0 || mesaj.length > 500) {
    return Response.json(
      { hata: "hastaId, tur (hatirlatma|teyit|yedek_teklifi|acil_uyari) ve mesaj (1-500) zorunlu." },
      { status: 400 },
    );
  }

  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from("bildirimler")
    .insert({
      hasta_id: hastaId,
      kanal,
      tur,
      mesaj_metni: mesaj,
      ...(typeof govde.randevuId === "number" && govde.randevuId > 0
        ? { ilgili_randevu_id: govde.randevuId }
        : {}),
    })
    .select("id")
    .limit(1);

  if (error || !data || data.length === 0) {
    return Response.json(
      { hata: error?.message ?? "Bildirim yazılamadı." },
      { status: error?.message.includes("foreign key") ? 404 : 500 },
    );
  }
  return Response.json({ ok: true, id: data[0].id }, { status: 201 });
}
