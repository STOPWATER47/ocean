from __future__ import annotations

import io
import logging
import uuid
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError

from . import __version__
from .annotate import draw_annotations
from .config import settings
from .detector import Detector
from .ollama_client import OllamaClient, OllamaError
from .schemas import (
    DetectResponse,
    FeedbackRequest,
    HealthResponse,
    ObservationContext,
    ObservationDetail,
    Recommendation,
    RecommendResponse,
    SurfaceType,
)
from .severity import compute_severity
from .storage import Storage

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
LOGGER = logging.getLogger("marine.api")

# Refuse "decompression bomb" images (tiny files that expand to huge pixel counts).
Image.MAX_IMAGE_PIXELS = settings.max_image_pixels
_ID_RE = __import__("re").compile(r"^obs_[0-9a-f]{12}$")
_SHORT = 64  # max length for free-text form fields

settings.ensure_dirs()

app = FastAPI(
    title="Marine Litter AI",
    version=__version__,
    description="Local multi-model pipeline: YOLO detector -> severity engine -> Ollama vision -> recommendations.",
    docs_url="/docs" if settings.enable_docs else None,
    redoc_url="/redoc" if settings.enable_docs else None,
    openapi_url="/openapi.json" if settings.enable_docs else None,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

app.mount("/outputs", StaticFiles(directory=str(settings.output_dir)), name="outputs")
app.mount("/uploads", StaticFiles(directory=str(settings.upload_dir)), name="uploads")

storage = Storage(settings.db_path)
detector = Detector(settings)
ollama = OllamaClient(settings)


def _observation_or_404(observation_id: str) -> dict:
    if not _ID_RE.match(observation_id):
        raise HTTPException(status_code=404, detail="Observation not found")
    observation = storage.get_observation(observation_id)
    if observation is None:
        raise HTTPException(status_code=404, detail="Observation not found")
    return observation


def _read_image_size(path: str | Path) -> list[int]:
    with Image.open(path) as image:
        width, height = image.size
        return [width, height]


def _output_urls(observation_id: str) -> tuple[str | None, str | None]:
    annotated = settings.output_dir / observation_id / "annotated.jpg"
    mask = settings.output_dir / observation_id / "masks.png"
    annotated_url = f"/outputs/{observation_id}/annotated.jpg" if annotated.exists() else None
    mask_url = f"/outputs/{observation_id}/masks.png" if mask.exists() else None
    return annotated_url, mask_url


@app.get("/", response_class=HTMLResponse)
def index() -> str:
    return """
    <!doctype html>
    <html lang="vi">
    <head><meta charset="utf-8"><title>Marine Litter AI</title>
    <style>
      body{font-family:system-ui,Segoe UI,sans-serif;max-width:760px;margin:48px auto;padding:0 20px;
           background:#f5f7f1;color:#0f1f1e;line-height:1.6}
      code{background:#eaf0ea;padding:2px 5px;border-radius:4px}
      a{color:#0d5c56}
      .card{border:1px solid #d2dbd3;border-radius:12px;padding:18px;background:#fff;margin:18px 0}
    </style></head>
    <body>
      <h1>Marine Litter AI</h1>
      <p>Local pipeline: YOLO → severity engine → Ollama vision → recommendation.</p>
      <div class="card">
        <h2>Quick test</h2>
        <ol>
          <li>Open <a href="/docs">/docs</a> for Swagger UI.</li>
          <li>Upload an image with <code>POST /api/observations</code>.</li>
          <li>Call <code>POST /api/observations/{id}/detect</code>.</li>
          <li>Call <code>POST /api/observations/{id}/recommend</code>.</li>
        </ol>
        <p>CLI: <code>python run_demo.py data/samples/water_01.jpg --surface water</code></p>
      </div>
    </body></html>
    """


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    reachable, models = ollama.health()
    return HealthResponse(
        status="ok",
        version=__version__,
        detector_mode=settings.detector_mode,
        detector_loaded=detector.loaded,
        # Do not reveal internal hosts unless debugging locally.
        ollama_base_url=settings.ollama_base_url if settings.enable_docs else "hidden",
        ollama_model=settings.ollama_model,
        ollama_reachable=reachable,
        ollama_models=models,
    )


@app.post("/api/observations")
async def create_observation(
    file: Annotated[UploadFile, File(description="Drone image (JPG/PNG)")],
    segment_id: Annotated[str, Form()] = "DEMO-01",
    surface_type: Annotated[str, Form()] = "water",
    days_since_collection: Annotated[int, Form()] = 0,
    wind_ms: Annotated[float, Form()] = 0.0,
    wind_dir: Annotated[str, Form()] = "",
    weather: Annotated[str, Form()] = "",
    tide: Annotated[str, Form()] = "",
    sensitive_zone: Annotated[bool, Form()] = False,
    weight_calibrated: Annotated[bool, Form()] = False,
) -> dict:
    try:
        surface = SurfaceType(surface_type)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="surface_type must be water, shore or unknown") from exc

    for name, value in (("segment_id", segment_id), ("wind_dir", wind_dir), ("weather", weather), ("tide", tide)):
        if len(value) > _SHORT:
            raise HTTPException(status_code=422, detail=f"{name} is too long")

    # Read in chunks so an oversized upload is refused before it fills memory.
    limit = settings.max_upload_mb * 1024 * 1024
    chunks, size = [], 0
    while chunk := await file.read(1024 * 1024):
        size += len(chunk)
        if size > limit:
            raise HTTPException(status_code=413, detail=f"Image larger than {settings.max_upload_mb} MB")
        chunks.append(chunk)
    contents = b"".join(chunks)
    if not contents:
        raise HTTPException(status_code=400, detail="Empty upload")

    observation_id = "obs_" + uuid.uuid4().hex[:12]
    image_path = settings.upload_dir / f"{observation_id}.jpg"
    try:
        with Image.open(io.BytesIO(contents)) as image:
            image.convert("RGB").save(image_path, format="JPEG", quality=94)
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(status_code=400, detail="Cannot decode image") from exc

    context = ObservationContext(
        segment_id=segment_id,
        surface_type=surface,
        days_since_collection=max(0, days_since_collection),
        wind_ms=max(0.0, wind_ms),
        wind_dir=wind_dir,
        weather=weather,
        tide=tide,
        sensitive_zone=sensitive_zone,
        weight_calibrated=weight_calibrated,
    )
    record = storage.create_observation(
        observation_id=observation_id,
        segment_id=segment_id,
        surface_type=surface.value,
        image_path=str(image_path),
        context=context,
    )
    record["image_url"] = f"/uploads/{observation_id}.jpg"
    return record


