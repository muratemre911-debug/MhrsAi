// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 4/5 — Bildirim yanıtı ("Evet / İptal")
// POST /api/bildirim/[id]/yanit   { yanit: "EVET" | "IPTAL" }
//
// İKİ YETKİLENDİRME YOLU (üretim gerçeğine uygun):
//   A) Oturum sahibi — hasta kendi bildirimini yanıtlar (tarayıcı)
//   B) Makine yolu (Authorization: Bearer CRON_SECRET) — kanal webhook'ları:
//      WhatsApp/SMS'ten gelen "EVET"/"İPTAL" yanıtları sistem tarafından
//      buraya iletilir; yedek tekliflerini yanıtlayan hastalar da böyle işlenir.
//
// Akışlar: teyit (M4) ve yedek_teklifi (M5 — ilk onaylayan kazanır).
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseAdmin } from "@/lib/supabase/admin";
import { oturum, makineSifresiDogrula } from "@/lib/oturum";
import { randevuOlustur } from "@/lib/randevu";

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

  const sb = supabaseAdmin();

  // Bildirimi bul
  const { data: bildirimler } = await sb
    .from("bildirimler")
    .select("id, hasta_id, tur, ilgili_randevu_id, ilgili_slot_id, yanit")
    .eq("id", bildirimId)
    .limit(1);
  const bildirim = (bildirimler ?? [])[0] as
    | {
        id: number;
        hasta_id: number;
        tur: string;
        ilgili_randevu_id: number | null;
        ilgili_slot_id: number | null;
        yanit: string | null;
      }
    | undefined;
  if (!bildirim) {
    return Response.json({ hata: "Bildirim bulunamadı." }, { status: 404 });
  }
  if (bildirim.yanit) {
    return Response.json({ hata: "Bu bildirime zaten yanıt verilmiş." }, { status: 409 });
  }

  // Yetkilendirme: bildirim sahibinin oturumu VEYA makine yolu (kanal webhook)
  const { aktifHasta } = await oturum(istek);
  const makine = makineSifresiDogrula(istek);
  if (!makine && aktifHasta?.id !== bildirim.hasta_id) {
    return Response.json({ hata: "Bu bildirimi yanıtlama yetkiniz yok." }, { status: 403 });
  }

  const simdi = new Date().toISOString();

  // ── B) YEDEK TEKLİFİ akışı (Modül 5) ────────────────────────────────────────
  if (bildirim.tur === "yedek_teklifi") {
    if (bildirim.ilgili_slot_id === null) {
      return Response.json({ hata: "Teklifin bağlı olduğu slot bulunamadı." }, { status: 500 });
    }
    const slotId = bildirim.ilgili_slot_id;

    // Slotun branşı (yedek kaydını bulmak için)
    const { data: slotSatirlari } = await sb
      .from("randevu_slotlari")
      .select("poliklinik_id, poliklinikler(brans_id)")
      .eq("id", slotId)
      .limit(1);
    const bransId = (slotSatirlari ?? [])[0]?.poliklinikler?.brans_id ?? null;

    if (iptalMi) {
      // Ret: aday yedek sırasına geri döner
      await sb
        .from("bildirimler")
        .update({ yanit: "İPTAL ET", yanit_zamani: simdi })
        .eq("id", bildirimId);
      if (bransId !== null) {
        await sb
          .from("yedek_liste")
          .update({ durum: "bekliyor", teklif_bitis_zamani: null })
          .eq("hasta_id", bildirim.hasta_id)
          .eq("brans_id", bransId)
          .eq("durum", "teklif_gonderildi");
      }
      return Response.json({
        ok: true,
        sonuc: "yedek_siraya_geri_dondu",
        mesaj: "Teklifi reddettiniz; yedek listede sıranız korunuyor.",
      });
    }

    // Kabul: İLK ONAYLAYAN kazanır → randevu oluştur
    const olusum = await randevuOlustur({
      hastaId: bildirim.hasta_id,
      slotId,
      kaynak: "yedek_sistem",
      durum: "onaylandi",
    });
    if (olusum.durumKodu !== 201) {
      return Response.json(
        { hata: `Teklif gerçekleştirilemedi: ${olusum.hata ?? "slot dolmuş olabilir."}` },
        { status: 409 },
      );
    }

    // Bildirimi bağla + kazananın yedek kaydı 'randevulandi'
    await sb
      .from("bildirimler")
      .update({ yanit: "EVET", yanit_zamani: simdi, ilgili_randevu_id: olusum.randevu!.id })
      .eq("id", bildirimId);
    if (bransId !== null) {
      await sb
        .from("yedek_liste")
        .update({
          durum: "randevulandi",
          teklif_randevu_id: olusum.randevu!.id,
          teklif_bitis_zamani: null,
        })
        .eq("hasta_id", bildirim.hasta_id)
        .eq("brans_id", bransId)
        .eq("durum", "teklif_gonderildi");
    }

    // Aynı slota gönderilen diğer açık teklifler düşer
    const { data: digerleri } = await sb
      .from("bildirimler")
      .select("id, hasta_id")
      .eq("tur", "yedek_teklifi")
      .eq("ilgili_slot_id", slotId)
      .is("yanit", null)
      .neq("id", bildirimId)
      .limit(10);
    for (const diger of (digerleri ?? []) as Array<{ id: number; hasta_id: number }>) {
      await sb
        .from("bildirimler")
        .update({ yanit: "İPTAL (önceki onay aldı)", yanit_zamani: simdi })
        .eq("id", diger.id);
      if (bransId !== null) {
        await sb
          .from("yedek_liste")
          .update({ durum: "bekliyor", teklif_bitis_zamani: null })
          .eq("hasta_id", diger.hasta_id)
          .eq("brans_id", bransId)
          .eq("durum", "teklif_gonderildi");
      }
    }

    return Response.json({
      ok: true,
      sonuc: "yedek_randevu_olusturuldu",
      randevuId: olusum.randevu!.id,
      mesaj: olusum.mesaj,
    });
  }

  // ── A) TEYİT akışı (Modül 4) ────────────────────────────────────────────────
  await sb
    .from("bildirimler")
    .update({ yanit: iptalMi ? "İPTAL ET" : "EVET", yanit_zamani: simdi })
    .eq("id", bildirimId);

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
