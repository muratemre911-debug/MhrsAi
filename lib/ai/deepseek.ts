/**
 * ─────────────────────────────────────────────────────────────────────────────
 * DeepSeek LLM İstemcisi — Modül 2 (AI Triyaj) ve Modül 4 (Chatbot) kullanır.
 *
 * Model: DeepSeek-V4.1-Flash ("deepseek-flash") — 1M bağlam penceresi,
 *        metin+görsel girdi, JSON modu destekli. (Doğrulandı ✅)
 *
 * DİKKAT: Model bir "reasoning" modelidir; yanıttan önce reasoning_content
 * üretir. Bu yüzden:
 *   - max_tokens bütçesi cömert tutulur (öntanımlı 1500)
 *   - hız gereken görevlerde effort:"low" kullanılır (öntanımlı)
 *   - yapılandırılmış çıktı için jsonModu:true → content saf JSON döner
 * ─────────────────────────────────────────────────────────────────────────────
 */

export type LlmRol = "system" | "user" | "assistant";

export interface LlmMesaj {
  rol: LlmRol;
  icerik: string;
}

export interface DeepseekSecenekler {
  /** true → response_format=json_object (Modül 2 triyajı için) */
  jsonModu?: boolean;
  /** "low" hız, "high"/"max" derinlik — öntanımlı "low" */
  effort?: "low" | "high" | "max";
  maxTokens?: number;
  sicaklik?: number;
  /** isteğin toplam süre sınırı (ms) — öntanımlı 20000 */
  zamanAsimiMs?: number;
}

export async function deepseekSohbet(
  mesajlar: LlmMesaj[],
  secenekler: DeepseekSecenekler = {},
): Promise<string> {
  const anahtar = process.env.DEEPSEEK_API_KEY;
  if (!anahtar) throw new Error("DEEPSEEK_API_KEY tanımlı değil (.env.local).");
  const model = process.env.DEEPSEEK_MODEL ?? "deepseek-flash";

  const yanit = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${anahtar}`,
    },
    body: JSON.stringify({
      model,
      messages: mesajlar.map((m) => ({ role: m.rol, content: m.icerik })),
      effort: secenekler.effort ?? "low",
      max_tokens: secenekler.maxTokens ?? 1500,
      temperature: secenekler.sicaklik ?? 0.2,
      ...(secenekler.jsonModu
        ? { response_format: { type: "json_object" } }
        : {}),
    }),
    signal: AbortSignal.timeout(secenekler.zamanAsimiMs ?? 20_000),
  });

  if (!yanit.ok) {
    throw new Error(
      `DeepSeek API hatası (${yanit.status}): ${(await yanit.text()).slice(0, 300)}`,
    );
  }

  const veri = (await yanit.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const icerik = veri.choices?.[0]?.message?.content;
  if (!icerik) {
    throw new Error(
      "DeepSeek boş yanıt döndürdü — reasoning bütçesi yetmedi olabilir (maxTokens artırın).",
    );
  }
  return icerik;
}

/** JSON modu yardımcısı: deepseekSohbet + JSON.parse + hata denetimi */
export async function deepseekJson<T>(
  mesajlar: LlmMesaj[],
  secenekler?: DeepseekSecenekler,
): Promise<T> {
  const metin = await deepseekSohbet(mesajlar, {
    ...secenekler,
    jsonModu: true,
  });
  return JSON.parse(metin) as T;
}
