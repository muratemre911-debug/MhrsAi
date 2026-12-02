// ─────────────────────────────────────────────────────────────────────────────
// RANDEVULAR — listeleme ve oluşturma (Modül 3: no-show tahmini + overbooking)
//
// GET  /api/randevu?hastaId=2003      → hastanın randevuları (geçmiş + aktif)
// POST /api/randevu                    → { hastaId, slotId, kaynak?, havaDurumu? }
//
// POST akışı:
//   1. Slot/hasta doğrula (geçmiş slot'a randevu yok)
//   2. Kapasite ön kontrolü (veritabanı trigger'ı da korur — yarış güvenliği)
//   3. Özellikleri çıkar: vw_hasta_davranis (gelmedi/iptal geçmişi) +
//      slot saati + kaç gün önceden + hava tahmini + profil (yas/kronik)
//   4. noShowOlasiligiHesapla → randevuya olasılık + özellik JSONB yaz
//   5. Olasılık >= 0.60 ise slot'u OVERBOOKING'e aç (kapasite=2, esnek=true)
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseSunucu } from "@/lib/supabase/server";
import {
  MODEL_SURUMU,
  OVERBOOKING_ESIGI,
  noShowOlasiligiHesapla,
  overbookingKarari,
} from "@/lib/ai/noShowTahmini";
import type { NoShowOzellikleri } from "@/lib/ai/noShowOzellikleri";
import { tarihSaatTR, yuzdeTR } from "@/lib/utils";

type Sb = ReturnType<typeof supabaseSunucu>;

interface SlotSatiri {
  id: number;
  doktor_id: number;
  poliklinik_id: number;
  baslangic_zamani: string;
  kapasite: number;
  esnek: boolean;
  doktorlar: { ad_soyad: string } | null;
  poliklinikler: { branslar: { ad: string } | null } | null;
}

interface HastaSatiri {
  id: number;
  dogum_tarihi: string;
  kronik_hastaliklar: string[];
}

// ── GET: hastanın randevuları ────────────────────────────────────────────────

export async function GET(istek: Request) {
  const hastaId = Number(new URL(istek.url).searchParams.get("hastaId"));
  if (!Number.isInteger(hastaId) || hastaId <= 0) {
    return Response.json({ hata: "Geçerli bir hastaId gerekli." }, { status: 400 });
  }

  const sb = supabaseSunucu();
  const { data, error } = await sb
    .from("randevular")
    .select(
      `id, durum, no_show_olasiligi, olusturma_kaynagi, hava_durumu, olusturuldu,
       doktorlar(ad_soyad, unvan), poliklinikler(branslar(ad)), randevu_slotlari(baslangic_zamani)`,
    )
    .eq("hasta_id", hastaId)
    .order("id", { ascending: false })
    .limit(50);
  if (error) {
    return Response.json({ hata: "Randevular okunamadı." }, { status: 500 });
  }

  type Satir = {
    id: number;
    durum: string;
    no_show_olasiligi: number | null;
    olusturma_kaynagi: string;
    hava_durumu: string | null;
    olusturuldu: string;
    doktorlar: { ad_soyad: string; unvan: string | null } | null;
    poliklinikler: { branslar: { ad: string } | null } | null;
    randevu_slotlari: { baslangic_zamani: string } | null;
  };

  const randevular = ((data ?? []) as Satir[])
    .sort((a, b) =>
      (b.randevu_slotlari?.baslangic_zamani ?? "").localeCompare(
        a.randevu_slotlari?.baslangic_zamani ?? "",
      ),
    )
    .map((r) => ({
      id: r.id,
      durum: r.durum,
      brans: r.poliklinikler?.branslar?.ad ?? null,
      doktor: r.doktorlar ? `${r.doktorlar.unvan ?? ""} ${r.doktorlar.ad_soyad}`.trim() : null,
      zaman: r.randevu_slotlari?.baslangic_zamani ?? null,
      no_show_olasiligi: r.no_show_olasiligi,
      kaynak: r.olusturma_kaynagi,
      hava: r.hava_durumu,
    }));

  return Response.json({ hastaId, adet: randevular.length, randevular });
}

// ── POST: randevu oluştur + no-show tahmini + overbooking ────────────────────

interface OlusturmaGovdesi {
  hastaId?: number;
  slotId?: number;
  kaynak?: string;
  havaDurumu?: string;
}

