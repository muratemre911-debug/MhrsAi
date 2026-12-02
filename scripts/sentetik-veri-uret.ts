/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MODÜL 1 — Sentetik Veri Üretici (tam sürüm)
 * ─────────────────────────────────────────────────────────────────────────────
 * KVKK nedeniyle gerçek hasta verisi KULLANILMAZ. Bu betik binlerce hayali ama
 * mantıklı profil + geçmiş kayıt üretip Supabase'e yükler.
 *
 * TAŞIMA: Supabase REST (HTTPS 443) üzerinden çalışır — service role anahtarı
 * ile RLS bypass edilir. Doğrudan Postgres (5432) portunu engelleyen ağlarda
 * bile çalışır. Tüm ID'ler REST yanıtlarından yakalanır (identity sıraları
 * DELETE ile sıfırlanmadığından hiçbir varsayım yapılmaz).
 *
 * Kullanım:
 *   npm run sentetik              → öntanımlı 2000 hasta
 *   npm run sentetik -- 500       → 500 hasta (hızlı deneme)
 *   npm run sentetik -- 2000 --seed=7
 *
 * ÜRETİLEN VERİ (tasarım):
 *   • Hasta profilleri: yaş dağılımlı, kronik hastalıklı, kanal tercihli
 *   • Geçmiş randevular (son 12 ay): durum = tamamlandi/gelmedi/iptal
 *     → sonuç, gizli "güvenilirlik" + özelliklere bağlı lojistik modelden
 *       örneklenir; özellikler no_show_ozellikleri JSONB'ye yazılır
 *       (Modül 3'ün EĞİTİM SETİ buradan gelir)
 *   • Gelecek 21 günün slot ızgarası + aktif/randevu onaylı kayıtlar
 *   • Overbooking örnekleri: yüksek riskli slotlara çifte randevu (kapasite=2)
 *   • Yedek liste, semptom analizleri, bildirimler, chatbot günlükleri
 *   • Ahmet Yılmaz senaryosu her koşulda birebir üretilir:
 *     "45 yaşında, son 1 yılda 3 no-show, 2 Kardiyoloji başvurusu"
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { config } from "dotenv";
config({ path: ".env.local" });

import { createClient } from "@supabase/supabase-js";
import type { PostgrestError } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import type { Database } from "@/types/database";

// ═════════════════════════════ 1. YAPILANDIRMA ══════════════════════════════

const args = process.argv.slice(2);
const argSayi = args.find((a) => /^\d+$/.test(a));
const argTohum = args.find((a) => a.startsWith("--seed="));
const HASTA_SAYISI = Math.min(Math.max(Number(argSayi ?? 2000) || 2000, 50), 20000);
const TOHUM = Number(argTohum?.split("=")[1] ?? 42) || 42;
const GECMIS_GUN = 365; // geçmiş penceresi
const GELECEK_GUN = 21; // gelecek slot ızgarası

// ═══════════════════════════════ 2. RNG ═════════════════════════════════════
// mulberry32 — tohumlanabilir, koşular tekrarlanabilir.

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
const rasgele = mulberry32(TOHUM);
const tamSayi = (min: number, maks: number) =>
  min + Math.floor(rasgele() * (maks - min + 1));
function sec<T>(dizi: T[]): T {
  return dizi[Math.floor(rasgele() * dizi.length)];
}
function agirlikli<T>(ogeAgirlik: Array<[T, number]>): T {
  const toplam = ogeAgirlik.reduce((t, o) => t + o[1], 0);
  let cekis = rasgele() * toplam;
  for (const [deger, agirlik] of ogeAgirlik) {
    cekis -= agirlik;
    if (cekis <= 0) return deger;
  }
  return ogeAgirlik[ogeAgirlik.length - 1][0];
}
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
const yuvarla4 = (x: number) => Math.round(x * 10000) / 10000;

// ═══════════════════════════ 3. TARİH/YARDIMCİ ══════════════════════════════

const SIMDI = new Date();
const BUGUN_MS = Date.UTC(SIMDI.getUTCFullYear(), SIMDI.getUTCMonth(), SIMDI.getUTCDate());
const gunTarihi = (gun: number) => new Date(BUGUN_MS + gun * 86400000);
const isoGun = (gun: number) => gunTarihi(gun).toISOString().slice(0, 10);
const haftaSonuMu = (gun: number) => [0, 6].includes(gunTarihi(gun).getUTCDay());
const haftaninGunu = (gun: number) => gunTarihi(gun).getUTCDay();
const ikiHane = (n: number) => String(n).padStart(2, "0");
/** dakika (gece yarısından) → '2026-12-02T14:00:00+03:00' (İstanbul saati) */
const isoSaat = (gun: number, dk: number) =>
  `${isoGun(gun)}T${ikiHane(Math.floor(dk / 60))}:${ikiHane(dk % 60)}:00+03:00`;

// ═════════════════════════ 4. VERİ HAVUZLARI ════════════════════════════════

const ERKEK_ADLAR = [
  "Ahmet", "Mehmet", "Mustafa", "Ali", "Emre", "Burak", "Hakan", "Murat", "Yusuf",
  "Ömer", "İsmail", "İbrahim", "Fatih", "Serkan", "Barış", "Cengiz", "Volkan",
  "Onur", "Tolga", "Serhat", "Kadir", "Levent", "Erkan", "Selim", "Osman",
  "Ramazan", "Ekrem", "Sinan", "Deniz", "Arda", "Kaan", "Efe", "Berat", "Umut",
  "Yakup", "Eren", "Kemal", "Halil", "Tuna", "Cem",
];
const KADIN_ADLAR = [
  "Ayşe", "Fatma", "Zeynep", "Elif", "Emine", "Hatice", "Meryem", "Şerife",
  "Sultan", "Nurhan", "Sevgi", "Gül", "Leyla", "Nesrin", "Canan", "Füsun",
  "Derya", "Sibel", "Pınar", "Aysel", "Meltem", "Banu", "Jale", "Nazan",
  "Gamze", "Esra", "Buse", "Damla", "Ceren", "Selin", "Sinem", "Tuğçe",
  "Merve", "Kübra", " Büşra", "Beyza", "Nur", "Cansu", "Aslı", "Hande",
];
const SOYADLAR = [
  "Yılmaz", "Kaya", "Demir", "Şahin", "Çelik", "Yıldız", "Yıldırım", "Öztürk",
  "Aydın", "Özdemir", "Arslan", "Doğan", "Kılıç", "Aslan", "Çetin", "Kara",
  "Koç", "Kurt", "Özkan", "Şimşek", "Polat", "Korkmaz", "Erdoğan", "Güneş",
  "Akın", "Bulut", "Ateş", "Keskin", "Taş", "Aksoy", "Turan", "Avcı",
  "Sarı", "Uzun", "Güler", "Deniz", "Akyüz", "Güven", "Yavuz", "Ergün",
];
const SEHIRLER: Array<{
  ad: string;
  agirlik: number;
  ilceler: string[];
  hastaneIdx: number;
}> = [
  { ad: "İstanbul", agirlik: 35, ilceler: ["Ataşehir", "Kadıköy", "Ümraniye", "Bakırköy", "Şişli", "Maltepe"], hastaneIdx: 0 },
  { ad: "Ankara", agirlik: 20, ilceler: ["Çankaya", "Keçiören", "Yenimahalle", "Etimesgut", "Mamak"], hastaneIdx: 1 },
  { ad: "İzmir", agirlik: 15, ilceler: ["Karşıyaka", "Konak", "Bornova", "Buca"], hastaneIdx: 2 },
  { ad: "Bursa", agirlik: 8, ilceler: ["Nilüfer", "Osmangazi", "Yıldırım"], hastaneIdx: 0 },
  { ad: "Antalya", agirlik: 7, ilceler: ["Muratpaşa", "Konyaaltı", "Kepez"], hastaneIdx: 2 },
  { ad: "Adana", agirlik: 5, ilceler: ["Seyhan", "Çukurova"], hastaneIdx: 2 },
  { ad: "Konya", agirlik: 5, ilceler: ["Selçuklu", "Meram"], hastaneIdx: 1 },
  { ad: "Trabzon", agirlik: 5, ilceler: ["Ortahisar"], hastaneIdx: 1 },
];
const KRONIKLER = ["hipertansiyon", "diyabet", "astım", "KOAH", "kalp yetmezliği"];
const UNVANLAR = ["Uzm. Dr.", "Doç. Dr.", "Prof. Dr."];
const KANALLAR: Array<["web" | "whatsapp" | "telegram" | "sms", number]> = [
  ["web", 50], ["whatsapp", 30], ["telegram", 15], ["sms", 5],
];

/** Şikayet havuzu: [metin, aciliyet] — branş indeksine (0-9) göre. */
const SIKAYETLER: Record<number, Array<[string, "normal" | "yuksek" | "acil"]>> = {
  0: [
    ["Göğsümde baskı hissi var, çarpıntım sürüyor", "yuksek"],
    ["Merdiven çıkarken nefes daralıyor", "yuksek"],
    ["Gözlerimde kararma oluyor", "yuksek"],
    ["Tansiyon ilaçlarımın düzenlenmesini istiyorum", "normal"],
    ["Bacaklarımda şişlik var", "normal"],
    ["Şiddetli göğüs ağrım var, sol kolum uyuştu", "acil"],
  ],
  1: [
    ["Sürekli yorgunluk ve halsizlik hissediyorum", "normal"],
    ["İki gündür ateşim var", "yuksek"],
    ["Karnımın üst kısmında ağrı var", "yuksek"],
    ["Şeker değerlerimi kontrol ettirmek istiyorum", "normal"],
    ["İnatçı öksürüğüm var", "normal"],
  ],
  2: [
    ["Başım zonkluyor, ışığa hassasiyetim var", "yuksek"],
    ["Sık sık baş dönmesi yaşıyorum", "yuksek"],
    ["Ellerimde uyuşma var", "normal"],
    ["Uyku düzenim bozuldu", "normal"],
    ["Ani konuşma bozukluğu ve yüz düşmesi yaşıyorum", "acil"],
  ],
  3: [
    ["Uzağı bulanık görüyorum", "normal"],
    ["Gözlerimde kararma var, baş dönmesi geliyor", "yuksek"],
    ["Gözlerim batıyor ve sulanıyor", "normal"],
    ["Işıkların etrafında halka görüyorum", "yuksek"],
  ],
  4: [
    ["Kulağımda uğultu var", "normal"],
    ["Boğazımda ağrı ve yutma güçlüğü var", "yuksek"],
    ["Burun tıkanıklığım geçmiyor", "normal"],
    ["İşitmem azaldı sanki", "normal"],
  ],
  5: [
    ["Dizim ağrıyor, merdiven inmek zor", "normal"],
    ["Belim tutuldu, ağrı bacağıma vuruyor", "yuksek"],
    ["Omzumda ağrı var, kolumu kaldıramıyorum", "yuksek"],
    ["Ayak bileğim burkuldu, hâlâ ağrıyor", "normal"],
  ],
  6: [
    ["Cildimde kaşıntılı döküntü var", "normal"],
    ["Yüzümde akne izleri var", "normal"],
    ["Ellerimde egzama benzeri kurumalar var", "normal"],
  ],
  7: [
    ["Çocuğumun ateşi yüksek, halsiz", "yuksek"],
    ["Çocuğumun öksürüğü geçmiyor", "normal"],
    ["Çocuğumun gelişim kontrolü gerekli", "normal"],
  ],
  8: [
    ["Adet düzensizliği yaşıyorum", "normal"],
    ["Karnımda ağrı ve düzensiz kanama var", "yuksek"],
    ["Hamilelik takibi için randevu almak istiyorum", "normal"],
  ],
  9: [
    ["İdrar yaparken yanma var", "yuksek"],
    ["Sık idrara çıkıyorum", "normal"],
    ["Böbrek ağrım var, belimden vuruyor", "yuksek"],
  ],
};

// ═════════════════════ 5. REFERANS VERİ TANIMLARI ════════════════════════════

const BRANS_ADLARI = [
  "Kardiyoloji", "Dahiliye (İç Hastalıkları)", "Nöroloji", "Göz Hastalıkları",
  "Kulak Burun Boğaz", "Ortopedi ve Travmatoloji", "Dermatoloji",
  "Çocuk Sağlığı ve Hastalıkları", "Kadın Hastalıkları ve Doğum", "Üroloji",
];

const HASTANE_TANIMLARI = [
  { ad: "Marmara Şehir Hastanesi", il: "İstanbul", ilce: "Ataşehir", adres: "Örnek Mah. Sağlık Cad. No:1", enlem: 40.9923, boylam: 29.1244 },
  { ad: "Anadolu Eğitim ve Araştırma Hastanesi", il: "Ankara", ilce: "Çankaya", adres: "Örnek Mah. Hastane Cad. No:12", enlem: 39.9075, boylam: 32.8541 },
  { ad: "Ege Şehir Hastanesi", il: "İzmir", ilce: "Karşıyaka", adres: "Örnek Mah. Deniz Cad. No:7", enlem: 38.4637, boylam: 27.1124 },
];

const POLIKLINIK_TANIMLARI: Array<{ hastaneIdx: number; bransIdx: number; sureDk: number }> = [
  // 0-11: demo şemasıyla aynı sıra (Ahmet senaryosunun bağımlılıkları)
  { hastaneIdx: 0, bransIdx: 0, sureDk: 15 }, // 0: Marmara Kardiyoloji
  { hastaneIdx: 0, bransIdx: 1, sureDk: 15 }, // 1: Marmara Dahiliye
  { hastaneIdx: 0, bransIdx: 2, sureDk: 20 }, // 2: Marmara Nöroloji
  { hastaneIdx: 0, bransIdx: 3, sureDk: 15 }, // 3: Marmara Göz
  { hastaneIdx: 1, bransIdx: 0, sureDk: 15 }, // 4: Anadolu Kardiyoloji
  { hastaneIdx: 1, bransIdx: 1, sureDk: 15 }, // 5: Anadolu Dahiliye
  { hastaneIdx: 1, bransIdx: 4, sureDk: 15 }, // 6: Anadolu KBB
  { hastaneIdx: 1, bransIdx: 5, sureDk: 20 }, // 7: Anadolu Ortopedi
  { hastaneIdx: 2, bransIdx: 0, sureDk: 15 }, // 8: Ege Kardiyoloji
  { hastaneIdx: 2, bransIdx: 3, sureDk: 15 }, // 9: Ege Göz
  { hastaneIdx: 2, bransIdx: 6, sureDk: 15 }, // 10: Ege Dermatoloji
  { hastaneIdx: 2, bransIdx: 7, sureDk: 15 }, // 11: Ege Çocuk
  // 12-17: ek kapsam (her branş en az 2 hastanede)
  { hastaneIdx: 0, bransIdx: 4, sureDk: 15 }, // 12: Marmara KBB
  { hastaneIdx: 0, bransIdx: 9, sureDk: 15 }, // 13: Marmara Üroloji
  { hastaneIdx: 1, bransIdx: 2, sureDk: 20 }, // 14: Anadolu Nöroloji
  { hastaneIdx: 1, bransIdx: 6, sureDk: 15 }, // 15: Anadolu Dermatoloji
  { hastaneIdx: 2, bransIdx: 2, sureDk: 20 }, // 16: Ege Nöroloji
  { hastaneIdx: 2, bransIdx: 8, sureDk: 20 }, // 17: Ege Kadın Doğum
];

const DOKTOR_SABLON: Array<{ ad: string; unvan: string; polIdx: number }> = [
  { ad: "Ayşe Yıldız", unvan: "Prof. Dr.", polIdx: 0 }, // Ahmet'in Kardiyoloji hocası
  { ad: "Mehmet Öztürk", unvan: "Uzm. Dr.", polIdx: 0 }, // Ahmet'in aktif randevu doktoru
  { ad: "Zeynep Kaya", unvan: "Uzm. Dr.", polIdx: 1 },
  { ad: "Ali Şahin", unvan: "Doç. Dr.", polIdx: 2 },
  { ad: "Elif Demir", unvan: "Uzm. Dr.", polIdx: 3 },
  { ad: "Hakan Çelik", unvan: "Uzm. Dr.", polIdx: 4 },
  { ad: "Fatma Aydın", unvan: "Uzm. Dr.", polIdx: 5 },
  { ad: "Mustafa Arslan", unvan: "Prof. Dr.", polIdx: 6 },
  { ad: "Sultan Koç", unvan: "Uzm. Dr.", polIdx: 7 },
  { ad: "Emre Doğan", unvan: "Uzm. Dr.", polIdx: 8 },
  { ad: "Gül Özkan", unvan: "Uzm. Dr.", polIdx: 9 },
  { ad: "Burak Yılmaz", unvan: "Doç. Dr.", polIdx: 10 },
  { ad: "Ceren Aksoy", unvan: "Uzm. Dr.", polIdx: 11 },
];

// ═════════════════════ 6. NO-SHOW OLASILIK MODELİ ═══════════════════════════
// "Gerçek"i üreten süreç: Modül 3 bu veriden aynı ilişkileri ÖĞRENEBİLMELİ.
// Örnek (spesifikasyon): yağmurlu günde, 2 no-show geçmişi olan hasta → ~%30.

interface NoShowGirdi {
  gecmisGelmemesi: number;
  onBildirimGun: number;
  yagisli: boolean;
  sabah: boolean;
  kronikli: boolean;
  guvenilirlik: number;
}
function noShowOlasiligi(o: NoShowGirdi): number {
  const z =
    -2.05 +
    0.5 * Math.min(o.gecmisGelmemesi, 4) +
    0.35 * (o.yagisli ? 1 : 0) +
    0.015 * o.onBildirimGun +
    0.9 * (1 - o.guvenilirlik) +
    0.15 * (o.sabah ? 1 : 0) -
    0.2 * (o.kronikli ? 1 : 0);
  return sigmoid(z);
}
function iptalOlasiligi(onBildirimGun: number, guvenilirlik: number): number {
  return Math.min(0.32, 0.05 + 0.006 * onBildirimGun + 0.25 * (1 - guvenilirlik));
}

// ═════════════════════════ 7. HAVA DURUMU ═══════════════════════════════════

const havaCache = new Map<string, string>();
function havaUret(hastaneIdx: number, gun: number): string {
  const anahtar = `${hastaneIdx}|${gun}`;
  const onceki = havaCache.get(anahtar);
  if (onceki) return onceki;
  const ay = gunTarihi(gun).getUTCMonth(); // 0-11
  const kis = ay === 11 || ay <= 1;
  const yaz = ay >= 5 && ay <= 7;
  const hava = agirlikli(
    kis
      ? [["Açık", 40], ["Bulutlu", 30], ["Yağmurlu", 20], ["Karlı", 10]]
      : yaz
        ? [["Açık", 75], ["Bulutlu", 15], ["Yağmurlu", 10]]
        : [["Açık", 55], ["Bulutlu", 25], ["Yağmurlu", 20]],
  );
  havaCache.set(anahtar, hava);
  return hava;
}
const yagisliMi = (hava: string) => hava === "Yağmurlu" || hava === "Karlı";

// ═══════════════════════ 8. REST ALTYAPISI ═══════════════════════════════════

type Satir = Record<string, unknown>;

function istemciOlustur() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anahtar) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY tanımlı değil (.env.local).");
  }
  return createClient<Database>(url, anahtar, { auth: { persistSession: false } });
}
const sb = istemciOlustur();

