import type { ReactNode } from "react";

export default function IstatistikKarti({
  baslik,
  deger,
  altBilgi,
  vurgu = false,
  ikon,
  rozet,
  ilerlemeYuzde,
}: {
  baslik: string;
  deger: string;
  altBilgi?: string;
  vurgu?: boolean;
  ikon?: ReactNode;
  rozet?: string;
  ilerlemeYuzde?: number;
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-[28px] p-6 transition duration-300 hover:-translate-y-0.5 ${
        vurgu ? "glass-elevated" : "glass-panel"
      }`}
    >
      {vurgu && (
        <div className="pointer-events-none absolute -top-14 -right-14 h-36 w-36 rounded-full bg-teal-400/25 blur-2xl" />
      )}

      <div className="relative flex items-start justify-between gap-3">
        <p className="text-xs leading-relaxed font-medium text-ink-secondary">
          {baslik}
        </p>
        {ikon && (
          <span className="glass-pill flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl">
            {ikon}
          </span>
        )}
      </div>

      <div className="relative mt-3 flex items-baseline gap-2.5">
        <p
          className={`text-4xl font-bold tracking-tight tabular-nums-clean ${
            vurgu ? "text-gradient-hero" : "text-ink-primary"
          }`}
        >
          {deger}
        </p>
        {rozet && (
          <span className="glass-subtle rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-teal-400">
            {rozet}
          </span>
        )}
      </div>

      {typeof ilerlemeYuzde === "number" && (
        <div className="relative mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-teal-400 via-sky-400 to-indigo-400"
            style={{ width: `${Math.min(100, Math.max(4, ilerlemeYuzde))}%` }}
          />
        </div>
      )}

      {altBilgi && (
        <p className="relative mt-2.5 text-xs text-ink-muted">{altBilgi}</p>
      )}
    </div>
  );
}
