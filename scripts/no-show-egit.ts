/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MODÜL 3 — No-Show Modeli Eğitimi (lojistik regresyon, sıfırdan)
 *
 * Çalıştır:  npm run egit:no-show
 * Çıktı:     lib/ai/model/no-show.json  (ağırlıklar + normalizasyon + metrikler)
 *
 * Veri kaynağı: randevular (durum ∈ {gelmedi, tamamlandi}) satırlarındaki
 * no_show_ozellikleri JSONB özellikleri + gerçek sonuç etiketi.
 * → Modül 1'in "gerçek" veri üretim sürecini öğrenmeye çalışır; öğrenilen
 *   katsayıları üreticiyle karşılaştırıp raporlar (modelin süreçi geri
 *   kazandığının kanıtı).
 *
 * Yöntem: standardizasyon (z-score) + tam toplu gradyan inişi + L2 düzenlilik.
 * Bölünme: %80 eğitim / %20 test (tohumlu karıştırma → tekrarlanabilir).
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { config } from "dotenv";
config({ path: ".env.local" });

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  OZELLIK_ADLARI,
  ozellikVektoru,
  type NoShowOzellikleri,
} from "@/lib/ai/noShowOzellikleri";

const KOK_DIZIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MODEL_DOSYASI = path.join(KOK_DIZIN, "lib/ai/model/no-show.json");

// ── Hiperparametreler ────────────────────────────────────────────────────────
const TOHUM = 42; // karıştırma tohumu — tekrarlanabilir bölünme
const TEST_ORAN = 0.2;
const ADIM_SAYISI = 400;
const OGRENME_ORANI = 0.5;
const L2_LAMBDA = 0.005;

