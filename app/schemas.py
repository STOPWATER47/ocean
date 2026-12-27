from __future__ import annotations

from enum import Enum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class SurfaceType(str, Enum):
    water = "water"
    shore = "shore"
    unknown = "unknown"


class Priority(str, Enum):
    P0 = "P0"
    P1 = "P1"
    P2 = "P2"
    P3 = "P3"


class SeverityLevel(str, Enum):
    low = "low"
    medium = "medium"
    high = "high"
    critical = "critical"


class Owner(str, Enum):
    admin = "admin"
    ranger = "ranger"
    specialist = "specialist"
    citizen = "citizen"


class DataStatus(str, Enum):
    good = "good"
    partial = "partial"
    poor = "poor"


class Detection(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="forbid")

    detection_id: str
    class_name: str = Field(alias="class")
    confidence: float = Field(ge=0.0, le=1.0)
    box: list[float] = Field(min_length=4, max_length=4, description="x1, y1, x2, y2 in pixels")
    area_ratio: float = Field(ge=0.0, le=1.0)
    model_version: str = "unknown"

    def to_llm_dict(self) -> dict:
        return self.model_dump(by_alias=True)


class ObservationContext(BaseModel):
    model_config = ConfigDict(extra="forbid")

    segment_id: str
    surface_type: SurfaceType = SurfaceType.unknown
    days_since_collection: int = Field(default=0, ge=0)
    wind_ms: float = Field(default=0.0, ge=0.0)
    wind_dir: str = ""
    weather: str = ""
    tide: str = ""
    sensitive_zone: bool = False
    weight_calibrated: bool = False


class SeverityAssessment(BaseModel):
    """Computed by the deterministic severity engine before the LLM."""

    model_config = ConfigDict(extra="forbid")

    score: float = Field(ge=0.0, le=100.0)
    level: SeverityLevel
    factors: list[str]
    engine_version: str = "severity-v1"


class SeverityOut(BaseModel):
    """Returned by the LLM. The LLM explains, the engine score is the anchor."""

    model_config = ConfigDict(extra="forbid")

    level: SeverityLevel
    reason: str
    factors: list[str]


class Hotspot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    zone: str
    detection_ids: list[str] = Field(default_factory=list)
    description: str


class RecommendedAction(BaseModel):
    model_config = ConfigDict(extra="forbid")

    order: int = Field(ge=1)
    action: str
    owner: Owner
    within_hours: int = Field(ge=0)


class DataQuality(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: DataStatus
    issues: list[str] = Field(default_factory=list)
    needs_human_review: bool = False


class Recommendation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    priority: Priority
    priority_reason: str
    severity: SeverityOut
    summary: str
    spatial_summary: str
    hotspots: list[Hotspot] = Field(default_factory=list, max_length=4)
    recommended_actions: list[RecommendedAction] = Field(min_length=1, max_length=6)
    equipment: list[str] = Field(default_factory=list)
    access_notes: str = ""
    recycling_notes: str = ""
    safety_notes: list[str] = Field(default_factory=list)
    data_quality: DataQuality
    uncertainties: list[str] = Field(default_factory=list)
    evidence_detection_ids: list[str] = Field(default_factory=list)


class DetectResponse(BaseModel):
    observation_id: str
    image_url: str
    annotated_image_url: str | None = None
    mask_overlay_url: str | None = None
    image_size: list[int]
    detections: list[Detection]
    severity: SeverityAssessment


class RecommendResponse(BaseModel):
    observation_id: str
    engine: Literal["ollama", "fallback"]
    model: str
    latency_ms: int
    recommendation: Recommendation


class ObservationSummary(BaseModel):
    observation_id: str
    segment_id: str
    surface_type: SurfaceType
    created_at: str
    has_detection: bool = False
    has_recommendation: bool = False


class ObservationDetail(BaseModel):
    observation: dict
    detections: list[Detection] = Field(default_factory=list)
    severity: SeverityAssessment | None = None
    recommendation: dict | None = None


class FeedbackRequest(BaseModel):
    detection_id: str | None = Field(default=None, max_length=64)
    corrected_class: str | None = Field(default=None, max_length=64)
    reason: str = Field(default="", max_length=1000)


class HealthResponse(BaseModel):
    status: str
    version: str
    detector_mode: str
    detector_loaded: bool
    detector_version: str = ""
    ollama_base_url: str
    ollama_model: str
    ollama_reachable: bool
    ollama_models: list[str] = Field(default_factory=list)
    ollama_vision_models: list[str] = Field(default_factory=list)


class VisionBox(BaseModel):
    label: str
    confidence: float | None = None
    # Normalized 0..1: [x1, y1, x2, y2], top-left origin.
    box: list[float] = Field(min_length=4, max_length=4)


class DetectorTestResponse(BaseModel):
    image_url: str
    annotated_image_url: str
    image_size: list[int] = Field(default_factory=list)
    detections: list[Detection] = Field(default_factory=list)
    severity: SeverityAssessment | None = None
    model_version: str = ""
    model_kind: str = ""
    latency_ms: int = 0


class VisionTestResponse(BaseModel):
    model: str
    latency_ms: int
    content: str
    format_json: bool = False
    want_boxes: bool = False
    detections: list[VisionBox] = Field(default_factory=list)
    truncated: bool = False
    eval_count: int | None = None
    prompt_eval_count: int | None = None