async function bekle(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Toplu INSERT (250'lik parçalar) — eklenen satırların id'lerini SIRAYLA döndürür. */
async function ekle(tablo: TabloAdi, satirlar: Satir[]): Promise<number[]> {
  const PARCA = 250;
  const idler: number[] = [];
  for (let i = 0; i < satirlar.length; i += PARCA) {
    const parca = satirlar.slice(i, i + PARCA);
    let deneme = 0;
    for (;;) {
      const { data, error } = await sb
        .from(tablo)
        .insert(parca as never)
        .select("id");
      if (!error && data) {
        for (const satir of data as unknown as Array<{ id: number }>) idler.push(satir.id);
        break;
      }
      deneme++;
      const hataMesaji = (error as PostgrestError | null)?.message ?? "bilinmeyen";
      if (deneme >= 3) {
        throw new Error(`${tablo} ekleme hatası (parça ${Math.floor(i / PARCA) + 1}): ${hataMesaji}`);
      }
      console.warn(`   ↻ ${tablo} parça ${Math.floor(i / PARCA) + 1} yeniden deneniyor (${deneme}): ${hataMesaji.slice(0, 80)}`);
      await bekle(1500 * deneme);
    }
  }
  return idler;
}

/** Bir tablonun tüm satırlarını siler (tekrar koşabilirlik). */
async function temizle(tablolar: TabloAdi[]): Promise<void> {
  for (const tablo of tablolar) {
    let deneme = 0;
    for (;;) {
      const { error } = await sb.from(tablo).delete().gte("id", 0);
      if (!error) break;
      deneme++;
      if (deneme >= 3) {
        throw new Error(`${tablo} temizleme hatası: ${error.message}`);
      }
      await bekle(1500 * deneme);
    }
  }
}

async function satirSayisi(tablo: TabloAdi): Promise<number> {
  const { count, error } = await sb.from(tablo).select("id", { count: "exact", head: true });
  if (error) return -1;
  return count ?? 0;
}

// ═════════════════════ 9. ÜRETİM İÇİ YARDIMCILAR ════════════════════════════

function gecerliDakikalar(sureDk: number): number[] {
  const d: number[] = [];
  for (let m = 9 * 60; m < 12 * 60; m += sureDk) d.push(m);
  for (let m = 13 * 60; m < 17 * 60; m += sureDk) d.push(m);
  return d;
}

const tcKullanim = new Set<string>();
function tcUret(): string {
  for (;;) {
    const h = [tamSayi(1, 9), ...Array.from({ length: 8 }, () => tamSayi(0, 9))];
    const tekToplam = h[0] + h[2] + h[4] + h[6] + h[8];
    const ciftToplam = h[1] + h[3] + h[5] + h[7];
    const d10 = ((tekToplam * 7 - ciftToplam) % 10 + 10) % 10;
    const d11 = (tekToplam + ciftToplam + d10) % 10;
    const tc = [...h, d10, d11].join("");
    if (!tcKullanim.has(tc)) {
      tcKullanim.add(tc);
      return tc;
    }
  }
}

const telefonKullanim = new Set<string>();
function telefonUret(): string {
  for (;;) {
    const tel = `+905${ikiHane(tamSayi(30, 59))}${String(tamSayi(0, 9999999)).padStart(7, "0")}`;
    if (!telefonKullanim.has(tel)) {
      telefonKullanim.add(tel);
      return tel;
    }
  }
}

/** Branş seçimi: hasta özelliklerine göre ağırlıklandırılmış (hastanedeki polikliniklerden). */
function bransIdxSec(hastaneIdx: number, hasta: { kronikler: string[]; yas: number; cinsiyet: "E" | "K" }): number {
  const musait = POLIKLINIK_TANIMLARI
    .map((p, i) => ({ ...p, i }))
    .filter((p) => p.hastaneIdx === hastaneIdx)
    .map((p) => p.bransIdx);
  const tabanAgirlik = [15, 15, 10, 10, 10, 10, 8, 8, 7, 7];
  const adaylar: Array<[number, number]> = musait.map((b) => {
    let agirlik = tabanAgirlik[b];
    if (b === 8 && hasta.cinsiyet !== "K") agirlik = 0; // Kadın Doğum
    if (b === 7) agirlik *= hasta.yas >= 25 && hasta.yas <= 45 ? 3 : 0.3; // Çocuk
    if (b === 0 && hasta.kronikler.some((k) => ["hipertansiyon", "kalp yetmezliği"].includes(k))) agirlik *= 3;
    if (b === 1 && hasta.kronikler.includes("diyabet")) agirlik *= 2;
    if (b === 1 && ["astım", "KOAH"].some((k) => hasta.kronikler.includes(k))) agirlik *= 2;
    return [b, agirlik];
  });
  return agirlikli(adaylar);
}

// ═════════════════════════ 10. TİPLER ═══════════════════════════════════════

interface HastaUret {
  tc: string; ad: string; soyad: string; dogum: string; cinsiyet: "E" | "K";
  telefon: string; il: string; ilce: string; kronikler: string[];
  kanal: "web" | "whatsapp" | "telegram" | "sms";
  guvenilirlik: number; yas: number;
}

interface SlotPlan {
  doktorIdx: number; poliklinikIdx: number; gun: number; dk: number;
}

interface RandevuPlan {
  tur: "gecmis" | "gelecek";
  hastaIdx: number;
  poliklinikIdx: number;
  doktorIdx: number;
  gun: number;
  dk: number;
  slotSira: number; // gecmisSlotIds / gelecekSlotIds dizisinde sıra
  durum: "tamamlandi" | "gelmedi" | "iptal" | "aktif" | "onaylandi";
  kaynak: "web" | "chatbot" | "yedek_sistem";
  p: number;
  hava: string;
  olusturmaGun: number;
  olusturmaDk: number;
  ozellikler: Record<string, unknown>;
  iptalZamani?: string;
}

// ═══════════════════════════ 11. ANA AKIŞ ═══════════════════════════════════

type TabloAdi = keyof Database["public"]["Tables"];

async function main() {
  const baslangic = Date.now();
  console.log("═══════════════════════════════════════════════════════");
  console.log(` MHRS-AI · Modül 1 — Sentetik Veri Üretici`);
  console.log(` hasta: ${HASTA_SAYISI} · tohum: ${TOHUM} · yol: Supabase REST`);
  console.log("═══════════════════════════════════════════════════════");

  // Şema hazır mı?
  const { error: sondajHatasi } = await sb.from("branslar").select("id", { head: true }).limit(1);
  if (sondajHatasi && sondajHatasi.message.includes("Could not find")) {
    throw new Error("Veritabanı şeması kurulu değil — önce: npm run db:kur");
  }

  // ── 0/9 TEMİZLİK ──
  console.log("\n[0/9] Eski veriler temizleniyor...");
  await temizle([
    "sohbet_mesajlari", "bildirimler", "semptom_analizleri", "yedek_liste",
    "randevular", "randevu_slotlari", "doktorlar", "hastalar",
    "poliklinikler", "hastaneler", "branslar",
  ]);

  // ── 1/9 REFERANS VERİ ──
  console.log("[1/9] Branslar, hastaneler, poliklinikler, doktorlar ekleniyor...");
  const bransSatirlari: Satir[] = BRANS_ADLARI.map((ad) => ({ ad }));
  const bransIds = await ekle("branslar", bransSatirlari);

  const hastaneSatirlari: Satir[] = HASTANE_TANIMLARI.map((h) => ({
    ad: h.ad, il: h.il, ilce: h.ilce, adres: h.adres, enlem: h.enlem, boylam: h.boylam,
  }));
  const hastaneIds = await ekle("hastaneler", hastaneSatirlari);

  const poliklinikSatirlari: Satir[] = POLIKLINIK_TANIMLARI.map((p) => ({
    hastane_id: hastaneIds[p.hastaneIdx],
    brans_id: bransIds[p.bransIdx],
    randevu_suresi_dk: p.sureDk,
  }));
  const poliklinikIds = await ekle("poliklinikler", poliklinikSatirlari);

  // Doktor kadrosu: sabit 13 + her poliklinik ≥2 olacak şekilde üretilmiş
  const doktorKadrosu: Array<{ ad: string; unvan: string; polIdx: number }> = [...DOKTOR_SABLON];
  const polDoktorSayisi = new Map<number, number>();
  for (const d of doktorKadrosu) polDoktorSayisi.set(d.polIdx, (polDoktorSayisi.get(d.polIdx) ?? 0) + 1);
  for (let polIdx = 0; polIdx < POLIKLINIK_TANIMLARI.length; polIdx++) {
    while ((polDoktorSayisi.get(polIdx) ?? 0) < 2) {
      doktorKadrosu.push({
        ad: `${sec([...ERKEK_ADLAR, ...KADIN_ADLAR])} ${sec(SOYADLAR)}`,
        unvan: sec(UNVANLAR),
        polIdx,
      });
      polDoktorSayisi.set(polIdx, (polDoktorSayisi.get(polIdx) ?? 0) + 1);
    }
  }
  const doktorSatirlari: Satir[] = doktorKadrosu.map((d) => ({
    ad_soyad: d.ad, unvan: d.unvan, poliklinik_id: poliklinikIds[d.polIdx],
  }));
  const doktorIds = await ekle("doktorlar", doktorSatirlari);
  const doktorByPol = new Map<number, number[]>();
  doktorKadrosu.forEach((d, i) => {
    const liste = doktorByPol.get(d.polIdx) ?? [];
    liste.push(i);
    doktorByPol.set(d.polIdx, liste);
  });

  // ── 2/9 HASTALAR ──
  console.log(`[2/9] ${HASTA_SAYISI + 2} hasta profili üretiliyor...`);
  const hastalar: HastaUret[] = [];

  // #0: Ahmet Yılmaz — spesifikasyondaki senaryo (her koşulda üretilir)
  hastalar.push({
    tc: tcUret(), ad: "Ahmet", soyad: "Yılmaz",
    dogum: `${SIMDI.getUTCFullYear() - 45}-03-15`, cinsiyet: "E",
    telefon: telefonUret(), il: "İstanbul", ilce: "Ataşehir",
    kronikler: ["hipertansiyon"], kanal: "whatsapp", guvenilirlik: 0.62, yas: 45,
  });
  // #1: Fatma Kara — yedek liste senaryosu
  hastalar.push({
    tc: tcUret(), ad: "Fatma", soyad: "Kara",
    dogum: `${SIMDI.getUTCFullYear() - 58}-07-02`, cinsiyet: "K",
    telefon: telefonUret(), il: "İstanbul", ilce: "Kadıköy",
    kronikler: ["kalp yetmezliği"], kanal: "web", guvenilirlik: 0.8, yas: 58,
  });

  const yasBantlari: Array<[[number, number], number]> = [
    [[18, 30], 20], [[31, 45], 25], [[46, 60], 25], [[61, 90], 15],
  ];
  for (let i = 0; i < HASTA_SAYISI; i++) {
    const cinsiyet = agirlikli<"E" | "K">([["E", 50], ["K", 50]]);
    const [min, maks] = agirlikli(yasBantlari);
    const yas = tamSayi(min, maks);
    const sehir = agirlikli(SEHIRLER.map((s) => [s, s.agirlik] as [typeof s, number]));
    const kronikler: string[] = [];
    const kronikSans = yas >= 60 ? 0.6 : yas >= 45 ? 0.4 : 0.2;
    if (rasgele() < kronikSans) {
      kronikler.push(sec(KRONIKLER));
      if (rasgele() < 0.25) {
        const ikinci = sec(KRONIKLER.filter((k) => !kronikler.includes(k)));
        if (ikinci) kronikler.push(ikinci);
      }
    }
    hastalar.push({
      tc: tcUret(),
      ad: cinsiyet === "E" ? sec(ERKEK_ADLAR) : sec(KADIN_ADLAR),
      soyad: sec(SOYADLAR),
      dogum: `${SIMDI.getUTCFullYear() - yas}-${ikiHane(tamSayi(1, 12))}-${ikiHane(tamSayi(1, 28))}`,
      cinsiyet,
      telefon: telefonUret(),
      il: sehir.ad,
      ilce: sec(sehir.ilceler),
      kronikler,
      kanal: agirlikli(KANALLAR),
      guvenilirlik: rasgele(),
      yas,
    });
  }
  const hastaSatirlari: Satir[] = hastalar.map((h) => ({
    tc_kimlik_no: h.tc, ad: h.ad, soyad: h.soyad, dogum_tarihi: h.dogum,
    cinsiyet: h.cinsiyet, telefon: h.telefon, il: h.il, ilce: h.ilce,
    kronik_hastaliklar: h.kronikler, tercih_edilen_kanal: h.kanal,
  }));
  const hastaIds = await ekle("hastalar", hastaSatirlari);
  const AHMET = 0, FATMA = 1;

  // ── 3/9 GEÇMİŞ RANDEVULAR (no-show etiketli eğitim seti) ──
  console.log("[3/9] Geçmiş randevular (son 12 ay) üretiliyor...");
  const gecmisSlotPlanlari: SlotPlan[] = [];
  const randevuPlanlari: RandevuPlan[] = [];
  const slotKullanim = new Set<string>(); // doktorIdx|gun|dk
  const hastaZaman = new Set<string>();   // hastaIdx|gun|dk
  const hastaGelmemesi = new Array<number>(hastalar.length).fill(0);

  const RANDEVU_ADEDI: Array<[number, number]> = [
    [0, 15], [1, 12], [2, 12], [3, 12], [4, 10], [5, 9],
    [6, 8], [7, 6], [8, 5], [9, 4], [10, 3], [11, 2], [12, 2],
  ];

  function ozellikYap(hastaIdx: number, gecmisGelmemesi: number, onBildirimGun: number, gun: number, dk: number, yagisli: boolean): Record<string, unknown> {
    const h = hastalar[hastaIdx];
    return {
      gecmis_gelmemesi: gecmisGelmemesi,
      on_bildirim_gun: onBildirimGun,
      haftanin_gunu: haftaninGunu(gun),
      sabah_mi: dk < 12 * 60,
      yagisli_mi: yagisli,
      hasta_yas: h.yas,
      kronik_sayisi: h.kronikler.length,
    };
  }

  // Ahmet'in geçmişi — spesifikasyondaki senaryo, birebir:
  const ahmetGecmisi: Array<[number, number, number, "tamamlandi" | "gelmedi", number, string]> = [
    // [gun, poliklinikIdx, doktorIdx, durum, olasılık, hava]
    [-330, 0, 0, "tamamlandi", 0.12, "Açık"],
    [-300, 1, 2, "gelmedi", 0.71, "Yağmurlu"],
    [-240, 2, 3, "gelmedi", 0.55, "Açık"],
    [-150, 0, 0, "tamamlandi", 0.20, "Açık"],
    [-90, 3, 4, "gelmedi", 0.62, "Karlı"],
  ];
  let ahmetGelmemesi = 0;
  for (const [gun, polIdx, dokIdx, durum, p, hava] of ahmetGecmisi) {
    const dk = 9 * 60 + (durum === "gelmedi" ? 60 : 0); // 09:00 / 10:00
    const onBildirimGun = 15;
    const slotSira = gecmisSlotPlanlari.length;
    gecmisSlotPlanlari.push({ doktorIdx: dokIdx, poliklinikIdx: polIdx, gun, dk });
    randevuPlanlari.push({
      tur: "gecmis", hastaIdx: AHMET, poliklinikIdx: polIdx, doktorIdx: dokIdx,
      gun, dk, slotSira, durum, kaynak: "web", p, hava,
      olusturmaGun: gun - onBildirimGun, olusturmaDk: 20 * 60,
      ozellikler: ozellikYap(AHMET, ahmetGelmemesi, onBildirimGun, gun, dk, yagisliMi(hava)),
    });
    if (durum === "gelmedi") ahmetGelmemesi++;
    slotKullanim.add(`${dokIdx}|${gun}|${dk}`);
    hastaZaman.add(`${AHMET}|${gun}|${dk}`);
  }

  for (let hastaIdx = 0; hastaIdx < hastalar.length; hastaIdx++) {
    if (hastaIdx === AHMET) continue; // Ahmet'in geçmişi yukarıda üretildi
    const hasta = hastalar[hastaIdx];
    const adet = agirlikli(RANDEVU_ADEDI);
    const gunler = Array.from({ length: adet }, () => -tamSayi(1, GECMIS_GUN)).sort((a, b) => a - b);
    let gelmemesi = 0;

    for (const gun of gunler) {
      const sehir = SEHIRLER.find((s) => s.ad === hasta.il);
      const hastaneIdx = rasgele() < 0.8 ? (sehir?.hastaneIdx ?? tamSayi(0, 2)) : tamSayi(0, 2);
      const bransIdx = bransIdxSec(hastaneIdx, hasta);
      const polIdx = POLIKLINIK_TANIMLARI.findIndex((p) => p.hastaneIdx === hastaneIdx && p.bransIdx === bransIdx);
      if (polIdx < 0) continue;
      const doktorIdx = sec(doktorByPol.get(polIdx) ?? [0]);
      const dk = sec(gecerliDakikalar(POLIKLINIK_TANIMLARI[polIdx].sureDk));
      const anahtar = `${doktorIdx}|${gun}|${dk}`;
      const hastaAnahtar = `${hastaIdx}|${gun}|${dk}`;
      if (slotKullanim.has(anahtar) || hastaZaman.has(hastaAnahtar)) continue;
      slotKullanim.add(anahtar);
      hastaZaman.add(hastaAnahtar);

      const hava = havaUret(hastaneIdx, gun);
      const onBildirimGun = tamSayi(1, 21);
      const p = noShowOlasiligi({
        gecmisGelmemesi: gelmemesi,
        onBildirimGun,
        yagisli: yagisliMi(hava),
        sabah: dk < 12 * 60,
        kronikli: hasta.kronikler.length > 0,
        guvenilirlik: hasta.guvenilirlik,
      });
      const q = iptalOlasiligi(onBildirimGun, hasta.guvenilirlik);
      const durum: "tamamlandi" | "gelmedi" | "iptal" = rasgele() < q
        ? "iptal"
        : rasgele() < p ? "gelmedi" : "tamamlandi";
      if (durum === "gelmedi") gelmemesi++;

      const slotSira = gecmisSlotPlanlari.length;
      gecmisSlotPlanlari.push({ doktorIdx, poliklinikIdx: polIdx, gun, dk });
      randevuPlanlari.push({
        tur: "gecmis", hastaIdx, poliklinikIdx: polIdx, doktorIdx, gun, dk, slotSira,
        durum, kaynak: agirlikli<"web" | "chatbot">([["web", 70], ["chatbot", 30]]), p, hava,
        olusturmaGun: gun - onBildirimGun, olusturmaDk: 20 * 60,
        ozellikler: ozellikYap(hastaIdx, durum === "gelmedi" ? gelmemesi - 1 : gelmemesi, onBildirimGun, gun, dk, yagisliMi(hava)),
        ...(durum === "iptal"
          ? { iptalZamani: isoSaat(gun - tamSayi(1, 3), tamSayi(9, 20) * 60) }
          : {}),
      });
    }
    hastaGelmemesi[hastaIdx] = gelmemesi;
  }

  // ── 4/9 GELECEK SLOT IZGARASI ──
  console.log("[4/9] Gelecek 21 günün slot ızgarası üretiliyor...");
  const gelecekSlotPlanlari: SlotPlan[] = [];
  for (let doktorIdx = 0; doktorIdx < doktorKadrosu.length; doktorIdx++) {
    const polIdx = doktorKadrosu[doktorIdx].polIdx;
    for (let gun = 1; gun <= GELECEK_GUN; gun++) {
      if (haftaSonuMu(gun)) continue;
      for (const dk of gecerliDakikalar(POLIKLINIK_TANIMLARI[polIdx].sureDk)) {
        gelecekSlotPlanlari.push({ doktorIdx, poliklinikIdx: polIdx, gun, dk });
      }
    }
  }
  // Grid içinde tekrar olmaz; anahtar setini aktif randevular için kur:
  for (let i = 0; i < gelecekSlotPlanlari.length; i++) {
    const s = gelecekSlotPlanlari[i];
    slotKullanim.add(`${s.doktorIdx}|${s.gun}|${s.dk}`);
  }
  // Poliklinik+gün bazlı hızlı dizin (aktif randevu ataması için)
  const gridDizini = new Map<string, number[]>(); // polIdx|gun → [slotSira, ...]
  gelecekSlotPlanlari.forEach((s, i) => {
    const k = `${s.poliklinikIdx}|${s.gun}`;
    const liste = gridDizini.get(k) ?? [];
    liste.push(i);
    gridDizini.set(k, liste);
  });

  // ── 5/9 AKTİF RANDEVULAR + OVERBOOKING ──
  console.log("[5/9] Aktif/randevu onaylı kayıtlar üretiliyor...");
  const AHMET_GUN = haftaSonuMu(1) ? 2 : 1;
  const ahmetSlotSira = gridDizini.get(`0|${AHMET_GUN}`)!
    .find((i) => gelecekSlotPlanlari[i].doktorIdx === 1 && gelecekSlotPlanlari[i].dk === 14 * 60);
  if (ahmetSlotSira === undefined) throw new Error("Ahmet'in slot'u bulunamadı (ızgara hatası)");
  const ahmetRandevuSira = randevuPlanlari.length;
  randevuPlanlari.push({
    tur: "gelecek", hastaIdx: AHMET, poliklinikIdx: 0, doktorIdx: 1,
    gun: AHMET_GUN, dk: 14 * 60, slotSira: ahmetSlotSira,
    durum: "aktif", kaynak: "chatbot", p: 0.3, hava: "Yağmurlu", // %30 → esnek slot
    olusturmaGun: 0, olusturmaDk: 19 * 60 + 30,
    ozellikler: ozellikYap(AHMET, 3, 1, AHMET_GUN, 14 * 60, true),
  });
  hastaZaman.add(`${AHMET}|${AHMET_GUN}|${14 * 60}`);

  const AKTIF_ORAN = 0.45;
  const yedekSistemRandevular: number[] = []; // randevuPlanlari sırası
  const overbookAdaylari: Array<{ planSira: number; slotSira: number }> = [];

  for (let hastaIdx = 0; hastaIdx < hastalar.length; hastaIdx++) {
    if (hastaIdx === AHMET || hastaIdx === FATMA) continue;
    if (rasgele() > AKTIF_ORAN) continue;
    const hasta = hastalar[hastaIdx];

    const gun = agirlikli([[1, 18], [2, 14], [3, 12], [7, 22], [14, 18], [21, 16]]);
    const sehir = SEHIRLER.find((s) => s.ad === hasta.il);
    const hastaneIdx = rasgele() < 0.8 ? (sehir?.hastaneIdx ?? tamSayi(0, 2)) : tamSayi(0, 2);
    const bransIdx = bransIdxSec(hastaneIdx, hasta);
    const polIdx = POLIKLINIK_TANIMLARI.findIndex((p) => p.hastaneIdx === hastaneIdx && p.bransIdx === bransIdx);
    if (polIdx < 0) continue;

    // O gün için boş slot ara (yakın günlerde gezin)
    let secilenSira: number | undefined;
    let gercekGun = gun;
    for (let denemeGun = gun; denemeGun <= Math.min(gun + 3, GELECEK_GUN); denemeGun++) {
      const adaylar = (gridDizini.get(`${polIdx}|${denemeGun}`) ?? []).filter((i) => {
        const s = gelecekSlotPlanlari[i];
        return (
          !hastaZaman.has(`${hastaIdx}|${s.gun}|${s.dk}`) &&
          // daha önce bir aktif randevuya atanmadı:
          !randevuPlanlari.some((r) => r.tur === "gelecek" && r.slotSira === i)
        );
      });
      if (adaylar.length > 0) {
        secilenSira = sec(adaylar);
        gercekGun = denemeGun;
        break;
      }
    }
    if (secilenSira === undefined) continue;
    const slot = gelecekSlotPlanlari[secilenSira];

    const onBildirimGun = tamSayi(1, Math.min(14, gercekGun));
    const hava = havaUret(hastaneIdx, gercekGun);
    const kaynak = agirlikli<"web" | "chatbot" | "yedek_sistem">([["web", 65], ["chatbot", 25], ["yedek_sistem", 10]]);
    const p = noShowOlasiligi({
      gecmisGelmemesi: hastaGelmemesi[hastaIdx],
      onBildirimGun,
      yagisli: yagisliMi(hava),
      sabah: slot.dk < 12 * 60,
      kronikli: hasta.kronikler.length > 0,
      guvenilirlik: hasta.guvenilirlik,
    });
    const durum: "aktif" | "onaylandi" | "iptal" =
      kaynak === "yedek_sistem" || rasgele() > 0.03
        ? rasgele() < 0.4 ? "onaylandi" : "aktif"
        : "iptal";

    const planSira = randevuPlanlari.length;
    randevuPlanlari.push({
      tur: "gelecek", hastaIdx, poliklinikIdx: polIdx, doktorIdx: slot.doktorIdx,
      gun: gercekGun, dk: slot.dk, slotSira: secilenSira,
      durum, kaynak, p, hava,
      olusturmaGun: gercekGun - onBildirimGun, olusturmaDk: 20 * 60,
      ozellikler: ozellikYap(hastaIdx, hastaGelmemesi[hastaIdx], onBildirimGun, gercekGun, slot.dk, yagisliMi(hava)),
      ...(durum === "iptal" ? { iptalZamani: isoSaat(0, tamSayi(9, 20) * 60) } : {}),
    });
    hastaZaman.add(`${hastaIdx}|${slot.gun}|${slot.dk}`);
    if (kaynak === "yedek_sistem" && durum !== "iptal") yedekSistemRandevular.push(planSira);
    if (durum !== "iptal" && p > 0.55) overbookAdaylari.push({ planSira, slotSira: secilenSira });
  }

  // Overbooking: yüksek riskli slotlara ikinci randevu (kapasite 2'ye çıkarılır)
  const overbookSlotSiralari: number[] = [];
  const overbookLimit = Math.min(40, overbookAdaylari.length);
  for (let i = 0; i < overbookLimit; i++) {
    const aday = overbookAdaylari[i];
    overbookSlotSiralari.push(aday.slotSira);
    const ilk = randevuPlanlari[aday.planSira];
    // İkinci hasta: rastgele, kendi takvimiyle çakışmayan
    let ikinciHasta = tamSayi(2, hastalar.length - 1);
    for (let deneme = 0; deneme < 20; deneme++) {
      if (!hastaZaman.has(`${ikinciHasta}|${ilk.gun}|${ilk.dk}`)) break;
      ikinciHasta = tamSayi(2, hastalar.length - 1);
    }
    if (hastaZaman.has(`${ikinciHasta}|${ilk.gun}|${ilk.dk}`)) continue;
    const h2 = hastalar[ikinciHasta];
    const p2 = noShowOlasiligi({
      gecmisGelmemesi: hastaGelmemesi[ikinciHasta],
      onBildirimGun: 3,
      yagisli: yagisliMi(ilk.hava),
      sabah: ilk.dk < 12 * 60,
      kronikli: h2.kronikler.length > 0,
      guvenilirlik: h2.guvenilirlik,
    });
    randevuPlanlari.push({
      tur: "gelecek", hastaIdx: ikinciHasta, poliklinikIdx: ilk.poliklinikIdx,
      doktorIdx: ilk.doktorIdx, gun: ilk.gun, dk: ilk.dk, slotSira: ilk.slotSira,
      durum: "aktif", kaynak: "web", p: p2, hava: ilk.hava,
      olusturmaGun: Math.max(0, ilk.gun - 3), olusturmaDk: 20 * 60 + 30,
      ozellikler: ozellikYap(ikinciHasta, hastaGelmemesi[ikinciHasta], 3, ilk.gun, ilk.dk, yagisliMi(ilk.hava)),
    });
    hastaZaman.add(`${ikinciHasta}|${ilk.gun}|${ilk.dk}`);
  }

  // ── 6/9 SLOT EKLEME + GÜNCELLEMELER ──
  console.log(`[6/9] ${gecmisSlotPlanlari.length + gelecekSlotPlanlari.length} slot ekleniyor...`);
  const gecmisSlotSatirlari: Satir[] = gecmisSlotPlanlari.map((s) => ({
    doktor_id: doktorIds[s.doktorIdx],
    poliklinik_id: poliklinikIds[s.poliklinikIdx],
    baslangic_zamani: isoSaat(s.gun, s.dk),
    bitis_zamani: isoSaat(s.gun, s.dk + POLIKLINIK_TANIMLARI[s.poliklinikIdx].sureDk),
    kapasite: 1, esnek: false,
  }));
  const gecmisSlotIds = await ekle("randevu_slotlari", gecmisSlotSatirlari);

  const gelecekSlotSatirlari: Satir[] = gelecekSlotPlanlari.map((s) => ({
    doktor_id: doktorIds[s.doktorIdx],
    poliklinik_id: poliklinikIds[s.poliklinikIdx],
    baslangic_zamani: isoSaat(s.gun, s.dk),
    bitis_zamani: isoSaat(s.gun, s.dk + POLIKLINIK_TANIMLARI[s.poliklinikIdx].sureDk),
    kapasite: 1, esnek: false,
  }));
  const gelecekSlotIds = await ekle("randevu_slotlari", gelecekSlotSatirlari);

  // Esnek slotlar: Ahmet'in %30 riskli slot'u + overbooking çiftleri
  const esnekGuncelleme = new Map<number, { kapasite?: number; esnek: boolean }>();
  esnekGuncelleme.set(ahmetSlotSira, { esnek: true });
  for (const sira of overbookSlotSiralari) esnekGuncelleme.set(sira, { kapasite: 2, esnek: true });
  console.log(`   ↳ ${esnekGuncelleme.size} slot esnek/overbooking olarak işaretleniyor...`);
  for (const [sira, guncelleme] of esnekGuncelleme) {
    const { error } = await sb
      .from("randevu_slotlari")
      .update(guncelleme as never)
      .eq("id", gelecekSlotIds[sira]);
    if (error) throw new Error(`Slot güncelleme hatası (sıra ${sira}): ${error.message}`);
  }

  // ── 7/9 RANDEVULAR ──
  console.log(`[7/9] ${randevuPlanlari.length} randevu ekleniyor...`);
  const randevuSatirlari: Satir[] = randevuPlanlari.map((plan) => ({
    hasta_id: hastaIds[plan.hastaIdx],
    slot_id: plan.tur === "gecmis" ? gecmisSlotIds[plan.slotSira] : gelecekSlotIds[plan.slotSira],
    poliklinik_id: poliklinikIds[plan.poliklinikIdx],
    doktor_id: doktorIds[plan.doktorIdx],
    durum: plan.durum,
    olusturma_kaynagi: plan.kaynak,
    no_show_olasiligi: yuvarla4(plan.p),
    no_show_ozellikleri: plan.ozellikler,
    hava_durumu: plan.hava,
    olusturuldu: isoSaat(plan.olusturmaGun, plan.olusturmaDk),
    ...(plan.durum === "iptal" && plan.iptalZamani
      ? { iptal_zamani: plan.iptalZamani, iptal_nedeni: "Hasta iptal etti" }
      : {}),
  }));
  const randevuIds = await ekle("randevular", randevuSatirlari);

  // ── 8/9 YEDEK LİSTE + SEMPTOM ANALİZLERİ ──
  console.log("[8/9] Yedek liste, semptom analizleri üretiliyor...");

  const yedekSatirlari: Satir[] = [];
  const yedekAktifBakim = new Set<string>(); // hastaIdx|bransIdx (bekliyor/teklif)
  // Fatma Kara — spesifikasyondaki yedek senaryosu
  yedekSatirlari.push({
    hasta_id: hastaIds[FATMA], brans_id: bransIds[0], hastane_id: hastaneIds[0],
    aciliyet: "yuksek", sikayet: "Nefes darlığı ve merdiven çıkarken göğüs ağrısı",
    en_erkene_tarih: isoGun(0), durum: "bekliyor",
  });
  yedekAktifBakim.add(`${FATMA}|0`);

  // 'yedek_sistem' kaynaklı randevuların sahipleri → randevulandı kayıtları
  const randevulandiSayisi = Math.min(15, yedekSistemRandevular.length);
  for (let i = 0; i < randevulandiSayisi; i++) {
    const planSira = yedekSistemRandevular[i];
    const plan = randevuPlanlari[planSira];
    const bransIdx = POLIKLINIK_TANIMLARI[plan.poliklinikIdx].bransIdx;
    yedekSatirlari.push({
      hasta_id: hastaIds[plan.hastaIdx], brans_id: bransIds[bransIdx],
      hastane_id: hastaneIds[POLIKLINIK_TANIMLARI[plan.poliklinikIdx].hastaneIdx],
      aciliyet: agirlikli([["normal", 60], ["yuksek", 30], ["acil", 10]]),
      sikayet: sec(SIKAYETLER[bransIdx])[0],
      en_erkene_tarih: isoGun(-tamSayi(0, 10)),
      durum: "randevulandi",
      teklif_randevu_id: randevuIds[planSira],
      teklif_bitis_zamani: isoSaat(plan.olusturmaGun, plan.olusturmaDk + 30),
    });
  }
  // Genel bekleme listesi
  let yedekDeneme = 0;
  while (yedekSatirlari.length < 120 + 1 + randevulandiSayisi && yedekDeneme < 2000) {
    yedekDeneme++;
    const hastaIdx = tamSayi(2, hastalar.length - 1);
    const bransIdx = tamSayi(0, BRANS_ADLARI.length - 1);
    const anahtar = `${hastaIdx}|${bransIdx}`;
    if (yedekAktifBakim.has(anahtar)) continue;
    yedekAktifBakim.add(anahtar);
    const hasta = hastalar[hastaIdx];
    const teklifAsamasinda = rasgele() < 0.05;
    yedekSatirlari.push({
      hasta_id: hastaIds[hastaIdx],
      brans_id: bransIds[bransIdx],
      hastane_id: rasgele() < 0.7 ? hastaneIds[SEHIRLER.find((s) => s.ad === hasta.il)?.hastaneIdx ?? 0] : null,
      aciliyet: agirlikli([["normal", 60], ["yuksek", 35], ["acil", 5]]),
      sikayet: sec(SIKAYETLER[bransIdx])[0],
      en_erkene_tarih: isoGun(-tamSayi(0, 7)),
      durum: teklifAsamasinda ? "teklif_gonderildi" : "bekliyor",
      ...(teklifAsamasinda ? { teklif_bitis_zamani: isoSaat(0, 14 * 60 + tamSayi(15, 40)) } : {}),
    });
  }
  await ekle("yedek_liste", yedekSatirlari);

  // Semptom analizleri
  const analizSatirlari: Satir[] = [];
  const aktifPlanlar = randevuPlanlari.filter((r) => r.tur === "gelecek" && r.durum !== "iptal");
  for (let i = 0; i < aktifPlanlar.length; i += 3) {
    const plan = aktifPlanlar[i];
    const bransIdx = POLIKLINIK_TANIMLARI[plan.poliklinikIdx].bransIdx;
    const [sikayet, aciliyet] = sec(SIKAYETLER[bransIdx]);
    analizSatirlari.push({
      hasta_id: hastaIds[plan.hastaIdx], sikayet_metni: sikayet,
      onerilen_brans_id: bransIds[bransIdx], aciliyet,
      guven_skoru: yuvarla4(0.65 + rasgele() * 0.32),
      model_adi: "sentetik_v1",
      olusturuldu: isoSaat(plan.olusturmaGun, plan.olusturmaDk - 30),
    });
  }
  // Anonim (girişsiz) analizler — acil örnekleri dahil
  for (let i = 0; i < 60; i++) {
    const bransIdx = tamSayi(0, BRANS_ADLARI.length - 1);
    const [sikayet, aciliyet] = sec(SIKAYETLER[bransIdx]);
    analizSatirlari.push({
      hasta_id: null, sikayet_metni: sikayet,
      onerilen_brans_id: bransIds[bransIdx], aciliyet,
      guven_skoru: yuvarla4(0.6 + rasgele() * 0.35),
      model_adi: "sentetik_v1",
      olusturuldu: isoSaat(-tamSayi(0, 14), tamSayi(9, 21) * 60),
    });
  }
  // Bağlantılı acil analizler + acil uyarı bildirimleri (Modül 2 demosu)
  const acilAnalizHastalari: number[] = [];
  for (let i = 0; i < 10; i++) {
    const hastaIdx = tamSayi(2, hastalar.length - 1);
    acilAnalizHastalari.push(hastaIdx);
    const [sikayet] = sec([
      SIKAYETLER[0][5], // Şiddetli göğüs ağrısı, sol kol uyuşması
      SIKAYETLER[2][4], // Ani konuşma bozukluğu, yüz düşmesi
    ]);
    analizSatirlari.push({
      hasta_id: hastaIds[hastaIdx], sikayet_metni: sikayet,
      onerilen_brans_id: bransIds[0], aciliyet: "acil",
      guven_skoru: yuvarla4(0.88 + rasgele() * 0.1),
      model_adi: "sentetik_v1",
      olusturuldu: isoSaat(0, 15 * 60 + 50),
    });
  }
  const analizIds = await ekle("semptom_analizleri", analizSatirlari);

  // ── 9/9 BİLDİRİMLER + SOHBET ──
  console.log("[9/9] Bildirimler ve chatbot günlükleri üretiliyor...");

  const bildirimSatirlari: Satir[] = [];
  for (let i = 0; i < randevuPlanlari.length; i++) {
    const plan = randevuPlanlari[i];
    if (plan.tur !== "gelecek") continue;
    const hasta = hastalar[plan.hastaIdx];
    const mesaj = `Randevunuz: ${isoGun(plan.gun)} saat ${ikiHane(Math.floor(plan.dk / 60))}:${ikiHane(plan.dk % 60)} — ${BRANS_ADLARI[POLIKLINIK_TANIMLARI[plan.poliklinikIdx].bransIdx]}. Gelecek misiniz? (Evet / İptal Et)`;

    if (plan.durum === "onaylandi") {
      bildirimSatirlari.push({
        hasta_id: hastaIds[plan.hastaIdx], kanal: hasta.kanal, tur: "teyit",
        mesaj_metni: mesaj, ilgili_randevu_id: randevuIds[i],
        yanit: "EVET",
        gonderim_zamani: isoSaat(plan.gun - 1, 10 * 60),
        yanit_zamani: isoSaat(plan.gun - 1, 12 * 60),
      });
    } else if (plan.durum === "aktif" && plan.gun <= 2) {
      bildirimSatirlari.push({
        hasta_id: hastaIds[plan.hastaIdx], kanal: hasta.kanal, tur: "teyit",
        mesaj_metni: mesaj, ilgili_randevu_id: randevuIds[i],
        gonderim_zamani: isoSaat(0, 10 * 60),
      });
    } else if (plan.durum === "iptal") {
      bildirimSatirlari.push({
        hasta_id: hastaIds[plan.hastaIdx], kanal: hasta.kanal, tur: "teyit",
        mesaj_metni: mesaj, ilgili_randevu_id: randevuIds[i],
        yanit: "İPTAL ET",
        gonderim_zamani: isoSaat(0, 10 * 60),
        yanit_zamani: isoSaat(0, 11 * 60),
      });
    }
  }
  // Acil uyarılar (triyaj 'acil' çıktısı olan hastalar)
  for (const hastaIdx of acilAnalizHastalari) {
    bildirimSatirlari.push({
      hasta_id: hastaIds[hastaIdx], kanal: hastalar[hastaIdx].kanal, tur: "acil_uyari",
      mesaj_metni: "Belirtileriniz acil olabilir. Lütfen randevu beklemeyin, en yakın Acil Servise gidin!",
      gonderim_zamani: isoSaat(0, 16 * 60),
    });
  }
  await ekle("bildirimler", bildirimSatirlari);

  // Chatbot diyalog günlükleri (25 oturum)
  const sohbetSatirlari: Satir[] = [];
  const sohbetAdaylari = aktifPlanlar.filter((p) => p.durum !== "iptal").slice(0, 25);
  for (const plan of sohbetAdaylari) {
    const oturum = randomUUID();
    const bransIdx = POLIKLINIK_TANIMLARI[plan.poliklinikIdx].bransIdx;
    const [sikayet] = sec(SIKAYETLER[bransIdx]);
    const saat = ikiHane(Math.floor(plan.dk / 60));
    const dakika = ikiHane(plan.dk % 60);
    const gunMetni = plan.gun === 1 ? "yarın" : `${isoGun(plan.gun)}'de`;
    const t0 = plan.olusturmaDk - 5;
    sohbetSatirlari.push(
      { oturum_kimligi: oturum, hasta_id: hastaIds[plan.hastaIdx], rol: "hasta", nijet: "triyaj", icerik: sikayet, olusturuldu: isoSaat(plan.olusturmaGun, t0) },
      { oturum_kimligi: oturum, hasta_id: hastaIds[plan.hastaIdx], rol: "asistan", nijet: null, icerik: `Belirtileriniz ${BRANS_ADLARI[bransIdx]} branşıyla ilgili görünüyor. Size bu bölümü öneriyorum.`, olusturuldu: isoSaat(plan.olusturmaGun, t0 + 1) },
      { oturum_kimligi: oturum, hasta_id: hastaIds[plan.hastaIdx], rol: "hasta", nijet: "randevu_alma", icerik: "Uygun bir randevu var mı?", olusturuldu: isoSaat(plan.olusturmaGun, t0 + 2) },
      { oturum_kimligi: oturum, hasta_id: hastaIds[plan.hastaIdx], rol: "asistan", nijet: null, icerik: `${HASTANE_TANIMLARI[POLIKLINIK_TANIMLARI[plan.poliklinikIdx].hastaneIdx].ad} için ${gunMetni} saat ${saat}:${dakika} randevunuz oluşturuldu. Teyit mesajını ${hastalar[plan.hastaIdx].kanal === "web" ? "web" : hastalar[plan.hastaIdx].kanal} üzerinden göndereceğim.`, olusturuldu: isoSaat(plan.olusturmaGun, t0 + 3) },
    );
  }
  await ekle("sohbet_mesajlari", sohbetSatirlari);

  // ═══════════════════════════ RAPOR ════════════════════════════════════════
  const gecenSure = ((Date.now() - baslangic) / 1000).toFixed(1);
  console.log("\n──────────────────────── RAPOR ────────────────────────");
  const tabloAdlari: TabloAdi[] = [
    "branslar", "hastaneler", "poliklinikler", "doktorlar", "hastalar",
    "randevu_slotlari", "randevular", "yedek_liste",
    "semptom_analizleri", "bildirimler", "sohbet_mesajlari",
  ];
  for (const t of tabloAdlari) {
    console.log(`   ${t.padEnd(22)} ${await satirSayisi(t)} satır`);
  }
  console.log("");

  const { data: ahmetIstatistik } = await sb
    .from("vw_hasta_davranis")
    .select("*")
    .eq("hasta_id", hastaIds[AHMET])
    .limit(1);
  if (ahmetIstatistik && ahmetIstatistik.length > 0) {
    const a = ahmetIstatistik[0] as Record<string, unknown>;
    console.log("   ✔ Ahmet Yılmaz senaryosu doğrulandı:");
    console.log(`     toplam=${a.toplam_randevu} gelmedi=${a.gelmeme_sayisi} tamamlandi=${a.tamamlanan_sayisi} oran=${a.gelmeme_orani}`);
  }
  const { data: kurtarilan } = await sb
    .from("vw_yedekten_kurtarilan")
    .select("*")
    .limit(3);
  if (kurtarilan && kurtarilan.length > 0) {
    console.log("   ✔ vw_yedekten_kurtarilan (Modül 6 metriği):");
    for (const k of kurtarilan) {
      const satir = k as Record<string, unknown>;
      console.log(`     ${satir.ay} → ${satir.kurtarilan_randevu_sayisi} randevu`);
    }
  }

  console.log(`\n✅ Üretim ${gecenSure} saniyede tamamlandı (tohum: ${TOHUM}).`);
  console.log("   Doğrulama sorguları için: supabase/migrations/0002_ornek_veriler.sql sonundaki örnekler.");
}

main().catch((hata: unknown) => {
  console.error("\n❌ Sentetik veri üretimi başarısız:", hata instanceof Error ? hata.message : hata);
  process.exit(1);
});
