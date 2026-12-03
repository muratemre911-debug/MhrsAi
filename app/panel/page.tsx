import PanelIstemci from "@/components/panel/PanelIstemci";
import { istatistikTopla, type IstatistikPaketi } from "@/lib/istatistik";
import { AlertTriangleIcon } from "@/components/ui/Ikonlar";

export const dynamic = "force-dynamic";
export const metadata = { title: "Yönetim Paneli" };

export default async function PanelSayfasi() {
  let veri: IstatistikPaketi | null = null;
  let hata: string | null = null;

  try {
    veri = await istatistikTopla();
  } catch (e) {
    hata = e instanceof Error ? e.message : "bilinmeyen hata";
  }

  if (!veri) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="glass-elevated rounded-[30px] border border-rose-400/40 p-8">
          <div className="flex items-center gap-3 text-rose-300">
            <AlertTriangleIcon className="h-6 w-6" />
            <h1 className="text-xl font-bold text-ink-primary">
              İstatistikler Okunamadı
            </h1>
          </div>
          <p className="mt-3 text-sm text-rose-200">{hata}</p>
          <p className="mt-2 text-xs text-ink-muted">
            Lütfen <code className="rounded bg-white/10 px-1.5 py-0.5">.env.local</code>{" "}
            ortam değişkenlerini ve veritabanı şemasını kontrol edin.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 pt-6 pb-10 sm:px-6">
      <PanelIstemci baslangicVerisi={veri} />
    </main>
  );
}
