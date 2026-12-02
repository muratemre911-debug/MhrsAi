// ─────────────────────────────────────────────────────────────────────────────
// RANDEVU İPTAL — Modül 5'in tetik noktası (oturum sahibi)
// PATCH /api/randevu/[id]   { "durum": "iptal", "nedeni"?: string }
//
// Yetkilendirme: randevu OTURUM SAHİBİNE ait olmalı (route admin ile
// doğrular); sağlık personeli/iç işlemler için makine yolu (CRON_SECRET)
// ayrıca kabul edilir (yedek motoru, kanal webhook'ları).
// İptal anında yedek doldurma motoru DEVREYE girer.
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseAdmin } from "@/lib/supabase/admin";
import { oturum, makineSifresiDogrula } from "@/lib/oturum";
import { yedekDoldur } from "@/lib/yedek-doldur";

interface IptalGovdesi {
  durum?: string;
  nedeni?: string;
}

export async function PATCH(istek: Request, ctx: RouteContext<"/api/randevu/[id]">) {
  const { id } = await ctx.params;
  const randevuId = Number(id);
  if (!Number.isInteger(randevuId) || randevuId <= 0) {
    return Response.json({ hata: "Geçerli bir randevu kimliği gerekli." }, { status: 400 });
  }

  let govde: IptalGovdesi = {};
  try {
    govde = (await istek.json()) as IptalGovdesi;
  } catch {
    // gövde opsiyonel
  }
  if (govde.durum !== undefined && govde.durum !== "iptal") {
    return Response.json({ hata: "Bu uç yalnız 'iptal' durumunu destekler." }, { status: 400 });
  }

  const sb = supabaseAdmin();

  // Randevu + slot bilgisi
  const { data: randevular } = await sb
    .from("randevular")
    .select(`id, durum, hasta_id, slot_id, randevu_slotlari!inner(baslangic_zamani)`)
    .eq("id", randevuId)
    .limit(1);
  const randevu = (randevular ?? [])[0] as
    | {
        id: number;
        durum: string;
        hasta_id: number;
        slot_id: number;
        randevu_slotlari: { baslangic_zamani: string };
      }
    | undefined;
  if (!randevu) {
    return Response.json({ hata: "Randevu bulunamadı." }, { status: 404 });
  }

  // Yetkilendirme: oturum sahibi VEYA makine yolu
  const { aktifHasta } = await oturum(istek);
  const makine = makineSifresiDogrula(istek);
  if (!makine && aktifHasta?.id !== randevu.hasta_id) {
    return Response.json({ hata: "Bu randevuyu iptal yetkiniz yok." }, { status: 403 });
  }

  if (randevu.durum !== "aktif" && randevu.durum !== "onaylandi") {
    return Response.json(
      { hata: `Randevu zaten '${randevu.durum}' durumunda — iptal edilemez.` },
      { status: 409 },
    );
  }
  if (new Date(randevu.randevu_slotlari.baslangic_zamani).getTime() <= Date.now()) {
    return Response.json({ hata: "Geçmiş randevu iptal edilemez." }, { status: 400 });
  }

  // İptal
  const simdi = new Date().toISOString();
  const { error: iptalHatasi } = await sb
    .from("randevular")
    .update({
      durum: "iptal",
      iptal_zamani: simdi,
      iptal_nedeni: (govde.nedeni ?? "Hasta isteği").slice(0, 200),
    })
    .eq("id", randevuId);
  if (iptalHatasi) {
    return Response.json({ hata: "İptal gerçekleştirilemedi." }, { status: 500 });
  }

  // Modül 5: boşalan slotu anında yedeklerle doldur
  const yedekSonuc = await yedekDoldur(randevu.slot_id);

  const mesaj =
    yedekSonuc.teklifSayisi > 0
      ? `Randevu iptal edildi — yedek listedeki ${yedekSonuc.teklifSayisi} hastaya teklif gönderildi (${yedekSonuc.adaySayisi} aday arasından).`
      : "Randevu iptal edildi. (Bu slot için yedek listede uygun aday yok.)";

  return Response.json({
    ok: true,
    randevuId,
    durum: "iptal",
    yedekDoldurma: yedekSonuc,
    mesaj,
  });
}
