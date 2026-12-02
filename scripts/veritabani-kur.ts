/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ŞEMA KURULUM — supabase/migrations/0001_sema.sql
 *
 * Kullanım:
 *   npm run db:kur       → şema yoksa kurar, varsa atlar
 *   npm run db:sifirla    → şemayı SİLER ve sıfırdan kurar (dikkat!)
 *
 * Yöntem (otomatik seçilir):
 *   1. SUPABASE_ACCESS_TOKEN tanımlıysa → Supabase Management API (HTTPS 443)
 *      → Her ağda çalışır. Token: supabase.com/dashboard/account/tokens
 *   2. Yoksa → doğrudan Postgres (DATABASE_URL, port 5432)
 *      → Bazı ağlar 5432'yi içerik düzeyinde engeller (TCP açılır ama
 *        protokol yanıtı gelmez); böylesi ağlarda 1. yöntemi kullanın.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { config } from "dotenv";
config({ path: ".env.local" });

import pg from "pg";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const SIFIRLA = process.argv.includes("--sifirla");
const KOK_DIZIN = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const SEMA_DOSYASI = path.join(KOK_DIZIN, "supabase/migrations/0001_sema.sql");

interface Gecis {
  dosya: string;
  hazirMiSql: string;
  aciklama: string;
}

/** 0001 sonrası ek geçişler — her biri varlık kontrolüyle bir kez uygulanır. */
const GECISLER: Gecis[] = [
  {
    dosya: "0003_bildirim_slot_kolonu.sql",
    hazirMiSql:
      "SELECT 1 AS var FROM information_schema.columns WHERE table_schema='public' AND table_name='bildirimler' AND column_name='ilgili_slot_id' LIMIT 1",
    aciklama: "bildirimler.ilgili_slot_id (Modül 5: yedek teklifi ↔ slot)",
  },
  {
    dosya: "0004_auth_rls.sql",
    hazirMiSql:
      "SELECT 1 AS var FROM information_schema.columns WHERE table_schema='public' AND table_name='hastalar' AND column_name='auth_user_id' LIMIT 1",
    aciklama: "hastalar.auth_user_id + RLS sıkılaştırma (gerçek kimlik doğrulama)",
  },
];

async function gecisleriUygula(
  sorgu: (sql: string) => Promise<unknown[]>,
): Promise<void> {
  for (const gecis of GECISLER) {
    const kuruluMu = await sorgu(gecis.hazirMiSql);
    if (kuruluMu.length > 0) continue;
    console.log(`⏳ ${gecis.dosya} uygulanıyor — ${gecis.aciklama}...`);
    const sql = readFileSync(
      path.join(KOK_DIZIN, "supabase/migrations", gecis.dosya),
      "utf8",
    );
    await sorgu(sql);
    console.log(`✅ ${gecis.dosya} uygulandı`);
  }
}

function projeKimligi(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")
    .replace(/^https:\/\//, "")
    .split(".")[0];
}

/** Management API üzerinden SQL çalıştırır (dashboard'ın SQL Editor'ı gibi). */
async function managementSorgu(sql: string): Promise<unknown[]> {
  const token = process.env.SUPABASE_ACCESS_TOKEN as string;
  const yanit = await fetch(
    `https://api.supabase.com/v1/projects/${projeKimligi()}/database/query`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ query: sql }),
    },
  );
  if (!yanit.ok) {
    throw new Error(
      `Management API hatası (${yanit.status}): ${(await yanit.text()).slice(0, 400)}`,
    );
  }
  const veri: unknown = await yanit.json();
  if (Array.isArray(veri)) return veri;
  if (veri && typeof veri === "object" && Array.isArray((veri as { data?: unknown[] }).data)) {
    return (veri as { data: unknown[] }).data;
  }
  return [];
}

async function main() {
  const erisimToken = process.env.SUPABASE_ACCESS_TOKEN;
  const baglanti = process.env.DATABASE_URL;
  const yontem = erisimToken
    ? "Management API (HTTPS)"
    : baglanti
      ? "doğrudan Postgres (5432)"
      : null;

  if (!yontem) {
    console.error(
      "❌ SUPABASE_ACCESS_TOKEN veya DATABASE_URL tanımlı değil (.env.local).",
    );
    process.exit(1);
  }

  let sorgu: (sql: string) => Promise<unknown[]>;

  if (erisimToken) {
    console.log("🔗 Yöntem: Supabase Management API (HTTPS) — ağ engellerinden etkilenmez");
    sorgu = managementSorgu;
  } else {
    console.log("🔗 Yöntem: doğrudan Postgres bağlantısı (DATABASE_URL)");
    const istemci = new pg.Client({
      connectionString: baglanti,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 20_000,
    });
    await istemci.connect();
    sorgu = async (sql) => (await istemci.query(sql)).rows;
    process.on("exit", () => {
      istemci.end().catch(() => {});
    });
  }

  try {
    // Şema kurulu mu? (Modül 1 enum'unun varlığına bak)
    const kontrol = await sorgu(
      "SELECT 1 AS kurulu FROM pg_type WHERE typname = 'randevu_durum_enum' LIMIT 1",
    );

    if (kontrol.length > 0 && !SIFIRLA) {
      console.log("ℹ️  Şema zaten kurulu — atlanıyor.");
      await gecisleriUygula(sorgu);
      console.log("   Sıfırdan kurmak isterseniz: npm run db:sifirla");
      return;
    }

    if (SIFIRLA) {
      console.log("🗑️  --sifirla: public şeması siliniyor...");
      await sorgu("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
      await sorgu(
        "GRANT ALL ON SCHEMA public TO postgres, anon, authenticated, service_role;",
      );
    }

    console.log("⏳ 0001_sema.sql çalıştırılıyor (tablolar, FK'lar, trigger, RLS)...");
    const sql = readFileSync(SEMA_DOSYASI, "utf8");
    await sorgu(sql);

    // Ek geçişler (yeni kolonlar vb.) — varlık kontrolüyle uygulanır
    await gecisleriUygula(sorgu);

    const tablolar = await sorgu(
      "SELECT tablename AS tablo FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    );
    const adlar = tablolar
      .map((t) => (typeof t === "object" && t ? Object.values(t)[0] : String(t)))
      .join(", ");
    console.log(`✅ Şema kuruldu — ${tablolar.length} tablo hazır:`);
    console.log("   " + adlar);
    console.log("");
    console.log("➡️  Sıradaki adım: npm run sentetik");
  } catch (hata) {
    console.error(
      "❌ Kurulum başarısız:",
      hata instanceof Error ? hata.message : hata,
    );
    if (!erisimToken && hata instanceof Error && /timeout|ENOTFOUND|ENETUNREACH/i.test(hata.message)) {
      console.error("");
      console.error("   💡 Ağınız doğrudan Postgres'i (5432) engelliyor gibi görünüyor.");
      console.error("      İki çözüm:");
      console.error("      A) .env.local'a SUPABASE_ACCESS_TOKEN ekleyin (hesap → Access Tokens)");
      console.error("         → betik HTTPS üzerinden kurulumu yapar (önerilen)");
      console.error("      B) Dashboard → SQL Editor'de 0001_sema.sql'i elle çalıştırın");
    }
    if (hata instanceof Error && hata.message.includes("already exists")) {
      console.error("   Şema zaten kurulu. Sıfırlamak için: npm run db:sifirla");
    }
    process.exit(1);
  }
}

main();
