/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MODÜL 6 — Dashboard İstatistik Motoru
 *
 * Tek kaynak: `GET /api/istatistik` ucu ve `/panel` sayfası aynı paketi
 * kullanır (panel sunucu bileşeni HTTP atlamadan doğrudan çağırır).
 *
 * Kaynaklar: vw_* görünümleri + sayım sorguları + eğitilmiş modelin
 * metrikleri (lib/ai/model/no-show.json) + canlı triyaj/bildirim kayıtları.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  MODEL_METRIKLERI,
  MODEL_SURUMU,
  hamKatsayilar,
} from "@/lib/ai/noShowTahmini";
import { OZELLIK_ADLARI } from "@/lib/ai/noShowOzellikleri";

export interface IstatistikOzet {
  toplamHasta: number;
  toplamRandevu: number;
  aktifRandevu: number;
  yedektenKurtarilan: number;
  buAyKurtarilan: number;
  gelmemOrani: number;
  overbookingSlot: number;
  riskliAktifRandevu: number;
  aktifYedekBekleyen: number;
  gelecekSlot: number;
}

export interface IstatistikPaketi {
  olusturuldu: string;
  ozet: IstatistikOzet;
  aylikKurtarilan: Array<{ ay: string; adet: number }>;
  poliklinikPerformans: Array<{
    brans: string;
    slotSayisi: number;
    aktifRandevu: number;
    gelmemeSayisi: number;
    gelmemeOrani: number | null;
  }>;
  triyaj: {
    toplam: number;
    aciliyet: Record<string, number>;
    canliModel: Record<string, number>;
  };
  bildirimler: {
    toplam: number;
    turler: Record<string, number>;
    teyit: { evet: number; iptal: number; sureDoldu: number; bekleyen: number };
  };
  yedekListe: { bekleyen: number; teklifGonderilen: number; randevulandi: number };
  model: {
    surum: string;
    aucTest: number;
    aucEgitim: number;
    dogruluk: number;
    hassasiyet: number;
    geriCagirma: number;
    karisiklik: { tp: number; fp: number; tn: number; fn: number };
    katsayilar: Array<{ ozellik: string; deger: number }>;
    sabit: number;
  };
}

