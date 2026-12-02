/**
 * ─────────────────────────────────────────────────────────────────────────────
 * MODÜL 2 — Akıllı Semptom Analizi ve Poliklinik Yönlendirme (AI Triyaj)
 * ─────────────────────────────────────────────────────────────────────────────
 * İki katmanlı tasarım:
 *   1. DeepSeek-V4.1-Flash (birincil): JSON modunda yapılandırılmış triyaj
 *      — hız için effort:"low", 15 sn zaman aşımı
 *   2. Kural tabanlı sınıflandırıcı (güvenlik ağı): API erişilemezse, anahtar
 *      yoksa veya yanıt geçersizse devreye girer — 0 maliyet, her koşulda çalışır.
 *
 * Güvenlik kuralı: kural katmanı ACİL kalıbı yakalarsa, LLM ne derse desin
 * aciliyet 'acil'e yükseltilir (asla tersi yapılmaz).
 *
 * Her çağrının sonucu app/api/triyaj tarafından semptom_analizleri tablosuna
 * kaydedilir (denetim + Modül 6 istatistiği).
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { deepseekJson } from "./deepseek";

export type Aciliyet = "normal" | "yuksek" | "acil";
export type Yontem = "deepseek" | "kural";

export interface BransSecenegi {
  id: number;
  ad: string;
}

export interface TriyajSonucu {
  onerilenBransId: number | null;
  onerilenBransAdi: string;
  aciliyet: Aciliyet;
  guvenSkoru: number; // 0.0 – 1.0
  gerekce: string;
  acilUyariMetni: string | null;
  yontem: Yontem;
}

export const ACIL_UYARI_METNI =
  "Lütfen randevu beklemeyin, en yakın Acil Servise gidin!";

// ── Türkçe normalizasyon (kalıp eşleştirmesi için) ───────────────────────────

function normalize(metin: string): string {
  return metin
    .replaceAll("İ", "i")
    .replaceAll("I", "i")
    .toLowerCase()
    .replaceAll("ı", "i")
    .replaceAll("ş", "s")
    .replaceAll("ğ", "g")
    .replaceAll("ü", "u")
    .replaceAll("ö", "o")
    .replaceAll("ç", "c")
    .trim();
}

// ── Kural tabanlı sınıflandırıcı ─────────────────────────────────────────────
// Sıra önemli: eşitlikte önce listelenen kazanır → genel branslar (Dahiliye) en sona.

const BRANS_KURALLARI: Array<{ anahtar: string; kelimeler: string[] }> = [
  { anahtar: "kardiyoloji", kelimeler: ["gogs", "gogus", "kalp", "carpinti", "tansiyon", "karar", "nefes dar", "bacakta sis"] },
  { anahtar: "noroloji", kelimeler: ["bas agrisi", "bas donmesi", "basim zonk", "uyus", "migren", "konusma", "titreme", "kramp", "yuz dus"] },
  { anahtar: "goz", kelimeler: ["goz", "goruyorum", "bulanik", "isik halka", "bakis"] },
  { anahtar: "kulak burun", kelimeler: ["kulak", "bogaz", "burun", "isit", "ugultu", "yutkun", "geniz", "sesim"] },
  { anahtar: "ortopedi", kelimeler: ["diz", "belim", "bel agrisi", "belden", "omuz", "kirk", "burkul", "eklem", "ayak bilek", "tutuldu"] },
  { anahtar: "dermatoloji", kelimeler: ["cilt", "deri", "kasinti", "dokuntu", "akne", "sivilce", "egzama"] },
  { anahtar: "cocuk", kelimeler: ["cocugum", "cocuk", "begim", "bebegin", "kizimin", "oglumun"] },
  { anahtar: "kadin", kelimeler: ["adet", "hamile", "regl", "jinekoloj", "gebe"] },
  { anahtar: "uroloji", kelimeler: ["idrar", "bobrek", "mesane"] },
  { anahtar: "dahiliye", kelimeler: ["ates", "yorgun", "halsiz", "karin", "mide", "oksur", "seker", "kilo", "terleme", "ishal", "bulanti", "uyku duzen"] },
];

/** Acil servis gerektiren kalıplar (normalize edilmiş hâlleriyle). */
const ACIL_KALIPLARI = [
  "siddetli gogus agri",
  "sol kol",
  "bayil",
  "bilinc",
  "nefes alamiy",
  "ani konusma",
  "yuz dus",
  "yuzum kay",
  "kanamam durmuyor",
  "agir kanama",
];

/** 'yuksek' önceliğe çeken belirtiler. */
const YUKSEK_ISARETLER = ["gogs", "kalp", "karar", "ates", "siddetli", "kanama"];

