import type {
  ContextForm,
  DetectResponse,
  DetectorTestResponse,
  HealthResponse,
  HistoryItem,
  NormalizedRecommendation,
  ObservationDetailResponse,
  ObservationRecord,
  RecommendationPayload,
  RecommendResponse,
  StoredRecommendation,
  VisionTestResponse,
} from "@/lib/types";

export const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000"
).replace(/\/$/, "");

export class ApiError extends Error {
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      "Cannot reach the API. Check that FastAPI is running on port 8000.",
    );
  }

  if (!response.ok) {
    let message = `HTTP ${response.status}`;
    try {
      const data = (await response.json()) as { detail?: unknown };
      if (typeof data.detail === "string") {
        message = data.detail;
      } else if (Array.isArray(data.detail)) {
        message = "The request payload is invalid.";
      }
    } catch {
      // Keep the HTTP status when the body is not JSON.
    }
    throw new ApiError(message, response.status);
  }

  return (await response.json()) as T;
}

export function assetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith("/") ? "" : "/"}${path}`;
}

export function sourceImageUrl(observation: ObservationRecord | null): string | null {
  if (!observation) return null;
  return assetUrl(observation.image_url) ?? `${API_BASE}/uploads/${observation.observation_id}.jpg`;
}

export function annotatedImageUrl(
  observation: ObservationRecord | null,
): string | null {
  if (!observation?.annotated_path) return null;
  return `${API_BASE}/outputs/${observation.observation_id}/annotated.jpg`;
}

export function maskOverlayUrl(observation: ObservationRecord | null): string | null {
  if (!observation?.mask_path) return null;
  return `${API_BASE}/outputs/${observation.observation_id}/masks.png`;
}

export function historyThumbUrl(item: HistoryItem): string {
  return `${API_BASE}/uploads/${item.observation_id}.jpg`;
}

export function normalizeRecommendation(
  value: RecommendationPayload | StoredRecommendation | null | undefined,
): NormalizedRecommendation | null {
  if (!value) return null;
  const stored = value as StoredRecommendation;
  const raw = (stored.raw ?? value) as RecommendationPayload;

  return {
    priority: raw.priority ?? "P3",
    priority_reason: raw.priority_reason ?? "",
    severity: raw.severity ?? {
      level: stored.severity_level ?? "low",
      reason: "",
      factors: [],
    },
    summary: raw.summary ?? "",
    spatial_summary: raw.spatial_summary ?? "",
    hotspots: raw.hotspots ?? [],
    recommended_actions: raw.recommended_actions ?? stored.actions ?? [],
    equipment: raw.equipment ?? [],
    access_notes: raw.access_notes ?? "",
    recycling_notes: raw.recycling_notes ?? "",
    safety_notes: raw.safety_notes ?? [],
    data_quality: raw.data_quality ?? {
      status: "partial",
      issues: [],
      needs_human_review: true,
    },
    uncertainties: raw.uncertainties ?? [],
    evidence_detection_ids: raw.evidence_detection_ids ?? [],
    engine: stored.engine,
    model: stored.model,
    latency_ms: stored.latency_ms,
    created_at: stored.created_at,
    recommendation_id: stored.recommendation_id,
  };
}

export async function checkHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/health");
}

export async function createObservation(
  file: File,
  context: ContextForm,
): Promise<ObservationRecord> {
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("segment_id", context.segment_id.trim() || "DEMO-01");
  form.append("surface_type", context.surface_type);
  form.append("days_since_collection", String(context.days_since_collection));
  form.append("wind_ms", String(context.wind_ms));
  form.append("wind_dir", context.wind_dir);
  form.append("weather", context.weather);
  form.append("tide", context.tide);
  form.append("sensitive_zone", String(context.sensitive_zone));
  form.append("weight_calibrated", String(context.weight_calibrated));

  return request<ObservationRecord>("/api/observations", {
    method: "POST",
    body: form,
  });
}

export async function detectObservation(id: string): Promise<DetectResponse> {
  return request<DetectResponse>(`/api/observations/${id}/detect`, {
    method: "POST",
  });
}

export async function recommendObservation(
  id: string,
  force = false,
): Promise<RecommendResponse> {
  const suffix = force ? "?force=true" : "";
  return request<RecommendResponse>(`/api/observations/${id}/recommend${suffix}`, {
    method: "POST",
  });
}

export async function detectorTest(
  file: File,
  conf: number,
  imgsz: number,
): Promise<DetectorTestResponse> {
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("conf", String(conf));
  form.append("imgsz", String(imgsz));
  return request<DetectorTestResponse>("/api/detector/test", {
    method: "POST",
    body: form,
  });
}

export async function visionTest(
  file: File,
  prompt: string,
  model: string,
  formatJson: boolean,
  numPredict = 512,
  wantBoxes = false,
): Promise<VisionTestResponse> {
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("prompt", prompt);
  form.append("model", model);
  form.append("format_json", String(formatJson));
  form.append("num_predict", String(numPredict));
  form.append("want_boxes", String(wantBoxes));
  return request<VisionTestResponse>("/api/vision/test", {
    method: "POST",
    body: form,
  });
}

export async function listObservations(limit = 16): Promise<HistoryItem[]> {
  return request<HistoryItem[]>(`/api/observations?limit=${limit}`);
}

export async function getObservation(id: string): Promise<ObservationDetailResponse> {
  return request<ObservationDetailResponse>(`/api/observations/${id}`);
}

export async function loadSample(name: string): Promise<File> {
  const response = await fetch(`/samples/${name}`, { cache: "no-store" });
  if (!response.ok) {
    throw new ApiError("Could not load the sample image.");
  }
  const blob = await response.blob();
  return new File([blob], name, { type: blob.type || "image/jpeg" });
}
