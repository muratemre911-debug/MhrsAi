import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";

/**
 * Next 16 Proxy (eski adıyla middleware) — Supabase oturum çerezlerini
 * her istekte tazeler. Kimlik doğrulama DENETİMİ burada yapılmaz
 * ("optimistic" değil, yetkilendirme route/server katmanındadır);
 * yalnızca token yenileme işi görür.
 */

export async function proxy(istek: NextRequest) {
  let yanit = NextResponse.next({ request: istek });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return yanit;

  const sb = createServerClient<Database>(url, anon, {
    cookies: {
      getAll() {
        return istek.cookies.getAll();
      },
      setAll(cerezler) {
        cerezler.forEach(({ name, value }) => istek.cookies.set(name, value));
        yanit = NextResponse.next({ request: istek });
        cerezler.forEach(({ name, value, options }) =>
          yanit.cookies.set(name, value, options),
        );
      },
    },
  });

  // Oturumu tazele (getUser tokenı da doğrular)
  await sb.auth.getUser();

  return yanit;
}

export const config = {
  // Statik dosyaları ve API dışı yolları taramamak için tüm sayfa isteklerinde çalış
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
