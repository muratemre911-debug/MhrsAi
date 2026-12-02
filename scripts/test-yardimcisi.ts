/**
 * Test yardımcıları — gerçek kimlik doğrulama sonrası route testleri için.
 * Oturum: REST auth → Bearer JWT; makine yolu: CRON_SECRET.
 */
import { config } from "dotenv";
config({ path: ".env.local" });

export const DEMO_PAROLA = "Demo1234!";

/** REST auth ile giriş yapar → access_token (route'lara Bearer JWT olarak verilir) */
export async function girisTokeni(eposta: string, parola: string = DEMO_PAROLA): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) throw new Error("Supabase ortam değişkenleri eksik");

  const yanit = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: anon },
    body: JSON.stringify({ email: eposta, password: parola }),
  });
  const veri = (await yanit.json()) as {
    access_token?: string;
    error_description?: string;
    msg?: string;
  };
  if (!yanit.ok || !veri.access_token) {
    throw new Error(
      `Giriş başarısız (${eposta}): ${veri.error_description ?? veri.msg ?? `HTTP ${yanit.status}`}`,
    );
  }
  return veri.access_token;
}

/** Oturum başlıkları (Bearer JWT) */
export function oturumBasliklari(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` };
}

/** Makine başlıkları (kanal webhook / cron / personel: CRON_SECRET) */
export function makineBasliklari(): Record<string, string> {
  return { authorization: `Bearer ${process.env.CRON_SECRET ?? ""}` };
}

/** JSON Request üretici (başlıklarla) */
export function jsonIstek(url: string, govde: object, basliklar: Record<string, string> = {}): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...basliklar },
    body: JSON.stringify(govde),
  });
}