export async function istatistikTopla(): Promise<IstatistikPaketi> {
  // Toplamsal, kimlik içermeyen metrikler — sunucu kodu service-role ile okur
  // (RLS sıkılaştırması sonrası anon yalnız referans veri görür)
  const sb = supabaseAdmin();

  // ── Sayımlar (paralel) ─────────────────────────────────────────────────────
  const sayimlar = await Promise.all([
    sb.from("hastalar").select("id", { count: "exact", head: true }),
    sb.from("randevular").select("id", { count: "exact", head: true }),
    sb.from("randevular").select("id", { count: "exact", head: true }).in("durum", ["aktif", "onaylandi"]),
    sb.from("randevular").select("id", { count: "exact", head: true }).eq("olusturma_kaynagi", "yedek_sistem"),
    sb.from("randevular").select("id", { count: "exact", head: true }).eq("durum", "gelmedi"),
    sb.from("randevular").select("id", { count: "exact", head: true }).in("durum", ["gelmedi", "tamamlandi"]),
    sb.from("randevu_slotlari").select("id", { count: "exact", head: true }).eq("kapasite", 2),
    sb.from("randevular").select("id", { count: "exact", head: true }).gte("no_show_olasiligi", 0.6).in("durum", ["aktif", "onaylandi"]),
    sb.from("yedek_liste").select("id", { count: "exact", head: true }).eq("durum", "bekliyor"),
    sb.from("yedek_liste").select("id", { count: "exact", head: true }).eq("durum", "teklif_gonderildi"),
    sb.from("yedek_liste").select("id", { count: "exact", head: true }).eq("durum", "randevulandi"),
    sb.from("randevu_slotlari").select("id", { count: "exact", head: true }).gte("baslangic_zamani", new Date().toISOString()),
  ]);
  const [
    toplamHasta, toplamRandevu, aktifRandevu, kurtarilanToplam,
    gelmediSayisi, sonuclanan, overbookingSlot, riskliAktif,
    yedekBekleyen, yedekTeklif, yedekRandevulandi, gelecekSlot,
  ] = sayimlar.map((r) => r.count ?? 0);

  // ── Görünüm + kayıt fetch'leri (paralel) ───────────────────────────────────
  const [aylikSorgu, performansSorgu, analizSorgu, bildirimSorgu] = await Promise.all([
    sb.from("vw_yedekten_kurtarilan").select("*").order("ay", { ascending: false }).limit(24),
    sb.from("vw_poliklinik_performans").select("*").limit(50),
    sb.from("semptom_analizleri").select("aciliyet, model_adi").order("id", { ascending: false }).limit(5000),
    sb.from("bildirimler").select("tur, yanit").order("id", { ascending: false }).limit(5000),
  ]);

  const aylikSatirlar = (aylikSorgu.data ?? []) as Array<{ ay: string; kurtarilan_randevu_sayisi: number }>;
  const buAy = new Date().toISOString().slice(0, 7);
  const buAyKurtarilan =
    aylikSatirlar.find((r) => r.ay.startsWith(buAy))?.kurtarilan_randevu_sayisi ?? 0;

  // ── Triyaj (Modül 2) dağılımları ───────────────────────────────────────────
  const aciliyet: Record<string, number> = { normal: 0, yuksek: 0, acil: 0 };
  const canliModel: Record<string, number> = { deepseek: 0, kural: 0, sentetik: 0 };
  for (const a of (analizSorgu.data ?? []) as Array<{ aciliyet: string; model_adi: string | null }>) {
    aciliyet[a.aciliyet] = (aciliyet[a.aciliyet] ?? 0) + 1;
    const m = a.model_adi ?? "";
    if (m.startsWith("deepseek")) canliModel.deepseek++;
    else if (m.startsWith("kural")) canliModel.kural++;
    else canliModel.sentetik++;
  }
  const triyajToplam = Object.values(aciliyet).reduce((t, v) => t + v, 0);

  // ── Bildirim / teyit yanıtları (Modül 4) ───────────────────────────────────
  const turler: Record<string, number> = {};
  const teyit = { evet: 0, iptal: 0, sureDoldu: 0, bekleyen: 0 };
  let bildirimToplam = 0;
  for (const b of (bildirimSorgu.data ?? []) as Array<{ tur: string; yanit: string | null }>) {
    bildirimToplam++;
    turler[b.tur] = (turler[b.tur] ?? 0) + 1;
    if (b.yanit === "EVET") teyit.evet++;
    else if (b.yanit?.startsWith("İPTAL")) teyit.iptal++;
    else if (b.yanit === "SÜRE DOLDU") teyit.sureDoldu++;
    else if (!b.yanit) teyit.bekleyen++;
  }

  // ── Poliklinik performansı (vw) — no-show oranına göre sıralı ──────────────
  const poliklinikPerformans = ((performansSorgu.data ?? []) as Array<{
    brans: string;
    slot_sayisi: number;
    aktif_randevu: number;
    gelmeme_sayisi: number;
    gelmeme_orani: number | null;
  }>)
    .map((p) => ({
      brans: p.brans,
      slotSayisi: p.slot_sayisi,
      aktifRandevu: p.aktif_randevu,
      gelmemeSayisi: p.gelmeme_sayisi,
      gelmemeOrani: p.gelmeme_orani,
    }))
    .sort((a, b) => (b.gelmemeOrani ?? 0) - (a.gelmemeOrani ?? 0));

  // ── Model (Modül 3) ────────────────────────────────────────────────────────
  const ham = hamKatsayilar();

  return {
    olusturuldu: new Date().toISOString(),
    ozet: {
      toplamHasta,
      toplamRandevu,
      aktifRandevu,
      yedektenKurtarilan: kurtarilanToplam,
      buAyKurtarilan,
      gelmemOrani: sonuclanan > 0 ? Math.round((gelmediSayisi / sonuclanan) * 1000) / 1000 : 0,
      overbookingSlot,
      riskliAktifRandevu: riskliAktif,
      aktifYedekBekleyen: yedekBekleyen,
      gelecekSlot,
    },
    aylikKurtarilan: aylikSatirlar.map((r) => ({
      ay: r.ay,
      adet: r.kurtarilan_randevu_sayisi,
    })),
    poliklinikPerformans,
    triyaj: { toplam: triyajToplam, aciliyet, canliModel },
    bildirimler: { toplam: bildirimToplam, turler, teyit },
    yedekListe: {
      bekleyen: yedekBekleyen,
      teklifGonderilen: yedekTeklif,
      randevulandi: yedekRandevulandi,
    },
    model: {
      surum: MODEL_SURUMU,
      aucTest: MODEL_METRIKLERI.aucTest,
      aucEgitim: MODEL_METRIKLERI.aucEgitim,
      dogruluk: MODEL_METRIKLERI.dogruluk,
      hassasiyet: MODEL_METRIKLERI.hassasiyet,
      geriCagirma: MODEL_METRIKLERI.geriCagirma,
      karisiklik: MODEL_METRIKLERI.karisiklik,
      katsayilar: OZELLIK_ADLARI.map((ad, j) => ({
        ozellik: ad,
        deger: ham.w[j] ?? 0,
      })),
      sabit: ham.sabit,
    },
  };
}
