/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MODÜL 5 TESTLERİ — İptal → Yedek Doldurma → İlk Onaylayan Alır
 *
 * Çalıştır: npm run test:yedek
 *
 * Senaryo:
 *   0. Hazırlık + önceki koşu kalıntısı temizliği
 *   1. POST /api/yedek-liste → yedeğe yazılma + mükerrer koruması (409)
 *   2. Slot + randevu oluştur → PATCH /api/randevu/[id] (İPTAL)
 *      → motor teklif gönderir; BAĞIMSIZ sıralama doğrulaması:
 *      aciliyet → konum → FIFO (kalan hiçbir aday son teklif sahibini geçmemeli)
 *   3. İlk teklifi "EVET" ile kabul → randevu 'yedek_sistem' kaynağıyla oluşur,
 *      kazanan 'randevulandi' olur, diğer teklifler düşer, metric +1
 *   4. İkinci slotta "İPTAL" yanıtı → aday sıraya geri döner, randevu OLUŞMAZ
 *   5. Aynı slota yeniden teklif engeli + cron güvenlik ağı koşusu
 *   Temizlik: yalnız ret/slotta kullanılan iskele silinir; kazanılan slot ve
 *   kayıtlar gerçek demo verisi olarak kalır.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { config } from "dotenv";
config({ path: ".env.local" });

