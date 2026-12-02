// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 4 — Bildirim yanıtı ("Evet / İptal Et")
// POST /api/bildirim/[id]/yanit   { yanit: "EVET" | "IPTAL" }
//
// EVET  → bildirim.yanit='EVET' + randevu.durum='onaylandi'
// IPTAL → bildirim.yanit='İPTAL ET' + randevu.durum='iptal' (+ iptal_zamani)
//         ⚠️ Modül 5 kancası: iptal edilen slot için yedek_liste taraması
//         buradan tetiklenecek (yedek-doldur motoru).
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseSunucu } from "@/lib/supabase/server";

interface YanitGovdesi {
  yanit?: string;
}

export async function POST(istek: Request, ctx: RouteContext<"/api/bildirim/[id]/yanit">) {
  const { id } = await ctx.params;
  const bildirimId = Number(id);
  if (!Number.isInteger(bildirimId) || bildirimId <= 0) {
    return Response.json({ hata: "Geçerli bir bildirim kimliği gerekli." }, { status: 400 });
  }

  let govde: YanitGovdesi;
  try {
    govde = (await istek.json()) as YanitGovdesi;
  } catch {
    return Response.json({ hata: "Geçersiz JSON gövde" }, { status: 400 });
  }

  const metin = (govde.yanit ?? "").trim().toLocaleLowerCase("tr");
  if (metin.length === 0) {
    return Response.json({ hata: "yanit alanı zorunlu (örn. 'EVET' / 'İPTAL')." }, { status: 400 });
  }
  const iptalMi = metin.includes("iptal");
  const evetMi = !iptalMi && (metin.includes("evet") || metin === "e");
  if (!iptalMi && !evetMi) {
    return Response.json(
      { hata: "Beklenen yanıtlar: 'Evet' veya 'İptal'.", alinan: govde.yanit },
      { status: 400 },
    );
  }

  const sb = supabaseSunucu();

  // Bildirimi bul
  const { data: bildirimler } = await sb
    .from("bildirimler")
    .select("id, ilgili_randevu_id, yanit")
    .eq("id", bildirimId)
    .limit(1);
  const bildirim = (bildirimler ?? [])[0] as
    | { id: number; ilgili_randevu_id: number | null; yanit: string | null }
    | undefined;
  if (!bildirim) {
    return Response.json({ hata: "Bildirim bulunamadı." }, { status: 404 });
  }
  if (bildirim.yanit) {
    return Response.json({ hata: "Bu bildirime zaten yanıt verilmiş." }, { status: 409 });
  }

  const simdi = new Date().toISOString();

  // 1. Bildirimi güncelle
  const { error: bildirimHatasi } = await sb
    .from("bildirimler")
    .update({ yanit: iptalMi ? "İPTAL ET" : "EVET", yanit_zamani: simdi })
    .eq("id", bildirimId);
  if (bildirimHatasi) {
    return Response.json({ hata: "Bildirim güncellenemedi." }, { status: 500 });
  }

  // 2. Randevuyu güncelle
  let randevuSonuc: "randevu_onaylandi" | "randevu_iptal" | "randevu_zaten_degisti" | "randevu_yok" =
    "randevu_yok";
  if (bildirim.ilgili_randevu_id !== null) {
    const randevuId = bildirim.ilgili_randevu_id;
    const guncelleme = iptalMi
      ? await sb
          .from("randevular")
          .update({ durum: "iptal", iptal_zamani: simdi, iptal_nedeni: "Hasta teyit yanıtıyla iptal etti" })
          .eq("id", randevuId)
          .in("durum", ["aktif", "onaylandi"])
          .select("id, durum")
          .limit(1)
      : await sb
          .from("randevular")
          .update({ durum: "onaylandi" })
          .eq("id", randevuId)
          .eq("durum", "aktif")
          .select("id, durum")
          .limit(1);

    if (guncelleme.error) {
      return Response.json({ hata: `Randevu güncellenemedi: ${guncelleme.error.message}` }, { status: 500 });
    }
    randevuSonuc =
      (guncelleme.data ?? []).length > 0
        ? iptalMi
          ? "randevu_iptal"
          : "randevu_onaylandi"
        : "randevu_zaten_degisti";

    // TODO (Modül 5): randevuSonuc === 'randevu_iptal' ise boşalan slot için
    // yedek_liste taraması tetiklenecek (aciliyet + konum sıralı teklif).
  }

  const mesaj = iptalMi
    ? "Randevunuz iptal edildi. Yer boşaldığında yedek listedeki hastalara teklif edilecek."
    : "Randevunuz onaylandı. Görüşmek üzere!";

  return Response.json({
    ok: true,
    bildirimId,
    sonuc: randevuSonuc,
    mesaj,
  });
}