// Tohumlanabilir RNG (bölünme karıştırması için)
function mulberry32(tohum: number) {
  let a = tohum >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Ornek {
  X: number[];
  y: number; // 1 = gelmedi, 0 = tamamlandi
}

interface Model {
  mu: number[];
  sigma: number[];
  b: number;
  w: number[];
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
const dot = (a: number[], b: number[]) => a.reduce((t, v, i) => t + v * b[i], 0);

// ── 1. VERİ TOPLAMA (REST, sayfalı) + kronolojik sayım simülasyonu ───────────
// Her randevu satırı için, o satıra KADAR hastanın İPTAL sayısı hesaplanır
// (üreticinin kendi akışıyla aynı — veri sızıntısı yok).
// Not: üretici her hastanın geçmiş randevularını kronolojik (id artan) sırada
// yazdığından id sırası = zaman sırasıdır.

async function veriGetir(): Promise<Ornek[]> {
  // Eğitim betiği çapraz hasta verisi okur → service-role (RLS sıkılaştırması sonrası zorunlu)
  const sb = supabaseAdmin();
  const PARCA = 1000;
  let baslangic = 0;

  const satirlar: Array<{
    id: number;
    hasta_id: number;
    durum: string;
    no_show_ozellikleri: Record<string, unknown> | null;
  }> = [];
  for (;;) {
    const { data, error } = await sb
      .from("randevular")
      .select("id, hasta_id, durum, no_show_ozellikleri")
      .order("id")
      .range(baslangic, baslangic + PARCA - 1);
    if (error) throw new Error(`Veri alınamadı: ${error.message}`);
    const parca = (data ?? []) as typeof satirlar;
    satirlar.push(...parca);
    if (parca.length < PARCA) break;
    baslangic += PARCA;
  }

  // Hasta başına kronolojik sayıcılar (satırın KENDİSİNDEN ÖNCEKİ duruma bak!)
  const sayac = new Map<number, { gelmedi: number; iptal: number }>();
  const ornekler: Ornek[] = [];

  for (const satir of satirlar) {
    const onceki = sayac.get(satir.hasta_id) ?? { gelmedi: 0, iptal: 0 };

    // Eğitim örnekleri yalnızca sonuçlanmış randevulardan kurulur
    if (
      (satir.durum === "gelmedi" || satir.durum === "tamamlandi") &&
      satir.no_show_ozellikleri
    ) {
      const o = satir.no_show_ozellikleri;
      const oz: NoShowOzellikleri = {
        gecmisGelmemesi: Number(o.gecmis_gelmemesi ?? 0),
        gecmisIptalleri: onceki.iptal,
        onBildirimGun: Number(o.on_bildirim_gun ?? 0),
        sabahMi: Boolean(o.sabah_mi),
        yagisliMi: Boolean(o.yagisli_mi),
        kronikliMi: Number(o.kronik_sayisi ?? 0) > 0,
        hastaYas: Number(o.hasta_yas ?? 40),
      };
      ornekler.push({
        X: ozellikVektoru(oz),
        y: satir.durum === "gelmedi" ? 1 : 0,
      });
    }

    // Sayacı bu satırın sonucuyla güncelle (sonraki satır için)
    if (satir.durum === "gelmedi") onceki.gelmedi++;
    else if (satir.durum === "iptal") onceki.iptal++;
    sayac.set(satir.hasta_id, onceki);
  }
  return ornekler;
}

// ── 2. EĞİTİM (standartlaştırılmış uzayda gradyan inişi) ─────────────────────

function egit(ornekler: Ornek[]): Model {
  const n = ornekler.length;
  const boyut = OZELLIK_ADLARI.length;

  const mu = Array.from(
    { length: boyut },
    (_, j) => ornekler.reduce((t, o) => t + o.X[j], 0) / n,
  );
  const sigma = Array.from({ length: boyut }, (_, j) => {
    const v = ornekler.reduce((t, o) => t + (o.X[j] - mu[j]) ** 2, 0) / n;
    return Math.sqrt(v) || 1;
  });

  const Xs = ornekler.map((o) => o.X.map((x, j) => (x - mu[j]) / sigma[j]));
  let b = 0;
  const w = new Array<number>(boyut).fill(0);

  for (let adim = 0; adim < ADIM_SAYISI; adim++) {
    const gradW = new Array<number>(boyut).fill(0);
    let gradB = 0;
    for (let i = 0; i < n; i++) {
      const hata = sigmoid(b + dot(w, Xs[i])) - ornekler[i].y;
      gradB += hata;
      for (let j = 0; j < boyut; j++) gradW[j] += hata * Xs[i][j];
    }
    gradB /= n;
    for (let j = 0; j < boyut; j++) gradW[j] = gradW[j] / n + L2_LAMBDA * w[j];
    b -= OGRENME_ORANI * gradB;
    for (let j = 0; j < boyut; j++) w[j] -= OGRENME_ORANI * gradW[j];
  }

  return { mu, sigma, b, w };
}

/** Ham özellik vektöründen olasılık (kayıtlı mu/sigma ile standardizasyon). */
function tahmin(m: Model, X: number[]): number {
  const z = m.b + X.reduce((t, x, j) => t + m.w[j] * ((x - m.mu[j]) / m.sigma[j]), 0);
  return sigmoid(z);
}

// ── 3. METRİKLER ─────────────────────────────────────────────────────────────

function auc(ornekler: Ornek[], m: Model): number {
  const pozitif: number[] = [];
  const negatif: number[] = [];
  for (const o of ornekler) {
    (o.y === 1 ? pozitif : negatif).push(tahmin(m, o.X));
  }
  let uyumlu = 0;
  let berabere = 0;
  for (const p of pozitif) {
    for (const n of negatif) {
      if (p > n) uyumlu++;
      else if (p === n) berabere++;
    }
  }
  return (uyumlu + 0.5 * berabere) / (pozitif.length * negatif.length);
}

interface Karisiklik {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  dogruluk: number;
  hassasiyet: number; // precision
  geriCagirma: number; // recall
  temelDogruluk: number; // çoğunluk sınıfı
}

function karisiklikMatrisi(ornekler: Ornek[], m: Model, esik: number): Karisiklik {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (const o of ornekler) {
    const p = tahmin(m, o.X);
    const pozitif = p >= esik;
    if (o.y === 1) pozitif ? tp++ : fn++;
    else pozitif ? fp++ : tn++;
  }
  const dogruluk = (tp + tn) / ornekler.length;
  return {
    tp, fp, tn, fn,
    dogruluk,
    hassasiyet: tp + fp > 0 ? tp / (tp + fp) : 0,
    geriCagirma: tp + fn > 0 ? tp / (tp + fn) : 0,
    temelDogruluk: Math.max(tn + fp, tp + fn) / ornekler.length,
  };
}

// ── 4. RAPOR + KAYIT ─────────────────────────────────────────────────────────

async function main() {
  const baslangicZamani = Date.now();
  console.log("═══════════════════════════════════════════════════════");
  console.log(" MHRS-AI · Modül 3 — No-Show Modeli Eğitimi");
  console.log("═══════════════════════════════════════════════════════\n");

  const tumu = await veriGetir();
  console.log(`📚 Veri: ${tumu.length} örnek (gelmedi=${tumu.filter(o => o.y === 1).length}, tamamlandi=${tumu.filter(o => o.y === 0).length})`);

  // Güvenlik eşiği: küçük/bozuk veriyle mevcut modelin üzerine yazmayalım
  const MIN_ORNEK = 1000;
  if (tumu.length < MIN_ORNEK) {
    throw new Error(
      `Eğitim verisi yetersiz (${tumu.length} < ${MIN_ORNEK}) — önce: npm run sentetik. Mevcut model korunuyor.`,
    );
  };

  // Tohumlu bölünme: %80 eğitim / %20 test
  const rasgele = mulberry32(TOHUM);
  const indeksler = tumu.map((_, i) => i);
  for (let i = indeksler.length - 1; i > 0; i--) {
    const j = Math.floor(rasgele() * (i + 1));
    [indeksler[i], indeksler[j]] = [indeksler[j], indeksler[i]];
  }
  const testAdet = Math.floor(tumu.length * TEST_ORAN);
  const test = indeksler.slice(0, testAdet).map((i) => tumu[i]);
  const egitim = indeksler.slice(testAdet).map((i) => tumu[i]);
  console.log(`✂️  Bölünme: eğitim=${egitim.length}, test=${test.length}\n`);

  console.log(`⏳ Gradyan inişi (${ADIM_SAYISI} adım, lr=${OGRENME_ORANI}, λ=${L2_LAMBDA})...`);
  const model = egit(egitim);

  // Metrikler
  const aucEgitim = auc(egitim, model);
  const aucTest = auc(test, model);
  const k50 = karisiklikMatrisi(test, model, 0.5);
  const riskliTest = test.filter((o) => tahmin(model, o.X) >= 0.6).length;

  console.log("\n── TEST METRİKLERİ ──");
  console.log(`   AUC (eğitim): ${aucEgitim.toFixed(3)}`);
  console.log(`   AUC (test):   ${aucTest.toFixed(3)}`);
  console.log(`   Doğruluk @0.5: ${(k50.dogruluk * 100).toFixed(1)}%  (temel/çoğunluk: ${(k50.temelDogruluk * 100).toFixed(1)}%)`);
  console.log(`   Hassasiyet:   ${(k50.hassasiyet * 100).toFixed(1)}%   Geri çağırma: ${(k50.geriCagirma * 100).toFixed(1)}%`);
  console.log(`   Karışıklık: TP=${k50.tp} FP=${k50.fp} TN=${k50.tn} FN=${k50.fn}`);
  console.log(`   0.6 eşiğini aşan (overbooking adayı) test randevusu: ${riskliTest}/${test.length}`);

  // Öğrenilen katsayıları HAM uzaya çevir (üretici süreciyle karşılaştırma)
  const hamW = model.w.map((wj, j) => wj / model.sigma[j]);
  const hamB = model.b - model.w.reduce((t, wj, j) => t + (wj * model.mu[j]) / model.sigma[j], 0);
  const isaret = (x: number) => (x >= 0 ? "+" : "") + x.toFixed(3);

  console.log("\n── ÖĞRENİLEN vs ÜRETİLEN SÜREÇ ──");
  console.log("   (sentetik veri üreticisinin 'gerçek' katsayıları)");
  console.log(`   sabit            öğrenilen ${isaret(hamB)}   gerçek ≈-1.60 (gizli güvenilirlik etkisi dâhil)`);
  const gercekSozluk: Record<string, string> = {
    gecmis_gelmemesi: "+0.50",
    gecmis_iptalleri: "doğrudan 0 — gizli güvenilirliğin vekili",
    on_bildirim_gun: "+0.015",
    sabah_mi: "+0.15",
    yagisli_mi: "+0.35",
    kronikli_mi: "-0.20",
    hasta_yas: "0.00 (üretilen süreçte etkisiz)",
  };
  for (let j = 0; j < OZELLIK_ADLARI.length; j++) {
    console.log(`   ${OZELLIK_ADLARI[j].padEnd(18)} öğrenilen ${isaret(hamW[j])}   gerçek ${gercekSozluk[OZELLIK_ADLARI[j]]}`);
  }

  // Model dosyasını yaz
  const dosya = {
    surum: "logreg_v1",
    egitimTarihi: new Date().toISOString(),
    ozellikler: OZELLIK_ADLARI,
    normalizasyon: { mu: model.mu, sigma: model.sigma },
    agirliklar: { b: model.b, w: model.w },
    metrikler: {
      egitimSatir: egitim.length,
      testSatir: test.length,
      aucEgitim: Math.round(aucEgitim * 1000) / 1000,
      aucTest: Math.round(aucTest * 1000) / 1000,
      esik: 0.5,
      dogruluk: Math.round(k50.dogruluk * 1000) / 1000,
      hassasiyet: Math.round(k50.hassasiyet * 1000) / 1000,
      geriCagirma: Math.round(k50.geriCagirma * 1000) / 1000,
      karisiklik: { tp: k50.tp, fp: k50.fp, tn: k50.tn, fn: k50.fn },
    },
    hiperparametreler: { adimSayisi: ADIM_SAYISI, ogrenmeOrani: OGRENME_ORANI, l2Lambda: L2_LAMBDA, tohum: TOHUM, testOran: TEST_ORAN },
  };
  mkdirSync(path.dirname(MODEL_DOSYASI), { recursive: true });
  writeFileSync(MODEL_DOSYASI, JSON.stringify(dosya, null, 2) + "\n", "utf8");
  console.log(`\n✅ Model kaydedildi: lib/ai/model/no-show.json`);
  console.log(`   (${((Date.now() - baslangicZamani) / 1000).toFixed(1)} saniye)`);
  console.log("\n➡️  Şimdi: npm run build  →  POST /api/randevu tahmini kullanır");
}

main().catch((hata: unknown) => {
  console.error("❌ Eğitim başarısız:", hata instanceof Error ? hata.message : hata);
  process.exit(1);
});
