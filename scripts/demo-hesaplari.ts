/**
 * ─────────────────────────────────────────────────────────────────────────────
 * DEMO HESAPLARI — gerçek kimlik doğrulama için sentetik hastalara
 * Supabase Auth hesapları oluşturur ve profillerini bağlar (idempotent).
 *
 * Çalıştır: npm run demo-hesaplar
 *
 * Parola (yalnız demo): Demo1234!
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { config } from "dotenv";
config({ path: ".env.local" });

import { supabaseAdmin } from "@/lib/supabase/admin";

const PAROLA = "Demo1234!";
const HESAPLAR: Array<{ sira: number; eposta: string }> = [
  { sira: 0, eposta: "ahmet@mhrs-demo.local" }, // Ahmet Yılmaz (spesifikasyon senaryosu)
  { sira: 1, eposta: "fatma@mhrs-demo.local" }, // Fatma Kara (yedek liste senaryosu)
  { sira: 4, eposta: "demo5@mhrs-demo.local" }, // 5. sentetik hasta (testler)
  { sira: 5, eposta: "demo6@mhrs-demo.local" }, // 6. sentetik hasta (testler)
];

/** E-posta ile mevcut auth kullanıcı kimliğini bulur (sayfalı). */
async function kullaniciIdBul(eposta: string): Promise<string | null> {
  const admin = supabaseAdmin();
  let sayfa = 1;
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({ page: sayfa, perPage: 500 });
    if (error || !data) return null;
    const bulundu = data.users.find((u) => u.email === eposta);
    if (bulundu) return bulundu.id;
    if (data.users.length < 500) return null;
    sayfa++;
  }
}

async function main() {
  const admin = supabaseAdmin();
  console.log("═════════════════════════════════════════");
  console.log(" MHRS-AI · Demo Hesapları (idempotent)");
  console.log("═════════════════════════════════════════");

  for (const hesap of HESAPLAR) {
    const { data: hastalar } = await admin
      .from("hastalar")
      .select("id, ad, soyad, auth_user_id")
      .order("id")
      .range(hesap.sira, hesap.sira);
    const hasta = hastalar?.[0] as
      | { id: number; ad: string; soyad: string; auth_user_id: string | null }
      | undefined;
    if (!hasta) {
      console.log(`✗ sira=${hesap.sira}: hasta bulunamadı (npm run sentetik)`);
      continue;
    }

    // Bağlantı zaten geçerli mi?
    if (hasta.auth_user_id) {
      const { data: kontrol } = await admin.auth.admin.getUserById(hasta.auth_user_id);
      if (kontrol?.user) {
        console.log(`✓ ${hasta.ad} ${hasta.soyad} → ${kontrol.user.email} (hazır)`);
        continue;
      }
    }

    // Kullanıcıyı bul ya da oluştur
    let uid = await kullaniciIdBul(hesap.eposta);
    if (!uid) {
      const { data: yeni, error } = await admin.auth.admin.createUser({
        email: hesap.eposta,
        password: PAROLA,
        email_confirm: true,
      });
      if (error || !yeni?.user) {
        console.log(`✗ ${hesap.eposta}: ${error?.message}`);
        continue;
      }
      uid = yeni.user.id;
    }

    // Bu kullanıcı eski bir bağlantıdaysa önce çöz (çift bağlantı guard)
    await admin.from("hastalar").update({ auth_user_id: null }).eq("auth_user_id", uid);

    const { error: baglamaHatasi } = await admin
      .from("hastalar")
      .update({ auth_user_id: uid })
      .eq("id", hasta.id);
    if (baglamaHatasi) {
      console.log(`✗ bağlama (${hasta.ad}): ${baglamaHatasi.message}`);
      continue;
    }
    console.log(`✓ ${hasta.ad} ${hasta.soyad} → ${hesap.eposta}`);
  }

  console.log(`\nParola (tümü): ${PAROLA} — yalnız demo, üretimde kullanmayın.`);
}

main().catch((hata: unknown) => {
  console.error("❌ Demo hesapları başarısız:", hata instanceof Error ? hata.message : hata);
  process.exit(1);
});
