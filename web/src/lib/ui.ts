import type {
  DataQuality,
  Owner,
  Priority,
  SeverityLevel,
  SurfaceType,
} from "@/lib/types";

export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

export const severityMeta: Record<
  SeverityLevel,
  { label: string; short: string; hex: string; text: string; bg: string; border: string }
> = {
  low: {
    label: "Low",
    short: "LOW",
    hex: "#5eead4",
    text: "text-teal-200",
    bg: "bg-teal-400/10",
    border: "border-teal-300/25",
  },
  medium: {
    label: "Medium",
    short: "MED",
    hex: "#fbbf24",
    text: "text-amber-200",
    bg: "bg-amber-400/10",
    border: "border-amber-300/25",
  },
  high: {
    label: "High",
    short: "HIGH",
    hex: "#fb923c",
    text: "text-orange-200",
    bg: "bg-orange-400/10",
    border: "border-orange-300/25",
  },
  critical: {
    label: "Critical",
    short: "CRIT",
    hex: "#fb7185",
    text: "text-rose-200",
    bg: "bg-rose-400/10",
    border: "border-rose-300/25",
  },
};

export const priorityMeta: Record<
  Priority,
  { label: string; hint: string; text: string; bg: string; border: string; dot: string }
> = {
  P0: {
    label: "P0",
    hint: "Act now",
    text: "text-rose-200",
    bg: "bg-rose-400/10",
    border: "border-rose-300/30",
    dot: "bg-rose-400",
  },
  P1: {
    label: "P1",
    hint: "Within 48h",
    text: "text-orange-200",
    bg: "bg-orange-400/10",
    border: "border-orange-300/30",
    dot: "bg-orange-400",
  },
  P2: {
    label: "P2",
    hint: "Within 7 days",
    text: "text-amber-200",
    bg: "bg-amber-400/10",
    border: "border-amber-300/30",
    dot: "bg-amber-400",
  },
  P3: {
    label: "P3",
    hint: "Monitor",
    text: "text-teal-200",
    bg: "bg-teal-400/10",
    border: "border-teal-300/30",
    dot: "bg-teal-400",
  },
};

export const surfaceMeta: Record<SurfaceType, string> = {
  water: "Water",
  shore: "Shore",
  unknown: "Unknown",
};

export const ownerMeta: Record<Owner, string> = {
  admin: "Coordinator",
  ranger: "Ranger / field",
  specialist: "Specialist",
  citizen: "Volunteer",
};

export const classHex: Record<string, string> = {
  Net: "#fb7185",
  "PET bottle": "#38bdf8",
  "Polystyrene/Styrofoam": "#fbbf24",
  Buoy: "#34d399",
  Other: "#a1a1aa",
};

export function classColor(name: string): string {
  return classHex[name] ?? "#a1a1aa";
}

export function qualityMeta(quality: DataQuality | undefined): {
  label: string;
  text: string;
  bg: string;
  border: string;
} {
  switch (quality?.status) {
    case "good":
      return {
        label: "Good",
        text: "text-emerald-200",
        bg: "bg-emerald-400/10",
        border: "border-emerald-300/25",
      };
    case "poor":
      return {
        label: "Poor",
        text: "text-rose-200",
        bg: "bg-rose-400/10",
        border: "border-rose-300/25",
      };
    default:
      return {
        label: "Partial",
        text: "text-amber-200",
        bg: "bg-amber-400/10",
        border: "border-amber-300/25",
      };
  }
}

export function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatElapsed(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatPercent(value: number, digits = 0): string {
  return `${(value * 100).toFixed(digits)}%`;
}
