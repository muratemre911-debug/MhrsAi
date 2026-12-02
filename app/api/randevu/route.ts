// ─────────────────────────────────────────────────────────────────────────────
// RANDEVULAR — listeleme ve oluşturma
// GET  /api/randevu?hastaId=2003      → hastanın randevuları (geçmiş + aktif)
// POST /api/randevu                   → { hastaId, slotId, kaynak?, havaDurumu? }
//
// POST mantığı lib/randevu.ts çekirdeğindedir (yedek-kabul akışı da aynı
// çekirdeği kullanır): no-show tahmini + overbooking dahil.
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseSunucu } from "@/lib/supabase/server";
import { randevuOlustur, RANDEVU_META } from "@/lib/randevu";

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

// ── POST: randevu oluştur + no-show tahmini + overbooking ───────────────────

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

  const sonuc = await randevuOlustur({ hastaId, slotId, kaynak, havaDurumu: govde.havaDurumu });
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
