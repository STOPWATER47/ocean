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
  Image as ImageIcon,
  Loader2,
  Play,
  ScanSearch,
  ShieldCheck,
  UploadCloud,
  X,
} from "lucide-react";
import {
  ApiError,
  assetUrl,
  detectorTest,
  loadSample,
} from "@/lib/api";
import type { DetectorTestResponse } from "@/lib/types";
import {
  classColor,
  cx,
  formatElapsed,
  formatPercent,
  severityMeta,
} from "@/lib/ui";

const SAMPLES = [
  { id: "water_01.jpg", label: "Water 01", hint: "Floating litter" },
  { id: "water_02.jpg", label: "Water 02", hint: "Water" },
  { id: "water_03.jpg", label: "Water 03", hint: "Wide shot" },
];

const IMAGE_SIZES = [
  { value: 640, label: "640 · faster" },
  { value: 1024, label: "1024 · trained size" },
];

function messageOf(error: unknown): string {
  if (error instanceof ApiError || error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

export function DetectorLab({
  modelLabel,
}: {
  modelLabel: string | null;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [sampleLoading, setSampleLoading] = useState<string | null>(null);
  const [conf, setConf] = useState(0.25);
  const [imgsz, setImgsz] = useState(1024);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<DetectorTestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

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

  async function handleRun() {
    if (!file) {
      setError("Choose an image before running the detector.");
      return;
    }
    setError(null);
    setResult(null);
    setElapsed(0);
    setRunning(true);
    try {
      const data = await detectorTest(file, conf, imgsz);
      setResult(data);
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setRunning(false);
    }
  }

  const annotated = assetUrl(result?.annotated_image_url ?? null);
  const severity = result?.severity ? severityMeta[result.severity.level] : null;
  const detections = result?.detections ?? [];

  return (
    <div className="space-y-5">
      <section className="panel overflow-hidden">
        <div className="panel-header items-start">
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-accent/25 bg-accent/10">
              <ScanSearch className="size-5 text-accent" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Trained detector · best.pt
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
                Your trained CV model runs on this machine and returns boxes, classes
                and severity. No cloud, no LLM — this is the detector the pipeline uses.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip">
              <ScanSearch className="size-3 text-accent" aria-hidden="true" />
              {modelLabel ?? "YOLO"}
            </span>
            {result && (
              <span className="chip font-mono">{result.latency_ms} ms</span>
            )}
          </div>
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
                  {/* Object URL from the selected local file. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Selected image"
                    className="block w-full rounded-lg"
                  />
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

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Confidence · {formatPercent(conf)}</span>
                <input
                  type="range"
                  min={0.05}
                  max={0.9}
                  step={0.05}
                  value={conf}
                  onChange={(event) => setConf(Number(event.target.value))}
                  disabled={running}
                  className="mt-3 w-full accent-[var(--accent)]"
                />
              </label>
              <label className="block">
                <span className="label">Image size</span>
                <select
                  value={imgsz}
                  onChange={(event) => setImgsz(Number(event.target.value))}
                  disabled={running}
                  className="field"
                >
                  {IMAGE_SIZES.map((choice) => (
                    <option key={choice.value} value={choice.value}>
                      {choice.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="button"
              onClick={() => void handleRun()}
              disabled={!file || running}
              className="btn-primary w-full"
              aria-busy={running}
            >
              {running ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="size-4" aria-hidden="true" />
              )}
              {running ? `Detecting… ${formatElapsed(elapsed)}` : "Detect with best.pt"}
            </button>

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
                  aria-label="Dismiss error"
                  className="text-danger/80 transition hover:text-danger"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <p className="flex items-start gap-1.5 text-[11px] leading-5 text-faint">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-accent/80" aria-hidden="true" />
              Runs locally on CPU. The first call loads the model; smaller image size is
              faster and may miss small items.
            </p>
          </div>

          <div className="min-w-0 space-y-3">
            <div className="overflow-hidden rounded-xl border border-line bg-canvas">
              {annotated ? (
                // Annotation is rendered by the API and served from /outputs.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={annotated}
                  alt="Annotated detection"
                  className="block w-full"
                />
              ) : previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewUrl}
                  alt="Selected image"
                  className="block w-full opacity-70"
                />
              ) : (
                <div className="grid min-h-64 place-items-center gap-3 bg-panel-soft/40 p-8 text-center">
                  <div className="grid size-12 place-items-center rounded-2xl border border-accent/25 bg-accent/10">
                    <ScanSearch className="size-5 text-accent" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">No image yet</p>
                    <p className="mt-1 text-[11px] leading-5 text-faint">
                      Choose an image to see best.pt boxes here.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {result && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="chip font-mono">
                  {result.model_kind} · {result.model_version}
                </span>
                {severity && result.severity && (
                  <span className={cx("chip", severity.border, severity.text)}>
                    Severity {Math.round(result.severity.score)} · {severity.label}
                  </span>
                )}
                <span className="chip font-mono">
                  {detections.length} {detections.length === 1 ? "box" : "boxes"}
                </span>
                {result.image_size[0] > 0 && (
                  <span className="chip font-mono">
                    {result.image_size[0]}×{result.image_size[1]}
                  </span>
                )}
              </div>
            )}

            <div className="overflow-hidden rounded-xl border border-line">
              <div className="flex items-center justify-between border-b border-line px-3 py-2">
                <span className="label">Detections</span>
                <span className="font-mono text-[10px] text-faint">
                  {detections.length}
                </span>
              </div>
              {detections.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-faint">
                  {result
                    ? "No objects above the confidence threshold. Lower it and run again."
                    : "Run the detector to list its boxes."}
                </p>
              ) : (
                <ul className="stagger divide-y divide-line">
                  {detections.map((item) => (
                    <li
                      key={item.detection_id}
                      className="data-row flex items-center gap-3 px-3 py-2 text-xs"
                    >
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: classColor(item.class) }}
                      />
                      <span className="w-36 truncate font-medium text-ink">
                        {item.class}
                      </span>
                      <span className="font-mono text-[11px] text-muted">
                        {formatPercent(item.confidence, 1)}
                      </span>
                      <span className="ml-auto font-mono text-[10px] text-faint">
                        {Math.round(item.box[0])},{Math.round(item.box[1])} →{" "}
                        {Math.round(item.box[2])},{Math.round(item.box[3])}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
