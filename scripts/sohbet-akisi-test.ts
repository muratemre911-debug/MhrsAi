/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MODÜL 4 TESTLERİ — Chatbot akışı + 24 saat teyidi + yanıt işleme
 *
 * Çalıştır: npm run test:sohbet
 *
 * Senaryo:
 *   1. GET /api/musait-slotlar → KBB için dolu/ayıklı slot listesi
 *   2. POST /api/sohbet → diyalog günlüğü (4 kayıt, oturum bazlı doğrulama)
 *   3. POST /api/randevu (kaynak=chatbot) → sohbet içinden randevu alma
 *   4. CRON hatırlatma: tam 24 saat sonrasına test randevusu → teyit bildirimi
 *      (hastanın tercih ettiği kanala) + ikinci koşuda TEKRAR ENGELİ
 *   5. POST /api/bildirim/[id]/yanit "EVET" → randevu onaylandı
 *   6. İkinci randevu için "İPTAL" → randevu iptal + iptal_zamani
 *      (Modül 5'in tetik noktası)
 *   Sonunda test iskelesi (slot/randevu/bildirim) temizlenir; sohbet günlüğü
 *   ve chatbot randevusu gerçek demo kayıtları olarak kalır.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { config } from "dotenv";
config({ path: ".env.local" });

import { randomUUID } from "node:crypto";
import { GET as musaitGet } from "@/app/api/musait-slotlar/route";
import { POST as sohbetPost } from "@/app/api/sohbet/route";
import { POST as randevuPost } from "@/app/api/randevu/route";
import { GET as hatirlatmaGet } from "@/app/api/cron/hatirlatma/route";
import { POST as yanitPost } from "@/app/api/bildirim/[id]/yanit/route";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  girisTokeni,
  oturumBasliklari,
  makineBasliklari,
  DEMO_PAROLA,
} from "./test-yardimcisi";

