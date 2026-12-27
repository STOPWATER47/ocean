from __future__ import annotations

import io
import json
import logging
import time
import uuid
from pathlib import Path
from typing import Annotated, Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

from . import __version__
from .annotate import draw_annotations
from .config import settings
from .detector import Detector
from .ollama_client import OllamaClient, OllamaError
from .schemas import (
    DetectResponse,
    DetectorTestResponse,
    FeedbackRequest,
    HealthResponse,
    ObservationContext,
    ObservationDetail,
    Recommendation,
    RecommendResponse,
    SurfaceType,
    VisionTestResponse,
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
_PROMPT_MAX = 4000  # max length for the vision-test prompt

VISION_TEST_DEFAULT_PROMPT = (
    "Describe the marine litter visible in this image: which objects you can see, "
    "roughly how many, how they are distributed, and any access or safety risks "
    "a cleanup crew should know about. Do not invent objects that are not visible."
)

VISION_DETECT_PROMPT = (
    "Find every piece of marine litter in this image: bottles, bags, foam, nets, "
    "buoys and fragments."
)

# Grounding is a test-view feature. The main pipeline still takes its boxes from YOLO.
VISION_BOX_INSTRUCTION = (
    "Return JSON only, in this exact shape: "
    '{"detections":[{"label":"plastic bottle","confidence":0.9,"box":[x1,y1,x2,y2]}]}. '
    "Coordinates are integers on a 0-1000 scale where x1,y1 is the top-left and x2,y2 "
    "the bottom-right of the object. Include every visible litter item, omit anything "
    "you are not sure about, and never describe the scene."
)


def _json_payload(text: str) -> Any:
    """Parse the model answer that should be JSON, tolerating fences and stray prose."""
    text = text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start, end = text.find("{"), text.rfind("}")
        if start < 0 or end <= start:
            return None
        try:
            return json.loads(text[start : end + 1])
        except json.JSONDecodeError:
            return None


def _raw_box(item: dict) -> list[float] | None:
    value = item.get("box") or item.get("bbox") or item.get("box_2d") or item.get("rect")
    if isinstance(value, dict):
        try:
            return [float(value[key]) for key in ("x1", "y1", "x2", "y2")]
        except (KeyError, TypeError, ValueError):
            try:
                x, y = float(value["x"]), float(value["y"])
                w, h = float(value["w"]), float(value["h"])
                return [x, y, x + w, y + h]
            except (KeyError, TypeError, ValueError):
                return None
    if isinstance(value, (list, tuple)) and len(value) == 4:
        try:
            return [float(part) for part in value]
        except (TypeError, ValueError):
            return None
    return None


def _normalize_box(values: list[float], width: int, height: int) -> list[float] | None:
    """Accept 0..1, 0..1000 or pixel boxes and return 0..1 top-left boxes."""
    if width <= 0 or height <= 0:
        return None
    x1, y1, x2, y2 = values
    biggest = max(abs(x1), abs(y1), abs(x2), abs(y2))
    if biggest > 1000.5:
        x1, x2 = x1 / width, x2 / width
        y1, y2 = y1 / height, y2 / height
    elif biggest > 1.001:
        x1, y1, x2, y2 = (part / 1000.0 for part in (x1, y1, x2, y2))
    x1, x2 = sorted((max(0.0, min(1.0, x1)), max(0.0, min(1.0, x2))))
    y1, y2 = sorted((max(0.0, min(1.0, y1)), max(0.0, min(1.0, y2))))
    if x2 - x1 < 0.002 or y2 - y1 < 0.002:
        return None
    return [round(x1, 4), round(y1, 4), round(x2, 4), round(y2, 4)]


def _scan_json_objects(text: str) -> list[dict[str, Any]]:
    """Collect every balanced {...} object, so a truncated array still yields boxes."""
    found: list[dict[str, Any]] = []
    index, length = 0, len(text)
    while index < length:
        start = text.find("{", index)
        if start < 0:
            break
        depth, in_string, escaped, end = 0, False, False, None
        for position in range(start, length):
            char = text[position]
            if in_string:
                if escaped:
                    escaped = False
                elif char == "\\":
                    escaped = True
                elif char == '"':
                    in_string = False
                continue
            if char == '"':
                in_string = True
            elif char == "{":
                depth += 1
            elif char == "}":
                depth -= 1
                if depth == 0:
                    end = position
                    break
        if end is None:
            # The outer object never closed (truncated); step inside and keep scanning.
            index = start + 1
            continue
        try:
            parsed = json.loads(text[start : end + 1])
        except json.JSONDecodeError:
            parsed = None
        if isinstance(parsed, dict):
            found.append(parsed)
        index = end + 1
    return found


def _iou(first: list[float], second: list[float]) -> float:
    x1, y1 = max(first[0], second[0]), max(first[1], second[1])
    x2, y2 = min(first[2], second[2]), min(first[3], second[3])
    intersection = max(0.0, x2 - x1) * max(0.0, y2 - y1)
    area_first = max(0.0, (first[2] - first[0]) * (first[3] - first[1]))
    area_second = max(0.0, (second[2] - second[0]) * (second[3] - second[1]))
    union = area_first + area_second - intersection
    return intersection / union if union > 0 else 0.0


def _parse_vision_boxes(content: str, width: int, height: int) -> list[dict[str, Any]]:
    payload = _json_payload(content)
    items: list[Any] | None = None
    if isinstance(payload, dict):
        for key in ("detections", "boxes", "objects", "items"):
            candidate = payload.get(key)
            if isinstance(candidate, list):
                items = candidate
                break
        if items is None and _raw_box(payload):
            items = [payload]
    elif isinstance(payload, list):
        items = payload
    if not items:
        # Truncated JSON (the model hit num_predict) still has complete inner objects.
        items = [candidate for candidate in _scan_json_objects(content) if _raw_box(candidate)]
    if not items:
        return []

    detections: list[dict[str, Any]] = []
    for item in items[:100]:
        if not isinstance(item, dict):
            continue
        values = _raw_box(item)
        if values is None:
            continue
        box = _normalize_box(values, width, height)
        if box is None:
            continue
        label = item.get("label") or item.get("class") or item.get("name") or item.get("object")
        label = str(label).strip()[:48] if label else "litter"
        confidence = item.get("confidence", item.get("score", item.get("conf")))
        try:
            confidence = float(confidence) if confidence is not None else None
        except (TypeError, ValueError):
            confidence = None
        if confidence is not None:
            confidence = max(0.0, min(1.0, confidence if confidence <= 1.0 else confidence / 100.0))
        detections.append({"label": label or "litter", "confidence": confidence, "box": box})

    detections.sort(
        key=lambda item: item["confidence"] if isinstance(item["confidence"], (int, float)) else 0.0,
        reverse=True,
    )
    kept: list[dict[str, Any]] = []
    for detection in detections:
        duplicate = any(
            detection["label"] == other["label"] and _iou(detection["box"], other["box"]) > 0.75
            for other in kept
        )
        if not duplicate:
            kept.append(detection)
    return kept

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
    reachable, tag_items = ollama.tag_details()
    models = [item.get("name", "") for item in tag_items if item.get("name")]
    vision_models = [
        item.get("name", "")
        for item in tag_items
        if item.get("name") and "vision" in (item.get("capabilities") or [])
    ]
    return HealthResponse(
        status="ok",
        version=__version__,
        detector_mode=settings.detector_mode,
        detector_loaded=detector.loaded,
        detector_version=detector.model_version,
        # Do not reveal internal hosts unless debugging locally.
        ollama_base_url=settings.ollama_base_url if settings.enable_docs else "hidden",
        ollama_model=settings.ollama_model,
        ollama_reachable=reachable,
        ollama_models=models,
        ollama_vision_models=vision_models,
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


@app.post("/api/detector/test", response_model=DetectorTestResponse)
async def detector_test(
    file: Annotated[UploadFile, File(description="Image for the trained detector")],
    conf: Annotated[float, Form()] = 0.25,
    imgsz: Annotated[int, Form()] = 1024,
) -> DetectorTestResponse:
    """Run the local YOLO detector on an image and draw its boxes. Nothing is stored
    in the observations table; the image and annotation go under `outputs/` only.
    """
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

    test_id = "detector_" + uuid.uuid4().hex[:12]
    out_dir = settings.output_dir / test_id
    out_dir.mkdir(parents=True, exist_ok=True)
    image_path = out_dir / "source.jpg"
    try:
        with Image.open(io.BytesIO(contents)) as image:
            ImageOps.exif_transpose(image).convert("RGB").save(
                image_path, format="JPEG", quality=94
            )
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(status_code=400, detail="Cannot decode image") from exc

    started = time.perf_counter()
    try:
        output = await run_in_threadpool(
            detector.run,
            image_path,
            conf=max(0.01, min(0.95, conf)),
            imgsz=max(320, min(2048, imgsz)),
        )
    except Exception as exc:  # noqa: BLE001
        LOGGER.exception("Detector test failed")
        raise HTTPException(status_code=503, detail="Detector failed. See the server log.") from exc
    latency_ms = int((time.perf_counter() - started) * 1000)

    context = ObservationContext(segment_id="DETECTOR-TEST", surface_type=SurfaceType.water)
    severity = compute_severity(output.detections, context)
    annotated_path = out_dir / "annotated.jpg"
    mask_path = out_dir / "masks.png"
    has_masks = any(len(polygon) >= 3 for polygon in output.mask_polygons)
    draw_annotations(
        image_path=image_path,
        detections=output.detections,
        severity=severity,
        surface_type=context.surface_type.value,
        out_path=annotated_path,
        observation_id=test_id,
        mask_polygons=output.mask_polygons if has_masks else None,
        mask_out_path=mask_path if has_masks else None,
    )
    if not has_masks:
        mask_path.unlink(missing_ok=True)

    return DetectorTestResponse(
        image_url=f"/outputs/{test_id}/source.jpg",
        annotated_image_url=f"/outputs/{test_id}/annotated.jpg",
        image_size=list(output.image_size),
        detections=output.detections,
        severity=severity,
        model_version=output.model_version,
        model_kind=output.model_kind,
        latency_ms=latency_ms,
    )


@app.post("/api/vision/test", response_model=VisionTestResponse)
async def vision_test(
    file: Annotated[UploadFile, File(description="Image sent straight to the vision model")],
    prompt: Annotated[str, Form()] = "",
    model: Annotated[str, Form()] = "",
    format_json: Annotated[bool, Form()] = False,
    num_predict: Annotated[int, Form()] = 512,
    want_boxes: Annotated[bool, Form()] = False,
) -> VisionTestResponse:
    """Ask the Ollama vision model about an image, with no detector and no severity step.

    The image is not stored: it is normalized in memory and sent to the model. This view
    exists to probe a model's own judgement before it is used for recommendations.
    With ``want_boxes`` the model is asked to localize litter itself and the normalized
    boxes are parsed from its JSON answer.
    """
    if len(prompt) > _PROMPT_MAX:
        raise HTTPException(status_code=422, detail=f"prompt is longer than {_PROMPT_MAX} characters")
    if len(model) > _SHORT:
        raise HTTPException(status_code=422, detail="model name is too long")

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

    try:
        with Image.open(io.BytesIO(contents)) as image:
            buffer = io.BytesIO()
            # EXIF rotation is applied so model boxes line up with what the browser shows.
            upright = ImageOps.exif_transpose(image).convert("RGB")
            width, height = upright.size
            upright.save(buffer, format="JPEG", quality=92)
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(status_code=400, detail="Cannot decode image") from exc

    text_prompt = prompt.strip() or (
        VISION_DETECT_PROMPT if want_boxes else VISION_TEST_DEFAULT_PROMPT
    )
    if want_boxes:
        text_prompt = f"{text_prompt}\n\n{VISION_BOX_INSTRUCTION}"

    try:
        result = await run_in_threadpool(
            ollama.vision_describe,
            buffer.getvalue(),
            text_prompt,
            model.strip() or None,
            format_json,
            max(32, min(4096, num_predict)),
            want_boxes,
        )
    except OllamaError as exc:
        LOGGER.warning("Vision test failed: %s", exc)
        reason = str(exc).lower()
        if "out-of-memory" in reason or "unable to allocate" in reason:
            detail = (
                "Ollama ran out of memory while loading the model. Free some RAM "
                "(close browser tabs or other apps) or pick a smaller model."
            )
        elif "not found" in reason:
            detail = "That model is not installed in Ollama. Pull it first with `ollama pull <model>`."
        else:
            detail = (
                "The vision model did not answer. Check that Ollama is running and "
                "that the model is installed; see the server log for the reason."
            )
        raise HTTPException(status_code=502, detail=detail) from exc

    truncated = str(result.pop("done_reason", "") or "").lower() == "length"
    detections = (
        _parse_vision_boxes(result.get("content", ""), width, height) if want_boxes else []
    )
    return VisionTestResponse(**result, detections=detections, truncated=truncated)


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