export async function POST(istek: Request) {
  let govde: OlusturmaGovdesi;
  try {
    govde = (await istek.json()) as OlusturmaGovdesi;
  } catch {
    return Response.json({ hata: "Geçersiz JSON gövde" }, { status: 400 });
  }

  const hastaId = Number(govde.hastaId);
  const slotId = Number(govde.slotId);
  if (!Number.isInteger(hastaId) || hastaId <= 0 || !Number.isInteger(slotId) || slotId <= 0) {
    return Response.json({ hata: "Geçerli hastaId ve slotId gerekli." }, { status: 400 });
  }
  const kaynak =
    govde.kaynak === "chatbot" || govde.kaynak === "yedek_sistem" ? govde.kaynak : "web";
  const havaDurumu = (govde.havaDurumu ?? "Açık").slice(0, 40);

  const sb = supabaseSunucu();

  // 1. Slot
  const { data: slotlar } = await sb
    .from("randevu_slotlari")
    .select(
      `id, doktor_id, poliklinik_id, baslangic_zamani, kapasite, esnek,
       doktorlar(ad_soyad), poliklinikler(branslar(ad))`,
    )
    .eq("id", slotId)
    .limit(1);
  const slot = (slotlar ?? [])[0] as SlotSatiri | undefined;
  if (!slot) {
    return Response.json({ hata: "Slot bulunamadı." }, { status: 404 });
  }
  if (new Date(slot.baslangic_zamani).getTime() <= Date.now()) {
    return Response.json({ hata: "Geçmiş bir slota randevu alınamaz." }, { status: 400 });
  }

  // 2. Hasta
  const { data: hastalar } = await sb
    .from("hastalar")
    .select("id, dogum_tarihi, kronik_hastaliklar")
    .eq("id", hastaId)
    .limit(1);
  const hasta = (hastalar ?? [])[0] as HastaSatiri | undefined;
  if (!hasta) {
    return Response.json({ hata: "Hasta bulunamadı." }, { status: 404 });
  }

  // 3. Kapasite ön kontrolü (trigger yarış durumlarını da kapsar)
  const { count: doluSayisi } = await sb
    .from("randevular")
    .select("id", { count: "exact", head: true })
    .eq("slot_id", slotId)
    .in("durum", ["aktif", "onaylandi"]);
  if ((doluSayisi ?? 0) >= (slot.kapasite ?? 1)) {
    return Response.json(
      { hata: "Slot kapasitesi dolu — başka bir saat seçin.", slotId },
      { status: 409 },
    );
  }

  // 4. Tahmin özellikleri (randevu alınırken gözlemlenebilir veriler)
  const { data: davranisSatirlari } = await sb
    .from("vw_hasta_davranis")
    .select("gelmeme_sayisi, iptal_sayisi")
    .eq("hasta_id", hastaId)
    .limit(1);
  const davranis = (davranisSatirlari ?? [])[0] as
    | { gelmeme_sayisi: number; iptal_sayisi: number }
    | undefined;

  const saat = Number(slot.baslangic_zamani.slice(11, 13)); // "2026-12-05T14:00:00+03:00" → 14
  const simdiYil = new Date().getUTCFullYear();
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
    hastaYas: simdiYil - Number(hasta.dogum_tarihi.slice(0, 4)),
  };

  const olasilik = noShowOlasiligiHesapla(ozellikler);

  // 5. Kayıt — JSONB özellikleri üreticiyle aynı biçimde (Model 3 eğitim uyumu)
  const { data: eklenen, error: eklemeHatasi } = await sb
    .from("randevular")
    .insert({
      hasta_id: hastaId,
      slot_id: slotId,
      poliklinik_id: slot.poliklinik_id,
      doktor_id: slot.doktor_id,
      durum: "aktif",
      olusturma_kaynagi: kaynak,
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
    return Response.json(
      { hata: eklemeHatasi?.message ?? "Randevu oluşturulamadı." },
      { status: 409 },
    );
  }

  // 6. Overbooking kararı (Modül 3 spesifikasyonu: riskli saat dilimine yedek)
  const overbooking = overbookingKarari(olasilik);
  if (overbooking) {
    const { error: slotHatasi } = await sb
      .from("randevu_slotlari")
      .update({ kapasite: 2, esnek: true })
      .eq("id", slotId);
    if (slotHatasi) console.error("Slot overbooking güncellemesi başarısız:", slotHatasi.message);
  }

  const bransAdi = slot.poliklinikler?.branslar?.ad ?? "poliklinik";
  const doktorAdi = slot.doktorlar?.ad_soyad ?? "doktor";
  const mesaj = overbooking
    ? `Randevunuz oluşturuldu: ${bransAdi}, ${tarihSaatTR(slot.baslangic_zamani)} (${doktorAdi}). No-show olasılığı ${yuzdeTR(olasilik)} → slot overbooking için çifte randevuya açıldı.`
    : `Randevunuz oluşturuldu: ${bransAdi}, ${tarihSaatTR(slot.baslangic_zamani)} (${doktorAdi}). No-show olasılığı: ${yuzdeTR(olasilik)}.`;

  return Response.json(
    {
      randevu: eklenen[0],
      noShowOlasiligi: olasilik,
      overbooking,
      esik: OVERBOOKING_ESIGI,
      model: MODEL_SURUMU,
      mesaj,
    },
    { status: 201 },
  );
}