@app.post("/api/observations/{observation_id}/detect", response_model=DetectResponse)
def detect(observation_id: str) -> DetectResponse:
    observation = _observation_or_404(observation_id)
    image_path = Path(observation["image_path"])
    if not image_path.exists():
        raise HTTPException(status_code=410, detail="Source image is missing")

    try:
        output = detector.run(image_path)
    except Exception as exc:  # noqa: BLE001
        LOGGER.exception("Detector failed for %s", observation_id)
        raise HTTPException(
            status_code=503,
            detail="Detector failed. See the server log.",
        ) from exc

    context = ObservationContext(**observation["context"])
    severity = compute_severity(output.detections, context)

    out_dir = settings.output_dir / observation_id
    out_dir.mkdir(parents=True, exist_ok=True)
    annotated_path = out_dir / "annotated.jpg"
    mask_path = out_dir / "masks.png"
    has_masks = any(len(polygon) >= 3 for polygon in output.mask_polygons)
    mask_arg = mask_path if has_masks else None
    draw_annotations(
        image_path=image_path,
        detections=output.detections,
        severity=severity,
        surface_type=observation["surface_type"],
        out_path=annotated_path,
        observation_id=observation_id,
        mask_polygons=output.mask_polygons if has_masks else None,
        mask_out_path=mask_arg,
    )
    if not has_masks and mask_path.exists():
        mask_path.unlink(missing_ok=True)

    storage.save_detections(observation_id, output.detections)
    storage.save_severity(observation_id, severity)
    storage.update_observation_paths(
        observation_id,
        annotated_path=str(annotated_path),
        mask_path=str(mask_path) if has_masks else None,
    )

    annotated_url, mask_url = _output_urls(observation_id)
    return DetectResponse(
        observation_id=observation_id,
        image_url=f"/uploads/{observation_id}.jpg",
        annotated_image_url=annotated_url,
        mask_overlay_url=mask_url,
        image_size=list(output.image_size),
        detections=output.detections,
        severity=severity,
    )


