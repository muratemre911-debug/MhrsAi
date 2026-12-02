/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MODÜL 3 — No-Show (randevuya gelmeme) Tahmin Modeli — ÇIKARIM KATMANI
 *
 * Ağırlıklar: lib/ai/model/no-show.json
 *   → npm run egit:no-show ile sentetik geçmişten eğitilir
 *   → eğitim raporu: öğrenilen katsayılar üreticinin gerçek süreçle
 *     karşılaştırılır (gizli "güvenilirlik" özelliği azaltılamaz gürültüdür)
 *
 * Kullanım: POST /api/randevu yeni randevunun olasılığını hesaplar;
 * OVERBOOKING_ESIGI aşılırsa slot çifte randevuya (kapasite=2) açılır.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import model from "./model/no-show.json";
import { ozellikVektoru, type NoShowOzellikleri } from "./noShowOzellikleri";

interface ModelDosyasi {
  surum: string;
  egitimTarihi: string;
  ozellikler: string[];
  normalizasyon: { mu: number[]; sigma: number[] };
  agirliklar: { b: number; w: number[] };
  metrikler: {
    egitimSatir: number;
    testSatir: number;
    aucEgitim: number;
    aucTest: number;
    dogruluk: number;
    hassasiyet: number;
    geriCagirma: number;
    karisiklik: { tp: number; fp: number; tn: number; fn: number };
  };
}

const MODEL = model as unknown as ModelDosyasi;

export const MODEL_SURUMU = MODEL.surum;
export const MODEL_METRIKLERI = MODEL.metrikler;

/** Overbooking kararı: bu olasılığı aşan randevunun slot'u çifte açılır. */
export const OVERBOOKING_ESIGI = 0.6;

/** Randevuya gelmeme olasılığı (0.0000 – 1.0000). */
export function noShowOlasiligiHesapla(o: NoShowOzellikleri): number {
  const X = ozellikVektoru(o);
  const { mu, sigma } = MODEL.normalizasyon;
  const { b, w } = MODEL.agirliklar;

  let z = b;
  for (let j = 0; j < X.length; j++) {
    z += w[j] * ((X[j] - mu[j]) / sigma[j]);
  }
  const p = 1 / (1 + Math.exp(-z));
  return Math.round(p * 10000) / 10000;
}

export function overbookingKarari(olasilik: number): boolean {
  return olasilik >= OVERBOOKING_ESIGI;
}

/**
 * Standartlaştırılmış uzaydaki ağırlıkları HAM (özgün) özellik uzayına çevirir.
 * Modül 6 panelinde "model gerçek süreci geri kazandı mı" gösterimi için.
 */
export function hamKatsayilar(): { sabit: number; w: number[] } {
  const { mu, sigma } = MODEL.normalizasyon;
  const { b, w } = MODEL.agirliklar;
  const hamW = w.map((wj, j) => Math.round((wj / sigma[j]) * 1000) / 1000);
  const hamB =
    Math.round((b - w.reduce((t, wj, j) => t + (wj * mu[j]) / sigma[j], 0)) * 1000) / 1000;
  return { sabit: hamB, w: hamW };
}
