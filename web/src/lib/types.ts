export type SurfaceType = "water" | "shore" | "unknown";

export type SeverityLevel = "low" | "medium" | "high" | "critical";

export type Priority = "P0" | "P1" | "P2" | "P3";

export type Owner = "admin" | "ranger" | "specialist" | "citizen";

export interface ObservationContext {
  segment_id: string;
  surface_type: SurfaceType;
  days_since_collection: number;
  wind_ms: number;
  wind_dir: string;
  weather: string;
  tide: string;
  sensitive_zone: boolean;
  weight_calibrated: boolean;
}

export interface ObservationRecord {
  observation_id: string;
  segment_id: string;
  surface_type: SurfaceType;
  image_path: string;
  annotated_path: string | null;
  mask_path: string | null;
  context: ObservationContext;
  created_at: string;
  image_url?: string;
}

export interface Detection {
  detection_id: string;
  class: string;
  confidence: number;
  box: [number, number, number, number];
  area_ratio: number;
  model_version: string;
}

export interface SeverityAssessment {
  score: number;
  level: SeverityLevel;
  factors: string[];
  engine_version: string;
}

export interface DetectResponse {
  observation_id: string;
  image_url: string;
  annotated_image_url: string | null;
  mask_overlay_url: string | null;
  image_size: [number, number];
  detections: Detection[];
  severity: SeverityAssessment;
}

export interface Hotspot {
  zone: string;
  detection_ids: string[];
  description: string;
}

export interface RecommendedAction {
  order: number;
  action: string;
  owner: Owner;
  within_hours: number;
}

export interface DataQuality {
  status: "good" | "partial" | "poor";
  issues: string[];
  needs_human_review: boolean;
}

export interface RecommendationPayload {
  priority: Priority;
  priority_reason: string;
  severity: {
    level: SeverityLevel;
    reason: string;
    factors: string[];
  };
  summary: string;
  spatial_summary: string;
  hotspots: Hotspot[];
  recommended_actions: RecommendedAction[];
  equipment: string[];
  access_notes: string;
  recycling_notes: string;
  safety_notes: string[];
  data_quality: DataQuality;
  uncertainties: string[];
  evidence_detection_ids: string[];
}

export interface RecommendResponse {
  observation_id: string;
  engine: "ollama" | "fallback";
  model: string;
  latency_ms: number;
  recommendation: RecommendationPayload;
}

export interface NormalizedRecommendation extends RecommendationPayload {
  engine?: string;
  model?: string;
  latency_ms?: number;
  created_at?: string;
  recommendation_id?: string;
}

export interface StoredRecommendation extends Partial<RecommendationPayload> {
  recommendation_id?: string;
  observation_id?: string;
  engine?: string;
  model?: string;
  latency_ms?: number;
  created_at?: string;
  severity_level?: SeverityLevel;
  actions?: RecommendedAction[];
  raw?: RecommendationPayload;
}

export interface ObservationDetailResponse {
  observation: ObservationRecord;
  detections: Detection[];
  severity: SeverityAssessment | null;
  recommendation: StoredRecommendation | null;
}

export interface HistoryItem {
  observation_id: string;
  segment_id: string;
  surface_type: SurfaceType;
  image_path: string;
  annotated_path: string | null;
  mask_path: string | null;
  context: ObservationContext;
  created_at: string;
  has_detection: boolean;
  has_recommendation: boolean;
}

export interface HealthResponse {
  status: string;
  version: string;
  detector_mode: string;
  detector_loaded: boolean;
  detector_version?: string;
  ollama_base_url: string;
  ollama_model: string;
  ollama_reachable: boolean;
  ollama_models: string[];
  ollama_vision_models?: string[];
}

export interface DetectorTestResponse {
  image_url: string;
  annotated_image_url: string;
  image_size: [number, number];
  detections: Detection[];
  severity: SeverityAssessment | null;
  model_version: string;
  model_kind: string;
  latency_ms: number;
}

export interface VisionBox {
  label: string;
  confidence?: number | null;
  box: [number, number, number, number];
}

export interface VisionTestResponse {
  model: string;
  latency_ms: number;
  content: string;
  format_json: boolean;
  want_boxes: boolean;
  detections: VisionBox[];
  truncated?: boolean;
  eval_count?: number | null;
  prompt_eval_count?: number | null;
}

export interface ContextForm {
  segment_id: string;
  surface_type: SurfaceType;
  days_since_collection: number;
  wind_ms: number;
  wind_dir: string;
  weather: string;
  tide: string;
  sensitive_zone: boolean;
  weight_calibrated: boolean;
}
