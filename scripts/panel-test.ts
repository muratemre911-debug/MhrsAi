/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MODÜL 6 TESTLERİ — İstatistik motoru + panel verisi
 *
 * Çalıştır: npm run test:panel
 *
 * Doğrulamalar: paket derleniyor, spesifikasyon metriği (kurtarılan randevu)
 * görünürde, model metrikleri makul aralıkta, vw görünümleri dolu, canlı
 * triyaj kayıtları sayılıyor + GET /api/istatistik ucu aynı paketi döndürüyor.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { config } from "dotenv";
config({ path: ".env.local" });

import { GET as istatistikGet } from "@/app/api/istatistik/route";
import { istatistikTopla } from "@/lib/istatistik";

async function main() {
  let basari = 0;
  let toplam = 0;
  const kontrol = (kosul: boolean, etiket: string, ek = "") => {
    toplam++;
    if (kosul) basari++;
    console.log(` ${kosul ? "✓" : "✗"} ${etiket}${ek ? " — " + ek : ""}`);
  };

  console.log("\n── lib/istatistik (panel verisi) ──");
  const veri = await istatistikTopla();

  kontrol(veri.ozet.toplamHasta >= 2000, "sentetik hasta sayımı", say(veri.ozet.toplamHasta));
  kontrol(
    veri.ozet.yedektenKurtarilan >= 80,
    "yedekten kurtarılan (spesifikasyon metriği) görünürde",
    say(veri.ozet.yedektenKurtarilan),
  );
  kontrol(
    veri.ozet.buAyKurtarilan >= 1,
    "bu ayın kart değeri dolu",
    say(veri.ozet.buAyKurtarilan),
  );
  kontrol(
    veri.ozet.gelmemOrani > 0.1 && veri.ozet.gelmemOrani < 0.4,
    "no-show oranı makul aralıkta",
    yuz(veri.ozet.gelmemOrani),
  );
  kontrol(
    veri.model.aucTest > 0.55 && veri.model.aucTest < 0.95,
    "model AUC (test) makul aralıkta",
    veri.model.aucTest.toFixed(3),
  );
  kontrol(
    veri.poliklinikPerformans.length >= 15,
    "poliklinik performans listesi dolu (vw)",
    say(veri.poliklinikPerformans.length),
  );
  kontrol(
    veri.poliklinikPerformans[0].gelmemeOrani !== null &&
      veri.poliklinikPerformans.every(
        (p, _i, dizi) =>
          (p.gelmemeOrani ?? 0) <= (dizi[0].gelmemeOrani ?? 0) + 1e-9,
      ),
    "liste no-show oranına göre azalan sıralı",
  );
  kontrol(
    veri.triyaj.toplam >= 300,
    "triyaj analizleri sayılıyor (Modül 2 kayıtları)",
    say(veri.triyaj.toplam),
  );
  kontrol(
    veri.model.katsayilar.length >= 6 && veri.model.katsayilar.some((k) => k.ozellik === "gecmis_gelmemesi"),
    "model katsayıları ham uzayda listeli",
  );
  kontrol(
    veri.aylikKurtarilan.length >= 1 && veri.aylikKurtarilan.some((a) => a.adet > 0),
    "aylık kurtarılan serisi dolu (grafik verisi)",
  );

  console.log("\n── GET /api/istatistik (HTTP ucu) ──");
  const yanit = await istatistikGet();
  const govde = (await yanit.json()) as { ozet?: { toplamHasta?: number }; model?: { aucTest?: number } };
  kontrol(
    yanit.status === 200 && govde.ozet?.toplamHasta === veri.ozet.toplamHasta,
    "uc aynı paketi döndürüyor (panel ile tek kaynak)",
    `HTTP ${yanit.status}`,
  );

  console.log(`\nSONUÇ: ${basari}/${toplam} doğrulama geçti.`);
  if (basari < toplam) process.exit(1);

  function say(n: number): string {
    return new Intl.NumberFormat("tr-TR").format(n);
  }
  function yuz(o: number): string {
    return new Intl.NumberFormat("tr-TR", { style: "percent" }).format(o);
  }
}

main().catch((hata: unknown) => {
  console.error("❌ Panel testi başarısız:", hata instanceof Error ? hata.message : hata);
  process.exit(1);
});
