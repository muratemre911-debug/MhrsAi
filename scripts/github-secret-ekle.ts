/**
 * ─────────────────────────────────────────────────────────────────────────────
 * GitHub Actions SECRET'larını kurar (haftalık model eğitimi için).
 *
 * Çalıştır:
 *   GH_TOKEN=<pat> npm run github-secret
 *
 * Kurar: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 * Kaynak: .env.local (değerler diske yazılmaz; libsodium mühürlenir)
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { config } from "dotenv";
config({ path: ".env.local" });

import sodium from "libsodium-wrappers";

const SAHIP = "muratemre911-debug";
const REPO = "MhrsAi";
const BASE = `https://api.github.com/repos/${SAHIP}/${REPO}`;

function envOkuma(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (k.startsWith("NEXT_PUBLIC_SUPABASE") || k === "SUPABASE_SERVICE_ROLE_KEY") {
      if (v) env[k] = v;
    }
  }
  return env;
}

async function main() {
  const token = process.env.GH_TOKEN;
  if (!token) {
    throw new Error("GH_TOKEN ortam değişkeni gerekli (GitHub personal access token).");
  }
  await sodium.ready;

  // 1. Depo public key
  const pkYanit = await fetch(`${BASE}/actions/secrets/public-key`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const pk = (await pkYanit.json()) as { key_id: string; key: string };
  if (!pkYanit.ok || !pk.key) {
    throw new Error(`Public key alınamadı (HTTP ${pkYanit.status}).`);
  }
  console.log(`🔑 Depo public key: ${pk.key_id}`);

  // 2. Değerleri mühürle + gönder
  const degerler = envOkuma();
  // CI dağıtımı için Vercel token (ortamdan, .env.local'a YAZMA)
  if (process.env.VERCEL_TOKEN) {
    degerler.VERCEL_TOKEN = process.env.VERCEL_TOKEN;
  }
  for (const [ad, deger] of Object.entries(degerler)) {
    const muhur = sodium.crypto_box_seal(
      Buffer.from(deger, "utf8"),
      Buffer.from(pk.key, "base64"),
    );
    const yanit = await fetch(`${BASE}/actions/secrets/${ad}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        encrypted_value: Buffer.from(muhur).toString("base64"),
        key_id: pk.key_id,
      }),
    });
    if (!yanit.ok) {
      throw new Error(`${ad} kurulamadı: HTTP ${yanit.status}`);
    }
    console.log(`✓ ${ad} → GitHub Actions secret olarak mühürlendi`);
  }
  console.log("\n✅ Tüm secret'lar hazır — Actions model eğitimi artık çalışabilir.");
}

main().catch((hata: unknown) => {
  console.error("❌ Secret kurulumu başarısız:", hata instanceof Error ? hata.message : hata);
  process.exit(1);
});
