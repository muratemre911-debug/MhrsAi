import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Server Component ve Route Handler içinde kullanım.
 * Anon anahtarla çalışır → RLS politikaları uygulanır.
 */
export function supabaseSunucu() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonAnahtar = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonAnahtar) {
    throw new Error(
      "Supabase ortam değişkenleri eksik — .env.local.example dosyasını inceleyin.",
    );
  }

  return createClient<Database>(url, anonAnahtar);
}
