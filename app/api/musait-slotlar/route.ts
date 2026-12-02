// ─────────────────────────────────────────────────────────────────────────────
// BOŞ SLOT SORGUSU — chatbot akışının "randevu önerme" adımı
// GET /api/musait-slotlar?bransId=11&hastaneId=&adet=5&gunSayisi=7
//
// Not: doluluk sayımı ÇAPRAŞIR hasta verisi okuduğundan (RLS kısıtlı) bu uç
// service-role ile çalışır; dönen veri yalnız referans + doluluk toplamıdır.
// Kalan kapasite = slot.kapasite − (aktif|onaylandi randevular).
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseAdmin } from "@/lib/supabase/admin";

interface SlotSatiri {
  id: number;
  poliklinik_id: number;
  baslangic_zamani: string;
  kapasite: number;
  doktorlar: { ad_soyad: string; unvan: string | null } | null;
  poliklinikler: { branslar: { ad: string } | null; hastaneler: { ad: string } | null } | null;
}

export async function GET(istek: Request) {
  const params = new URL(istek.url).searchParams;
  const bransId = Number(params.get("bransId"));
  if (!Number.isInteger(bransId) || bransId <= 0) {
    return Response.json({ hata: "Geçerli bir bransId gerekli." }, { status: 400 });
  }
  const hastaneId = Number(params.get("hastaneId")) || null;
  const adet = Math.min(Math.max(Number(params.get("adet")) || 5, 1), 20);
  const gunSayisi = Math.min(Math.max(Number(params.get("gunSayisi")) || 7, 1), 21);

  const sb = supabaseAdmin();

  // 1. Branşın poliklinikleri (hastane filtresi opsiyonel)
  let polSorgusu = sb
    .from("poliklinikler")
    .select("id")
    .eq("brans_id", bransId)
    .eq("aktif", true);
  if (hastaneId) polSorgusu = polSorgusu.eq("hastane_id", hastaneId);
  const { data: poliklinikler, error: polHatasi } = await polSorgusu;
  if (polHatasi || !poliklinikler || poliklinikler.length === 0) {
    return Response.json(
      { bransId, adet: 0, slotlar: [], mesaj: "Bu branş için aktif poliklinik bulunamadı." },
      { status: 200 },
    );
  }
  const poliklinikIdler = poliklinikler.map((p) => p.id);

  // 2. Aday slotlar (zaman sıralı, dolular ayıklanmak üzere bol getir)
  const pencereSonu = new Date(Date.now() + gunSayisi * 86400000).toISOString();
  const { data: slotlar, error: slotHatasi } = await sb
    .from("randevu_slotlari")
    .select(
      `id, poliklinik_id, baslangic_zamani, kapasite,
       doktorlar(ad_soyad, unvan), poliklinikler(branslar(ad), hastaneler(ad))`,
    )
    .in("poliklinik_id", poliklinikIdler)
    .gte("baslangic_zamani", new Date().toISOString())
    .lte("baslangic_zamani", pencereSonu)
    .order("baslangic_zamani")
    .limit(Math.min(adet * 6, 150));
  if (slotHatasi) {
    return Response.json({ hata: "Slotlar okunamadı." }, { status: 500 });
  }
  const adaylar = (slotlar ?? []) as SlotSatiri[];
  if (adaylar.length === 0) {
    return Response.json({ bransId, adet: 0, slotlar: [], mesaj: "Pencerede slot yok." });
  }

  // 3. Doluluk sayımı (tek sorgu, bellekte toplanır)
  const adayIdler = adaylar.map((s) => s.id);
  const doluSayilari = new Map<number, number>();
  const { data: dolular } = await sb
    .from("randevular")
    .select("slot_id")
    .in("slot_id", adayIdler)
    .in("durum", ["aktif", "onaylandi"]);
  for (const d of (dolular ?? []) as Array<{ slot_id: number }>) {
    doluSayilari.set(d.slot_id, (doluSayilari.get(d.slot_id) ?? 0) + 1);
  }

  // 4. Kalan kapasiteli ilk N slot
  const sonuc = adaylar
    .map((s) => ({
      slotId: s.id,
      zaman: s.baslangic_zamani,
      brans: s.poliklinikler?.branslar?.ad ?? null,
      hastane: s.poliklinikler?.hastaneler?.ad ?? null,
      doktor:
        s.doktorlar == null
          ? null
          : `${s.doktorlar.unvan ?? ""} ${s.doktorlar.ad_soyad}`.trim(),
      kalan: Math.max(0, (s.kapasite ?? 1) - (doluSayilari.get(s.id) ?? 0)),
    }))
    .filter((s) => s.kalan > 0)
    .slice(0, adet);

  return Response.json({ bransId, adet: sonuc.length, slotlar: sonuc });
}
