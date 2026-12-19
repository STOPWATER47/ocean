from __future__ import annotations

from statistics import mean

from .schemas import Detection, ObservationContext, SeverityAssessment, SeverityLevel

ENGINE_VERSION = "severity-v1"

# Initial weights. Calibrate on 20-30 human-scored images before trusting the score.
HAZARD_WEIGHTS: dict[str, float] = {
    "PET bottle": 0.40,
    "Polystyrene/Styrofoam": 0.70,
    "Other": 0.50,
    "Net": 1.00,
    "Buoy": 0.80,
}


def _clamp(value: float, low: float = 0.0, high: float = 1.0) -> float:
    return max(low, min(high, value))


def level_from_score(score: float) -> SeverityLevel:
    if score >= 85:
        return SeverityLevel.critical
    if score >= 65:
        return SeverityLevel.high
    if score >= 40:
        return SeverityLevel.medium
    return SeverityLevel.low


def compute_severity(
    detections: list[Detection],
    context: ObservationContext,
) -> SeverityAssessment:
    count = len(detections)
    factors: list[str] = [f"surface_type={context.surface_type.value}"]

    days_norm = _clamp(context.days_since_collection / 30.0)
    wind_norm = _clamp(context.wind_ms / 15.0)
    sensitive = 1.0 if context.sensitive_zone else 0.0
    context_risk = _clamp(0.55 * days_norm + 0.30 * wind_norm + 0.15 * sensitive)

    factors.extend(
        [
            f"days_since_collection={context.days_since_collection}",
            f"wind={context.wind_ms:.1f} m/s",
            f"sensitive_zone={context.sensitive_zone}",
        ]
    )

    if count == 0:
        score = round(10.0 * context_risk, 1)
        factors.insert(0, "no detections")
        return SeverityAssessment(
            score=score,
            level=level_from_score(score),
            factors=factors,
            engine_version=ENGINE_VERSION,
        )

    density_norm = _clamp(count / 20.0)
    hazard = max(HAZARD_WEIGHTS.get(d.class_name, 0.50) for d in detections)
    total_area = sum(d.area_ratio for d in detections)
    area_norm = _clamp(total_area / 0.10)
    confidence = _clamp(mean(d.confidence for d in detections))

    score = round(
        100.0
        * _clamp(
            0.30 * density_norm
            + 0.25 * hazard
            + 0.15 * area_norm
            + 0.15 * confidence
            + 0.15 * context_risk
        ),
        1,
    )

    # A single net/rope can entangle wildlife even at low density. Keep a floor
    # so the UI does not label a hazardous object as trivially low.
    if hazard >= 0.80:
        floored = max(score, 45.0)
        if floored != score:
            factors.insert(0, f"hazard_floor=45 (was {score:.1f})")
        score = floored

    top_class = max(
        detections,
        key=lambda d: HAZARD_WEIGHTS.get(d.class_name, 0.50),
    ).class_name

    factors[0:0] = [
        f"density={count} objects",
        f"hazard={hazard:.2f} ({top_class})",
        f"area_coverage={total_area * 100.0:.1f}%",
        f"mean_confidence={confidence:.2f}",
    ]

    return SeverityAssessment(
        score=score,
        level=level_from_score(score),
        factors=factors,
        engine_version=ENGINE_VERSION,
    )
