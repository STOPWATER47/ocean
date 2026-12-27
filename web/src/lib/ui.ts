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
    hex: "var(--accent)",
    text: "text-accent",
    bg: "bg-accent/10",
    border: "border-accent/30",
  },
  medium: {
    label: "Medium",
    short: "MED",
    hex: "var(--warning)",
    text: "text-warning",
    bg: "bg-warning/10",
    border: "border-warning/30",
  },
  high: {
    label: "High",
    short: "HIGH",
    hex: "var(--high)",
    text: "text-high",
    bg: "bg-high/10",
    border: "border-high/30",
  },
  critical: {
    label: "Critical",
    short: "CRIT",
    hex: "var(--danger)",
    text: "text-danger",
    bg: "bg-danger/10",
    border: "border-danger/30",
  },
};

export const priorityMeta: Record<
  Priority,
  { label: string; hint: string; text: string; bg: string; border: string; dot: string }
> = {
  P0: {
    label: "P0",
    hint: "Act now",
    text: "text-danger",
    bg: "bg-danger/10",
    border: "border-danger/30",
    dot: "bg-danger",
  },
  P1: {
    label: "P1",
    hint: "Within 48h",
    text: "text-high",
    bg: "bg-high/10",
    border: "border-high/30",
    dot: "bg-high",
  },
  P2: {
    label: "P2",
    hint: "Within 7 days",
    text: "text-warning",
    bg: "bg-warning/10",
    border: "border-warning/30",
    dot: "bg-warning",
  },
  P3: {
    label: "P3",
    hint: "Monitor",
    text: "text-accent",
    bg: "bg-accent/10",
    border: "border-accent/30",
    dot: "bg-accent",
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
        text: "text-success",
        bg: "bg-success/10",
        border: "border-success/30",
      };
    case "poor":
      return {
        label: "Poor",
        text: "text-danger",
        bg: "bg-danger/10",
        border: "border-danger/30",
      };
    default:
      return {
        label: "Partial",
        text: "text-warning",
        bg: "bg-warning/10",
        border: "border-warning/30",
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
