import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Tarayıcı (client component) için Supabase istemcisi — anon anahtarla çalışır,
 * RLS politikaları uygulanır.
 *
 * Not: Gerçek hasta kimlik doğrulaması eklendiğinde bu dosya @supabase/ssr
 * paketiyle cookie tabanlı istemciye dönüştürülecek (anon anahtar aynı kalır).
 */
export function supabaseTarayici() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonAnahtar = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonAnahtar) {
    throw new Error(
      "Supabase ortam değişkenleri eksik — .env.local.example dosyasını inceleyin.",
    );
  }

  return createClient<Database>(url, anonAnahtar);
}
