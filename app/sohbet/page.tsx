export const metadata = { title: "Sohbet Asistanı" };

export default function SohbetSayfasi() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">MHRS-AI Asistan</h1>
        <p className="mt-1 text-sm text-slate-600">
          Şikayetinizi yazın; doğru branşa yönlendirilin, randevunuzu sohbetle alın.
        </p>
      </header>

      {/* TODO (Modül 4): <SohbetPenceresi /> buraya monte edilecek.
          - Mesajlar sohbet_mesajlari tablosuna yazılacak (oturum_kimligi ile)
          - Yanıtlar app/api/triyaj + app/api/randevu uçlarından gelecek
          - Bildirim tercihi hastalar.tercih_edilen_kanal'dan okunacak */}
      <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-500">
        <p>
          Chatbot arayüzü (Modül 4) burada geliştirilecek.
          <br />
          <span className="text-sm">
            Yer tutucu sayfa — diyalog motoru eklendiğinde bu alan
            <code className="mx-1 rounded bg-slate-100 px-1">
              components/chatbot/SohbetPenceresi.tsx
            </code>
            bileşenini gösterecek.
          </span>
        </p>
      </div>
    </main>
  );
}
