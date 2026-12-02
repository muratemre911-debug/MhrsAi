import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * ⚠️ SERVİS ROLÜ İSTEMCİSİ — RLS'i bypass eder.
 *
 * Yalnızca güvenilir sunucu kodunda kullanın:
 *   - cron job'ları (hatırlatma, yedek doldurma)
 *   - yedek liste atama motoru (başka hastaların kayıtlarını taramak gerekir)
 *
 * Bu anahtar ASLA NEXT_PUBLIC_ önekli değişkende tutulmaz.
 */
export function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const servisAnahtari = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !servisAnahtari) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY eksik — cron/yedek motoru sunucu tarafında çalışmalı.",
    );
  }

  return createClient<Database>(url, servisAnahtari, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
