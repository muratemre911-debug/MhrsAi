import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Tarayıcı (client component) için Supabase istemcisi — anon anahtarla çalışır,
 * RLS politikaları uygulanır.
 *
 * Not 1: İstemci modül düzeyinde TEK ÖRNEK olarak tutulur (GoTrueClient'ın
 *        "multiple instances" uyarısını önler; React Strict Mode çift efektte
 *        bile tek örnek kalır).
 * Not 2: Gerçek hasta kimlik doğrulaması eklendiğinde @supabase/ssr paketiyle
 *        cookie tabanlı istemciye geçilecek.
 */
let tekIstemci: SupabaseClient<Database> | null = null;

export function supabaseTarayici(): SupabaseClient<Database> {
  if (tekIstemci) return tekIstemci;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonAnahtar = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonAnahtar) {
    throw new Error(
      "Supabase ortam değişkenleri eksik — .env.local.example dosyasını inceleyin.",
    );
  }

  tekIstemci = createClient<Database>(url, anonAnahtar);
  return tekIstemci;
}
