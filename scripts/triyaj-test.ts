/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MODÜL 2 TESTLERİ — AI Triyaj
 *
 * Çalıştır: npm run test:triyaj
 *
 * Kapsam:
 *   1. DeepSeek yolu: spesifikasyondaki senaryolar
 *      - "Gözlerimde kararma var, merdiven çıkarken göğsüm sıkışıyor" → Kardiyoloji
 *      - "Sol kolum uyuştu, şiddetli göğüs ağrım var" → ACİL
 *      - "Dizim ağrıyor, merdiven inmek zor oluyor" → Ortopedi
 *   2. Kural tabanlı güvenlik ağı: DEEPSEEK_API_KEY geçici olarak boşaltılır;
 *      sınıflandırma kesintisiz sürmeli (0 maliyet, çevrimdışı katman).
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { config } from "dotenv";
config({ path: ".env.local" });

import { semptomAnalizEt } from "@/lib/ai/triyaj";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { POST as triyajPost } from "@/app/api/triyaj/route";
import { girisTokeni, oturumBasliklari, jsonIstek, DEMO_PAROLA } from "./test-yardimcisi";

const SENARYOLAR: Array<{ metin: string; beklenenBrans: string; beklenenAciliyet: "normal" | "yuksek" | "acil" }> = [
  {
    metin: "Gözlerimde kararma var, merdiven çıkarken göğsüm sıkışıyor",
    beklenenBrans: "Kardiyoloji",
    beklenenAciliyet: "yuksek",
  },
  {
    metin: "Sol kolum uyuştu, şiddetli göğüs ağrım var",
    beklenenBrans: "Kardiyoloji",
    beklenenAciliyet: "acil",
  },
  {
    metin: "Dizim ağrıyor, merdiven inmek zor oluyor",
    beklenenBrans: "Ortopedi ve Travmatoloji",
    beklenenAciliyet: "normal",
  },
];

/**
 * Aciliyet karşılaştırması: sistemin güvenlik felsefesiyle uyumlu olarak
 * YALNIZCA YUKARI sapma kabul edilir (acil asla normal'e düşmez; LLM'in
 * akut-ama-acil-olmayan şikayetlerdeki normal↔yuksek yargı varyasyonu serbest).
 */
function aciliyetUygun(gelen: string, beklenen: string): boolean {
  if (gelen === beklenen) return true;
  if (beklenen === "normal" && gelen === "yuksek") return true;
  if (beklenen === "yuksek" && gelen === "acil") return true;
  return false;
}

async function main() {
  const sb = supabaseAdmin();
  const { data: branslar, error } = await sb
    .from("branslar")
    .select("id, ad")
    .eq("aktif", true)
    .order("id");
  if (error || !branslar || branslar.length === 0) {
    throw new Error("Branş listesi okunamadı — şema kurulu mu? (npm run db:kur)");
  }
  const bransListesi = branslar as Array<{ id: number; ad: string }>;

  let basari = 0;
  let toplam = 0;

  async function degerlendir(yontemEtiketi: string) {
    console.log(`\n── ${yontemEtiketi} ──`);
    for (const senaryo of SENARYOLAR) {
      toplam++;
      const sonuc = await semptomAnalizEt(senaryo.metin, bransListesi);
      const bransTam =
        sonuc.onerilenBransAdi.startsWith(senaryo.beklenenBrans.split(" ")[0]);
      const aciliyetTam = aciliyetUygun(sonuc.aciliyet, senaryo.beklenenAciliyet);
      if (bransTam && aciliyetTam) basari++;
      const durum = bransTam && aciliyetTam ? "✓" : "✗";
      console.log(
        ` ${durum} "${senaryo.metin}"`,
      );
      console.log(
        `    → ${sonuc.onerilenBransAdi} | ${sonuc.aciliyet} | güven=${sonuc.guvenSkoru} | ${sonuc.yontem}`,
      );
      if (sonuc.acilUyariMetni) {
        console.log(`    ⚠ ${sonuc.acilUyariMetni}`);
      }
    }
  }

  await degerlendir("DeepSeek-V4.1-Flash yolu (canlı)");

  // Güvenlik ağı: anahtarı geçici boşalt, çevrimdışı sınıflandırma testi
  const gercekAnahtar = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = "";
  await degerlendir("Kural tabanlı güvenlik ağı (API erişilemez senaryosu)");
  process.env.DEEPSEEK_API_KEY = gercekAnahtar;

  // ── Route seviyesi testi: POST /api/triyaj + acil bildirim doğrulaması ──
  console.log("\n── POST /api/triyaj (route, oturumlu) — acil bildirim dahil ──");
  const { data: ahmetKaydi } = await sb
    .from("hastalar")
    .select("id, ad, soyad")
    .eq("ad", "Ahmet")
    .eq("soyad", "Yılmaz")
    .limit(1);
  if (!ahmetKaydi || ahmetKaydi.length === 0) {
    throw new Error("Ahmet Yılmaz bulunamadı — sentetik veri yüklü mü? (npm run sentetik)");
  }
  const ahmetId = ahmetKaydi[0].id;

  const { count: oncekiBildirim } = await sb
    .from("bildirimler")
    .select("id", { count: "exact", head: true })
    .eq("hasta_id", ahmetId)
    .eq("tur", "acil_uyari");

  // Gerçek giriş: Ahmet'in demo hesabıyla Bearer JWT
  const ahmetTokeni = await girisTokeni("ahmet@mhrs-demo.local", DEMO_PAROLA);
  const yanit = await triyajPost(
    jsonIstek(
      "http://localhost/api/triyaj",
      { sikayet: "Sol kolum uyuştu, şiddetli göğüs ağrım var" },
      oturumBasliklari(ahmetTokeni),
    ),
  );
  const veri = (await yanit.json()) as { aciliyet?: string; musaitSlotSayisi?: number };

  toplam += 2;
  const yanitTam = yanit.status === 200 && veri.aciliyet === "acil" && (veri.musaitSlotSayisi ?? 1) === 0;
  if (yanitTam) basari++;
  console.log(` ${yanitTam ? "✓" : "✗"} yanit=${yanit.status} aciliyet=${veri.aciliyet} slot=${veri.musaitSlotSayisi}`);

  const { count: sonrakiBildirim } = await sb
    .from("bildirimler")
    .select("id", { count: "exact", head: true })
    .eq("hasta_id", ahmetId)
    .eq("tur", "acil_uyari");
  const bildirimArtisi = (sonrakiBildirim ?? 0) - (oncekiBildirim ?? 0);
  const bildirimTam = bildirimArtisi === 1;
  if (bildirimTam) basari++;
  console.log(
    ` ${bildirimTam ? "✓" : "✗"} acil_uyari bildirimi üretildi (Ahmet id=${ahmetId}, önceki=${oncekiBildirim}, sonraki=${sonrakiBildirim})`,
  );

  console.log(`\nSONUÇ: ${basari}/${toplam} doğrulama geçti.`);
  if (basari < toplam) process.exit(1);
}

main().catch((hata: unknown) => {
  console.error("❌ Triyaj testi başarısız:", hata instanceof Error ? hata.message : hata);
  process.exit(1);
});
