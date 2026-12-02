// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 4 — Chatbot sohbet penceresi (yer tutucu)
//
// TODO:
//   - "use client" ile mesaj listesi + giriş kutusu
//   - Gönderilen mesaj POST /api/... ile sohbet_mesajlari tablosuna yazılır
//     (oturum_kimligi her sayfa yüklemesinde uuid ile üretilir)
//   - Asistan yanıtı: önce triyaj → branş → boş slot → randevu akışı (Modül 2→3→4)
// ─────────────────────────────────────────────────────────────────────────────

export default function SohbetPenceresi() {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">
      Sohbet penceresi (Modül 4) burada geliştirilecek.
    </div>
  );
}
