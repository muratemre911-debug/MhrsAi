/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MODÜL 3/5 — Randevu Oluşturma Çekirdeği (tek kaynak)
 *
 * Aynı mantık iki yerden kullanılır:
 *   • POST /api/randevu            → web/chatbot randevusu (durum: 'aktif')
 *   • yedek teklifi KABUL yanıtı   → 'yedek_sistem' kaynağıyla (durum: 'onaylandi')
 *
 * Akış: slot doğrula → kapasite → no-show özellikleri → olasılık → kayıt →
 *       %60+ riskte slot'u overbooking'e aç (kapasite=2, esnek=true).
 *
 * Not: Çapraşır veri okuduğu (vw_hasta_davranis, diğer randevular) için
 * service-role (admin) istemcisi kullanır — yalnız sunucu kodundan çağrılır.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  MODEL_SURUMU,
  OVERBOOKING_ESIGI,
  noShowOlasiligiHesapla,
  overbookingKarari,
} from "@/lib/ai/noShowTahmini";
import type { NoShowOzellikleri } from "@/lib/ai/noShowOzellikleri";
import { tarihSaatTR, yuzdeTR } from "@/lib/utils";

export interface RandevuOlusturmaGirdisi {
  hastaId: number;
  slotId: number;
  kaynak: "web" | "chatbot" | "yedek_sistem";
  havaDurumu?: string;
  /** öntanımlı 'aktif'; yedek kabulünde 'onaylandi' kullanılır */
  durum?: "aktif" | "onaylandi";
}

export interface RandevuOlusturmaSonucu {
  durumKodu: number;
  hata?: string;
  randevu?: { id: number; durum: string };
  noShowOlasiligi?: number;
  overbooking?: boolean;
  mesaj?: string;
  slot?: { bransAdi: string; doktorAdi: string; zaman: string };
}

interface SlotSatiri {
  id: number;
  doktor_id: number;
  poliklinik_id: number;
  baslangic_zamani: string;
  kapasite: number;
  doktorlar: { ad_soyad: string } | null;
  poliklinikler: { branslar: { ad: string } | null } | null;
}

interface HastaSatiri {
  id: number;
  dogum_tarihi: string;
  kronik_hastaliklar: string[];
}

