/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MODÜL 1 — Sentetik Veri Üretici  (geliştirilecek iskelet)
 * ─────────────────────────────────────────────────────────────────────────────
 * KVKK nedeniyle gerçek hasta verisi KULLANILMAZ; bu betik binlerce hayali ama
 * mantıklı profil + geçmiş kayıt üretip Supabase'e yükleyecek.
 *
 * Çalıştırma:  npm run sentetik    (tsx kullanır, derleme gerektirmez)
 * Gerekli:     .env.local içinde SUPABASE_SERVICE_ROLE_KEY tanımlı olmalı
 *              (üretim toplu INSERT yapacağı için admin istemcisi kullanır)
 *
 * ÜRETİM PLANI
 *   1. HASTA PROHİLLERİ (örn. 2.000 adet)
 *      - Ad/soyad: hazır Türkçe isim havuzundan
 *      - Yaş dağılımı: gerçekçi çan eğrisi (18-90)
 *      - Kronik hastalık olasılığı yaşla artar
 *      - T.C. kimlik no: 11 haneli, algoritma uyumlu SAHTE numara
 *      - Telefon: +90 5xx ... sentetik aralık
 *   2. RANDEVU SLOT'LARI
 *      - Her doktor için son 12 ay + gelecek 30 gün, hafta içi 09:00-17:00,
 *        poliklinik.randevu_suresi_dk uzunlukta slot'lar
 *   3. GEÇMİŞ RANDEVULAR (no-show etiketiyle)
 *      - Hasta başına 0-15 randevu; %10-15'i 'gelmedi' olarak üretilir
 *      - no_show_olasiligi + no_show_ozellikleri JSONB da doldurulur
 *        → Modül 3 modelinin EĞİTİM SETİ buradan gelir
 *   4. ÖRNEK OLAYLAR (diğer modüllerin demo verisi)
 *      - Aktif randevular, yedek_liste kayıtları, bildirimler, sohbet günlükleri
 */

export interface SentetikHasta {
  tc_kimlik_no: string;
  ad: string;
  soyad: string;
  dogum_tarihi: string;
  cinsiyet: "E" | "K";
  telefon: string;
  il: string;
  ilce: string;
  kronik_hastaliklar: string[];
  tercih_edilen_kanal: "web" | "whatsapp" | "telegram" | "sms";
}

// TODO: aşağıdaki fonksiyonlar bir sonraki adımda doldurulacak.
// export function hastaUret(sayi: number): SentetikHasta[] { ... }
// export async function slotlariDoldur(): Promise<void> { ... }
// export async function gecmisRandevulariUret(): Promise<void> { ... }

async function main() {
  console.log("═══════════════════════════════════════════════");
  console.log(" MHRS-AI · Modül 1 — Sentetik Veri Üretici");
  console.log("═══════════════════════════════════════════════");
  console.log("");
  console.log("⏳ Betik henüz uygulanmadı. Üretim planı için");
  console.log("   bu dosyanın başındaki açıklamaya bakın.");
  console.log("");
  console.log("Sıradaki adım: hastaUret() → slotlariDoldur()");
  console.log("              → gecmisRandevulariUret()");
}

main().catch((hata) => {
  console.error("Sentetik veri üretimi başarısız:", hata);
  process.exit(1);
});
