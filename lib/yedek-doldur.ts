/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MODÜL 5 — Yedek Liste Doldurma Motoru
 *
 * Spesifikasyon: "Bir hasta randevusunu iptal ettiğinde, sistem derhal o
 * branştan randevu bulamamış ve yedek listeye kaydolmuş hastaları tarar.
 * Şikayet aciliyetine ve konuma göre en uygun hastaya bildirim gönderir."
 *
 * Sıralama (belirleyici):
 *   1. Aciliyet   : acil > yuksek > normal
 *   2. Konum      : aynı il (+2) / aynı ilçe (+1)
 *   3. Kayıt zamanı: önce kaydolan önce (FIFO)
 *
 * Teklif modeli: "İLK ONAYLAYANA ATANIR"
 *   • Teori aşamasında randevu OLUŞMAZ; bildirim slot'u işaretler
 *     (bildirimler.ilgili_slot_id — migration 0003)
 *   • Adayın yedek kaydı 'teklif_gonderildi' olur, teklif 15 dk geçerlidir
 *   • Aynı slota zaten açık teklif varsa motor tekrar teklif göndermez
 *   • Onay POST /api/bildirim/[id]/yanit ucunda randevuya dönüşür
 *
 * Not: Çapraz hasta taraması yaptığından service-role (admin) ile çalışır —
 *      yalnız sunucu kodundan (PATCH /api/randevu/[id], cron) çağrılır.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { supabaseAdmin } from "@/lib/supabase/admin";
import { tarihSaatTR } from "@/lib/utils";
import type { Kanal } from "@/types/database";

const ACILYET_PUANI: Record<string, number> = { acil: 3, yuksek: 2, normal: 1 };

export interface YedekDoldurmaSonucu {
  slotId: number;
  teklifSayisi: number;
  adaySayisi: number;
  not?: string;
}

interface SlotSatiri {
  id: number;
  kapasite: number;
  baslangic_zamani: string;
  poliklinik_id: number;
  poliklinikler: {
    brans_id: number;
    hastane_id: number;
    branslar: { ad: string } | null;
    hastaneler: { il: string; ilce: string | null; ad: string } | null;
  } | null;
}

interface AdaySatiri {
  id: number;
  hasta_id: number;
  aciliyet: string;
  kayit_zamani: string;
  hastalar: { il: string | null; ilce: string | null; tercih_edilen_kanal: string | null } | null;
}

function konumPuani(
  hasta: { il: string | null; ilce: string | null } | null,
  hastane: { il: string; ilce: string | null } | null,
): number {
  if (!hastane || !hasta) return 0;
  let puan = 0;
  if (hasta.il === hastane.il) puan += 2;
  if (hasta.ilce && hastane.ilce && hasta.ilce === hastane.ilce) puan += 1;
  return puan;
}

