/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MODÜL 3 TESTLERİ — No-Show Tahmini + Overbooking
 *
 * Çalıştır: npm run test:randevu
 *
 * Senaryo:
 *   1. Ahmet Yılmaz (3 no-show) yağmurlu gün randevusu → makul olasılık
 *   2. Veritabanındaki EN RİSKLİ hasta (≥4 no-show) sabah + yağmurlu slot →
 *      olasılık Ahmet'ten yüksek, 0.60 eşiği aşılır → slot çifte randevuya
 *      açılır (kapasite=2, esnek=true) — spesifikasyondaki overbooking senaryosu
 *   3. GET /api/randevu listesinde yeni randevular görünür
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { config } from "dotenv";
config({ path: ".env.local" });

import {
  GET as randevuGet,
  POST as randevuPost,
} from "@/app/api/randevu/route";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { girisTokeni, oturumBasliklari, DEMO_PAROLA } from "./test-yardimcisi";

function istekYap(url: string, govde: object, ekBasliklar: Record<string, string> = {}): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...ekBasliklar },
    body: JSON.stringify(govde),
  });
}

interface SlotAdayi {
  id: number;
  poliklinik_id: number;
  baslangic_zamani: string;
}

async function main() {
  const sb = supabaseAdmin();
  let basari = 0;
  let toplam = 0;
  const kontrol = (kosul: boolean, etiket: string, ek = "") => {
    toplam++;
    if (kosul) basari++;
    console.log(` ${kosul ? "✓" : "✗"} ${etiket}${ek ? " — " + ek : ""}`);
  };

  // ── Hazırlık: branş, poliklinik, boş slotlar, hastalar ──
  const { data: branslar } = await sb
    .from("branslar")
    .select("id, ad")
    .ilike("ad", "Kardiyoloji%")
    .limit(1);
  const kardiyoloji = branslar?.[0];
  if (!kardiyoloji) throw new Error("Kardiyoloji branşı bulunamadı (npm run db:kur / sentetik)");

  const { data: poliklinikler } = await sb
    .from("poliklinikler")
    .select("id")
    .eq("brans_id", kardiyoloji.id)
    .limit(5);
  if (!poliklinikler || poliklinikler.length === 0) {
    throw new Error("Kardiyoloji poliklinikleri bulunamadı");
  }

  const simdiIso = new Date().toISOString();
  const bosSlotlar: SlotAdayi[] = [];
  for (const pol of poliklinikler) {
    const { data: slotlar } = await sb
      .from("randevu_slotlari")
      .select("id, poliklinik_id, baslangic_zamani")
      .eq("poliklinik_id", pol.id)
      .gte("baslangic_zamani", simdiIso)
      .eq("kapasite", 1)
      .eq("esnek", false)
      .order("baslangic_zamani")
      .limit(15);
    for (const s of slotlar ?? []) {
      const { count } = await sb
        .from("randevular")
        .select("id", { count: "exact", head: true })
        .eq("slot_id", s.id)
        .in("durum", ["aktif", "onaylandi"]);
      if ((count ?? 0) === 0) bosSlotlar.push(s);
      if (bosSlotlar.length >= 6) break;
    }
    if (bosSlotlar.length >= 6) break;
  }
  if (bosSlotlar.length < 2) throw new Error("Yeterli boş gelecek slot bulunamadı");

  const ogledenOnce = (s: SlotAdayi) => Number(s.baslangic_zamani.slice(11, 13)) < 12;
  const ahmetSlot = bosSlotlar[0];
  const riskliSlot = bosSlotlar.find((s, i) => i > 0 && ogledenOnce(s)) ?? bosSlotlar[1];

  const { data: ahmetler } = await sb
    .from("hastalar")
    .select("id")
    .eq("ad", "Ahmet")
    .eq("soyad", "Yılmaz")
    .limit(1);
  const ahmetId = ahmetler?.[0]?.id;
  if (!ahmetId) throw new Error("Ahmet Yılmaz bulunamadı (npm run sentetik)");

  const { data: riskliler } = await sb
    .from("vw_hasta_davranis")
    .select("hasta_id, ad_soyad, gelmeme_sayisi, iptal_sayisi")
    .gte("gelmeme_sayisi", 4)
    .order("gelmeme_sayisi", { ascending: false })
    .limit(20);
  // Yalnız bağlantısız (auth'suz) hastalar — geçici hesap bağlanacak
  const { data: baglanmamis } = await sb
    .from("hastalar")
    .select("id")
    .is("auth_user_id", null)
    .limit(2000);
  const baglanmamisIdler = new Set((baglanmamis ?? []).map((h) => h.id));
  const riskli = (riskliler ?? []).find((r) => baglanmamisIdler.has(r.hasta_id));
  if (!riskli) throw new Error("≥4 no-show'lu bağlantısız hasta bulunamadı (npm run sentetik)");
  console.log(`Hazır: Ahmet id=${ahmetId} · riskli hasta: ${riskli.ad_soyad} (gelmedi=${riskli.gelmeme_sayisi}, iptal=${riskli.iptal_sayisi})`);

  // ── 1. Ahmet: yağmurlu gün ──
  console.log("\n── Ahmet (3 no-show) · yağmurlu gün [oturumlu] ──");
  const ahmetTokeni = await girisTokeni("ahmet@mhrs-demo.local", DEMO_PAROLA);
  const yanit1 = await randevuPost(
    istekYap(
      "http://localhost/api/randevu",
      { slotId: ahmetSlot.id, havaDurumu: "Yağmurlu" }, // hastaId oturumdan gelir
      oturumBasliklari(ahmetTokeni),
    ),
  );
  const v1 = (await yanit1.json()) as {
    randevu?: { id: number };
    noShowOlasiligi?: number;
    overbooking?: boolean;
  };
  kontrol(yanit1.status === 201, "randevu oluşturuldu", `p=${v1.noShowOlasiligi}`);
  kontrol(
    yanit1.status === 201 &&
      (v1.noShowOlasiligi ?? 0) >= 0.25 &&
      (v1.noShowOlasiligi ?? 0) <= 0.8,
    "olasılık makul aralıkta (kalibrasyon)",
    `${v1.noShowOlasiligi}`,
  );

  // ── 2. En riskli hasta: sabah + yağmurlu → overbooking ──
  console.log("\n── En riskli hasta · sabah + yağmurlu → overbooking bekleniyor ──");

  // Riskli hasta için GEÇİCİ auth hesabı (temizlikte silinir)
  const geciciEposta = `riskli-${Date.now()}@test.mhrs.local`;
  const { data: geciciUser, error: userHatasi } = await sb.auth.admin.createUser({
    email: geciciEposta,
    password: DEMO_PAROLA,
    email_confirm: true,
  });
  if (userHatasi || !geciciUser?.user) {
    throw new Error(`Geçici kullanıcı oluşturulamadı: ${userHatasi?.message}`);
  }
  await sb.from("hastalar").update({ auth_user_id: geciciUser.user.id }).eq("id", riskli.hasta_id);
  const riskliTokeni = await girisTokeni(geciciEposta, DEMO_PAROLA);

  const yanit2 = await randevuPost(
    istekYap(
      "http://localhost/api/randevu",
      { slotId: riskliSlot.id, havaDurumu: "Yağmurlu" },
      oturumBasliklari(riskliTokeni),
    ),
  );
  const v2 = (await yanit2.json()) as {
    noShowOlasiligi?: number;
    overbooking?: boolean;
    esik?: number;
    mesaj?: string;
  };
  kontrol(
    yanit2.status === 201,
    "randevu oluşturuldu",
    `p=${v2.noShowOlasiligi} eşik=${v2.esik}`,
  );
  kontrol(
    yanit2.status === 201 &&
      (v2.noShowOlasiligi ?? 0) > (v1.noShowOlasiligi ?? 1),
    "riskli hasta > Ahmet (model ayrım gücü)",
    `${v2.noShowOlasiligi} > ${v1.noShowOlasiligi}`,
  );
  kontrol(
    yanit2.status === 201 && v2.overbooking === true,
    "OVERBOOKING uygulandı",
    (v2.mesaj ?? "").slice(0, 90),
  );

  // Slot gerçekten çifte açıldı mı?
  const { data: guncelSlotlar } = await sb
    .from("randevu_slotlari")
    .select("kapasite, esnek")
    .eq("id", riskliSlot.id)
    .limit(1);
  const guncel = guncelSlotlar?.[0];
  kontrol(
    guncel?.kapasite === 2 && guncel?.esnek === true,
    "slot güncellendi: kapasite=2, esnek=true",
    `kapasite=${guncel?.kapasite} esnek=${guncel?.esnek}`,
  );

  // ── 3. GET listesi (oturum sahibinin) ──
  console.log("\n── GET /api/randevu (oturum) ──");
  const yanit3 = await randevuGet(
    new Request("http://localhost/api/randevu", { headers: oturumBasliklari(ahmetTokeni) }),
  );
  const v3 = (await yanit3.json()) as {
    adet?: number;
    randevular?: Array<{ id: number; durum: string; brans: string | null }>;
  };
  kontrol(
    yanit3.status === 200 && (v3.randevular ?? []).some((r) => r.id === v1.randevu?.id),
    "yeni randevu Ahmet'in listesinde",
    `liste adet=${v3.adet}`,
  );
  kontrol(
    (v3.randevular ?? []).some((r) => r.durum === "aktif" && r.brans?.startsWith("Kardiyoloji")),
    "liste branş/doktor/zaman detayı taşıyor",
  );

  // ── Temizlik: geçici auth hesabı ──
  await sb.from("hastalar").update({ auth_user_id: null }).eq("id", riskli.hasta_id);
  await sb.auth.admin.deleteUser(geciciUser.user.id);
  console.log("\n🧹 geçici riskli-hasta hesabı kaldırıldı");

  console.log(`\nSONUÇ: ${basari}/${toplam} doğrulama geçti.`);
  if (basari < toplam) process.exit(1);
}

main().catch((hata: unknown) => {
  console.error("❌ Randevu testi başarısız:", hata instanceof Error ? hata.message : hata);
  process.exit(1);
});
