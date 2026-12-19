"use client";

import { CheckCircle2, Circle, ImageIcon, Loader2 } from "lucide-react";
import { historyThumbUrl } from "@/lib/api";
import type { HistoryItem } from "@/lib/types";
import { cx, formatDate, surfaceMeta } from "@/lib/ui";

interface HistoryListProps {
  items: HistoryItem[];
  activeId: string | null;
  loading: boolean;
  compact?: boolean;
  onSelect: (id: string) => void;
}

export function HistoryList({
  items,
  activeId,
  loading,
  compact = false,
  onSelect,
}: HistoryListProps) {
  if (loading && items.length === 0) {
    return (
      <div className="flex items-center gap-2 px-2 py-6 text-xs text-muted">
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        Loading history…
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-line px-3 py-5 text-center text-xs leading-5 text-faint">
        No observations yet.
        <br />
        Your first image will appear here.
      </div>
    );
  }

  if (compact) {
    return (
      <div className="flex max-w-full gap-3 overflow-x-auto pb-1">
        {items.map((item) => (
          <button
            key={item.observation_id}
            type="button"
            onClick={() => onSelect(item.observation_id)}
            aria-current={activeId === item.observation_id ? "true" : undefined}
            className={cx(
              "flex w-56 shrink-0 items-center gap-2.5 rounded-xl border p-2 text-left transition",
              activeId === item.observation_id
                ? "border-accent/40 bg-accent/10"
                : "border-line bg-panel-raised/60 hover:border-line-strong",
            )}
          >
            <Thumb item={item} size="size-10" />
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold">
                {item.segment_id}
              </span>
              <span className="mt-0.5 block truncate text-[10px] text-faint">
                {surfaceMeta[item.surface_type]} · {formatDate(item.created_at)}
              </span>
            </span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {items.map((item) => (
        <button
          key={item.observation_id}
          type="button"
          onClick={() => onSelect(item.observation_id)}
          aria-current={activeId === item.observation_id ? "true" : undefined}
          className={cx(
            "group flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition",
            activeId === item.observation_id
              ? "border-accent/40 bg-accent/10"
              : "border-transparent hover:border-line hover:bg-panel-raised/70",
          )}
        >
          <Thumb item={item} size="size-11" />
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold">
                {item.segment_id}
              </span>
              <span className="flex shrink-0 items-center gap-1">
                <StatusDot
                  done={item.has_detection}
                  label={item.has_detection ? "Detected" : "Not detected"}
                />
                <StatusDot
                  done={item.has_recommendation}
                  label={item.has_recommendation ? "Recommended" : "No recommendation"}
                />
              </span>
            </span>
            <span className="mt-0.5 block truncate text-[10px] text-faint">
              {surfaceMeta[item.surface_type]} · {formatDate(item.created_at)}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

function Thumb({ item, size }: { item: HistoryItem; size: string }) {
  return (
    <span
      className={cx(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-canvas",
        size,
      )}
    >
      <ImageIcon className="size-4 text-faint" aria-hidden="true" />
      {/* API images are arbitrary local URLs; a plain img avoids remote host config. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={historyThumbUrl(item)}
        alt=""
        loading="lazy"
        className="absolute inset-0 size-full object-cover"
        onError={(event) => {
          event.currentTarget.style.display = "none";
        }}
      />
    </span>
  );
}

function StatusDot({ done, label }: { done: boolean; label: string }) {
  return done ? (
    <CheckCircle2
      className="size-3 text-emerald-300"
      aria-label={label}
    />
  ) : (
    <Circle className="size-3 text-faint" aria-label={label} />
  );
}
