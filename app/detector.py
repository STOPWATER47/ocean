from __future__ import annotations

import logging
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .config import Settings
from .schemas import Detection

LOGGER = logging.getLogger("marine.detector")

# Prompt set for YOLO-World. Add/remove prompts if you switch taxonomy.
CLASS_PROMPTS = [
    "plastic bottle",
    "styrofoam",
    "fishing net",
    "buoy",
    "plastic bag",
]


def map_class_name(raw_name: str) -> str:
    """Map model class names to the project taxonomy."""
    name = raw_name.lower().strip().replace("_", " ").replace("-", " ")
    if "styro" in name or "polystyrene" in name or "foam" in name:
        return "Polystyrene/Styrofoam"
    if "pet" in name or "bottle" in name:
        return "PET bottle"
    if "net" in name or "rope" in name or "fishing" in name:
        return "Net"
    if "buoy" in name or "float" in name:
        return "Buoy"
    return "Other"


@dataclass
class DetectorOutput:
    detections: list[Detection]
    mask_polygons: list[list[tuple[float, float]]]
    image_size: tuple[int, int]
    model_version: str
    model_kind: str


class Detector:
    """Lazy YOLO wrapper.

    Priority:
      1. YOLO-World with marine litter text prompts (DETECTOR_MODE=world).
      2. Custom weights at YOLO_WEIGHTS (e.g. weights/best.pt from scripts/train_yolo.py).
      3. COCO YOLO11n fallback (only keeps COCO bottle -> PET bottle).
    """

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._model: Any | None = None
        self._model_version = "not-loaded"
        self._model_kind = "none"
        self._load_lock = threading.Lock()

    @property
    def loaded(self) -> bool:
        return self._model is not None

    @property
    def model_version(self) -> str:
        return self._model_version

    @property
    def model_kind(self) -> str:
        return self._model_kind

    def ensure_loaded(self) -> None:
        if self._model is not None:
            return
        with self._load_lock:
            if self._model is not None:
                return
            self._load()

    def _load(self) -> None:
        mode = self.settings.detector_mode
        custom_weights = Path(self.settings.yolo_weights)
        fallback_weights = self.settings.yolo_fallback_weights

        if mode == "world":
            try:
                self._load_world()
                return
            except Exception as exc:  # noqa: BLE001
                LOGGER.warning("YOLO-World load failed, trying custom/fallback: %s", exc)

        if custom_weights.exists():
            try:
                self._load_yolo(str(custom_weights), kind="custom")
                return
            except Exception as exc:  # noqa: BLE001
                LOGGER.warning("Custom weights failed, trying fallback: %s", exc)

        self._load_yolo(fallback_weights, kind="coco")
        LOGGER.warning(
            "Using COCO fallback model %s. It is not trained on marine litter; "
            "put a trained checkpoint at %s for meaningful detections.",
            fallback_weights,
            custom_weights,
        )

    def _load_world(self) -> None:
        from ultralytics import YOLO

        last_error: Exception | None = None
        for weights in ("yolov8s-worldv2.pt", "yolov8s-world.pt"):
            try:
                model = YOLO(weights)
                model.set_classes(CLASS_PROMPTS)
                self._model = model
                self._model_version = weights
                self._model_kind = "world"
                LOGGER.info("Loaded YOLO-World model %s with %d prompts", weights, len(CLASS_PROMPTS))
                return
            except Exception as exc:  # noqa: BLE001
                last_error = exc
                LOGGER.warning("Could not load %s: %s", weights, exc)
        raise RuntimeError(f"YOLO-World unavailable: {last_error}")

    def _load_yolo(self, weights: str, kind: str) -> None:
        from ultralytics import YOLO

        model = YOLO(weights)
        self._model = model
        self._model_version = Path(weights).name or weights
        self._model_kind = kind
        LOGGER.info("Loaded YOLO model %s (kind=%s)", weights, kind)

    def run(
        self,
        image_path: str | Path,
        conf: float | None = None,
        iou: float | None = None,
        imgsz: int | None = None,
    ) -> DetectorOutput:
        self.ensure_loaded()
        assert self._model is not None

        results = self._model.predict(
            source=str(image_path),
            conf=self.settings.yolo_conf if conf is None else conf,
            iou=self.settings.yolo_iou if iou is None else iou,
            imgsz=self.settings.yolo_imgsz if imgsz is None else imgsz,
            device=self.settings.yolo_device,
            verbose=False,
        )
        if not results:
            return DetectorOutput([], [], (0, 0), self._model_version, self._model_kind)

        result = results[0]
        boxes = getattr(result, "boxes", None)
        if boxes is None or len(boxes) == 0:
            height, width = _image_size(result)
            return DetectorOutput([], [], (width, height), self._model_version, self._model_kind)

        names = getattr(result, "names", None) or getattr(self._model, "names", {})
        xyxy = boxes.xyxy.detach().cpu().numpy()
        confidences = boxes.conf.detach().cpu().numpy()
        classes = boxes.cls.detach().cpu().numpy().astype(int)

        mask_polygons: list[list[tuple[float, float]]] = []
        masks = getattr(result, "masks", None)
        if masks is not None:
            try:
                mask_polygons = [
                    [(float(point[0]), float(point[1])) for point in polygon]
                    for polygon in masks.xy
                ]
            except Exception:  # noqa: BLE001
                mask_polygons = []

        height, width = _image_size(result)
        if width <= 0 or height <= 0:
            raise RuntimeError("Could not determine image size from prediction result")

        paired: list[tuple[Detection, list[tuple[float, float]]]] = []
        for index, (box, confidence, class_id) in enumerate(zip(xyxy, confidences, classes)):
            raw_name = str(names.get(int(class_id), class_id)) if isinstance(names, dict) else str(class_id)
            target = map_class_name(raw_name)

            # COCO fallback is noisy. Keep only COCO "bottle" as PET bottle.
            if self._model_kind == "coco" and target != "PET bottle":
                continue

            x1, y1, x2, y2 = (float(v) for v in box[:4])
            area_ratio = max(0.0, min(1.0, (x2 - x1) * (y2 - y1) / float(width * height)))
            if area_ratio <= 0.0:
                continue

            detection = Detection(
                detection_id=f"det_{len(paired) + 1:03d}",
                class_name=target,
                confidence=float(confidence),
                box=[x1, y1, x2, y2],
                area_ratio=area_ratio,
                model_version=self._model_version,
            )
            mask = mask_polygons[index] if index < len(mask_polygons) else []
            paired.append((detection, mask))

        # Stable output: highest confidence first, then renumber IDs (and keep masks aligned).
        paired.sort(key=lambda item: item[0].confidence, reverse=True)
        detections: list[Detection] = []
        kept_masks: list[list[tuple[float, float]]] = []
        for number, (detection, mask) in enumerate(paired, start=1):
            detection.detection_id = f"det_{number:03d}"
            detections.append(detection)
            kept_masks.append(mask)

        return DetectorOutput(
            detections=detections,
            mask_polygons=kept_masks,
            image_size=(width, height),
            model_version=self._model_version,
            model_kind=self._model_kind,
        )


def _image_size(result: Any) -> tuple[int, int]:
    shape = getattr(result, "orig_shape", None)
    if shape and len(shape) >= 2:
        return int(shape[0]), int(shape[1])
    path = getattr(result, "path", None)
    if path:
        try:
            from PIL import Image

            with Image.open(path) as image:
                width, height = image.size
                return height, width
        except Exception:  # noqa: BLE001
            pass
    return 0, 0