async function main() {
  const sb = supabaseAdmin();
  let basari = 0;
  let toplam = 0;
  const kontrol = (kosul: boolean, etiket: string, ek = "") => {
    toplam++;
    if (kosul) basari++;
    console.log(` ${kosul ? "✓" : "✗"} ${etiket}${ek ? " — " + ek : ""}`);
  };

  // ── Hazırlık ──
  const { data: branslar } = await sb
    .from("branslar")
    .select("id, ad")
    .ilike("ad", "Kulak%")
    .limit(1);
  const kbb = branslar?.[0];
  if (!kbb) throw new Error("KBB branşı bulunamadı");

  const { data: hastalar } = await sb
    .from("hastalar")
    .select("id, ad, soyad, tercih_edilen_kanal")
    .order("id")
    .range(4, 5); // 5. ve 6. hasta
  const hastaA = hastalar?.[0];
  const hastaB = hastalar?.[1];
  if (!hastaA || !hastaB) throw new Error("Demo hastalar bulunamadı");

  const { data: poliklinikler } = await sb
    .from("poliklinikler")
    .select("id, doktorlar(id)")
    .eq("brans_id", kbb.id)
    .limit(1);
  const kbbPoliklinik = poliklinikler?.[0];
  if (!kbbPoliklinik || !kbbPoliklinik.doktorlar || kbbPoliklinik.doktorlar.length === 0) {
    throw new Error("KBB poliklinik/doktor bulunamadı");
  }
  const kbbPolId = kbbPoliklinik.id;
  const kbbDoktorId = kbbPoliklinik.doktorlar[0].id;

  // Yarım kalmış önceki koşulardan kalıntı temizliği: bu doktorun 23-26 saat
  // sonrasındaki, 15 dakikalık ızgaraya HİZALI OLMAYAN slotları test kalıntısıdır.
  const kalintiBas = new Date(Date.now() + 23 * 3600000).toISOString();
  const kalintiSon = new Date(Date.now() + 26 * 3600000).toISOString();
  const { data: kalintiSlotlar } = await sb
    .from("randevu_slotlari")
    .select("id, baslangic_zamani")
    .eq("doktor_id", kbbDoktorId)
    .gte("baslangic_zamani", kalintiBas)
    .lte("baslangic_zamani", kalintiSon);
  const kalintiIdler = (kalintiSlotlar ?? [])
    .filter((s) => Number(s.baslangic_zamani.slice(14, 16)) % 15 !== 0)
    .map((s) => s.id);
  if (kalintiIdler.length > 0) {
    const { data: kalintiRandevular } = await sb
      .from("randevular")
      .select("id")
      .in("slot_id", kalintiIdler);
    const kalintiRandevuIdleri = (kalintiRandevular ?? []).map((r) => r.id);
    if (kalintiRandevuIdleri.length > 0) {
      await sb.from("bildirimler").delete().in("ilgili_randevu_id", kalintiRandevuIdleri);
      await sb.from("randevular").delete().in("id", kalintiRandevuIdleri);
    }
    await sb.from("randevu_slotlari").delete().in("id", kalintiIdler);
    console.log(`   🧹 önceki koşudan ${kalintiIdler.length} test kalıntısı temizlendi`);
  }

  // ── 1. Musait slotlar ──
  console.log("\n── GET /api/musait-slotlar (KBB) ──");
  const slotYaniti = await musaitGet(new Request(`http://localhost/api/musait-slotlar?bransId=${kbb.id}&adet=5`));
  const slotVeri = (await slotYaniti.json()) as {
    adet: number;
    slotlar: Array<{ slotId: number; kalan: number; doktor: string | null; zaman: string }>;
  };
  kontrol(slotYaniti.status === 200, "uç çalıştı", `bulunan=${slotVeri.adet}`);
  kontrol(
    slotVeri.slotlar.length > 0 && slotVeri.slotlar.every((s) => s.kalan > 0 && s.doktor),
    "slotlar dolu ayıklı ve detaylı (doktor/zaman)",
    `ilk=${slotVeri.slotlar[0]?.zaman ?? "—"}`,
  );

  // ── 2. Sohbet günlüğü [oturumlu: demo5] ──
  console.log("\n── POST /api/sohbet (diyalog günlüğü) ──");
  const oturum = randomUUID();
  const demo5Tokeni = await girisTokeni("demo5@mhrs-demo.local", DEMO_PAROLA);
  const gunlukMesajlari: Array<[("hasta" | "asistan"), string | null, string]> = [
    ["hasta", "triyaj", "Kulağımda uğultu var, işitmem azaldı sanki"],
    ["asistan", null, "Belirtileriniz Kulak Burun Boğaz branşıyla ilgili görünüyor. Size bu bölümü öneriyorum."],
    ["hasta", "slot_sorgu", "Uygun bir randevu var mı?"],
    ["asistan", "randevu_alma", "Randevunuz oluşturuldu: KBB, yarın saat 10:15."],
  ];
  for (const [rol, nijet, icerik] of gunlukMesajlari) {
    const yanit = await sohbetPost(
      new Request("http://localhost/api/sohbet", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...oturumBasliklari(demo5Tokeni) },
        body: JSON.stringify({ oturum, rol, nijet, icerik }), // hasta_id oturumdan
      }),
    );
    kontrol(yanit.status === 201, `günlük kaydı (${rol}${nijet ? "/" + nijet : ""})`);
  }
  const { count: gunlukSayisi } = await sb
    .from("sohbet_mesajlari")
    .select("id", { count: "exact", head: true })
    .eq("oturum_kimligi", oturum);
  kontrol(gunlukSayisi === 4, "oturum kayıtları tabloda", `sohbet_mesajlari=${gunlukSayisi}`);

  // ── 3. Sohbet içinden randevu alma (kaynak: chatbot) ──
  console.log("\n── POST /api/randevu (kaynak=chatbot) ──");
  const alinacakSlot = slotVeri.slotlar[0];
  const randevuYaniti = await randevuPost(
    new Request("http://localhost/api/randevu", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...oturumBasliklari(demo5Tokeni) },
      body: JSON.stringify({ slotId: alinacakSlot.slotId }),
    }),
  );
  const randevuVeri = (await randevuYaniti.json()) as {
    randevu?: { id: number };
    noShowOlasiligi?: number;
    mesaj?: string;
  };
  kontrol(
    randevuYaniti.status === 201 && !!randevuVeri.randevu,
    "chatbot randevusu oluşturuldu",
    `p=${randevuVeri.noShowOlasiligi}`,
  );

  // ── 4. CRON hatırlatma: tam 24 saat sonrası ──
  console.log("\n── GET /api/cron/hatirlatma (24 saat penceresi) ──");

  // Test iskelesi: 24 saat sonrasına bir slot + aktif randevu (hastaB)
  const t1 = new Date(Date.now() + 24 * 3600000);
  t1.setSeconds(0, 0);
  const t2 = new Date(Date.now() + 24 * 3600000 + 90 * 1000);
  t2.setSeconds(0, 0);

  async function testRandevusuKur(hastaId: number, saat: Date): Promise<{ slotId: number; randevuId: number }> {
    const { data: slot } = await sb
      .from("randevu_slotlari")
      .insert({
        doktor_id: kbbDoktorId,
        poliklinik_id: kbbPolId,
        baslangic_zamani: saat.toISOString(),
        bitis_zamani: new Date(saat.getTime() + 15 * 60000).toISOString(),
        kapasite: 1,
        esnek: false,
      })
      .select("id")
      .limit(1);
    const slotId = slot?.[0]?.id;
    if (!slotId) throw new Error("Test slot'u eklenemedi");
    const { data: randevu } = await sb
      .from("randevular")
      .insert({
        hasta_id: hastaId,
        slot_id: slotId,
        poliklinik_id: kbbPolId,
        doktor_id: kbbDoktorId,
        durum: "aktif",
        olusturma_kaynagi: "chatbot",
        hava_durumu: "Açık",
      })
      .select("id")
      .limit(1);
    const randevuId = randevu?.[0]?.id;
    if (!randevuId) throw new Error("Test randevusu eklenemedi");
    return { slotId, randevuId };
  }

  async function cronCalistir() {
    return await hatirlatmaGet(
      new Request("http://localhost/api/cron/hatirlatma", {
        headers: { authorization: `Bearer ${process.env.CRON_SECRET ?? ""}` },
      }),
    );
  }

  /** Route handler'a (Request, RouteContext) ikilisiyle doğrudan çağrı. */
  async function yanitVer(bildirimId: number, yanitMetni: string, ekBasliklar: Record<string, string> = {}) {
    const istek = new Request(`http://localhost/api/bildirim/${bildirimId}/yanit`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...ekBasliklar },
      body: JSON.stringify({ yanit: yanitMetni }),
    });
    const baglam = { params: Promise.resolve({ id: String(bildirimId) }) };
    return await yanitPost(istek, baglam);
  }

  const test1 = await testRandevusuKur(hastaB.id, t1);
  const cron1 = await cronCalistir();
  const cronVeri1 = (await cron1.json()) as { ok?: boolean; tarama?: { gonderilen: number; atlanan: number } };
  kontrol(cron1.status === 200 && cronVeri1.ok === true, "cron koştu", `gönderilen=${cronVeri1.tarama?.gonderilen}`);

  const { data: bildirimler1 } = await sb
    .from("bildirimler")
    .select("id, kanal, tur")
    .eq("ilgili_randevu_id", test1.randevuId)
    .eq("tur", "teyit")
    .limit(1);
  const bildirim1 = bildirimler1?.[0];
  kontrol(!!bildirim1, "teyit bildirimi oluştu", `kanal=${bildirim1?.kanal ?? "—"}`);
  kontrol(
    !!bildirim1 && bildirim1.kanal === hastaB.tercih_edilen_kanal,
    "kanal = hastanın tercihi",
    `${bildirim1?.kanal} == ${hastaB.tercih_edilen_kanal}`,
  );

  // Tekrar engeli
  const cron2 = await cronCalistir();
  const cronVeri2 = (await cron2.json()) as { tarama?: { atlanan: number } };
  const { count: bildirimSayisi2 } = await sb
    .from("bildirimler")
    .select("id", { count: "exact", head: true })
    .eq("ilgili_randevu_id", test1.randevuId)
    .eq("tur", "teyit");
  kontrol(
    (cronVeri2.tarama?.atlanan ?? 0) >= 1 && bildirimSayisi2 === 1,
    "ikinci koşuda TEKRAR GÖNDERİLMEDİ",
    `atlanan=${cronVeri2.tarama?.atlanan} bildirim=${bildirimSayisi2}`,
  );

  // ── 5. Yanıt: EVET (bildirim sahibi oturumuyla — demo6) ──
  console.log("\n── POST /api/bildirim/[id]/yanit — EVET ──");
  if (!bildirim1) throw new Error("teyit bildirimi oluşmadı — test durduruldu");
  const demo6Tokeni = await girisTokeni("demo6@mhrs-demo.local", DEMO_PAROLA);
  const evetYaniti = await yanitVer(bildirim1.id, "EVET", oturumBasliklari(demo6Tokeni));
  const evetVeri = (await evetYaniti.json()) as { ok?: boolean; sonuc?: string };
  kontrol(evetYaniti.status === 200 && evetVeri.sonuc === "randevu_onaylandi", "yanıt işlendi", evetVeri.sonuc);
  const { data: onayliRandevu } = await sb
    .from("randevular")
    .select("durum")
    .eq("id", test1.randevuId)
    .limit(1);
  kontrol(onayliRandevu?.[0]?.durum === "onaylandi", "randevu durumu: onaylandı");

  // ── 6. Yanıt: İPTAL (Modül 5 tetik noktası) ──
  console.log("\n── POST /api/bildirim/[id]/yanit — İPTAL ──");
  const test2 = await testRandevusuKur(hastaA.id, t2);
  await cronCalistir();
  const { data: bildirimler2 } = await sb
    .from("bildirimler")
    .select("id")
    .eq("ilgili_randevu_id", test2.randevuId)
    .eq("tur", "teyit")
    .limit(1);
  const bildirim2 = bildirimler2?.[0];
  kontrol(!!bildirim2, "ikinci teyit bildirimi oluştu");
  if (!bildirim2) throw new Error("ikinci teyit bildirimi oluşmadı — test durduruldu");

  // Yanıt: İPTAL — kanal webhook yolu (makine anahtarı), Modül 5 tetik noktası
  const iptalYaniti = await yanitVer(bildirim2.id, "İPTAL", makineBasliklari());
  const iptalVeri = (await iptalYaniti.json()) as { ok?: boolean; sonuc?: string };
  kontrol(iptalYaniti.status === 200 && iptalVeri.sonuc === "randevu_iptal", "yanıt işlendi", iptalVeri.sonuc);
  const { data: iptalRandevu } = await sb
    .from("randevular")
    .select("durum, iptal_zamani, iptal_nedeni")
    .eq("id", test2.randevuId)
    .limit(1);
  kontrol(
    iptalRandevu?.[0]?.durum === "iptal" && iptalRandevu[0].iptal_zamani !== null,
    "randevu durumu: iptal (+ zaman damgası)",
    iptalRandevu?.[0]?.iptal_nedeni ?? "",
  );

  // Geçersiz yanıt denemesi (webhook yolu)
  const gecersizYanit = await yanitVer(bildirim2.id, "belki yarın", makineBasliklari());
  kontrol(
    gecersizYanit.status === 409 || gecersizYanit.status === 400,
    "geçersiz/tekrar yanıt reddedildi",
    ` durum=${gecersizYanit.status}`,
  );

  // ── Temizlik: yalnız test iskelesi (bildirimler → randevular → slotlar) ──
  console.log("\n── Temizlik ──");
  const testRandevuIdleri = [test1.randevuId, test2.randevuId];
  const testSlotIdleri = [test1.slotId, test2.slotId];
  await sb.from("bildirimler").delete().in("ilgili_randevu_id", testRandevuIdleri);
  await sb.from("randevular").delete().in("id", testRandevuIdleri);
  await sb.from("randevu_slotlari").delete().in("id", testSlotIdleri);
  const { count: kalanTest } = await sb
    .from("randevular")
    .select("id", { count: "exact", head: true })
    .in("id", testRandevuIdleri);
  kontrol(kalanTest === 0, "test iskelesi temizlendi");
  console.log("   (chatbot randevusu ve sohbet günlüğü gerçek demo kaydı olarak bırakıldı)");

  console.log(`\nSONUÇ: ${basari}/${toplam} doğrulama geçti.`);
  if (basari < toplam) process.exit(1);
}

main().catch((hata: unknown) => {
  console.error("❌ Sohbet akışı testi başarısız:", hata instanceof Error ? hata.message : hata);
  process.exit(1);
});
