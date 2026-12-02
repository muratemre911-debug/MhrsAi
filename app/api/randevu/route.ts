// ─────────────────────────────────────────────────────────────────────────────
// RANDEVULAR — listeleme ve oluşturma (oturum zorunlu)
// GET  /api/randevu          → GİRİŞ YAPMIŞ hastanın kendi randevuları
// POST /api/randevu          → { slotId, havaDurumu? } — hastaId oturumdan!
//
// Güvenlik modeli: "route doğrular, admin uygular"
//   · oturum yoksa → 401
//   · randevu çekirdeği (lib/randevu.ts) service-role ile çalışır ve
//     route'tan yalnız OTURUM SAHİBİNİN hasta_id'sini alır (gövdedeki
//     hastaId yok sayılır → kimse başkası adına randevu açamaz)
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseAdmin } from "@/lib/supabase/admin";
import { oturum } from "@/lib/oturum";
import { randevuOlustur, RANDEVU_META } from "@/lib/randevu";

// ── GET: oturum sahibinin randevuları ───────────────────────────────────────

export async function GET(istek: Request) {
  const { aktifHasta } = await oturum(istek);
  if (!aktifHasta) {
    return Response.json(
      { hata: "Bu uç için giriş yapmalısınız (/giris)." },
      { status: 401 },
    );
  }

  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from("randevular")
    .select(
      `id, durum, no_show_olasiligi, olusturma_kaynagi, hava_durumu, olusturuldu,
       doktorlar(ad_soyad, unvan), poliklinikler(branslar(ad)), randevu_slotlari(baslangic_zamani)`,
    )
    .eq("hasta_id", aktifHasta.id)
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

  return Response.json({
    hastaId: aktifHasta.id,
    hasta: `${aktifHasta.ad} ${aktifHasta.soyad}`,
    adet: randevular.length,
    randevular,
  });
}

// ── POST: randevu oluştur + no-show tahmini + overbooking ────────────────────

interface OlusturmaGovdesi {
  slotId?: number;
  havaDurumu?: string;
}

export async function POST(istek: Request) {
  const { aktifHasta } = await oturum(istek);
  if (!aktifHasta) {
    return Response.json(
      { hata: "Randevu almak için giriş yapmalısınız (/giris)." },
      { status: 401 },
    );
  }

  let govde: OlusturmaGovdesi;
  try {
    govde = (await istek.json()) as OlusturmaGovdesi;
  } catch {
    return Response.json({ hata: "Geçersiz JSON gövde" }, { status: 400 });
  }

  const slotId = Number(govde.slotId);
  if (!Number.isInteger(slotId) || slotId <= 0) {
    return Response.json({ hata: "Geçerli bir slotId gerekli." }, { status: 400 });
  }

  // hastaId OTURUMDAN — gövdedeki herhangi bir kimlik yok sayılır
  const sonuc = await randevuOlustur({
    hastaId: aktifHasta.id,
    slotId,
    kaynak: "chatbot",
    havaDurumu: govde.havaDurumu,
  });
  if (sonuc.durumKodu !== 201) {
    return Response.json({ hata: sonuc.hata }, { status: sonuc.durumKodu });
  }

  return Response.json(
    {
      randevu: sonuc.randevu,
      noShowOlasiligi: sonuc.noShowOlasiligi,
      overbooking: sonuc.overbooking,
      esik: RANDEVU_META.esik,
      model: RANDEVU_META.model,
      mesaj: sonuc.mesaj,
    },
    { status: 201 },
  );
}
