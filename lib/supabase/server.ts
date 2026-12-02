import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Sunucu tarafı Supabase istemcisi — @supabase/ssr ile COOKIE TABANLI oturum.
 * Giriş yapmış kullanıcı için RLS "sahiplik" politikaları otomatik işler;
 * anonim isteklerde yalnız referans veri görünür.
 *
 * Dikkat: Next 16'da cookies() asenkron — bu fonksiyon AWAIT ile kullanılmalı.
 */
export async function supabaseSunucu(): Promise<SupabaseClient<Database>> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonAnahtar = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonAnahtar) {
    throw new Error(
      "Supabase ortam değişkenleri eksik — .env.local.example dosyasını inceleyin.",
    );
  }

  const cerezDeposu = await cookies();

  return createServerClient<Database>(url, anonAnahtar, {
    cookies: {
      getAll() {
        return cerezDeposu.getAll();
      },
      setAll(cerezler) {
        try {
          for (const { name, value, options } of cerezler) {
            cerezDeposu.set(name, value, options);
          }
        } catch {
          // Server Component bağlamında çerez yazılamaz — proxy.ts yeniler
        }
      },
    },
  });
}
