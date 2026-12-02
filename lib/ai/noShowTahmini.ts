// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 3 — No-Show (randevuya gelmeme) Tahmin Modeli
//
// Plan:
//   1. Özellik vektörünü vw_hasta_davranis + randevular verilerinden çıkar
//   2. v1 "lojistik regresyon": sentetik geçmiş üzerinde eğitilen katsayılarla
//      olasılık hesabı (veritabanında no_show_olasiligi sütununa yazılır)
//   3. Eşik üstü riskli randevularda slot 'esnek' işaretlenir (overbooking)
//
// Örnek karar (spesifikasyondan):
//   "Yağmurlu günde, geçmişinde 2 no-show olan hasta → %30 gelme olasılığı"
// ─────────────────────────────────────────────────────────────────────────────

export interface NoShowOzellikleri {
  gecmisGelmemeSayisi: number; // vw_hasta_davranis.gelmeme_sayisi
  gecmisRandevuSayisi: number; // vw_hasta_davranis.toplam_randevu
  randevuyaKalanGun: number; // randevu ne kadar erken alındı
  haftaninGunu: number; // 0 = Pazar
  sabahRandevusuMu: boolean;
  yagisBekleniyorMu: boolean; // randevu günü hava durumu
}

/** 0.0 – 1.0 arası "randevuya gelmeme" olasılığı döndürür. */
export function noShowOlasiligiHesapla(_ozellikler: NoShowOzellikleri): number {
  throw new Error(
    "Modül 3 (no-show tahmini) henüz uygulanmadı — bkz. lib/ai/noShowTahmini.ts plan notu",
  );
}

/** Overbooking kararı: olasılık eşiği aşılırsa slot çifte randevuya açılır. */
export const OVERBOOKING_ESIGI = 0.6;
