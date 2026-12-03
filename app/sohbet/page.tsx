import SohbetPenceresi from "@/components/chatbot/SohbetPenceresi";

export const metadata = { title: "AI Asistan" };

export default function SohbetSayfasi() {
  return (
    <main className="mx-auto max-w-7xl px-4 pt-6 pb-8 sm:px-6">
      <SohbetPenceresi />
    </main>
  );
}
