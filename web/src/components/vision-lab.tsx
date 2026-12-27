"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
} from "react";
import {
  AlertTriangle,
  Check,
  ClipboardCopy,
  Eye,
  FileJson,
  Image as ImageIcon,
  Loader2,
  Play,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { ApiError, loadSample, visionTest } from "@/lib/api";
import type { HealthResponse, VisionTestResponse } from "@/lib/types";
import { cx, formatElapsed } from "@/lib/ui";

const DEFAULT_PROMPT =
  "Describe the marine litter visible in this image: which objects you can see, roughly how many, how they are distributed, and any access or safety risks a cleanup crew should know about. Do not invent objects that are not visible.";

const DETECT_PROMPT =
  "Find every piece of marine litter in this image: bottles, bags, foam, nets, buoys and fragments.";

const BOX_COLORS = [
  "#22d3ee",
  "#f472b6",
  "#facc15",
  "#4ade80",
  "#a78bfa",
  "#fb923c",
  "#f87171",
  "#60a5fa",
];

function boxColor(label: string): string {
  let hash = 0;
  for (let index = 0; index < label.length; index += 1) {
    hash = (hash * 31 + label.charCodeAt(index)) % 997;
  }
  return BOX_COLORS[hash % BOX_COLORS.length];
}

const SAMPLES = [
  { id: "water_01.jpg", label: "Water 01", hint: "Floating litter" },
  { id: "water_02.jpg", label: "Water 02", hint: "Water" },
  { id: "water_03.jpg", label: "Water 03", hint: "Wide shot" },
];

const TOKEN_CHOICES = [
  { value: 256, label: "256 · short" },
  { value: 512, label: "512 · normal" },
  { value: 1024, label: "1024 · long" },
];

function messageOf(error: unknown): string {
  if (error instanceof ApiError || error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

export function VisionLab({ health }: { health: HealthResponse | null }) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [sampleLoading, setSampleLoading] = useState<string | null>(null);
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [model, setModel] = useState("");
  const [formatJson, setFormatJson] = useState(false);
  const [wantBoxes, setWantBoxes] = useState(false);
  const [numPredict, setNumPredict] = useState(512);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<VisionTestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Cloud accounts list text-only models too; only offer the ones that can see images.
  const models =
    health?.ollama_vision_models?.length
      ? health.ollama_vision_models
      : (health?.ollama_models ?? []);
  const effectiveModel = model || health?.ollama_model || "";

  useEffect(() => {
    // Default to the model the API itself uses once health arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!model && health?.ollama_model) setModel(health.ollama_model);
  }, [health?.ollama_model, model]);

  useEffect(() => {
    if (!running) return;
    const started = Date.now();
    const interval = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!copied) return;
    const timeout = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timeout);
  }, [copied]);

  const applyFile = useCallback((next: File, sample: string | null) => {
    if (!next.type.startsWith("image/")) {
      setError("Please choose an image file (JPG, PNG, WEBP).");
      return;
    }
    if (next.size > 20 * 1024 * 1024) {
      setError("Image is larger than 20 MB. Choose a smaller file.");
      return;
    }
    setError(null);
    setResult(null);
    setFile(next);
    setSampleLoading(sample);
    setPreviewUrl((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return URL.createObjectURL(next);
    });
  }, []);

  const handleSample = useCallback(
    async (id: string) => {
      setSampleLoading(id);
      setError(null);
      try {
        applyFile(await loadSample(id), id);
      } catch (cause) {
        setError(messageOf(cause));
      } finally {
        setSampleLoading(null);
      }
    },
    [applyFile],
  );

  function toggleBoxes(next: boolean) {
    setWantBoxes(next);
    setResult(null);
    // A long list of boxes easily passes 512 tokens; start at 1024 so JSON is not cut off.
    if (next) setNumPredict((current) => Math.max(current, 1024));
    setPrompt((current) => {
      if (next && current.trim() === DEFAULT_PROMPT.trim()) return DETECT_PROMPT;
      if (!next && current.trim() === DETECT_PROMPT.trim()) return DEFAULT_PROMPT;
      return current;
    });
  }

  async function handleRun() {
    if (!file) {
      setError("Choose an image before asking the model.");
      return;
    }
    setError(null);
    setResult(null);
    setElapsed(0);
    setRunning(true);
    try {
      const data = await visionTest(
        file,
        prompt,
        effectiveModel,
        formatJson,
        numPredict,
        wantBoxes,
      );
      setResult(data);
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setRunning(false);
    }
  }

  async function copyOutput() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.content);
      setCopied(true);
    } catch {
      setError("Could not copy to the clipboard.");
    }
  }

  const output = result
    ? result.format_json
      ? prettyJson(result.content)
      : result.content
    : "";

  return (
    <div className="space-y-5">
      <section className="panel overflow-hidden">
        <div className="panel-header items-start">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-accent/25 bg-accent/10">
              <Eye className="size-5 text-accent" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Cloud VLM · test only
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
                This is the language/vision model used for recommendations — not your
                trained detector. For detection with best.pt, use the Detector tab. Here
                one image goes straight to the VLM, optionally with boxes it localizes
                itself.
              </p>
            </div>
          </div>
          <span className="chip">
            <Sparkles className="size-3 text-accent" aria-hidden="true" />
            {effectiveModel || "no model"}
          </span>
        </div>

        <div className="grid gap-5 p-5 lg:grid-cols-[390px_minmax(0,1fr)]">
          <div className="space-y-3">
            <div
              onDragOver={(event: DragEvent<HTMLDivElement>) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event: DragEvent<HTMLDivElement>) => {
                event.preventDefault();
                setDragging(false);
                if (running) return;
                const next = event.dataTransfer.files?.[0];
                if (next) applyFile(next, null);
              }}
              onClick={() => {
                if (!running) inputRef.current?.click();
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  inputRef.current?.click();
                }
              }}
              className={cx(
                "dropzone min-h-48 gap-2 px-4 py-6 text-center",
                dragging && "dropzone-active",
              )}
            >
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => {
                  const next = event.target.files?.[0];
                  if (next) applyFile(next, null);
                  event.target.value = "";
                }}
              />
              {previewUrl ? (
                <>
                  <div className="relative w-full">
                    {/* Object URL from the selected local file. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl}
                      alt="Selected image"
                      className="block w-full rounded-lg"
                    />
                    {wantBoxes &&
                      (result?.detections ?? []).map((item, index) => (
                        <div
                          key={`${item.label}-${index}`}
                          className="pointer-events-none absolute rounded-[3px] border-2"
                          style={{
                            left: `${item.box[0] * 100}%`,
                            top: `${item.box[1] * 100}%`,
                            width: `${(item.box[2] - item.box[0]) * 100}%`,
                            height: `${(item.box[3] - item.box[1]) * 100}%`,
                            borderColor: boxColor(item.label),
                          }}
                        >
                          <span
                            className="absolute -top-4 left-0 max-w-40 truncate rounded px-1 text-[9px] leading-4 font-semibold text-black"
                            style={{ backgroundColor: boxColor(item.label) }}
                          >
                            {item.label}
                          </span>
                        </div>
                      ))}
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                    <ImageIcon className="size-3.5" aria-hidden="true" />
                    {file ? `${file.name} · ${Math.max(1, Math.round(file.size / 1024))} KB` : ""}
                  </span>
                </>
              ) : (
                <>
                  <UploadCloud className="size-6 text-accent" aria-hidden="true" />
                  <span className="text-sm font-medium">Drop an image or click to choose</span>
                  <span className="text-[11px] text-faint">JPG, PNG or WEBP · up to 20 MB</span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {SAMPLES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => void handleSample(sample.id)}
                  disabled={running || sampleLoading !== null}
                  className="chip transition hover:border-line-strong hover:text-ink disabled:opacity-50"
                  title={sample.hint}
                >
                  {sampleLoading === sample.id ? (
                    <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                  ) : (
                    <ImageIcon className="size-3" aria-hidden="true" />
                  )}
                  {sample.label}
                </button>
              ))}
              {file && (
                <button
                  type="button"
                  disabled={running}
                  onClick={() => {
                    setFile(null);
                    setSampleLoading(null);
                    setResult(null);
                    setPreviewUrl((previous) => {
                      if (previous) URL.revokeObjectURL(previous);
                      return null;
                    });
                  }}
                  className="chip transition hover:border-line-strong hover:text-ink disabled:opacity-50"
                >
                  <X className="size-3" aria-hidden="true" />
                  Clear
                </button>
              )}
            </div>

            {wantBoxes && result && (
              <div className="rounded-xl border border-line bg-panel-soft/60 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="label">Model boxes</span>
                  <span className="font-mono text-[10px] text-faint">
                    {result.detections.length}
                  </span>
                </div>
                {result.detections.length === 0 ? (
                  <p className="mt-1 text-[11px] leading-5 text-muted">
                    {result.truncated
                      ? "The answer was cut off at the token cap before a complete box — raise Answer length and run again."
                      : "The model returned no boxes. Try a larger answer length or another model."}
                  </p>
                ) : (
                  <ul className="stagger mt-2 flex flex-wrap gap-1.5">
                    {result.detections.map((item, index) => (
                      <li key={`${item.label}-${index}`} className="chip">
                        <span
                          className="size-2 rounded-full"
                          style={{ backgroundColor: boxColor(item.label) }}
                        />
                        {item.label}
                        {typeof item.confidence === "number" && (
                          <span className="font-mono text-[10px] text-faint">
                            {Math.round(item.confidence * 100)}%
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {result.truncated && (
                  <p className="mt-2 text-[10px] leading-4 text-warning">
                    Answer hit the token cap — boxes past that point were dropped. Raise
                    Answer length for the full list.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Model</span>
                <select
                  value={effectiveModel}
                  onChange={(event) => setModel(event.target.value)}
                  disabled={running}
                  className="field"
                >
                  {effectiveModel && !models.includes(effectiveModel) && (
                    <option value={effectiveModel}>{effectiveModel}</option>
                  )}
                  {models.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label">Answer length</span>
                <select
                  value={numPredict}
                  onChange={(event) => setNumPredict(Number(event.target.value))}
                  disabled={running}
                  className="field"
                >
                  {TOKEN_CHOICES.map((choice) => (
                    <option key={choice.value} value={choice.value}>
                      {choice.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="label">Prompt</span>
              <textarea
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                disabled={running}
                rows={5}
                maxLength={4000}
                className="field-area resize-y"
                placeholder={DEFAULT_PROMPT}
              />
              <span className="mt-1 block text-right font-mono text-[10px] text-faint">
                {prompt.length} / 4000
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={wantBoxes}
                    onChange={(event) => toggleBoxes(event.target.checked)}
                    disabled={running}
                    className="size-4 rounded border-line accent-[var(--accent)]"
                  />
                  <ScanSearch className="size-3.5" aria-hidden="true" />
                  Draw boxes
                </label>
                <label
                  className={cx(
                    "inline-flex items-center gap-2 text-xs",
                    wantBoxes ? "text-faint" : "text-muted",
                  )}
                  title={wantBoxes ? "Boxes always return JSON" : undefined}
                >
                  <input
                    type="checkbox"
                    checked={wantBoxes || formatJson}
                    onChange={(event) => setFormatJson(event.target.checked)}
                    disabled={running || wantBoxes}
                    className="size-4 rounded border-line accent-[var(--accent)]"
                  />
                  <FileJson className="size-3.5" aria-hidden="true" />
                  Ask for JSON
                </label>
              </div>

              <div className="flex items-center gap-2">
                {running && (
                  <span className="font-mono text-xs text-muted">
                    {formatElapsed(elapsed)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void handleRun()}
                  disabled={!file || running}
                  className="btn-primary"
                  aria-busy={running}
                >
                  {running ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Play className="size-4" aria-hidden="true" />
                  )}
                  {running ? "Model is reading…" : "Ask the vision model"}
                </button>
              </div>
            </div>

            {running && (
              <p className="rounded-lg border border-line bg-panel-soft px-3 py-2 text-[11px] leading-5 text-muted">
                Cloud models usually answer in 1–5 s. A local CPU model can take minutes,
                and the first call has to load it. The request runs on the API, so you
                can keep the page open.
              </p>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-lg border border-danger/25 bg-danger/10 px-3 py-2 text-[12px] text-danger"
              >
                <span className="flex gap-2">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  {error}
                </span>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  className="text-danger/80 transition hover:text-danger"
                  aria-label="Dismiss error"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <div className="terminal">
              <div className="terminal-bar">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-semibold tracking-[0.16em] text-white/55 uppercase">
                    Model output
                  </span>
                  {result && (
                    <>
                      <span className="chip border-white/10 bg-white/10 text-white/80">
                        {result.model} · {formatSeconds(result.latency_ms)}
                      </span>
                      {typeof result.eval_count === "number" && (
                        <span className="chip border-white/10 bg-white/10 font-mono text-white/70">
                          {result.eval_count} tok
                        </span>
                      )}
                      {result.truncated && (
                        <span className="chip border-warning/40 bg-warning/10 text-warning">
                          truncated
                        </span>
                      )}
                    </>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {result && (
                    <button
                      type="button"
                      onClick={() => void copyOutput()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11px] font-medium text-white/70 transition hover:bg-white/10 hover:text-white"
                    >
                      {copied ? (
                        <Check className="size-3.5 text-success" aria-hidden="true" />
                      ) : (
                        <ClipboardCopy className="size-3.5" aria-hidden="true" />
                      )}
                      {copied ? "Copied" : "Copy"}
                    </button>
                  )}
                </div>
              </div>
              <div className="min-h-40 px-4 py-3">
                {result ? (
                  <pre className="max-h-[28rem] overflow-auto font-mono text-[12px] leading-6 break-words whitespace-pre-wrap text-[color:var(--terminal-ink)]">
                    {output}
                  </pre>
                ) : (
                  <p className="flex items-center gap-2 py-8 text-center text-xs text-white/45 sm:justify-center">
                    <Sparkles className="size-3.5" aria-hidden="true" />
                    {running
                      ? "Waiting for the model…"
                      : "Pick an image, adjust the prompt, then ask the model."}
                  </p>
                )}
              </div>
            </div>

            <p className="flex items-start gap-1.5 text-[11px] leading-5 text-faint">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-accent/80" aria-hidden="true" />
              The image is normalized in memory on the API and is not stored; this view
              never creates an observation. Boxes here are the model&apos;s own; the
              pipeline still takes boxes from the YOLO detector.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

function formatSeconds(milliseconds: number): string {
  if (milliseconds < 1000) return `${milliseconds} ms`;
  return `${(milliseconds / 1000).toFixed(1)} s`;
}

function prettyJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}
