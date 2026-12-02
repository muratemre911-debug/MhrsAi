// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 2 — Akıllı Semptom Analizi ve Poliklinik Yönlendirme (AI Triyaj)
// POST /api/triyaj   { "sikayet": string, "hastaId"?: number }
//
// Akış:
//   1. branslar tablosundan geçerli branş listesini çek
//   2. lib/ai/triyaj → DeepSeek-V4.1-Flash (JSON modu) + kural tabanlı güvenlik ağı
//   3. Sonucu semptom_analizleri tablosuna kaydet (denetim + Modül 6)
//   4. aciliyet='acil' ise randevu ÖNER; acil servise yönlendir +
//      hasta kimliği biliniyorsa acil_uyari bildirimi oluştur
//   5. Aksi hâlde önerilen branşta önümüzdeki 7 günün boş kapasitesini raporla
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseSunucu } from "@/lib/supabase/server";
import { semptomAnalizEt, type TriyajSonucu } from "@/lib/ai/triyaj";

interface IstekGovdesi {
  sikayet?: string;
  hastaId?: number;
}

export async function POST(istek: Request) {
  let govde: IstekGovdesi;
  try {
    govde = (await istek.json()) as IstekGovdesi;
  } catch {
    return Response.json({ hata: "Geçersiz JSON gövde" }, { status: 400 });
  }

  const sikayet = (govde.sikayet ?? "").trim();
  if (sikayet.length < 3 || sikayet.length > 500) {
    return Response.json(
      { hata: "Şikayet metni 3-500 karakter arasında olmalıdır." },
      { status: 400 },
    );
  }
  const hastaId = typeof govde.hastaId === "number" ? govde.hastaId : null;

  const sb = supabaseSunucu();

  // 1. Geçerli branş listesi
  const { data: branslar, error: bransHatasi } = await sb
    .from("branslar")
    .select("id, ad")
    .eq("aktif", true)
    .order("id");
  if (bransHatasi || !branslar || branslar.length === 0) {
    return Response.json({ hata: "Branş listesi alınamadı." }, { status: 500 });
  }

  // 2. Triyaj
  const sonuc = await semptomAnalizEt(sikayet, branslar);

  // 3. Denetim kaydı — kayıt başarısız olsa da triyaj sonucu döner
  const modelAdi =
    sonuc.yontem === "deepseek"
      ? (process.env.DEEPSEEK_MODEL ?? "deepseek-flash")
      : "kural_tabanli_v1";
  const { error: kayitHatasi } = await sb.from("semptom_analizleri").insert({
    hasta_id: hastaId,
    sikayet_metni: sikayet,
    onerilen_brans_id: sonuc.onerilenBransId,
    aciliyet: sonuc.aciliyet,
    guven_skoru: sonuc.guvenSkoru,
    model_adi: modelAdi,
  });
  if (kayitHatasi) {
    console.error("Analiz kaydı yazılamadı:", kayitHatasi.message);
  }

  // 4. Acil durum: randevu önerme + (kimlik biliniyorsa) acil uyarı bildirimi
  let musaitSlotSayisi = 0;
  if (sonuc.aciliyet === "acil") {
    if (hastaId) {
      const { error: bildirimHatasi } = await sb.from("bildirimler").insert({
        hasta_id: hastaId,
        kanal: "web",
        tur: "acil_uyari",
        mesaj_metni: sonuc.acilUyariMetni ?? "Acil servise başvurun.",
      });
      if (bildirimHatasi) {
        console.error("Acil uyarı bildirimi yazılamadı:", bildirimHatasi.message);
      }
    }
  } else if (sonuc.onerilenBransId) {
    // 5. Önerilen branşta 7 günlük boş kapasite
    musaitSlotSayisi = await yediGunlukBosKapasite(sb, sonuc.onerilenBransId);
  }

  const mesaj = triyajMesaji(sonuc, musaitSlotSayisi);

  return Response.json({
    onerilenBrans:
      sonuc.onerilenBransId !== null
        ? { id: sonuc.onerilenBransId, ad: sonuc.onerilenBransAdi }
        : null,
    aciliyet: sonuc.aciliyet,
    guvenSkoru: sonuc.guvenSkoru,
    gerekce: sonuc.gerekce,
    yontem: sonuc.yontem,
    acilUyariMetni: sonuc.acilUyariMetni,
    musaitSlotSayisi,
    mesaj,
  });
}

// ── Yardımcılar ──────────────────────────────────────────────────────────────

type Sb = ReturnType<typeof supabaseSunucu>;

async function yediGunlukBosKapasite(sb: Sb, bransId: number): Promise<number> {
  const { data: poliklinikler } = await sb
    .from("poliklinikler")
    .select("id")
    .eq("brans_id", bransId)
    .eq("aktif", true);
  if (!poliklinikler || poliklinikler.length === 0) return 0;

  const poliklinikIdler = poliklinikler.map((p) => p.id);
  const baslangic = new Date().toISOString();
  const bitis = new Date(Date.now() + 7 * 86400000).toISOString();

  const { data: slotlar } = await sb
    .from("randevu_slotlari")
    .select("id, kapasite")
    .in("poliklinik_id", poliklinikIdler)
    .gte("baslangic_zamani", baslangic)
    .lte("baslangic_zamani", bitis);
  if (!slotlar || slotlar.length === 0) return 0;

  const kapasiteToplami = slotlar.reduce((t, s) => t + (s.kapasite ?? 1), 0);
  const slotIdler = slotlar.map((s) => s.id);

  const { count: doluSayisi } = await sb
    .from("randevular")
    .select("id", { count: "exact", head: true })
    .in("slot_id", slotIdler)
    .in("durum", ["aktif", "onaylandi"]);

  return Math.max(0, kapasiteToplami - (doluSayisi ?? 0));
}

function triyajMesaji(sonuc: TriyajSonucu, musaitSlot: number): string {
  if (sonuc.aciliyet === "acil") {
    return sonuc.acilUyariMetni ?? "Acil durum! En yakın Acil Servise başvurun.";
  }
  const temel = `Bu belirtiler için ${sonuc.onerilenBransAdi} bölümünü öneriyorum. ${sonuc.gerekce}`;
  if (musaitSlot > 0) {
    return `${temel} Önümüzdeki 7 günde ${musaitSlot} boş randevu var.`;
  }
  return `${temel} Önümüzdeki 7 günde uygun randevu görünmüyor; dilerseniz yedek listeye kaydolabilirsiniz.`;
}
