import SohbetPenceresi from "@/components/chatbot/SohbetPenceresi";

export const metadata = { title: "Sohbet Asistanı" };

export default function SohbetSayfasi() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">MHRS-AI Asistan</h1>
        <p className="mt-1 text-sm text-slate-600">
          Şikayetinizi yazın; doğru branşa yönlendirilin. Modül 4 ile bu diyaloğa
          randevu alma ve teyit adımları da eklenecek.
        </p>
      </header>

      <SohbetPenceresi />
    </main>
  );
}