function kuralTabanli(sikayet: string, branslar: BransSecenegi[]): TriyajSonucu {
  const metin = normalize(sikayet);
  const acilVarmi = ACIL_KALIPLARI.some((k) => metin.includes(k));

  let enIyi: { brans: BransSecenegi; skor: number } | null = null;
  for (const kural of BRANS_KURALLARI) {
    const skor = kural.kelimeler.reduce(
      (t, k) => t + (metin.includes(k) ? 1 : 0),
      0,
    );
    if (skor === 0) continue;
    const brans = branslar.find((b) => normalize(b.ad).startsWith(kural.anahtar));
    if (!brans) continue;
    if (!enIyi || skor > enIyi.skor) enIyi = { brans, skor };
  }

  if (!enIyi) {
    // Eşleşme yok → genel sevk: Dahiliye
    const dahiliye =
      branslar.find((b) => normalize(b.ad).startsWith("dahiliye")) ?? branslar[0];
    return {
      onerilenBransId: dahiliye?.id ?? null,
      onerilenBransAdi: dahiliye?.ad ?? "Dahiliye (İç Hastalıkları)",
      aciliyet: acilVarmi ? "acil" : "normal",
      guvenSkoru: acilVarmi ? 0.75 : 0.35,
      gerekce: acilVarmi
        ? "Şikayetinizde acil servis belirtileri tespit edildi."
        : "Belirtileriniz genel bir dahiliye değerlendirmesi gerektiriyor.",
      acilUyariMetni: acilVarmi ? ACIL_UYARI_METNI : null,
      yontem: "kural",
    };
  }

  const yuksekOncelikli =
    enIyi.skor >= 2 || YUKSEK_ISARETLER.some((k) => metin.includes(k));
  const aciliyet: Aciliyet = acilVarmi ? "acil" : yuksekOncelikli ? "yuksek" : "normal";

  return {
    onerilenBransId: enIyi.brans.id,
    onerilenBransAdi: enIyi.brans.ad,
    aciliyet,
    guvenSkoru: Math.min(0.5 + enIyi.skor * 0.1, 0.8),
    gerekce: `Şikayetinizdeki belirtiler ${enIyi.brans.ad} bölümüyle eşleşiyor.`,
    acilUyariMetni: acilVarmi ? ACIL_UYARI_METNI : null,
    yontem: "kural",
  };
}

// ── DeepSeek yolu ────────────────────────────────────────────────────────────

function sistemTalimati(branslar: BransSecenegi[]): string {
  return `Sen "MHRS-AI" sisteminin sağlık triyaj asistanısın. Görevin hastanın şikayetini en uygun poliklinik branşına yönlendirmek.

Geçerli branşlar (yanıtta BİREBİR bu adlardan birini kullan):
${branslar.map((b) => `- ${b.ad}`).join("\n")}

Kurallar:
1. Yanıt SADECE şu JSON olmalı: {"brans": "<branş adı>", "aciliyet": "normal" | "yuksek" | "acil", "guven_skoru": <0.0-1.0 arası sayı>, "gerekce": "<tek cümle, Türkçe>"}
2. "acil" KULLANIMI çok kısıtlıdır: şiddetli/sıkışma tarzı göğüs ağrısı, kalp krizi belirtisi (sol kola yayılan ağrı, soğuk terleme), inme/felç belirtileri (ani yüz-kol güçsüzlüğü, konuşma bozukluğu), kontrolsüz kanama, bilinç kaybı, nefes alamama. Bu durumlarda randevu ÖNERİLMEZ.
3. İlaç yenileme, rutin kontrol, rapor gibi başvurular → "normal".
4. Akut ama acil olmayan belirtiler (ateş, baş ağrısı, baş dönmesi...) → "yuksek".
5. Tereddütte en spesifik branşı seç; hiçbiri uymuyorsa "Dahiliye (İç Hastalıkları)".`;
}

function bransBul(aday: string, branslar: BransSecenegi[]): BransSecenegi | null {
  const a = normalize(aday);
  if (!a) return null;
  for (const b of branslar) if (normalize(b.ad) === a) return b;
  for (const b of branslar) {
    const ad = normalize(b.ad);
    if (ad.startsWith(a) || a.startsWith(ad)) return b;
  }
  const ilkKelime = a.split(/\s+/)[0] ?? "";
  for (const b of branslar) if (normalize(b.ad).startsWith(ilkKelime)) return b;
  return null;
}

interface DeepseekTriyajYaniti {
  brans?: string;
  aciliyet?: string;
  guven_skoru?: number;
  gerekce?: string;
}

async function deepseekYolu(
  sikayet: string,
  branslar: BransSecenegi[],
): Promise<TriyajSonucu | null> {
  if (!process.env.DEEPSEEK_API_KEY) return null;
  try {
    const yanit = await deepseekJson<DeepseekTriyajYaniti>(
      [
        { rol: "system", icerik: sistemTalimati(branslar) },
        { rol: "user", icerik: sikayet },
      ],
      { effort: "low", maxTokens: 900, sicaklik: 0.1, zamanAsimiMs: 15_000 },
    );

    const brans = bransBul(yanit.brans ?? "", branslar);
    if (!brans) return null;

    const aciliyet: Aciliyet =
      yanit.aciliyet === "acil" || yanit.aciliyet === "yuksek" || yanit.aciliyet === "normal"
        ? yanit.aciliyet
        : "normal";
    const guven = Math.min(Math.max(Number(yanit.guven_skoru) || 0, 0), 1);
    const gerekce = (yanit.gerekce ?? "").trim() || "Belirtiler değerlendirildi.";

    return {
      onerilenBransId: brans.id,
      onerilenBransAdi: brans.ad,
      aciliyet,
      guvenSkoru: guven,
      gerekce,
      acilUyariMetni: aciliyet === "acil" ? ACIL_UYARI_METNI : null,
      yontem: "deepseek",
    };
  } catch {
    return null; // API hatası, JSON bozuk, zaman aşımı → güvenlik ağına düş
  }
}

// ── Ana giriş ────────────────────────────────────────────────────────────────

export async function semptomAnalizEt(
  sikayet: string,
  branslar: BransSecenegi[],
): Promise<TriyajSonucu> {
  const kural = kuralTabanli(sikayet, branslar);
  const llm = await deepseekYolu(sikayet, branslar);

  if (llm) {
    // Güvenlik: aciliyet yalnız YÜKSELTİLİR, asla düşürülmez
    if (kural.aciliyet === "acil") {
      llm.aciliyet = "acil";
      llm.acilUyariMetni = ACIL_UYARI_METNI;
    }
    return llm;
  }
  return kural;
}
