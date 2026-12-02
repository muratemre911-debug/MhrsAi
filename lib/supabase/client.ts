import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Tarayıcı istemcisi — @supabase/ssr ile oturum çerezleri sunucuyla uyumlu.
 * (Auth girişleri, chatbot arayüzü, RLS'e tabi veri okuma)
 *
 * Not: Modül düzeyinde TEK ÖRNEK (GoTrueClient çoklu-örnek uyarısını önler).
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

  tekIstemci = createBrowserClient<Database>(url, anonAnahtar);
  return tekIstemci;
}