@app.post("/api/observations/{observation_id}/recommend", response_model=RecommendResponse)
def recommend(observation_id: str, force: bool = False) -> RecommendResponse:
    observation = _observation_or_404(observation_id)
    detections = storage.get_detections(observation_id)
    severity = storage.get_severity(observation_id)
    annotated_path = settings.output_dir / observation_id / "annotated.jpg"

    if not force:
        existing = storage.get_recommendation(observation_id)
        if existing:
            try:
                stored = Recommendation.model_validate(existing["raw"])
                return RecommendResponse(
                    observation_id=observation_id,
                    engine=existing["engine"],  # type: ignore[arg-type]
                    model=existing["model"],
                    latency_ms=0,
                    recommendation=stored,
                )
            except Exception:  # noqa: BLE001
                LOGGER.warning("Stored recommendation invalid; regenerating %s", observation_id)

    if not detections and severity is None:
        raise HTTPException(status_code=409, detail="Run /detect first")
    if not annotated_path.exists():
        raise HTTPException(status_code=409, detail="Annotated image missing; run /detect again")
    if severity is None:
        raise HTTPException(status_code=409, detail="Severity missing; run /detect again")

    input_json = {
        "observation_id": observation_id,
        "segment_id": observation["segment_id"],
        "surface_type": observation["surface_type"],
        "annotated_image_path": str(annotated_path),
        "mask_overlay_path": observation.get("mask_path"),
        "image_size": _read_image_size(annotated_path),
        "detections": [d.to_llm_dict() for d in detections],
        "severity": severity.model_dump(mode="json"),
        "context": observation["context"],
    }

    engine = "ollama"
    model = settings.ollama_model
    latency_ms = 0
    if not detections:
        # Do not ask the LLM to invent objects when the detector found nothing.
        recommendation = ollama.fallback_recommendation(input_json, severity)
        engine = "fallback"
        model = "no-detection"
    else:
        try:
            recommendation, meta = ollama.recommend(input_json, annotated_path)
            latency_ms = int(meta.get("latency_ms", 0))
        except OllamaError as exc:
            LOGGER.warning("Ollama recommendation failed for %s: %s", observation_id, exc)
            if not settings.allow_fallback_recommendation:
                raise HTTPException(status_code=502, detail="Recommendation service failed. See the server log.") from exc
            recommendation = ollama.fallback_recommendation(input_json, severity)
            engine = "fallback"
            model = "rule-based-fallback"

    storage.save_recommendation(observation_id, recommendation, engine=engine, model=model)
    return RecommendResponse(
        observation_id=observation_id,
        engine=engine,  # type: ignore[arg-type]
        model=model,
        latency_ms=latency_ms,
        recommendation=recommendation,
    )


@app.get("/api/observations/{observation_id}", response_model=ObservationDetail)
def get_observation(observation_id: str) -> ObservationDetail:
    full = storage.get_full(observation_id)
    if full is None:
        raise HTTPException(status_code=404, detail="Observation not found")
    return ObservationDetail(**full)


@app.get("/api/observations")
def list_observations(limit: int = 50) -> list[dict]:
    return storage.list_observations(limit=max(1, min(limit, 200)))


@app.post("/api/observations/{observation_id}/feedback")
def feedback(observation_id: str, request: FeedbackRequest) -> dict:
    _observation_or_404(observation_id)
    feedback_id = storage.add_feedback(
        observation_id=observation_id,
        detection_id=request.detection_id,
        corrected_class=request.corrected_class,
        reason=request.reason,
    )
    return {"feedback_id": feedback_id, "status": "saved"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=False)
