import type { SeverityLevel } from "@/lib/types";
import { severityMeta } from "@/lib/ui";

interface SeverityGaugeProps {
  score: number;
  level: SeverityLevel;
  size?: number;
}

export function SeverityGauge({ score, level, size = 176 }: SeverityGaugeProps) {
  const meta = severityMeta[level];
  const radius = 66;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const dash = (clamped / 100) * circumference;
  const ticks = Array.from({ length: 12 });

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      aria-label={`Severity ${Math.round(clamped)} out of 100, ${meta.label}`}
    >
      <svg
        viewBox="0 0 160 160"
        className="size-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="10"
        />
        <circle
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          stroke={meta.hex}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference - dash}`}
          className="transition-[stroke-dasharray] duration-700 ease-out"
        />
        {ticks.map((_, index) => {
          const angle = (index / ticks.length) * 360;
          return (
            <line
              key={angle}
              x1="80"
              y1="8"
              x2="80"
              y2="13"
              stroke="rgba(233,247,247,0.22)"
              strokeWidth="1.5"
              strokeLinecap="round"
              transform={`rotate(${angle} 80 80)`}
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className="font-mono text-[2.6rem] leading-none font-semibold tracking-tight"
          style={{ color: meta.hex }}
        >
          {Math.round(clamped)}
        </span>
        <span className="mt-1 font-mono text-[10px] tracking-[0.2em] text-muted">
          / 100
        </span>
        <span
          className="mt-2 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] uppercase"
          style={{
            color: meta.hex,
            backgroundColor: `${meta.hex}14`,
            border: `1px solid ${meta.hex}33`,
          }}
        >
          {meta.short}
        </span>
      </div>
    </div>
  );
}
