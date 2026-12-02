/**
 * ─────────────────────────────────────────────────────────────────────────────
 * OTURUM YÖNETİMİ (gerçek kimlik doğrulama)
 *
 * İki taşıyıcı desteklenir:
 *   1. Bearer JWT (Authorization: Bearer <access_token>) — API istemcileri,
 *      testler, harici kanal webhook'ları
 *   2. Cookie oturumu (supabaseSunucu + @supabase/ssr) — tarayıcı
 *
 * Makine yolu (sunucudan sunucuya) ayrı bir anahtarla gelir:
 *   Authorization: Bearer CRON_SECRET — cron, yedek motoru, kanal webhook'ları
 *
 * Yetkilendirme modeli: "route doğrular, admin uygular" — güvenilir sunucu
 * kodu işlemleri service-role ile yapar; route önce oturum sahipliğini
 * doğrular. RLS, kullanıcı bağlamından gelecek her şeyi DB seviyesinde
 * kilitler (defense in depth).
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseSunucu } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";

export interface AktifHasta {
  id: number;
  ad: string;
  soyad: string;
  tercih_edilen_kanal: string;
}

export interface OturumBaglami {
  /** Oturum istemcisi (JWT/cookie) — RLS'e tabi */
  sb: SupabaseClient<Database>;
  uid: string | null;
  aktifHasta: AktifHasta | null;
  girisYapmis: boolean;
}

function ortam(): { url: string; anon: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    throw new Error("Supabase ortam değişkenleri eksik.");
  }
  return { url, anon };
}

/** Oturumu çözer: önce Bearer JWT, sonra cookie. Yoksa misafir. */
export async function oturum(istek?: Request): Promise<OturumBaglami> {
  const { url, anon } = ortam();

  // 1) Bearer taşıyıcı (JWT) — makine anahtarı (JWT olmayan) burada sessizce düşer
  const yetkiBasligi = istek?.headers.get("authorization");
  if (yetkiBasligi?.startsWith("Bearer ")) {
    const sb = createClient<Database>(url, anon, {
      global: { headers: { Authorization: yetkiBasligi } },
    });
    const { data } = await sb.auth.getUser();
    if (data.user) return baglamOlustur(sb, data.user.id);
  }

  // 2) Cookie oturumu (tarayıcı) — yalnız Next istek bağlamında;
  //    betik/test bağlamında (next/headers yok) sessizce misafire düşülür
  try {
    const sb = await supabaseSunucu();
    const { data } = await sb.auth.getUser();
    if (data.user) return baglamOlustur(sb, data.user.id);
    return { sb, uid: null, aktifHasta: null, girisYapmis: false };
  } catch {
    const sb = createClient<Database>(url, anon);
    return { sb, uid: null, aktifHasta: null, girisYapmis: false };
  }
}

/** Makine yolu: sunucudan sunucuya CRON_SECRET doğrulaması. */
export function makineSifresiDogrula(istek: Request): boolean {
  const gizli = process.env.CRON_SECRET;
  if (!gizli) return true; // anahtar tanımsızsa (geliştirme) izinli — prod'da zorunlu
  return istek.headers.get("authorization") === `Bearer ${gizli}`;
}

async function baglamOlustur(sb: SupabaseClient<Database>, uid: string): Promise<OturumBaglami> {
  // Hasta profilini admin ile çöz (RLS bağlamı gerektirmez)
  const admin = supabaseAdmin();
  const { data } = await admin
    .from("hastalar")
    .select("id, ad, soyad, tercih_edilen_kanal")
    .eq("auth_user_id", uid)
    .limit(1);
  const satir = (data ?? [])[0] as AktifHasta | undefined;
  return {
    sb,
    uid,
    aktifHasta: satir ?? null,
    girisYapmis: true,
  };
}
