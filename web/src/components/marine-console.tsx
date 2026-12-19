"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock3,
  CloudSun,
  Download,
  ExternalLink,
  FileJson,
  Gauge,
  History,
  Image as ImageIcon,
  Info,
  Layers3,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  ScanSearch,
  Server,
  Settings2,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Waves,
  Wind,
  X,
} from "lucide-react";
import {
  annotatedImageUrl,
  API_BASE,
  ApiError,
  assetUrl,
  checkHealth,
  createObservation,
  detectObservation,
  getObservation,
  listObservations,
  loadSample,
  normalizeRecommendation,
  recommendObservation,
  sourceImageUrl,
} from "@/lib/api";
import type {
  ContextForm,
  DetectResponse,
  Detection,
  HealthResponse,
  HistoryItem,
  NormalizedRecommendation,
  ObservationRecord,
  SeverityAssessment,
} from "@/lib/types";
import {
  classColor,
  cx,
  formatDate,
  formatElapsed,
  formatPercent,
  severityMeta,
  surfaceMeta,
} from "@/lib/ui";
import { HistoryList } from "@/components/history-list";
import { RecommendationPanel } from "@/components/recommendation-panel";
import { SeverityGauge } from "@/components/severity-gauge";

type Stage =
  | "idle"
  | "uploading"
  | "detecting"
  | "detected"
  | "recommending"
  | "complete"
  | "loading"
  | "error";

type ImageMode = "annotated" | "source";

const DEFAULT_CONTEXT: ContextForm = {
  segment_id: "DEMO-01",
  surface_type: "water",
  days_since_collection: 0,
  wind_ms: 0,
  wind_dir: "",
  weather: "",
  tide: "",
  sensitive_zone: false,
  weight_calibrated: false,
};

const SAMPLES = [
  { id: "water_01.jpg", label: "Water 01", hint: "Floating litter" },
  { id: "water_02.jpg", label: "Water 02", hint: "Water" },
  { id: "water_03.jpg", label: "Water 03", hint: "Wide shot" },
];

function errorMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MarineConsole() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedSample, setSelectedSample] = useState<string | null>(null);
  const [sampleLoading, setSampleLoading] = useState<string | null>(null);
  const [context, setContext] = useState<ContextForm>(DEFAULT_CONTEXT);
  const [observation, setObservation] = useState<ObservationRecord | null>(null);
  const [detection, setDetection] = useState<DetectResponse | null>(null);
  const [recommendation, setRecommendation] =
    useState<NormalizedRecommendation | null>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [imageMode, setImageMode] = useState<ImageMode>("annotated");
  const resultRef = useRef<HTMLDivElement>(null);

  const refreshHealth = useCallback(async () => {
    try {
      const data = await checkHealth();
      setHealth(data);
      setApiOnline(true);
    } catch {
      setHealth(null);
      setApiOnline(false);
    }
  }, []);

  const refreshHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      setHistory(await listObservations(16));
    } catch {
      // Keep the last successful list when the API is briefly unavailable.
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    // Initial external sync with the local API; state changes happen after fetch resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshHealth();
    void refreshHistory();
  }, [refreshHealth, refreshHistory]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void refreshHealth();
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [refreshHealth]);

  const isRunning =
    stage === "uploading" || stage === "detecting" || stage === "recommending";
  const isBusy =
    isRunning || stage === "loading" || historyLoading && history.length === 0;

  useEffect(() => {
    if (!isRunning) return;
    const started = Date.now();
    const interval = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRunning]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const scrollToResults = useCallback(() => {
    window.setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
  }, []);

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
    setFile(next);
    setSelectedSample(sample);
    setPreviewUrl((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return URL.createObjectURL(next);
    });
    setObservation(null);
    setDetection(null);
    setRecommendation(null);
    setStage("idle");
  }, []);

  const handleSample = useCallback(
    async (id: string) => {
      setSampleLoading(id);
      setError(null);
      try {
        applyFile(await loadSample(id), id);
      } catch (cause) {
        setError(errorMessage(cause));
      } finally {
        setSampleLoading(null);
      }
    },
    [applyFile],
  );

  const updateContext = useCallback(
    <K extends keyof ContextForm>(key: K, value: ContextForm[K]) => {
      setContext((previous) => ({ ...previous, [key]: value }));
    },
    [],
  );

  const handleAnalyze = useCallback(async () => {
    if (!file) {
      setError("Choose an image before analyzing.");
      return;
    }
    setError(null);
    setObservation(null);
    setDetection(null);
    setRecommendation(null);
    setElapsed(0);
    setStage("uploading");
    try {
      const created = await createObservation(file, context);
      setObservation(created);
      setStage("detecting");
      const result = await detectObservation(created.observation_id);
      setDetection(result);
      setStage("detected");
      setImageMode("annotated");
      await refreshHistory();
      scrollToResults();
    } catch (cause) {
      setError(errorMessage(cause));
      setStage("error");
    }
  }, [context, file, refreshHistory, scrollToResults]);

  const handleDetect = useCallback(async () => {
    if (!observation) return;
    setError(null);
    setElapsed(0);
    setStage("detecting");
    try {
      const result = await detectObservation(observation.observation_id);
      setDetection(result);
      setStage("detected");
      setImageMode("annotated");
      await refreshHistory();
      scrollToResults();
    } catch (cause) {
      setError(errorMessage(cause));
      setStage("error");
    }
  }, [observation, refreshHistory, scrollToResults]);

  const handleRecommend = useCallback(
    async (force = false) => {
      if (!observation || !detection) return;
      setError(null);
      setElapsed(0);
      setStage("recommending");
      try {
        const result = await recommendObservation(
          observation.observation_id,
          force,
        );
        setRecommendation(normalizeRecommendation(result.recommendation));
        setStage("complete");
        await refreshHistory();
        scrollToResults();
      } catch (cause) {
        setError(errorMessage(cause));
        setStage("error");
      }
    },
    [detection, observation, refreshHistory, scrollToResults],
  );

  const handleHistorySelect = useCallback(
    async (id: string) => {
      if (id === observation?.observation_id && stage !== "error") {
        scrollToResults();
        return;
      }
      setError(null);
      setStage("loading");
      try {
        const data = await getObservation(id);
        setObservation(data.observation);
        setContext({
          segment_id: data.observation.context.segment_id,
          surface_type: data.observation.context.surface_type,
          days_since_collection: data.observation.context.days_since_collection,
          wind_ms: data.observation.context.wind_ms,
          wind_dir: data.observation.context.wind_dir,
          weather: data.observation.context.weather,
          tide: data.observation.context.tide,
          sensitive_zone: data.observation.context.sensitive_zone,
          weight_calibrated: data.observation.context.weight_calibrated,
        });
        setFile(null);
        setSelectedSample(null);
        setPreviewUrl(null);
        if (data.severity) {
          setDetection({
            observation_id: id,
            image_url: `/uploads/${id}.jpg`,
            annotated_image_url: data.observation.annotated_path
              ? `/outputs/${id}/annotated.jpg`
              : null,
            mask_overlay_url: data.observation.mask_path
              ? `/outputs/${id}/masks.png`
              : null,
            image_size: [0, 0],
            detections: data.detections,
            severity: data.severity,
          });
          setStage(data.recommendation ? "complete" : "detected");
        } else {
          setDetection(null);
          setStage("idle");
        }
        setRecommendation(normalizeRecommendation(data.recommendation));
        setImageMode("annotated");
        scrollToResults();
      } catch (cause) {
        setError(errorMessage(cause));
        setStage("error");
      }
    },
    [observation?.observation_id, scrollToResults, stage],
  );

  const handleReset = useCallback(() => {
    setFile(null);
    setSelectedSample(null);
    setPreviewUrl(null);
    setObservation(null);
    setDetection(null);
    setRecommendation(null);
    setStage("idle");
    setError(null);
    setImageMode("annotated");
    setElapsed(0);
  }, []);

  const sourceImage = previewUrl ?? sourceImageUrl(observation);
  const annotatedImage =
    assetUrl(detection?.annotated_image_url) ??
    annotatedImageUrl(observation);
  const effectiveMode: ImageMode =
    imageMode === "annotated" && !annotatedImage ? "source" : imageMode;
  const activeImage = effectiveMode === "source" ? sourceImage : annotatedImage ?? sourceImage;
  const modelVersion =
    detection?.detections[0]?.model_version ??
    (health ? `YOLO-${health.detector_mode}` : "—");
  const detections = detection?.detections ?? [];
  const meanConfidence =
    detections.length > 0
      ? detections.reduce((sum, item) => sum + item.confidence, 0) /
        detections.length
      : 0;
  const totalArea = detections.reduce(
    (sum, item) => sum + item.area_ratio,
    0,
  );
  const canAnalyze = Boolean(file) && !isBusy;
  const canGenerate = Boolean(observation && detection) && !isBusy;
  const activeId = observation?.observation_id ?? null;

  return (
    <div className="min-h-screen">
      <div className="mx-auto flex min-h-screen w-full max-w-[1680px]">
        <Sidebar
          health={health}
          apiOnline={apiOnline}
          history={history}
          historyLoading={historyLoading}
          activeId={activeId}
          onSelect={(id) => void handleHistorySelect(id)}
          onNew={handleReset}
          onRefresh={() => {
            void refreshHealth();
            void refreshHistory();
          }}
        />

        <main className="min-w-0 flex-1 px-4 pt-4 pb-16 sm:px-6 lg:px-8">
          <TopBar
            health={health}
            apiOnline={apiOnline}
            onRefresh={() => void refreshHealth()}
          />

          <div className="mt-6">
            <Hero health={health} apiOnline={apiOnline} />
          </div>

          {apiOnline === false && (
            <div
              role="alert"
              className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/25 bg-amber-400/10 px-4 py-3 text-sm text-amber-100"
            >
              <span className="inline-flex items-center gap-2">
                <Server className="size-4" aria-hidden="true" />
                FastAPI is not responding. Start it with{" "}
                <code className="rounded bg-black/20 px-1.5 py-0.5 font-mono text-[11px]">
                  .venv\Scripts\python -m uvicorn app.main:app --port 8000
                </code>
              </span>
              <button
                type="button"
                onClick={() => {
                  void refreshHealth();
                  void refreshHistory();
                }}
                className="btn-ghost text-amber-100 hover:bg-amber-400/10 hover:text-amber-50"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start justify-between gap-3 rounded-xl border border-rose-300/25 bg-rose-400/10 px-4 py-3 text-sm text-rose-100"
            >
              <span className="flex gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {error}
              </span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="icon-button size-7 border-rose-300/20 bg-rose-400/10 text-rose-100 hover:bg-rose-400/20"
                aria-label="Dismiss error"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="mt-6 grid gap-5 lg:grid-cols-[390px_minmax(0,1fr)]">
            <div className="min-w-0 space-y-4 lg:sticky lg:top-4 lg:self-start">
              <UploadCard
                file={file}
                previewUrl={previewUrl}
                selectedSample={selectedSample}
                sampleLoading={sampleLoading}
                disabled={isBusy}
                onFile={(next) => applyFile(next, null)}
                onSample={(id) => void handleSample(id)}
                onClear={handleReset}
              />

              <ContextCard
                context={context}
                disabled={isBusy}
                onChange={updateContext}
              />

              <button
                type="button"
                onClick={() => void handleAnalyze()}
                disabled={!canAnalyze}
                aria-busy={stage === "uploading" || stage === "detecting"}
                className="btn-primary w-full"
              >
                {stage === "uploading" || stage === "detecting" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ScanSearch className="size-4" aria-hidden="true" />
                )}
                {stage === "uploading"
                  ? "Uploading image…"
                  : stage === "detecting"
                    ? "Detecting & scoring severity…"
                    : "Analyze image"}
              </button>

              <p className="flex items-center justify-center gap-1.5 text-[11px] text-faint">
                <ShieldCheck className="size-3.5 text-accent/80" aria-hidden="true" />
                Images, detections and recommendations stay on this machine.
              </p>

              <section className="panel min-w-0 overflow-hidden p-4 xl:hidden">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <History className="size-4 text-accent" aria-hidden="true" />
                    <h2 className="text-sm font-semibold">Recent observations</h2>
                  </div>
                  <span className="font-mono text-[10px] text-faint">
                    {history.length}
                  </span>
                </div>
                <HistoryList
                  items={history}
                  activeId={activeId}
                  loading={historyLoading}
                  compact
                  onSelect={(id) => void handleHistorySelect(id)}
                />
              </section>
            </div>

            <div ref={resultRef} className="min-w-0 space-y-5 scroll-mt-4">
              <ResultsHeader observation={observation} stage={stage} />

              <ResultsArea
                observation={observation}
                detection={detection}
                recommendation={recommendation}
                stage={stage}
                elapsed={elapsed}
                sourceImage={sourceImage}
                annotatedImage={annotatedImage}
                activeImage={activeImage}
                effectiveMode={effectiveMode}
                setImageMode={setImageMode}
                modelVersion={modelVersion}
                detections={detections}
                meanConfidence={meanConfidence}
                totalArea={totalArea}
                onDetect={() => void handleDetect()}
                onGenerate={() => void handleRecommend(false)}
                onRegenerate={() => void handleRecommend(true)}
                canGenerate={canGenerate}
                isBusy={isBusy}
              />
            </div>
          </div>

          <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-[11px] text-faint">
            <span className="inline-flex items-center gap-1.5">
              <Waves className="size-3.5 text-accent/70" aria-hidden="true" />
              Marine Litter AI · local-first workspace
            </span>
            <span className="inline-flex items-center gap-3">
              <a
                href={`${API_BASE}/docs`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 transition hover:text-ink"
              >
                API docs
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
              <span className="font-mono">YOLO + Ollama</span>
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}

function Sidebar({
  health,
  apiOnline,
  history,
  historyLoading,
  activeId,
  onSelect,
  onNew,
  onRefresh,
}: {
  health: HealthResponse | null;
  apiOnline: boolean | null;
  history: HistoryItem[];
  historyLoading: boolean;
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRefresh: () => void;
}) {
  return (
    <aside className="sticky top-0 hidden h-screen w-[264px] shrink-0 flex-col border-r border-line bg-panel/55 px-4 py-5 backdrop-blur-xl xl:flex">
      <div className="flex items-center gap-3 px-1">
        <div className="grid size-10 place-items-center rounded-xl border border-accent/25 bg-accent/10">
          <Waves className="size-5 text-accent" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold tracking-tight">
            Marine Litter AI
          </div>
          <div className="mt-0.5 text-[10px] tracking-[0.14em] text-faint uppercase">
            Drone triage · local
          </div>
        </div>
      </div>

      <button type="button" onClick={onNew} className="btn-secondary mt-6 w-full justify-start">
        <Plus className="size-4 text-accent" aria-hidden="true" />
        New analysis
      </button>

      <div className="mt-7 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <History className="size-3.5 text-accent/80" aria-hidden="true" />
          <span className="label">History</span>
        </div>
        <span className="font-mono text-[10px] text-faint">{history.length}</span>
      </div>

      <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
        <HistoryList
          items={history}
          activeId={activeId}
          loading={historyLoading}
          onSelect={onSelect}
        />
      </div>

      <div className="mt-4 space-y-3 border-t border-line pt-4">
        <HealthPill apiOnline={apiOnline} health={health} />
        <button
          type="button"
          onClick={onRefresh}
          className="flex w-full items-center justify-between rounded-lg px-1 py-1 text-[10px] text-faint transition hover:text-ink"
        >
          <span>Refresh status</span>
          <RefreshCw className="size-3" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}

function TopBar({
  health,
  apiOnline,
  onRefresh,
}: {
  health: HealthResponse | null;
  apiOnline: boolean | null;
  onRefresh: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 xl:hidden">
        <div className="grid size-9 place-items-center rounded-xl border border-accent/25 bg-accent/10">
          <Waves className="size-4 text-accent" aria-hidden="true" />
        </div>
        <div>
          <div className="text-sm font-semibold tracking-tight">Marine Litter AI</div>
          <div className="text-[9px] tracking-[0.14em] text-faint uppercase">
            Local workspace
          </div>
        </div>
      </div>
      <div className="hidden items-center gap-2 xl:flex">
        <span className="chip">
          <Activity className="size-3 text-accent" aria-hidden="true" />
          Pipeline local
        </span>
        <span className="chip">
          <Layers3 className="size-3 text-accent" aria-hidden="true" />
          YOLO → severity → vision
        </span>
      </div>
      <div className="flex items-center gap-2">
        <HealthPill apiOnline={apiOnline} health={health} compact />
        <button
          type="button"
          onClick={onRefresh}
          className="icon-button"
          aria-label="Refresh API status"
          title="Refresh API status"
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
        </button>
        <a
          href={`${API_BASE}/docs`}
          target="_blank"
          rel="noreferrer"
          className="icon-button"
          aria-label="Open Swagger API docs"
          title="Swagger API docs"
        >
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

function HealthPill({
  apiOnline,
  health,
  compact = false,
}: {
  apiOnline: boolean | null;
  health: HealthResponse | null;
  compact?: boolean;
}) {
  const online = apiOnline === true;
  const checking = apiOnline === null;
  const label = checking
    ? "Checking"
    : online
      ? compact
        ? "API online"
        : "API online · local"
      : "API offline";
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium",
        checking
          ? "border-amber-300/25 bg-amber-400/10 text-amber-200"
          : online
            ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-200"
            : "border-rose-300/25 bg-rose-400/10 text-rose-200",
      )}
      title={
        health
          ? `Ollama: ${health.ollama_reachable ? "ready" : "not responding"} · ${health.ollama_model}`
          : undefined
      }
    >
      <span
        className={cx(
          "size-1.5 rounded-full",
          checking
            ? "bg-amber-300 animate-soft-pulse"
            : online
              ? "bg-emerald-300"
              : "bg-rose-300",
        )}
      />
      {label}
      {!compact && health && (
        <span className="text-[9px] opacity-70">
          · {health.ollama_reachable ? "Ollama" : "Ollama offline"}
        </span>
      )}
    </span>
  );
}

function Hero({
  health,
  apiOnline,
}: {
  health: HealthResponse | null;
  apiOnline: boolean | null;
}) {
  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-3xl">
        <div className="flex items-center gap-2 label">
          <span className="relative flex size-2">
            <span
              className={cx(
                "absolute inline-flex size-full rounded-full opacity-60",
                apiOnline ? "bg-accent animate-soft-pulse" : "bg-rose-400",
              )}
            />
            <span
              className={cx(
                "relative inline-flex size-2 rounded-full",
                apiOnline ? "bg-accent" : "bg-rose-400",
              )}
            />
          </span>
          Marine litter operations · local pipeline
        </div>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-balance sm:text-4xl">
          From drone imagery to a cleanup plan.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-muted sm:text-[15px]">
          Upload an image, detect litter with YOLO, score severity, and let a vision model
          draft a reviewable recommendation. A human approves before
          dispatch.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <span className="chip">
          <ScanSearch className="size-3.5 text-accent" aria-hidden="true" />
          Detector · {health?.detector_mode ?? "world"}
        </span>
        <span className="chip">
          <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
          Model · {health?.ollama_model ?? "gemma3:4b"}
        </span>
        <span className="chip">
          <ShieldCheck className="size-3.5 text-accent" aria-hidden="true" />
          Local only
        </span>
      </div>
    </div>
  );
}

function UploadCard({
  file,
  previewUrl,
  selectedSample,
  sampleLoading,
  disabled,
  onFile,
  onSample,
  onClear,
}: {
  file: File | null;
  previewUrl: string | null;
  selectedSample: string | null;
  sampleLoading: string | null;
  disabled: boolean;
  onFile: (file: File) => void;
  onSample: (id: string) => void;
  onClear: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    const next = event.dataTransfer.files?.[0];
    if (next) onFile(next);
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      inputRef.current?.click();
    }
  }

  return (
    <section className="panel overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3.5">
        <StepTitle step="01" title="Observation image" hint="JPG, PNG, WEBP · up to 20 MB" />
        {file && (
          <button
            type="button"
            onClick={onClear}
            disabled={disabled}
            className="btn-ghost"
            aria-label="Clear selected image"
          >
            <X className="size-3.5" aria-hidden="true" />
            Clear
          </button>
        )}
      </div>

      <div className="p-4">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            const next = event.target.files?.[0];
            if (next) onFile(next);
            event.currentTarget.value = "";
          }}
          aria-label="Choose a drone image"
        />

        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-label={file ? "Change drone image" : "Upload a drone image"}
          aria-disabled={disabled}
          onClick={() => {
            if (!disabled) inputRef.current?.click();
          }}
          onKeyDown={handleKey}
          onDragEnter={(event) => {
            event.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={cx(
            "group relative flex min-h-52 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed transition",
            dragging
              ? "border-accent bg-accent/10"
              : "border-line-strong bg-canvas/70 hover:border-accent/50 hover:bg-panel-raised/60",
            disabled && "pointer-events-none opacity-60",
          )}
        >
          {previewUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Selected drone image"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
              <div className="relative mt-auto w-full p-3">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/45 px-2.5 py-2 backdrop-blur">
                  <span className="min-w-0">
                    <span className="block truncate text-[11px] font-medium text-white">
                      {file?.name}
                    </span>
                    <span className="mt-0.5 block font-mono text-[9px] text-white/55">
                      {file ? formatBytes(file.size) : ""}
                    </span>
                  </span>
                  <span className="chip border-white/15 bg-white/10 text-white/80">
                    <RefreshCw className="size-3" aria-hidden="true" />
                    Change
                  </span>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center px-5 py-8 text-center">
              <div className="grid size-12 place-items-center rounded-2xl border border-accent/25 bg-accent/10 transition group-hover:scale-105">
                <UploadCloud className="size-5 text-accent" aria-hidden="true" />
              </div>
              <div className="mt-3 text-sm font-medium">
                Drag an image here or click to browse
              </div>
              <div className="mt-1 text-[11px] text-faint">
                Drone image over water or shoreline
              </div>
            </div>
          )}
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="label">Samples</span>
            <span className="text-[10px] text-faint">3 demo images</span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {SAMPLES.map((sample) => {
              const active = selectedSample === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => onSample(sample.id)}
                  disabled={disabled || Boolean(sampleLoading)}
                  className={cx(
                    "group relative overflow-hidden rounded-lg border text-left transition",
                    active
                      ? "border-accent/60 ring-2 ring-accent/20"
                      : "border-line hover:border-line-strong",
                  )}
                  aria-pressed={active}
                >
                  <span className="relative block aspect-[4/3] bg-canvas">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/samples/${sample.id}`}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/75 to-transparent" />
                    {sampleLoading === sample.id && (
                      <span className="absolute inset-0 grid place-items-center bg-black/50">
                        <Loader2
                          className="size-4 animate-spin text-white"
                          aria-hidden="true"
                        />
                      </span>
                    )}
                  </span>
                  <span className="absolute right-1.5 bottom-1.5 left-1.5">
                    <span className="block truncate text-[10px] font-semibold text-white">
                      {sample.label}
                    </span>
                    <span className="block truncate text-[8px] text-white/60">
                      {sample.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function ContextCard({
  context,
  disabled,
  onChange,
}: {
  context: ContextForm;
  disabled: boolean;
  onChange: <K extends keyof ContextForm>(key: K, value: ContextForm[K]) => void;
}) {
  return (
    <section className="panel overflow-hidden">
      <div className="border-b border-line px-4 py-3.5">
        <StepTitle step="02" title="Survey context" hint="Affects severity" />
      </div>
      <div className="space-y-4 p-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="label">Segment / survey ID</span>
            <input
              className="field"
              value={context.segment_id}
              onChange={(event) => onChange("segment_id", event.target.value)}
              placeholder="GN-07"
              disabled={disabled}
              maxLength={64}
            />
          </label>
          <label className="block">
            <span className="label">Surface</span>
            <span className="relative block">
              <select
                className="field appearance-none pr-9"
                value={context.surface_type}
                onChange={(event) =>
                  onChange(
                    "surface_type",
                    event.target.value as ContextForm["surface_type"],
                  )
                }
                disabled={disabled}
              >
                <option value="water">Water</option>
                <option value="shore">Shore</option>
                <option value="unknown">Unknown</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2 text-faint"
                aria-hidden="true"
              />
            </span>
          </label>
        </div>

        <details className="group rounded-xl border border-line bg-canvas/40">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-xs font-medium text-muted transition hover:text-ink">
            <span className="inline-flex items-center gap-2">
              <Settings2 className="size-3.5 text-accent" aria-hidden="true" />
              Field conditions
            </span>
            <ChevronDown
              className="size-3.5 transition group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="space-y-3 border-t border-line p-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="label">Days since collection</span>
                <span className="relative block">
                  <CalendarDays
                    className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-faint"
                    aria-hidden="true"
                  />
                  <input
                    type="number"
                    min={0}
                    max={365}
                    className="field pl-9"
                    value={context.days_since_collection}
                    onChange={(event) =>
                      onChange(
                        "days_since_collection",
                        Math.max(0, Number(event.target.value) || 0),
                      )
                    }
                    disabled={disabled}
                  />
                </span>
              </label>
              <label className="block">
                <span className="label">Wind (m/s)</span>
                <span className="relative block">
                  <Wind
                    className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-faint"
                    aria-hidden="true"
                  />
                  <input
                    type="number"
                    min={0}
                    max={60}
                    step={0.5}
                    className="field pl-9"
                    value={context.wind_ms}
                    onChange={(event) =>
                      onChange(
                        "wind_ms",
                        Math.max(0, Number(event.target.value) || 0),
                      )
                    }
                    disabled={disabled}
                  />
                </span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="label">Wind direction</span>
                <input
                  className="field"
                  value={context.wind_dir}
                  onChange={(event) => onChange("wind_dir", event.target.value)}
                  placeholder="NE"
                  disabled={disabled}
                  maxLength={16}
                />
              </label>
              <label className="block">
                <span className="label">Weather</span>
                <input
                  className="field"
                  value={context.weather}
                  onChange={(event) => onChange("weather", event.target.value)}
                  placeholder="Sunny, cloudy…"
                  disabled={disabled}
                  maxLength={64}
                />
              </label>
            </div>

            <label className="block">
              <span className="label">Tide</span>
              <input
                className="field"
                value={context.tide}
                onChange={(event) => onChange("tide", event.target.value)}
                placeholder="Low / high tide…"
                disabled={disabled}
                maxLength={64}
              />
            </label>

            <div className="grid gap-2">
              <CheckField
                checked={context.sensitive_zone}
                onChange={(value) => onChange("sensitive_zone", value)}
                disabled={disabled}
                title="Near a sensitive area"
                hint="Adds context risk to severity."
              />
              <CheckField
                checked={context.weight_calibrated}
                onChange={(value) => onChange("weight_calibrated", value)}
                disabled={disabled}
                title="Weight calibrated"
                hint="Only if a verified kg conversion exists."
              />
            </div>
          </div>
        </details>
      </div>
    </section>
  );
}

function CheckField({
  checked,
  onChange,
  disabled,
  title,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled: boolean;
  title: string;
  hint: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-canvas/40 p-2.5 transition hover:border-line-strong">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        disabled={disabled}
        className="mt-0.5 size-4 rounded border-line accent-[#5eead4]"
      />
      <span>
        <span className="block text-xs font-medium text-ink">{title}</span>
        <span className="mt-0.5 block text-[10px] leading-4 text-faint">{hint}</span>
      </span>
    </label>
  );
}

function StepTitle({
  step,
  title,
  hint,
}: {
  step: string;
  title: string;
  hint?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-7 place-items-center rounded-lg border border-line bg-canvas font-mono text-[10px] font-semibold text-accent">
        {step}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        {hint && <span className="mt-0.5 block text-[10px] text-faint">{hint}</span>}
      </span>
    </div>
  );
}

function ResultsHeader({
  observation,
  stage,
}: {
  observation: ObservationRecord | null;
  stage: Stage;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="flex items-center gap-2 label">
          <Gauge className="size-3.5 text-accent" aria-hidden="true" />
          Analysis results
        </div>
        <h2 className="mt-1.5 text-xl font-semibold tracking-tight">
          {observation ? observation.segment_id : "Workspace"}
        </h2>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {observation && (
          <>
            <span className="chip">
              <MapPin className="size-3" aria-hidden="true" />
              {surfaceMeta[observation.surface_type]}
            </span>
            <span className="chip font-mono">{observation.observation_id}</span>
            <span className="chip">
              <Clock3 className="size-3" aria-hidden="true" />
              {formatDate(observation.created_at)}
            </span>
          </>
        )}
        {!observation && (
          <span className="chip">
            <ScanSearch className="size-3" aria-hidden="true" />
            {stage === "idle" ? "No image yet" : "Processing"}
          </span>
        )}
      </div>
    </div>
  );
}

function ResultsArea({
  observation,
  detection,
  recommendation,
  stage,
  elapsed,
  sourceImage,
  annotatedImage,
  activeImage,
  effectiveMode,
  setImageMode,
  modelVersion,
  detections,
  meanConfidence,
  totalArea,
  onDetect,
  onGenerate,
  onRegenerate,
  canGenerate,
  isBusy,
}: {
  observation: ObservationRecord | null;
  detection: DetectResponse | null;
  recommendation: NormalizedRecommendation | null;
  stage: Stage;
  elapsed: number;
  sourceImage: string | null;
  annotatedImage: string | null;
  activeImage: string | null;
  effectiveMode: ImageMode;
  setImageMode: (mode: ImageMode) => void;
  modelVersion: string;
  detections: Detection[];
  meanConfidence: number;
  totalArea: number;
  onDetect: () => void;
  onGenerate: () => void;
  onRegenerate: () => void;
  canGenerate: boolean;
  isBusy: boolean;
}) {
  if (stage === "loading") return <ResultsSkeleton />;

  if (!observation && (stage === "idle" || stage === "error")) {
    return <EmptyState />;
  }

  if (!observation && (stage === "uploading" || stage === "detecting")) {
    return <ProcessingCard stage={stage} elapsed={elapsed} previewUrl={sourceImage} />;
  }

  if (observation && !detection && stage !== "detecting") {
    return (
      <section className="panel overflow-hidden animate-fade-up">
        <div className="border-b border-line px-5 py-4">
          <StepTitle step="02" title="Image uploaded" hint="No detections yet" />
        </div>
        <div className="grid gap-5 p-5 md:grid-cols-[220px_minmax(0,1fr)] md:items-center">
          <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-canvas">
            {sourceImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={sourceImage}
                alt="Source image"
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <div className="grid h-full place-items-center">
                <ImageIcon className="size-6 text-faint" aria-hidden="true" />
              </div>
            )}
          </div>
          <div>
            <h3 className="text-base font-semibold">Run detection on this image</h3>
            <p className="mt-1 max-w-lg text-sm leading-6 text-muted">
              This image is already in history but has no boxes. Run YOLO and
              score severity before generating a recommendation.
            </p>
            <button
              type="button"
              onClick={onDetect}
              disabled={isBusy}
              className="btn-primary mt-4"
            >
              <ScanSearch className="size-4" aria-hidden="true" />
              Run detection
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (observation && !detection) {
    return <ProcessingCard stage={stage} elapsed={elapsed} previewUrl={sourceImage} />;
  }

  if (!detection) return <EmptyState />;

  const severity = detection.severity;
  const meta = severityMeta[severity.level];

  return (
    <>
      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1.42fr)_minmax(320px,0.78fr)]">
        <ImageCard
          annotatedImage={annotatedImage}
          activeImage={activeImage}
          effectiveMode={effectiveMode}
          setImageMode={setImageMode}
          detections={detections}
          modelVersion={modelVersion}
          imageSize={detection.image_size}
          isProcessing={false}
        />
        <SeverityCard
          severity={severity}
          detections={detections}
          meanConfidence={meanConfidence}
          totalArea={totalArea}
          surface={observation?.surface_type ?? "unknown"}
          context={observation?.context}
        />
      </div>

      <DetectionTable detections={detections} modelVersion={modelVersion} />

      <RecommendationPanel
        recommendation={recommendation}
        isRecommending={stage === "recommending"}
        elapsed={elapsed}
        canGenerate={canGenerate}
        onGenerate={onGenerate}
        onRegenerate={onRegenerate}
        hasDetection={detections.length > 0}
      />

      <div className="flex items-center gap-2 rounded-xl border border-line bg-panel/60 px-4 py-3 text-[11px] leading-5 text-faint">
        <Info className="size-3.5 shrink-0 text-accent/80" aria-hidden="true" />
        Severity engine: <span className="font-mono">{meta.label}</span> · score{" "}
        <span className="font-mono">{severity.score}</span>. This is a proposal only;
        a human must review it before dispatch.
      </div>
    </>
  );
}

function ImageCard({
  annotatedImage,
  activeImage,
  effectiveMode,
  setImageMode,
  detections,
  modelVersion,
  imageSize,
  isProcessing,
}: {
  annotatedImage: string | null;
  activeImage: string | null;
  effectiveMode: ImageMode;
  setImageMode: (mode: ImageMode) => void;
  detections: Detection[];
  modelVersion: string;
  imageSize: [number, number];
  isProcessing: boolean;
}) {
  const uniqueClasses = Array.from(
    new Set(detections.map((item) => item.class)),
  );

  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
        <div className="flex items-center gap-2">
          <StepTitle step="02" title="Annotated image" hint="Box + severity" />
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-line bg-canvas p-1">
          <button
            type="button"
            onClick={() => setImageMode("source")}
            className={cx(
              "rounded-md px-2.5 py-1 text-[10px] font-medium transition",
              effectiveMode === "source"
                ? "bg-panel-raised text-ink"
                : "text-faint hover:text-ink",
            )}
            aria-pressed={effectiveMode === "source"}
          >
            Original
          </button>
          <button
            type="button"
            onClick={() => setImageMode("annotated")}
            disabled={!annotatedImage}
            className={cx(
              "rounded-md px-2.5 py-1 text-[10px] font-medium transition disabled:cursor-not-allowed disabled:opacity-40",
              effectiveMode === "annotated"
                ? "bg-accent text-accent-ink"
                : "text-faint hover:text-ink",
            )}
            aria-pressed={effectiveMode === "annotated"}
          >
            Annotated
          </button>
        </div>
      </div>

      <div className="relative aspect-[4/3] bg-[#041017]">
        {activeImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={activeImage}
            alt={
              effectiveMode === "annotated"
                ? "Drone image with detection boxes and class labels"
                : "Original drone image"
            }
            className="absolute inset-0 h-full w-full object-contain"
          />
        ) : (
          <div className="grid h-full place-items-center">
            <ImageIcon className="size-8 text-faint" aria-hidden="true" />
          </div>
        )}
        {isProcessing && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="animate-scan h-20 w-full bg-gradient-to-b from-transparent via-accent/30 to-transparent" />
          </div>
        )}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <span className="rounded-full border border-white/10 bg-black/55 px-2.5 py-1 text-[10px] font-medium text-white/85 backdrop-blur">
            {effectiveMode === "annotated" ? "ANNOVIS" : "SOURCE"}
          </span>
          {imageSize[0] > 0 && (
            <span className="rounded-full border border-white/10 bg-black/55 px-2.5 py-1 font-mono text-[10px] text-white/70 backdrop-blur">
              {imageSize[0]}×{imageSize[1]}
            </span>
          )}
        </div>
        {activeImage && (
          <a
            href={activeImage}
            download
            className="absolute top-3 right-3 inline-flex size-9 items-center justify-center rounded-lg border border-white/10 bg-black/55 text-white/80 backdrop-blur transition hover:bg-black/70 hover:text-white"
            aria-label="Download annotated image"
            title="Download annotated image"
          >
            <Download className="size-4" aria-hidden="true" />
          </a>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          {uniqueClasses.length > 0 ? (
            uniqueClasses.map((name) => (
              <span key={name} className="inline-flex items-center gap-1.5 text-[10px] text-muted">
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: classColor(name) }}
                />
                {name}
              </span>
            ))
          ) : (
            <span className="text-[10px] text-faint">No classes</span>
          )}
        </div>
        <span className="font-mono text-[10px] text-faint">{modelVersion}</span>
      </div>
    </section>
  );
}

function SeverityCard({
  severity,
  detections,
  meanConfidence,
  totalArea,
  surface,
  context,
}: {
  severity: SeverityAssessment;
  detections: Detection[];
  meanConfidence: number;
  totalArea: number;
  surface: ContextForm["surface_type"];
  context?: ContextForm;
}) {
  const meta = severityMeta[severity.level];
  return (
    <section className="panel overflow-hidden">
      <div className="border-b border-line px-4 py-3.5">
        <div className="flex items-center gap-2 label">
          <Gauge className="size-3.5 text-accent" aria-hidden="true" />
          Severity engine
        </div>
      </div>
      <div className="p-4">
        <div className="flex flex-col items-center gap-4">
          <SeverityGauge score={severity.score} level={severity.level} size={156} />
          <div className="w-full min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{meta.label}</span>
              <span className="font-mono text-[10px] text-faint">{severity.engine_version}</span>
            </div>
            <p className="mt-1 text-xs leading-5 text-muted">
              {detections.length} objects · area coverage{" "}
              {formatPercent(totalArea, 1)}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 2xl:grid-cols-2">
              <Stat label="Detections" value={String(detections.length)} />
              <Stat label="Confidence TB" value={formatPercent(meanConfidence, 0)} />
              <Stat label="Surface" value={surfaceMeta[surface]} />
              <Stat
                label="Days since"
                value={String(context?.days_since_collection ?? 0)}
              />
            </div>
          </div>
        </div>

        <div className="mt-4 border-t border-line pt-3">
          <div className="label">Severity factors</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {severity.factors.map((factor) => (
              <span key={factor} className="chip font-mono text-[10px]">
                {factor}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <span className="chip justify-start">
            <Wind className="size-3" aria-hidden="true" />
            {context?.wind_ms ?? 0} m/s {context?.wind_dir || ""}
          </span>
          <span className="chip justify-start">
            <CloudSun className="size-3" aria-hidden="true" />
            {context?.weather || "Not recorded"}
          </span>
        </div>
        {context?.sensitive_zone && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-300/20 bg-amber-400/10 px-3 py-2 text-[11px] leading-5 text-amber-100">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Near a sensitive area — context risk has been added to severity.
          </div>
        )}
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-canvas/60 px-2.5 py-2">
      <div className="text-[9px] tracking-[0.12em] text-faint uppercase">{label}</div>
      <div className="mt-1 truncate font-mono text-xs text-ink">{value}</div>
    </div>
  );
}

function DetectionTable({
  detections,
  modelVersion,
}: {
  detections: Detection[];
  modelVersion: string;
}) {
  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="size-4 text-accent" aria-hidden="true" />
          <h3 className="text-sm font-semibold">Detection</h3>
          <span className="chip font-mono">{detections.length}</span>
        </div>
        <span className="font-mono text-[10px] text-faint">{modelVersion}</span>
      </div>

      {detections.length === 0 ? (
        <div className="flex items-start gap-3 p-4">
          <div className="grid size-9 shrink-0 place-items-center rounded-lg border border-amber-300/20 bg-amber-400/10">
            <AlertTriangle className="size-4 text-amber-300" aria-hidden="true" />
          </div>
          <div>
            <div className="text-sm font-medium text-amber-100">
              No detections
            </div>
            <p className="mt-1 text-xs leading-5 text-muted">
              This image has no boxes. When generating a recommendation, the pipeline will
              return a “recheck” instead of letting the model invent counts.
            </p>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line text-[9px] tracking-[0.14em] text-faint uppercase">
                <th className="px-4 py-2.5 font-medium">ID</th>
                <th className="px-4 py-2.5 font-medium">Class</th>
                <th className="px-4 py-2.5 font-medium">Confidence</th>
                <th className="px-4 py-2.5 font-medium">Area</th>
              </tr>
            </thead>
            <tbody>
              {detections.map((item) => (
                <tr key={item.detection_id} className="border-b border-line/70 last:border-0">
                  <td className="px-4 py-3 font-mono text-[10px] text-muted">
                    {item.detection_id}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-2 text-xs">
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: classColor(item.class) }}
                      />
                      {item.class}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-canvas">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, item.confidence * 100)}%`,
                            backgroundColor: classColor(item.class),
                          }}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-ink">
                        {formatPercent(item.confidence, 0)}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[10px] text-muted">
                    {formatPercent(item.area_ratio, 2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ProcessingCard({
  stage,
  elapsed,
  previewUrl,
}: {
  stage: Stage;
  elapsed: number;
  previewUrl: string | null;
}) {
  const activeIndex = stage === "uploading" ? 0 : stage === "detecting" ? 1 : 2;
  const steps = [
    { label: "Upload image", icon: UploadCloud },
    { label: "Detect & severity", icon: ScanSearch },
    { label: "Recommendation", icon: Sparkles },
  ];

  return (
    <section className="panel overflow-hidden animate-fade-up">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div className="flex items-center gap-2 label">
          <Loader2 className="size-3.5 animate-spin text-accent" aria-hidden="true" />
          Processing
        </div>
        <span className="font-mono text-[11px] text-accent" aria-live="polite">
          {formatElapsed(elapsed)}
        </span>
      </div>
      <div className="grid gap-5 p-5 md:grid-cols-[220px_minmax(0,1fr)] md:items-center">
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-canvas">
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Image being processed"
              className="absolute inset-0 h-full w-full object-cover opacity-80"
            />
          ) : (
            <div className="grid h-full place-items-center">
              <ImageIcon className="size-7 text-faint" aria-hidden="true" />
            </div>
          )}
          <div className="absolute inset-0 overflow-hidden">
            <div className="animate-scan h-16 w-full bg-gradient-to-b from-transparent via-accent/35 to-transparent" />
          </div>
        </div>
        <div>
          <h3 className="text-base font-semibold">
            {stage === "uploading" ? "Uploading image to the local API" : "YOLO is detecting and scoring severity"}
          </h3>
          <p className="mt-1 max-w-lg text-sm leading-6 text-muted">
            {stage === "uploading"
              ? "The image is stored locally and never sent out."
              : "The detector finds objects; the severity engine scores density, hazard, area, confidence and context."}
          </p>
          <div className="mt-5 grid gap-2 sm:grid-cols-3">
            {steps.map((step, index) => {
              const done = index < activeIndex;
              const active = index === activeIndex;
              const Icon = step.icon;
              return (
                <div
                  key={step.label}
                  className={cx(
                    "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[10px]",
                    done
                      ? "border-emerald-300/20 bg-emerald-400/10 text-emerald-200"
                      : active
                        ? "border-accent/30 bg-accent/10 text-accent"
                        : "border-line bg-canvas/60 text-faint",
                  )}
                >
                  {done ? (
                    <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Icon className={cx("size-3.5 shrink-0", active && "animate-pulse")} aria-hidden="true" />
                  )}
                  <span className="truncate">{step.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function EmptyState() {
  return (
    <section className="panel relative overflow-hidden animate-fade-up">
      <div className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/samples/water_01.jpg"
          alt=""
          className="h-full w-full object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-canvas via-canvas/90 to-canvas/70" />
      </div>
      <div className="relative p-6 sm:p-8">
        <div className="grid size-14 place-items-center rounded-2xl border border-accent/25 bg-accent/10">
          <ScanSearch className="size-6 text-accent" aria-hidden="true" />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold tracking-tight">
            No image analyzed yet
          </h2>
          <span className="chip">Local-first</span>
        </div>
        <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
          Choose a drone image, fill in the survey context, then click Analyze.
          The pipeline runs YOLO → severity → vision model.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            { step: "01", title: "Upload image", text: "Drag and drop or pick a sample." },
            { step: "02", title: "Detect & severity", text: "Boxes, labels, score 0–100." },
            { step: "03", title: "Recommendation", text: "Actions, safety, hotspots." },
          ].map((item, index) => (
            <div key={item.step} className="flex items-start gap-3 rounded-xl border border-line bg-panel-raised/60 p-3">
              <span className="font-mono text-[10px] font-semibold text-accent">{item.step}</span>
              <div>
                <div className="text-xs font-semibold">{item.title}</div>
                <div className="mt-1 text-[11px] leading-5 text-faint">{item.text}</div>
              </div>
              {index < 2 && (
                <ArrowRight className="ml-auto hidden size-3.5 text-faint sm:block" aria-hidden="true" />
              )}
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3 text-[11px] text-faint">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-accent/80" aria-hidden="true" />
            Images stay on this machine
          </span>
          <span className="inline-flex items-center gap-1.5">
            <FileJson className="size-3.5 text-accent/80" aria-hidden="true" />
            Raw JSON for review
          </span>
        </div>
      </div>
    </section>
  );
}

function ResultsSkeleton() {
  return (
    <div className="space-y-5">
      <div className="panel h-72 animate-pulse bg-panel-raised/40" />
      <div className="panel h-40 animate-pulse bg-panel-raised/30" />
    </div>
  );
}
