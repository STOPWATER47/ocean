from __future__ import annotations

import argparse
import json
import logging
import sys
import uuid
from pathlib import Path

from app.annotate import draw_annotations
from app.config import settings
from app.detector import Detector
from app.ollama_client import OllamaClient, OllamaError
from app.schemas import ObservationContext, SurfaceType
from app.severity import compute_severity

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
LOGGER = logging.getLogger("marine.demo")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run the local marine-litter pipeline on one image."
    )
    parser.add_argument("image", type=Path, help="Path to a drone image")
    parser.add_argument("--surface", choices=[s.value for s in SurfaceType], default="water")
    parser.add_argument("--segment", default="DEMO-01")
    parser.add_argument("--days", type=int, default=0, help="Days since last collection")
    parser.add_argument("--wind", type=float, default=0.0, help="Wind speed in m/s")
    parser.add_argument("--wind-dir", default="")
    parser.add_argument("--weather", default="")
    parser.add_argument("--tide", default="")
    parser.add_argument("--sensitive", action="store_true", help="Near a sensitive zone")
    parser.add_argument("--weight-calibrated", action="store_true")
    parser.add_argument("--conf", type=float, default=None)
    parser.add_argument("--iou", type=float, default=None)
    parser.add_argument("--imgsz", type=int, default=None)
    parser.add_argument("--no-ollama", action="store_true", help="Skip the LLM call")
    parser.add_argument("--print-json", action="store_true", help="Print the full recommendation JSON")
    parser.add_argument("--out", type=Path, default=None, help="Output directory")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    image_path = args.image.expanduser().resolve()
    if not image_path.exists():
        print(f"Image not found: {image_path}", file=sys.stderr)
        return 2

    observation_id = "demo_" + uuid.uuid4().hex[:8]
    out_dir = args.out.resolve() if args.out else settings.output_dir / observation_id
    out_dir.mkdir(parents=True, exist_ok=True)
    annotated_path = out_dir / "annotated.jpg"
    mask_path = out_dir / "masks.png"

    detector = Detector(settings)
    output = detector.run(
        image_path,
        conf=args.conf,
        iou=args.iou,
        imgsz=args.imgsz,
    )

    context = ObservationContext(
        segment_id=args.segment,
        surface_type=SurfaceType(args.surface),
        days_since_collection=max(0, args.days),
        wind_ms=max(0.0, args.wind),
        wind_dir=args.wind_dir,
        weather=args.weather,
        tide=args.tide,
        sensitive_zone=args.sensitive,
        weight_calibrated=args.weight_calibrated,
    )
    severity = compute_severity(output.detections, context)

    has_masks = any(len(polygon) >= 3 for polygon in output.mask_polygons)
    draw_annotations(
        image_path=image_path,
        detections=output.detections,
        severity=severity,
        surface_type=context.surface_type.value,
        out_path=annotated_path,
        observation_id=observation_id,
        mask_polygons=output.mask_polygons if has_masks else None,
        mask_out_path=mask_path if has_masks else None,
    )
    if not has_masks and mask_path.exists():
        mask_path.unlink(missing_ok=True)

    input_json = {
        "observation_id": observation_id,
        "segment_id": args.segment,
        "surface_type": context.surface_type.value,
        "annotated_image_path": str(annotated_path),
        "mask_overlay_path": str(mask_path) if has_masks else None,
        "image_size": list(output.image_size),
        "detections": [d.to_llm_dict() for d in output.detections],
        "severity": severity.model_dump(mode="json"),
        "context": context.model_dump(mode="json"),
    }
    (out_dir / "input.json").write_text(
        json.dumps(input_json, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    print(f"model: {output.model_version} ({output.model_kind})")
    print(f"image: {image_path}  size={output.image_size}")
    print(f"detections: {len(output.detections)}")
    for detection in output.detections:
        print(
            f"  {detection.detection_id}  {detection.class_name:<24} "
            f"conf={detection.confidence:.3f}  area={detection.area_ratio * 100:.2f}%"
        )
    print(
        f"severity: {severity.score:.1f}/100 {severity.level.value.upper()}  "
        f"({', '.join(severity.factors[:4])} ...)"
    )
    print(f"annotated: {annotated_path}")

    if not args.no_ollama:
        client = OllamaClient(settings)
        engine = "ollama"
        model = settings.ollama_model
        latency_ms = 0
        if not output.detections:
            # Avoid asking the vision model to invent counts when the detector found nothing.
            recommendation = client.fallback_recommendation(input_json, severity)
            engine = "fallback"
            model = "no-detection"
        else:
            try:
                recommendation, meta = client.recommend(input_json, annotated_path)
                engine = str(meta.get("engine", "ollama"))
                model = str(meta.get("model", settings.ollama_model))
                latency_ms = int(meta.get("latency_ms", 0))
            except OllamaError as exc:
                LOGGER.warning("Ollama failed: %s", exc)
                if not settings.allow_fallback_recommendation:
                    print(f"Ollama error: {exc}", file=sys.stderr)
                    return 1
                recommendation = client.fallback_recommendation(input_json, severity)
                engine = "fallback"
                model = "rule-based-fallback"

        payload = {
            "observation_id": observation_id,
            "engine": engine,
            "model": model,
            "latency_ms": latency_ms,
            "recommendation": recommendation.model_dump(mode="json"),
        }
        (out_dir / "recommendation.json").write_text(
            json.dumps(payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        print(f"recommendation: {engine} ({model}) {latency_ms} ms")
        print(
            f"  priority={recommendation.priority.value}  "
            f"severity={recommendation.severity.level.value}  "
            f"actions={len(recommendation.recommended_actions)}"
        )
        print(f"  summary: {recommendation.summary[:220]}")
        print(f"  spatial: {recommendation.spatial_summary[:220]}")
        print(f"  saved: {out_dir / 'recommendation.json'}")
        if args.print_json:
            print(json.dumps(payload, ensure_ascii=False, indent=2))
    else:
        print("Ollama: skipped (--no-ollama)")

    print(f"output dir: {out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