export async function randevuOlustur(
  girdi: RandevuOlusturmaGirdisi,
): Promise<RandevuOlusturmaSonucu> {
  const sb = supabaseAdmin();
  const havaDurumu = (girdi.havaDurumu ?? "Açık").slice(0, 40);
  const durum = girdi.durum ?? "aktif";

  // 1. Slot
  const { data: slotlar } = await sb
    .from("randevu_slotlari")
    .select(
      `id, doktor_id, poliklinik_id, baslangic_zamani, kapasite,
       doktorlar(ad_soyad), poliklinikler(branslar(ad))`,
    )
    .eq("id", girdi.slotId)
    .limit(1);
  const slot = (slotlar ?? [])[0] as SlotSatiri | undefined;
  if (!slot) return { durumKodu: 404, hata: "Slot bulunamadı." };
  if (new Date(slot.baslangic_zamani).getTime() <= Date.now()) {
    return { durumKodu: 400, hata: "Geçmiş bir slota randevu alınamaz." };
  }

  // 2. Hasta
  const { data: hastalar } = await sb
    .from("hastalar")
    .select("id, dogum_tarihi, kronik_hastaliklar")
    .eq("id", girdi.hastaId)
    .limit(1);
  const hasta = (hastalar ?? [])[0] as HastaSatiri | undefined;
  if (!hasta) return { durumKodu: 404, hata: "Hasta bulunamadı." };

  // 3. Kapasite ön kontrolü (veritabanı trigger'ı yarışları da korur)
  const { count: doluSayisi } = await sb
    .from("randevular")
    .select("id", { count: "exact", head: true })
    .eq("slot_id", girdi.slotId)
    .in("durum", ["aktif", "onaylandi"]);
  if ((doluSayisi ?? 0) >= (slot.kapasite ?? 1)) {
    return { durumKodu: 409, hata: "Slot kapasitesi dolu — başka bir saat seçin." };
  }

  // 4. No-show özellikleri (randevu alınırken gözlemlenebilir veriler)
  const { data: davranisSatirlari } = await sb
    .from("vw_hasta_davranis")
    .select("gelmeme_sayisi, iptal_sayisi")
    .eq("hasta_id", girdi.hastaId)
    .limit(1);
  const davranis = (davranisSatirlari ?? [])[0] as
    | { gelmeme_sayisi: number; iptal_sayisi: number }
    | undefined;

  const saat = Number(slot.baslangic_zamani.slice(11, 13));
  const ozellikler: NoShowOzellikleri = {
    gecmisGelmemesi: davranis?.gelmeme_sayisi ?? 0,
    gecmisIptalleri: davranis?.iptal_sayisi ?? 0,
    onBildirimGun: Math.max(
      0,
      Math.round(
        (Date.parse(slot.baslangic_zamani.slice(0, 10) + "T00:00:00Z") -
          Date.parse(new Date().toISOString().slice(0, 10) + "T00:00:00Z")) /
          86400000,
      ),
    ),
    sabahMi: saat < 12,
    yagisliMi: havaDurumu === "Yağmurlu" || havaDurumu === "Karlı",
    kronikliMi: (hasta.kronik_hastaliklar ?? []).length > 0,
    hastaYas: new Date().getUTCFullYear() - Number(hasta.dogum_tarihi.slice(0, 4)),
  };

  const olasilik = noShowOlasiligiHesapla(ozellikler);

  // 5. Kayıt (JSONB özellikler eğitim şemasıyla aynı biçimde)
  const { data: eklenen, error: eklemeHatasi } = await sb
    .from("randevular")
    .insert({
      hasta_id: girdi.hastaId,
      slot_id: girdi.slotId,
      poliklinik_id: slot.poliklinik_id,
      doktor_id: slot.doktor_id,
      durum,
      olusturma_kaynagi: girdi.kaynak,
      no_show_olasiligi: olasilik,
      no_show_ozellikleri: {
        gecmis_gelmemesi: ozellikler.gecmisGelmemesi,
        gecmis_iptalleri: ozellikler.gecmisIptalleri,
        on_bildirim_gun: ozellikler.onBildirimGun,
        haftanin_gunu: new Date(slot.baslangic_zamani).getUTCDay(),
        sabah_mi: ozellikler.sabahMi,
        yagisli_mi: ozellikler.yagisliMi,
        hasta_yas: ozellikler.hastaYas,
        kronik_sayisi: (hasta.kronik_hastaliklar ?? []).length,
      },
      hava_durumu: havaDurumu,
    })
    .select("id, durum")
    .limit(1);

  if (eklemeHatasi || !eklenen || eklenen.length === 0) {
    return {
      durumKodu: 409,
      hata: eklemeHatasi?.message ?? "Randevu oluşturulamadı.",
    };
  }

  // 6. Overbooking (Modül 3): riskli saat dilimini çifte randevuya aç
  const overbooking = overbookingKarari(olasilik);
  if (overbooking) {
    const { error: slotHatasi } = await sb
      .from("randevu_slotlari")
      .update({ kapasite: 2, esnek: true })
      .eq("id", girdi.slotId);
    if (slotHatasi) {
      console.error("Slot overbooking güncellemesi başarısız:", slotHatasi.message);
    }
  }

  const bransAdi = slot.poliklinikler?.branslar?.ad ?? "poliklinik";
  const doktorAdi = slot.doktorlar?.ad_soyad ?? "doktor";
  const mesaj =
    (overbooking
      ? `Randevu oluşturuldu: ${bransAdi}, ${tarihSaatTR(slot.baslangic_zamani)} (${doktorAdi}). No-show olasılığı ${yuzdeTR(olasilik)} → slot overbooking için çifte randevuya açıldı.`
      : `Randevu oluşturuldu: ${bransAdi}, ${tarihSaatTR(slot.baslangic_zamani)} (${doktorAdi}). No-show olasılığı: ${yuzdeTR(olasilik)}.`);

  return {
    durumKodu: 201,
    randevu: eklenen[0] as { id: number; durum: string },
    noShowOlasiligi: olasilik,
    overbooking,
    mesaj,
    slot: { bransAdi, doktorAdi, zaman: slot.baslangic_zamani },
  };
}

/** Yanıt gövdesinde istemciye hangi model/eşik kullanıldığını da bildiririz. */
export const RANDEVU_META = {
  esik: OVERBOOKING_ESIGI,
  model: MODEL_SURUMU,
} as const;
