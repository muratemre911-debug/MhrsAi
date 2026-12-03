export default function OrtamArkaPlani() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Ambient spatial aurora orbs */}
      <div
        className="animate-aurora-1 absolute -top-[18%] -left-[12%] h-[58vw] w-[58vw] max-h-[760px] max-w-[760px] rounded-full blur-[110px]"
        style={{
          background:
            "radial-gradient(circle at 35% 35%, var(--orb-1), transparent 70%)",
        }}
      />
      <div
        className="animate-aurora-2 absolute -top-[10%] -right-[14%] h-[52vw] w-[52vw] max-h-[700px] max-w-[700px] rounded-full blur-[120px]"
        style={{
          background:
            "radial-gradient(circle at 60% 40%, var(--orb-2), transparent 72%)",
        }}
      />
      <div
        className="animate-aurora-3 absolute -bottom-[22%] left-[14%] h-[54vw] w-[54vw] max-h-[740px] max-w-[740px] rounded-full blur-[125px]"
        style={{
          background:
            "radial-gradient(circle at 50% 50%, var(--orb-3), transparent 72%)",
        }}
      />
      <div
        className="animate-aurora-1 absolute bottom-[8%] -right-[8%] h-[40vw] w-[40vw] max-h-[540px] max-w-[540px] rounded-full blur-[115px]"
        style={{
          background:
            "radial-gradient(circle at 50% 50%, var(--orb-4), transparent 70%)",
        }}
      />

      {/* Subtle architectural perspective grid */}
      <div
        className="absolute inset-0 opacity-[0.045]"
        style={{
          backgroundImage:
            "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
          backgroundSize: "72px 72px",
          maskImage:
            "radial-gradient(ellipse 80% 65% at 50% 20%, #000 35%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 80% 65% at 50% 20%, #000 35%, transparent 100%)",
        }}
      />

      {/* Subtle SVG noise grain for tactile frosted glass */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.025] mix-blend-overlay">
        <filter id="mhrs-spatial-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.82"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <rect width="100%" height="100%" filter="url(#mhrs-spatial-grain)" />
      </svg>
    </div>
  );
}
