// ─────────────────────────────────────────────────────────────────────────────
// RANDEVU İPTAL — Modül 5'in tetik noktası
// PATCH /api/randevu/[id]   { "durum": "iptal", "nedeni": "..." }  (nedeni opsiyonel)
//
// İptal anında yedek doldurma motoru DEVREYE girer: boşalan slot için
// yedek_liste'de aciliyet → konum → FIFO sıralı ilk N hastaya teklif bildirimi.
// (cron/yedek-doldur aynı motoru zamanlamış olaylar için güvenlik ağı olarak koşar)
//
// NOT: Demo amaçlı kimlik doğrulama yok; üretimde bu uç yalnız randevunun
// sahibi (auth) veya sağlık personeli tarafından çağrılabilir olur.
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseSunucu } from "@/lib/supabase/server";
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
    // gövde opsiyonel — boş gövdeyle iptal kabul edilir
  }
  if (govde.durum !== undefined && govde.durum !== "iptal") {
    return Response.json({ hata: "Bu uç yalnız 'iptal' durumunu destekler." }, { status: 400 });
  }

  const sb = supabaseSunucu();

  // Randevu + slot bilgisi
  const { data: randevular } = await sb
    .from("randevular")
    .select(`id, durum, slot_id, randevu_slotlari!inner(baslangic_zamani)`)
    .eq("id", randevuId)
    .limit(1);
  const randevu = (randevular ?? [])[0] as
    | { id: number; durum: string; slot_id: number; randevu_slotlari: { baslangic_zamani: string } }
    | undefined;
  if (!randevu) {
    return Response.json({ hata: "Randevu bulunamadı." }, { status: 404 });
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
