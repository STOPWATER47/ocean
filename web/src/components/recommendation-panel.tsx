"use client";

import { useState } from "react";
import {
  ArrowRight,
  Check,
  Clock3,
  Compass,
  Copy,
  Cpu,
  FileJson,
  ListChecks,
  Loader2,
  MapPin,
  Recycle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Users,
  Wrench,
} from "lucide-react";
import type { NormalizedRecommendation } from "@/lib/types";
import {
  cx,
  formatElapsed,
  ownerMeta,
  priorityMeta,
  qualityMeta,
} from "@/lib/ui";

interface RecommendationPanelProps {
  recommendation: NormalizedRecommendation | null;
  isRecommending: boolean;
  elapsed: number;
  canGenerate: boolean;
  onGenerate: () => void;
  onRegenerate: () => void;
  hasDetection: boolean;
}

export function RecommendationPanel({
  recommendation,
  isRecommending,
  elapsed,
  canGenerate,
  onGenerate,
  onRegenerate,
  hasDetection,
}: RecommendationPanelProps) {
  const [copied, setCopied] = useState(false);

  async function copyJson() {
    if (!recommendation) return;
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(recommendation, null, 2),
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  if (isRecommending) {
    return (
      <section className="panel overflow-hidden">
        <div className="border-b border-line px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2 label">
            <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
            Step 03 · Recommendation
          </div>
        </div>
        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-accent/25 bg-accent/10">
              <Loader2 className="size-5 animate-spin text-accent" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="text-base font-semibold">
                  Drafting recommendation…
                </h3>
                <span className="font-mono text-xs text-accent" aria-live="polite">
                  {formatElapsed(elapsed)}
                </span>
              </div>
              <p className="mt-1 text-sm leading-6 text-muted">
                The vision model is reading the annotated image, detections and severity to
                build a reviewable JSON.
              </p>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-canvas">
                <div className="h-full w-1/2 animate-soft-pulse rounded-full bg-accent" />
              </div>
              <p className="mt-3 text-xs leading-5 text-faint">
                On CPU this usually takes 2–4 minutes. You can leave the tab open;
                later calls reuse the saved result.
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (!recommendation) {
    return (
      <section className="panel overflow-hidden">
        <div className="border-b border-line px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2 label">
            <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
            Step 03 · Recommendation
          </div>
        </div>
        <div className="p-5 sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-panel-raised">
                <Sparkles className="size-5 text-accent" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-base font-semibold">
                  Detection and severity are ready
                </h3>
                <p className="mt-1 max-w-xl text-sm leading-6 text-muted">
                  {hasDetection
                    ? "Generate a cleanup recommendation from the annotated image, detections and severity. The model only proposes; a human approves."
                    : "No detections yet. The pipeline will return a “recheck” recommendation instead of letting the model invent counts."}
                </p>
                <p className="mt-2 text-xs text-faint">
                  Local vision model · usually 2–4 min on CPU
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGenerate}
              disabled={!canGenerate}
              className="btn-primary shrink-0"
            >
              Generate recommendation
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    );
  }

  const priority = priorityMeta[recommendation.priority] ?? priorityMeta.P3;
  const quality = qualityMeta(recommendation.data_quality);
  const isFallback = recommendation.engine === "fallback";
  const noDetection = recommendation.model === "no-detection";

  return (
    <section className="panel overflow-hidden animate-fade-up">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
        <div>
          <div className="flex items-center gap-2 label">
            <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
            Step 03 · Recommendation
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span
              className={cx(
                "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold",
                priority.bg,
                priority.border,
                priority.text,
              )}
            >
              <span className={cx("size-1.5 rounded-full", priority.dot)} />
              {priority.label}
              <span className="font-normal opacity-80">{priority.hint}</span>
            </span>
            {isFallback ? (
              <span className="chip border-amber-300/25 text-amber-200">
                <TriangleAlert className="size-3" aria-hidden="true" />
                Fallback template
              </span>
            ) : (
              <span className="chip">
                <Cpu className="size-3" aria-hidden="true" />
                {recommendation.model ?? "vision model"}
              </span>
            )}
            {noDetection && (
              <span className="chip border-rose-300/25 text-rose-200">
                No detections
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={copyJson}
            className="btn-ghost"
            aria-label="Copy recommendation JSON"
          >
            {copied ? (
              <Check className="size-3.5 text-emerald-300" aria-hidden="true" />
            ) : (
              <Copy className="size-3.5" aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy JSON"}
          </button>
          <button
            type="button"
            onClick={onRegenerate}
            className="icon-button"
            title="Regenerate recommendation"
            aria-label="Regenerate recommendation"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="space-y-6 p-5 sm:p-6">
        <div className="rounded-xl border border-line bg-canvas/60 p-4">
          <div className="label">Summary</div>
          <p className="mt-2 text-sm leading-7 text-ink">
            {recommendation.summary || "No summary from the model."}
          </p>
          {recommendation.priority_reason && (
            <p className="mt-3 border-l-2 border-accent/40 pl-3 text-sm leading-6 text-muted">
              {recommendation.priority_reason}
            </p>
          )}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-line bg-panel-raised/60 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink">
              <Compass className="size-4 text-accent" aria-hidden="true" />
              Spatial distribution
            </div>
            <p className="mt-2 text-sm leading-6 text-muted">
              {recommendation.spatial_summary ||
                "The model did not describe the spatial distribution."}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-panel-raised/60 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink">
              <ListChecks className="size-4 text-accent" aria-hidden="true" />
              Why this severity?
            </div>
            <p className="mt-2 text-sm leading-6 text-muted">
              {recommendation.severity?.reason ||
                "Kept the severity engine level."}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(recommendation.severity?.factors ?? []).slice(0, 6).map((factor) => (
                <span key={factor} className="chip font-mono text-[10px]">
                  {factor}
                </span>
              ))}
            </div>
          </div>
        </div>

        {recommendation.hotspots.length > 0 && (
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-ink">
              <MapPin className="size-4 text-accent" aria-hidden="true" />
              Priority hotspots
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {recommendation.hotspots.map((hotspot, index) => (
                <div
                  key={`${hotspot.zone}-${index}`}
                  className="rounded-xl border border-line bg-panel-raised/50 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{hotspot.zone}</span>
                    <span className="font-mono text-[10px] text-faint">
                      {hotspot.detection_ids.length} ID
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    {hotspot.description}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {hotspot.detection_ids.map((id) => (
                      <span key={id} className="chip font-mono text-[10px]">
                        {id}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-ink">
            <ListChecks className="size-4 text-accent" aria-hidden="true" />
            Recommended actions
          </div>
          <ol className="space-y-3">
            {recommendation.recommended_actions.map((action) => (
              <li
                key={`${action.order}-${action.action}`}
                className="relative rounded-xl border border-line bg-canvas/50 p-4 pl-14"
              >
                <span className="absolute top-4 left-4 grid size-7 place-items-center rounded-full border border-accent/25 bg-accent/10 font-mono text-xs font-semibold text-accent">
                  {action.order}
                </span>
                <p className="text-sm leading-6 text-ink">{action.action}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="chip">
                    <Users className="size-3" aria-hidden="true" />
                    {ownerMeta[action.owner] ?? action.owner}
                  </span>
                  <span className="chip">
                    <Clock3 className="size-3" aria-hidden="true" />
                    Within {action.within_hours}h
                  </span>
                </div>
              </li>
            ))}
            {recommendation.recommended_actions.length === 0 && (
              <li className="rounded-xl border border-line bg-canvas/50 p-4 text-sm text-muted">
                No actions proposed.
              </li>
            )}
          </ol>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-line bg-panel-raised/50 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Wrench className="size-4 text-accent" aria-hidden="true" />
              Equipment
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {recommendation.equipment.length > 0 ? (
                recommendation.equipment.map((item) => (
                  <span key={item} className="chip">
                    {item}
                  </span>
                ))
              ) : (
                <span className="text-sm text-muted">None proposed.</span>
              )}
            </div>
          </div>
          <div className="rounded-xl border border-line bg-panel-raised/50 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <ShieldCheck className="size-4 text-accent" aria-hidden="true" />
              Safety
            </div>
            <ul className="mt-3 space-y-2">
              {recommendation.safety_notes.map((note) => (
                <li key={note} className="flex gap-2 text-sm leading-6 text-muted">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent/70" />
                  {note}
                </li>
              ))}
              {recommendation.safety_notes.length === 0 && (
                <li className="text-sm text-muted">No safety notes.</li>
              )}
            </ul>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-line bg-panel-raised/50 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <MapPin className="size-4 text-accent" aria-hidden="true" />
              Access
            </div>
            <p className="mt-2 text-sm leading-6 text-muted">
              {recommendation.access_notes || "No access notes."}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-panel-raised/50 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Recycle className="size-4 text-accent" aria-hidden="true" />
              Sorting / recycling
            </div>
            <p className="mt-2 text-sm leading-6 text-muted">
              {recommendation.recycling_notes || "No recycling notes."}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-line bg-panel-raised/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <TriangleAlert className="size-4 text-amber-300" aria-hidden="true" />
              Data quality
              <span
                className={cx(
                  "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                  quality.bg,
                  quality.border,
                  quality.text,
                )}
              >
                {quality.label}
              </span>
            </div>
            {recommendation.data_quality?.needs_human_review && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-200">
                <TriangleAlert className="size-3.5" aria-hidden="true" />
                Needs human review
              </span>
            )}
          </div>
          {(recommendation.data_quality?.issues ?? []).length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {recommendation.data_quality.issues.map((issue) => (
                <li key={issue} className="text-sm leading-6 text-muted">
                  {issue}
                </li>
              ))}
            </ul>
          )}
          {recommendation.uncertainties.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <div className="label">Uncertainties</div>
              <ul className="mt-2 space-y-1.5">
                {recommendation.uncertainties.map((item) => (
                  <li key={item} className="text-sm leading-6 text-muted">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {recommendation.evidence_detection_ids.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-faint">
                Evidence:
              </span>
              {recommendation.evidence_detection_ids.map((id) => (
                <span key={id} className="chip font-mono text-[10px]">
                  {id}
                </span>
              ))}
            </div>
          )}
        </div>

        <details className="group rounded-xl border border-line bg-canvas/40">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-xs font-medium text-muted transition hover:text-ink">
            <span className="inline-flex items-center gap-2">
              <FileJson className="size-4" aria-hidden="true" />
              Raw JSON
            </span>
            <span className="font-mono text-[10px] text-faint">
              {recommendation.engine ?? "local"} ·{" "}
              {recommendation.latency_ms
                ? `${(recommendation.latency_ms / 1000).toFixed(1)}s`
                : "cached"}
            </span>
          </summary>
          <pre className="max-h-80 overflow-auto border-t border-line p-4 font-mono text-[11px] leading-5 text-muted">
            {JSON.stringify(recommendation, null, 2)}
          </pre>
        </details>
      </div>
    </section>
  );
}