export async function yedekDoldur(
  slotId: number,
  secenekler?: { teklifAdedi?: number; teklifSuresiDk?: number },
): Promise<YedekDoldurmaSonucu> {
  const sb = supabaseAdmin();
  const teklifAdedi = Math.min(Math.max(secenekler?.teklifAdedi ?? 3, 1), 5);
  const teklifSuresiDk = Math.min(Math.max(secenekler?.teklifSuresiDk ?? 15, 5), 60);

  // 1. Slot + bağlam (branş, hastane, konum)
  const { data: slotlar } = await sb
    .from("randevu_slotlari")
    .select(
      `id, kapasite, baslangic_zamani, poliklinik_id,
       poliklinikler!inner(brans_id, hastane_id, branslar(ad), hastaneler(il, ilce, ad))`,
    )
    .eq("id", slotId)
    .limit(1);
  const slot = (slotlar ?? [])[0] as SlotSatiri | undefined;
  if (!slot) return { slotId, teklifSayisi: 0, adaySayisi: 0, not: "slot bulunamadı" };
  if (new Date(slot.baslangic_zamani).getTime() <= Date.now()) {
    return { slotId, teklifSayisi: 0, adaySayisi: 0, not: "geçmiş slot" };
  }

  // 2. Kalan kapasite
  const { count: doluSayisi } = await sb
    .from("randevular")
    .select("id", { count: "exact", head: true })
    .eq("slot_id", slotId)
    .in("durum", ["aktif", "onaylandi"]);
  if ((doluSayisi ?? 0) >= (slot.kapasite ?? 1)) {
    return { slotId, teklifSayisi: 0, adaySayisi: 0, not: "kapasite dolu" };
  }

  // 3. Aynı slota zaten açık teklif var mı? (tek koşuda bir kez teklif)
  const { count: acikTeklif } = await sb
    .from("bildirimler")
    .select("id", { count: "exact", head: true })
    .eq("ilgili_slot_id", slotId)
    .eq("tur", "yedek_teklifi")
    .is("yanit", null);
  if ((acikTeklif ?? 0) > 0) {
    return { slotId, teklifSayisi: 0, adaySayisi: 0, not: "teklif zaten açık" };
  }

  // 4. Bekleyen adaylar: aynı branş + (herhangi hastane VEYA slotun hastanesi)
  //    + slot tarihini kabul edenler
  const pol = slot.poliklinikler;
  const slotTarihi = slot.baslangic_zamani.slice(0, 10);
  const { data: adaylarHam } = await sb
    .from("yedek_liste")
    .select(`id, hasta_id, aciliyet, kayit_zamani, hastalar(il, ilce, tercih_edilen_kanal)`)
    .eq("brans_id", pol?.brans_id ?? -1)
    .eq("durum", "bekliyor")
    .lte("en_erkene_tarih", slotTarihi)
    .or(`hastane_id.is.null,hastane_id.eq.${pol?.hastane_id ?? -1}`);
  const adaylar = (adaylarHam ?? []) as AdaySatiri[];
  if (adaylar.length === 0) {
    return { slotId, teklifSayisi: 0, adaySayisi: 0, not: "aday yok" };
  }

  // 5. Sıralama: aciliyet → konum → FIFO
  const hastane = pol?.hastaneler ?? null;
  const sirali = adaylar
    .slice()
    .sort((a, b) => {
      const puanA = ACILYET_PUANI[a.aciliyet] ?? 1;
      const puanB = ACILYET_PUANI[b.aciliyet] ?? 1;
      if (puanA !== puanB) return puanB - puanA;
      const konumA = konumPuani(a.hastalar, hastane);
      const konumB = konumPuani(b.hastalar, hastane);
      if (konumA !== konumB) return konumB - konumA;
      return a.kayit_zamani.localeCompare(b.kayit_zamani);
    })
    .slice(0, teklifAdedi);

  // 6. Teklif bildirimleri + yedek kayıtlarını 'teklif_gonderildi' yap
  const bransAdi = pol?.branslar?.ad ?? "poliklinik";
  const zamanMetni = tarihSaatTR(slot.baslangic_zamani);
  const teklifBitis = new Date(Date.now() + teklifSuresiDk * 60000).toISOString();
  let teklifSayisi = 0;
  for (const aday of sirali) {
    const { error: bildirimHatasi } = await sb.from("bildirimler").insert({
      hasta_id: aday.hasta_id,
      kanal: (aday.hastalar?.tercih_edilen_kanal ?? "web") as Kanal,
      tur: "yedek_teklifi",
      mesaj_metni: `${bransAdi} için ${zamanMetni} saatinde boş randevu oluştu. Onaylıyor musunuz? (Evet / İptal)`,
      ilgili_slot_id: slotId,
    });
    if (bildirimHatasi) continue;

    await sb
      .from("yedek_liste")
      .update({ durum: "teklif_gonderildi", teklif_bitis_zamani: teklifBitis })
      .eq("id", aday.id);
    teklifSayisi++;
  }

  return { slotId, teklifSayisi, adaySayisi: adaylar.length };
}

/**
 * Süresi dolan teklifleri sıraya geri koyar (cron'un güvenlik ağı görevi).
 * Dikkat: aynı hastanın birden fazla branştaki açık teklifi varsa hepsi
 * düşürülür — demo ölçeğinde kabul edilebilir basitleştirme.
 */
export async function suresiGecenTeklifleriTemizle(): Promise<number> {
  const sb = supabaseAdmin();
  const simdi = new Date().toISOString();
  const { data: gecenler } = await sb
    .from("yedek_liste")
    .select("id, hasta_id")
    .eq("durum", "teklif_gonderildi")
    .lt("teklif_bitis_zamani", simdi)
    .limit(100);
  const gecenSatirlar = (gecenler ?? []) as Array<{ id: number; hasta_id: number }>;

  for (const satir of gecenSatirlar) {
    await sb
      .from("yedek_liste")
      .update({ durum: "bekliyor", teklif_bitis_zamani: null })
      .eq("id", satir.id);
    await sb
      .from("bildirimler")
      .update({ yanit: "SÜRE DOLDU", yanit_zamani: simdi })
      .eq("hasta_id", satir.hasta_id)
      .eq("tur", "yedek_teklifi")
      .is("yanit", null);
  }
  return gecenSatirlar.length;
}
