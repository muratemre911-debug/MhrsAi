/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MODÜL 3 — No-show özellik uzayı
 *
 * Hem EĞİTİM (scripts/no-show-egit.ts) hem TAHMİN (lib/ai/noShowTahmini.ts)
 * tarafında aynı sıra ve aynı dönüşümler kullanılır — tek kaynak.
 *
 * Özellikler randevu ALINIRKEN gözlemlenebilir verilerden kurulur:
 *   gecmis_gelmemesi → vw_hasta_davranis.gelmeme_sayisi
 *   on_bildirim_gun  → randevunun kaç gün önceden alındığı
 *   sabah_mi         → slot saati < 12:00
 *   yagisli_mi       → randevu günü hava tahmini (Yağmurlu/Karlı)
 *   kronikli_mi      → hastanın kronik hastalığı var mı
 *   hasta_yas        → profil yaşı
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface NoShowOzellikleri {
  gecmisGelmemesi: number;
  /**
   * Hastanın bu randevuya kadarki İPTAL sayısı.
   * Üretilen süreçte doğrudan etkisizdir; ancak gizli "güvenilirlik" özelliğinin
   * gözlemlenebilir vekilidir (üreticide iptal olasılığı da güvenilirliğe bağlıdır)
   * → modele gerçek ayrım gücü katar.
   */
  gecmisIptalleri: number;
  onBildirimGun: number;
  sabahMi: boolean;
  yagisliMi: boolean;
  kronikliMi: boolean;
  hastaYas: number;
}

export const OZELLIK_ADLARI = [
  "gecmis_gelmemesi",
  "gecmis_iptalleri",
  "on_bildirim_gun",
  "sabah_mi",
  "yagisli_mi",
  "kronikli_mi",
  "hasta_yas",
] as const;

export type OzellikAdi = (typeof OZELLIK_ADLARI)[number];

/**
 * Özellikleri model sırasına göre ham vektöre çevirir.
 * (Standartlama/z-score eğitimde kaydedilen mu/sigma ile yapılır — burada değil.)
 */
export function ozellikVektoru(o: NoShowOzellikleri): number[] {
  return [
    Math.min(o.gecmisGelmemesi, 4),
    Math.min(o.gecmisIptalleri, 4),
    Math.min(Math.max(o.onBildirimGun, 0), 45),
    o.sabahMi ? 1 : 0,
    o.yagisliMi ? 1 : 0,
    o.kronikliMi ? 1 : 0,
    o.hastaYas,
  ];
}
