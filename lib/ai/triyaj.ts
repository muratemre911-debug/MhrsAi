// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 2 — Akıllı Semptom Analizi ve Poliklinik Yönlendirme (AI Triyaj)
//
// Plan:
//   1. v1 "kural tabanlı": anahtar kelime sözlüğü ile branş eşleştirme
//      (göğüs/sıkışma/kararma → Kardiyoloji, vurma/baş ağrısı → Nöroloji...)
//      + acil kalıpları ("şiddetli göğüs ağrısı", "sol kolum uyuştu") → 'acil'
//   2. v2 (opsiyonel): LLM API'siyle sınıflandırma veya küçük bir TF-IDF modeli
//   3. Sonuç her çağrıda semptom_analizleri tablosuna kaydedilir (denetim için)
// ─────────────────────────────────────────────────────────────────────────────

export type Aciliyet = "normal" | "yuksek" | "acil";

export interface TriyajSonucu {
  onerilenBransAdi: string;
  onerilenBransId: number | null;
  aciliyet: Aciliyet;
  guvenSkoru: number; // 0.0 – 1.0
  /** aciliyet='acil' ise dolu gelir: "Lütfen randevu beklemeyin, en yakın Acil Servise gidin!" */
  acilUyariMetni?: string;
}

export function semptomAnalizEt(_sikayetMetni: string): TriyajSonucu {
  throw new Error(
    "Modül 2 (AI triyaj) henüz uygulanmadı — bkz. lib/ai/triyaj.ts plan notu",
  );
}