import { POST as yedekPost, GET as yedekGet } from "@/app/api/yedek-liste/route";
import { PATCH as randevuIptal } from "@/app/api/randevu/[id]/route";
import { POST as yanitPost } from "@/app/api/bildirim/[id]/yanit/route";
import { GET as yedekCronGet } from "@/app/api/cron/yedek-doldur/route";
import { yedekDoldur } from "@/lib/yedek-doldur";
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

  // ── 0. Hazırlık ──
  const { data: branslar } = await sb
    .from("branslar")
    .select("id, ad")
    .ilike("ad", "Kardiyoloji%")
    .limit(1);
  const kardiyoloji = branslar?.[0];
  if (!kardiyoloji) throw new Error("Kardiyoloji branşı bulunamadı");

  const { data: poliklinikler } = await sb
    .from("poliklinikler")
    .select(`id, hastane_id, doktorlar(id), hastaneler(il, ilce, ad)`)
    .eq("brans_id", kardiyoloji.id)
    .limit(1);
  const pol = poliklinikler?.[0];
  if (!pol || !pol.doktorlar || pol.doktorlar.length === 0 || !pol.hastaneler) {
    throw new Error("Kardiyoloji poliklinik/doktor/hastane bulunamadı");
  }
  const polId = pol.id;
  const doktorId = pol.doktorlar[0].id;
  const hastaneIl = pol.hastaneler.il;
  const hastaneIlce = pol.hastaneler.ilce;

  const { data: hastalar } = await sb
    .from("hastalar")
    .select("id, ad, soyad")
    .order("id")
    .range(4, 5);
  const hastaA = hastalar?.[0];
  if (!hastaA) throw new Error("Demo hasta bulunamadı");

  // Yedek metric'i (öncesi)
  const { count: kurtarilanOnce } = await sb
    .from("randevular")
    .select("id", { count: "exact", head: true })
    .eq("olusturma_kaynagi", "yedek_sistem");

  // Kalıntı temizliği: bu doktorun 23-26 saat sonrasındaki, ızgaraya hizalı
  // OLMAYAN slotları + kalmış teklif durumları
  const kalintiBas = new Date(Date.now() + 23 * 3600000).toISOString();
  const kalintiSon = new Date(Date.now() + 26 * 3600000).toISOString();
  const { data: kalintiSlotlar } = await sb
    .from("randevu_slotlari")
    .select("id, baslangic_zamani")
    .eq("doktor_id", doktorId)
    .gte("baslangic_zamani", kalintiBas)
    .lte("baslangic_zamani", kalintiSon);
  const kalintiIdler = (kalintiSlotlar ?? [])
    .filter((s) => Number(s.baslangic_zamani.slice(14, 16)) % 15 !== 0)
    .map((s) => s.id);
  if (kalintiIdler.length > 0) {
    await sb.from("bildirimler").delete().in("ilgili_slot_id", kalintiIdler);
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
    await sb
      .from("yedek_liste")
      .update({ durum: "bekliyor", teklif_bitis_zamani: null })
      .eq("brans_id", kardiyoloji.id)
      .eq("durum", "teklif_gonderildi");
    console.log(`   🧹 önceki koşudan ${kalintiIdler.length} kalıntı temizlendi`);
  }

  // ── 1. Yedeğe yazılma ──
  console.log("\n── POST /api/yedek-liste (yedeğe yazılma + mükerrer koruması) ──");
  const { data: bransAdaylari } = await sb
    .from("branslar")
    .select("id, ad")
    .in("ad", ["Kulak Burun Boğaz", "Ortopedi ve Travmatoloji", "Dermatoloji", "Üroloji"]);
  let katilimBransi: { id: number; ad: string } | undefined;
  for (const b of bransAdaylari ?? []) {
    const { count: aktif } = await sb
      .from("yedek_liste")
      .select("id", { count: "exact", head: true })
      .eq("hasta_id", hastaA.id)
      .eq("brans_id", b.id)
      .in("durum", ["bekliyor", "teklif_gonderildi"]);
    if ((aktif ?? 0) === 0) {
      katilimBransi = b;
      break;
    }
  }
  if (!katilimBransi) throw new Error("Uygun boş branş bulunamadı (nadir durum)");
  const demo5Tokeni = await girisTokeni("demo5@mhrs-demo.local", DEMO_PAROLA);
  const kayitYaniti = await yedekPost(
    new Request("http://localhost/api/yedek-liste", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...oturumBasliklari(demo5Tokeni) },
      body: JSON.stringify({
        bransId: katilimBransi.id,
        aciliyet: "yuksek",
        sikayet: "Kontrol randevusu bir türlü bulunamıyor",
      }), // hasta_id oturumdan
    }),
  );
  kontrol(kayitYaniti.status === 201, "yedek kaydı oluşturuldu", katilimBransi.ad);

  const mukerrerYaniti = await yedekPost(
    new Request("http://localhost/api/yedek-liste", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...oturumBasliklari(demo5Tokeni) },
      body: JSON.stringify({ bransId: katilimBransi.id }),
    }),
  );
  kontrol(mukerrerYaniti.status === 409, "aynı branşta mükerrer kayıt reddedildi (409)");

  // Personel görünümü — makine anahtarı
  const listeYaniti = await yedekGet(
    new Request(`http://localhost/api/yedek-liste?bransId=${katilimBransi.id}`, {
      headers: makineBasliklari(),
    }),
  );
  const listeVeri = (await listeYaniti.json()) as { adet?: number; yedekler?: Array<{ id: number; hasta: string | null }> };
  kontrol(
    listeYaniti.status === 200 && (listeVeri.yedekler ?? []).some((y) => y.hasta?.includes(hastaA.ad)),
    "GET listesi kaydı gösteriyor",
    `sıradaki=${listeVeri.adet}`,
  );

  // ── 2. İptal → yedek teklifleri ──
  console.log("\n── PATCH /api/randevu/[id] (iptal → motor) ──");
  const t1 = new Date(Date.now() + 24 * 3600000);
  t1.setSeconds(0, 0);

  const { data: slot1 } = await sb
    .from("randevu_slotlari")
    .insert({
      doktor_id: doktorId,
      poliklinik_id: polId,
      baslangic_zamani: t1.toISOString(),
      bitis_zamani: new Date(t1.getTime() + 15 * 60000).toISOString(),
      kapasite: 1,
      esnek: false,
    })
    .select("id")
    .limit(1);
  const slot1Id = slot1?.[0]?.id;
  if (!slot1Id) throw new Error("Slot 1 eklenemedi");

  const { data: randevu1 } = await sb
    .from("randevular")
    .insert({
      hasta_id: hastaA.id,
      slot_id: slot1Id,
      poliklinik_id: polId,
      doktor_id: doktorId,
      durum: "aktif",
      olusturma_kaynagi: "web",
      hava_durumu: "Açık",
    })
    .select("id")
    .limit(1);
  const randevu1Id = randevu1?.[0]?.id;
  if (!randevu1Id) throw new Error("Randevu 1 eklenemedi");

  async function iptalEt(randevuId: number) {
    const istek = new Request(`http://localhost/api/randevu/${randevuId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...oturumBasliklari(demo5Tokeni) },
      body: JSON.stringify({ durum: "iptal", nedeni: "Test: plan değişikliği" }),
    });
    const baglam = { params: Promise.resolve({ id: String(randevuId) }) };
    return await randevuIptal(istek, baglam);
  }

  const iptalYaniti = await iptalEt(randevu1Id);
  const iptalVeri = (await iptalYaniti.json()) as {
    ok?: boolean;
    yedekDoldurma?: { teklifSayisi: number; adaySayisi: number; not?: string };
  };
  kontrol(iptalYaniti.status === 200 && iptalVeri.ok === true, "randevu iptal edildi");
  kontrol(
    (iptalVeri.yedekDoldurma?.teklifSayisi ?? 0) >= 1,
    "motor teklif(ler) gönderdi",
    `teklif=${iptalVeri.yedekDoldurma?.teklifSayisi} aday=${iptalVeri.yedekDoldurma?.adaySayisi}`,
  );

  // Teklif bildirimleri (eklenme sırası = motor sıralaması)
  const { data: teklifler } = await sb
    .from("bildirimler")
    .select("id, hasta_id")
    .eq("ilgili_slot_id", slot1Id)
    .eq("tur", "yedek_teklifi")
    .is("yanit", null)
    .order("id");
  const teklifSatirlari = (teklifler ?? []) as Array<{ id: number; hasta_id: number }>;
  kontrol(teklifSatirlari.length >= 1 && teklifSatirlari.length <= 3, "1-3 açık teklif var", `adet=${teklifSatirlari.length}`);

  // ── Bağımsız sıralama doğrulaması ──
  const tier = (a: string) => (a === "acil" ? 3 : a === "yuksek" ? 2 : 1);
  function konumPuani(h: { il: string | null; ilce: string | null }): number {
    let p = 0;
    if (h.il === hastaneIl) p += 2;
    if (h.ilce && hastaneIlce && h.ilce === hastaneIlce) p += 1;
    return p;
  }
  interface Aday {
    hasta_id: number;
    aciliyet: string;
    kayit_zamani: string;
    hastalar: { il: string | null; ilce: string | null } | null;
  }
  function onceMi(a: Aday, b: Aday): boolean {
    if (tier(a.aciliyet) !== tier(b.aciliyet)) return tier(a.aciliyet) > tier(b.aciliyet);
    const ka = konumPuani(a.hastalar ?? { il: null, ilce: null });
    const kb = konumPuani(b.hastalar ?? { il: null, ilce: null });
    if (ka !== kb) return ka > kb;
    return a.kayit_zamani.localeCompare(b.kayit_zamani) < 0;
  }

  const aliciIdler = teklifSatirlari.map((t) => t.hasta_id);
  const { data: aliciSatirlari } = await sb
    .from("yedek_liste")
    .select(`hasta_id, aciliyet, kayit_zamani, hastalar(il, ilce)`)
    .in("hasta_id", aliciIdler)
    .eq("brans_id", kardiyoloji.id)
    .eq("durum", "teklif_gonderildi");
  // TEKLİF SIRASINI koru: DB döndürme sırası değil, bildirim sırası esas alınır
  const aliciYedekleri = new Map<number, Aday>();
  for (const satir of (aliciSatirlari ?? []) as Array<Aday & { hasta_id: number }>) {
    aliciYedekleri.set(satir.hasta_id, satir);
  }
  const alicilar = aliciIdler
    .map((id) => aliciYedekleri.get(id))
    .filter((a): a is Aday => a !== undefined);

  const slotTarihi = t1.toISOString().slice(0, 10);
  const { data: kalanSatirlari } = await sb
    .from("yedek_liste")
    .select(`aciliyet, kayit_zamani, hastalar(il, ilce)`)
    .eq("brans_id", kardiyoloji.id)
    .eq("durum", "bekliyor")
    .lte("en_erkene_tarih", slotTarihi)
    .or(`hastane_id.is.null,hastane_id.eq.${pol.hastane_id}`);
  const kalanlar = (kalanSatirlari ?? []) as Aday[];

  if (teklifSatirlari.length >= 2 && alicilar.length >= 2) {
    kontrol(!onceMi(alicilar[1], alicilar[0]), "teklifler sıralamayla gitti (1. ≥ 2.)");
  }
  if (alicilar.length > 0 && kalanlar.length > 0) {
    const sonAlici = alicilar[alicilar.length - 1];
    const gecenKalan = kalanlar.filter((k) => onceMi(k, sonAlici)).length;
    kontrol(
      gecenKalan === 0,
      "kalan hiçbir aday son teklif sahibinden öncelikli değil (aciliyet→konum→FIFO)",
      `kalan=${kalanlar.length}`,
    );
  }

  // ── 3. İlk onaylayan kazanır ──
  console.log("\n── İlk teklifi kabul (EVET) → randevu atanır ──");
  const kazananBildirim = teklifSatirlari[0];
  async function yanitVer(bildirimId: number, yanitMetni: string, ekBasliklar: Record<string, string> = {}) {
    const istek = new Request(`http://localhost/api/bildirim/${bildirimId}/yanit`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...ekBasliklar },
      body: JSON.stringify({ yanit: yanitMetni }),
    });
    const baglam = { params: Promise.resolve({ id: String(bildirimId) }) };
    return await yanitPost(istek, baglam);
  }

  // Kabul: kanal webhook yolu (adaylar giriş yapmaz; mesajları sistem iletir)
  const kabulYaniti = await yanitVer(kazananBildirim.id, "EVET", makineBasliklari());
  const kabulVeri = (await kabulYaniti.json()) as { ok?: boolean; sonuc?: string; randevuId?: number };
  kontrol(
    kabulYaniti.status === 200 && kabulVeri.sonuc === "yedek_randevu_olusturuldu",
    "kabul işlendi",
    kabulVeri.sonuc,
  );

  const { data: kazananRandevu } = await sb
    .from("randevular")
    .select("id, durum, olusturma_kaynagi")
    .eq("slot_id", slot1Id)
    .in("durum", ["aktif", "onaylandi"])
    .limit(1);
  kontrol(
    !!kazananRandevu &&
      kazananRandevu[0]?.olusturma_kaynagi === "yedek_sistem" &&
      kazananRandevu[0]?.durum === "onaylandi",
    "randevu 'yedek_sistem' kaynağıyla oluştu",
    `randevuId=${kazananRandevu?.[0]?.id}`,
  );

  const { data: kazananYedek } = await sb
    .from("yedek_liste")
    .select("durum, teklif_randevu_id")
    .eq("hasta_id", kazananBildirim.hasta_id)
    .eq("brans_id", kardiyoloji.id)
    .limit(1);
  kontrol(
    kazananYedek?.[0]?.durum === "randevulandi" &&
      kazananYedek[0].teklif_randevu_id === kazananRandevu?.[0]?.id,
    "kazananın yedek kaydı 'randevulandı' + randevuya bağlandı",
  );

  if (teklifSatirlari.length >= 2) {
    const digerBildirim = teklifSatirlari[1];
    const { data: digerDurum } = await sb
      .from("bildirimler")
      .select("yanit")
      .eq("id", digerBildirim.id)
      .limit(1);
    kontrol(
      (digerDurum?.[0]?.yanit ?? "").includes("önceki onay"),
      "diğer teklif(ler) düştü",
      digerDurum?.[0]?.yanit ?? "",
    );
  }

  const { count: kurtarilanSonra } = await sb
    .from("randevular")
    .select("id", { count: "exact", head: true })
    .eq("olusturma_kaynagi", "yedek_sistem");
  kontrol(
    (kurtarilanSonra ?? 0) === (kurtarilanOnce ?? 0) + 1,
    "vw_yedekten_kurtarilan metriği +1 arttı",
    `${kurtarilanOnce} → ${kurtarilanSonra}`,
  );

  // ── 4. Red akışı ──
  console.log("\n── İkinci slotta ret (İPTAL) → sıraya geri dönüş ──");
  const t2 = new Date(Date.now() + 24 * 3600000 + 90 * 1000);
  t2.setSeconds(0, 0);
  const { data: slot2 } = await sb
    .from("randevu_slotlari")
    .insert({
      doktor_id: doktorId,
      poliklinik_id: polId,
      baslangic_zamani: t2.toISOString(),
      bitis_zamani: new Date(t2.getTime() + 15 * 60000).toISOString(),
      kapasite: 1,
      esnek: false,
    })
    .select("id")
    .limit(1);
  const slot2Id = slot2?.[0]?.id;
  if (!slot2Id) throw new Error("Slot 2 eklenemedi");
  const { data: randevu2 } = await sb
    .from("randevular")
    .insert({
      hasta_id: hastaA.id,
      slot_id: slot2Id,
      poliklinik_id: polId,
      doktor_id: doktorId,
      durum: "aktif",
      olusturma_kaynagi: "web",
      hava_durumu: "Açık",
    })
    .select("id")
    .limit(1);
  const randevu2Id = randevu2?.[0]?.id;
  if (!randevu2Id) throw new Error("Randevu 2 eklenemedi");

  const iptal2Yaniti = await iptalEt(randevu2Id);
  const iptal2Veri = (await iptal2Yaniti.json()) as {
    yedekDoldurma?: { teklifSayisi: number };
  };
  kontrol(
    iptal2Yaniti.status === 200 && (iptal2Veri.yedekDoldurma?.teklifSayisi ?? 0) >= 1,
    "ikinci iptal → yeni teklif(ler)",
  );

  const { data: teklifler2 } = await sb
    .from("bildirimler")
    .select("id, hasta_id")
    .eq("ilgili_slot_id", slot2Id)
    .eq("tur", "yedek_teklifi")
    .is("yanit", null)
    .order("id")
    .limit(1);
  const teklif2 = (teklifler2 ?? [])[0];
  kontrol(!!teklif2, "ikinci slotun teklifi bulundu");
  if (!teklif2) throw new Error("İkinci teklif oluşmadı — test durduruldu");

  const redYaniti = await yanitVer(teklif2.id, "İPTAL", makineBasliklari());
  const redVeri = (await redYaniti.json()) as { sonuc?: string };
  kontrol(
    redYaniti.status === 200 && redVeri.sonuc === "yedek_siraya_geri_dondu",
    "ret işlendi",
    redVeri.sonuc,
  );
  const { data: redYedek } = await sb
    .from("yedek_liste")
    .select("durum, teklif_bitis_zamani")
    .eq("hasta_id", teklif2.hasta_id)
    .eq("brans_id", kardiyoloji.id)
    .limit(1);
  kontrol(
    redYedek?.[0]?.durum === "bekliyor" && redYedek[0].teklif_bitis_zamani === null,
    "rededen aday sıraya geri döndü",
  );
  const { count: slot2Aktif } = await sb
    .from("randevular")
    .select("id", { count: "exact", head: true })
    .eq("slot_id", slot2Id)
    .in("durum", ["aktif", "onaylandi"]);
  kontrol(slot2Aktif === 0, "ret edilen slotta randevu OLUŞMADI", `aktif=${slot2Aktif}`);

  // ── 5. Tekrar teklif engeli + cron ──
  console.log("\n── Tekrar teklif engeli + cron güvenlik ağı ──");
  const tekrarSonucu = await yedekDoldur(slot2Id);
  kontrol(
    tekrarSonucu.teklifSayisi === 0 && tekrarSonucu.not === "teklif zaten açık",
    "motor aynı slota yeniden teklif göndermedi",
    tekrarSonucu.not,
  );

  const cronYaniti = await yedekCronGet(
    new Request("http://localhost/api/cron/yedek-doldur", {
      headers: { authorization: `Bearer ${process.env.CRON_SECRET ?? ""}` },
    }),
  );
  const cronVeri = (await cronYaniti.json()) as { ok?: boolean; tarama?: { doldurulan: number } };
  kontrol(cronYaniti.status === 200 && cronVeri.ok === true, "cron koştu", `doldurulan=${cronVeri.tarama?.doldurulan}`);

  // ── Temizlik: yalnız ret/iskele slotu (t2) ──
  console.log("\n── Temizlik ──");
  await sb.from("bildirimler").delete().eq("ilgili_slot_id", slot2Id);
  await sb.from("randevular").delete().eq("slot_id", slot2Id);
  await sb.from("randevu_slotlari").delete().eq("id", slot2Id);
  const { count: kalanT2 } = await sb
    .from("randevular")
    .select("id", { count: "exact", head: true })
    .eq("slot_id", slot2Id);
  kontrol(kalanT2 === 0, "ret iskelesi (t2) temizlendi");
  console.log("   (t1: iptal + yedekten doldurulmuş randevu gerçek demo kaydı olarak kaldı)");

  console.log(`\nSONUÇ: ${basari}/${toplam} doğrulama geçti.`);
  if (basari < toplam) process.exit(1);
}

main().catch((hata: unknown) => {
  console.error("❌ Yedek testi başarısız:", hata instanceof Error ? hata.message : hata);
  process.exit(1);
});
