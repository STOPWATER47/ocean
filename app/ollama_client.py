from __future__ import annotations

import base64
import json
import logging
import time
from pathlib import Path
from typing import Any

import requests

from .config import Settings
from .schemas import (
    DataQuality,
    Hotspot,
    Priority,
    Recommendation,
    RecommendedAction,
    SeverityAssessment,
    SeverityLevel,
    SeverityOut,
)

LOGGER = logging.getLogger("marine.ollama")


class OllamaError(RuntimeError):
    pass


# Used by the "vision only" test endpoint: answer from the image, invent nothing.
VISION_TEST_SYSTEM_PROMPT = (
    "You are the vision model inside a marine-litter cleanup workspace. "
    "Answer only from what is visible in the image. Do not invent objects or counts, "
    "do not produce bounding boxes, and say plainly when something is unclear."
)

# Grounding variant: the model is asked to localize objects itself. This is for the
# test view only; the main pipeline still takes boxes from the YOLO detector.
VISION_GROUND_SYSTEM_PROMPT = (
    "You are the localizer inside a marine-litter cleanup workspace. "
    "Report only objects that are clearly visible in the image, one box per object. "
    "Use short lowercase labels. Never describe the scene, never invent objects, "
    "and return JSON only."
)


def _strip_code_fence(text: str) -> str:
    text = text.strip()
    if not text.startswith("```"):
        return text
    lines = text.splitlines()
    if lines and lines[0].startswith("```"):
        lines = lines[1:]
    if lines and lines[-1].strip().startswith("```"):
        lines = lines[:-1]
    return "\n".join(lines).strip()


def _extract_json(text: str) -> dict[str, Any]:
    text = _strip_code_fence(text)
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start < 0 or end <= start:
            raise
        parsed = json.loads(text[start : end + 1])
    if isinstance(parsed, list):
        for item in parsed:
            if isinstance(item, dict):
                return item
        raise ValueError("LLM response is a JSON array without an object")
    if not isinstance(parsed, dict):
        raise ValueError("LLM response is not a JSON object")
    return parsed


def _priority_for_level(level: SeverityLevel) -> Priority:
    return {
        SeverityLevel.critical: Priority.P0,
        SeverityLevel.high: Priority.P1,
        SeverityLevel.medium: Priority.P2,
        SeverityLevel.low: Priority.P3,
    }[level]


_LEVEL_RANK = {level.value: index for index, level in enumerate(SeverityLevel)}
_OWNERS = {"admin", "ranger", "specialist", "citizen"}
_PRIORITIES = {"P0", "P1", "P2", "P3"}
_STATUS_MAP = {
    "good": "good",
    "ok": "good",
    "verified": "good",
    "complete": "good",
    "partial": "partial",
    "warning": "partial",
    "medium": "partial",
    "poor": "poor",
    "bad": "poor",
    "error": "poor",
    "unknown": "poor",
}


def _as_text(value: Any, default: str = "") -> str:
    if isinstance(value, str):
        return value.strip() or default
    if isinstance(value, (int, float, bool)):
        return str(value)
    if isinstance(value, list):
        return "; ".join(str(item) for item in value if item is not None) or default
    if isinstance(value, dict):
        return json.dumps(value, ensure_ascii=False)
    return default


def _as_string_list(value: Any, default: list[str] | None = None) -> list[str]:
    if isinstance(value, list):
        result = [_as_text(item) for item in value]
        return [item for item in result if item]
    if isinstance(value, str) and value.strip():
        return [value.strip()]
    return list(default or [])


def _as_int(value: Any, default: int, low: int = 0, high: int = 720) -> int:
    try:
        number = int(float(value))
    except (TypeError, ValueError):
        number = default
    return max(low, min(high, number))


def _default_actions(surface: str) -> list[RecommendedAction]:
    if surface == "water":
        return [
            RecommendedAction(
                order=1,
                action="Send a drone or small boat to collect inside the boxed areas; bring a boom and long-handled net.",
                owner="ranger",
                within_hours=48,
            ),
            RecommendedAction(
                order=2,
                action="Check tide, current and wind before leaving shore; do not send volunteers into the water.",
                owner="admin",
                within_hours=24,
            ),
        ]
    return [
        RecommendedAction(
            order=1,
            action="Send a ranger along the shoreline; bring cut-resistant gloves, pliers and separate bags for foam.",
            owner="ranger",
            within_hours=48,
        ),
        RecommendedAction(
            order=2,
            action="Photograph before and after, weigh each bag separately, and record the disposal site.",
            owner="ranger",
            within_hours=24,
        ),
    ]


def _default_equipment(surface: str) -> list[str]:
    if surface == "water":
        return ["drone", "small boat", "boom", "long-handled net", "life jacket"]
    return ["cut-resistant gloves", "pliers", "sacks", "scale"]


def _default_access(surface: str) -> str:
    if surface == "water":
        return "Approach from shore or by boat; prefer calm water."
    return "Approach from the nearest access point; avoid rocky edges at high tide."


def _default_recycling() -> str:
    return "Sort at the collection point; check the recycler's acceptance criteria."


def _default_safety() -> list[str]:
    return [
        "Never work alone at the water's edge.",
        "Sharp objects, tangled nets or medical waste require a specialist.",
    ]


class OllamaClient:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.base_url = settings.ollama_base_url.rstrip("/")
        self.model = settings.ollama_model
        self.timeout = settings.ollama_timeout
        self.api_key = settings.ollama_api_key
        self.system_prompt = self._load_system_prompt()
        self.schema = self._load_schema()

    def _load_system_prompt(self) -> str:
        path = self.settings.prompts_dir / "system_prompt.md"
        if path.exists():
            return path.read_text(encoding="utf-8")
        LOGGER.warning("Missing %s; using minimal prompt", path)
        return (
            "You are a marine litter collection coordinator. Use only the JSON data and the annotated image; "
            "do not re-count, do not create new boxes; return JSON matching the schema. Write user-facing text in English."
        )

    def _load_schema(self) -> dict[str, Any]:
        path = self.settings.prompts_dir / "recommendation.schema.json"
        if path.exists():
            return json.loads(path.read_text(encoding="utf-8"))
        return {"type": "object"}

    def _chat_url(self) -> str:
        if self.base_url.endswith("/api"):
            return self.base_url + "/chat"
        return self.base_url + "/api/chat"

    def _headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        return headers

    def _options(self) -> dict[str, Any]:
        # num_gpu=0 avoids the 2 GB VRAM OOM on small laptops; the model runs on CPU.
        return {
            "temperature": 0.2,
            "num_ctx": self.settings.ollama_num_ctx,
            "num_gpu": self.settings.ollama_num_gpu,
        }

    def tag_details(self) -> tuple[bool, list[dict[str, Any]]]:
        """Return (reachable, tag_entries), even when the server has no models.

        Each entry keeps the model name and its capabilities, so callers can tell
        vision models apart from text-only ones.
        """
        try:
            response = requests.get(
                self.base_url + "/api/tags",
                headers=self._headers(),
                timeout=5,
            )
            response.raise_for_status()
            data = response.json()
            return True, [item for item in data.get("models", []) if item.get("name")]
        except Exception as exc:  # noqa: BLE001
            LOGGER.debug("Could not reach Ollama tags endpoint: %s", exc)
            return False, []

    def tags(self) -> tuple[bool, list[str]]:
        """Return (reachable, model_names), even when the server has no models."""
        reachable, items = self.tag_details()
        return reachable, [item.get("name", "") for item in items if item.get("name")]

    def list_models(self) -> list[str]:
        return self.tags()[1]

    def health(self) -> tuple[bool, list[str]]:
        return self.tags()

    def _post(self, payload: dict[str, Any]) -> dict[str, Any]:
        response = requests.post(
            self._chat_url(),
            headers=self._headers(),
            json=payload,
            timeout=self.timeout,
        )
        if response.status_code in (401, 403):
            raise OllamaError(
                "Ollama rejected authentication (401/403). Check OLLAMA_API_KEY and OLLAMA_BASE_URL."
            )
        if response.status_code >= 400:
            raise OllamaError(f"Ollama HTTP {response.status_code}: {response.text[:500]}")
        try:
            return response.json()
        except ValueError as exc:
            raise OllamaError(f"Ollama returned non-JSON: {response.text[:500]}") from exc

    def vision_describe(
        self,
        image_bytes: bytes,
        prompt: str,
        model: str | None = None,
        format_json: bool = False,
        num_predict: int = 512,
        want_boxes: bool = False,
    ) -> dict[str, Any]:
        """One vision-model call on a raw image: no detector, no severity, no schema.

        Used by the "vision only" test view so a model can be probed before wiring it
        into the YOLO -> severity -> recommendation pipeline.
        """
        image_b64 = base64.b64encode(image_bytes).decode("ascii")
        model_name = (model or "").strip() or self.model
        payload: dict[str, Any] = {
            "model": model_name,
            "messages": [
                {
                    "role": "system",
                    "content": VISION_GROUND_SYSTEM_PROMPT if want_boxes else VISION_TEST_SYSTEM_PROMPT,
                },
                {"role": "user", "content": prompt, "images": [image_b64]},
            ],
            "stream": False,
            "options": {**self._options(), "num_predict": num_predict},
            "keep_alive": self.settings.ollama_keep_alive,
        }
        if format_json or want_boxes:
            payload["format"] = "json"

        started = time.perf_counter()
        data = self._post(payload)
        content = (data.get("message", {}).get("content") or data.get("response") or "").strip()
        if not content:
            raise OllamaError("Ollama returned empty content")
        return {
            "model": model_name,
            "latency_ms": int((time.perf_counter() - started) * 1000),
            "content": content,
            "format_json": format_json or want_boxes,
            "want_boxes": want_boxes,
            "eval_count": data.get("eval_count"),
            "prompt_eval_count": data.get("prompt_eval_count"),
            # "length" means the model was cut off by num_predict.
            "done_reason": data.get("done_reason"),
        }

    def recommend(
        self,
        input_json: dict[str, Any],
        annotated_image_path: str | Path,
    ) -> tuple[Recommendation, dict[str, Any]]:
        image_path = Path(annotated_image_path)
        if not image_path.exists():
            raise OllamaError(f"Annotated image not found: {image_path}")
        image_b64 = base64.b64encode(image_path.read_bytes()).decode("ascii")
        user_content = json.dumps(input_json, ensure_ascii=False)

        started = time.perf_counter()
        models = [self.model]
        if self.settings.ollama_fallback_model and self.settings.ollama_fallback_model != self.model:
            models.append(self.settings.ollama_fallback_model)

        last_error: Exception | None = None
        attempt_number = 0
        format_steps = (
            ("schema", "json", "plain")
            if self.settings.ollama_use_schema
            else ("json", "plain")
        )
        for model_name in models:
            for format_step in format_steps:
                payload: dict[str, Any] = {
                    "model": model_name,
                    "messages": [
                        {"role": "system", "content": self.system_prompt},
                        {
                            "role": "user",
                            "content": user_content,
                            "images": [image_b64],
                        },
                    ],
                    "stream": False,
                    "options": self._options(),
                    "keep_alive": self.settings.ollama_keep_alive,
                }
                if format_step == "schema":
                    payload["format"] = self.schema
                elif format_step == "json":
                    payload["format"] = "json"

                attempt_number += 1
                try:
                    data = self._post(payload)
                    content = (
                        data.get("message", {}).get("content")
                        or data.get("response")
                        or ""
                    )
                    if not content.strip():
                        raise OllamaError("Ollama returned empty content")
                    parsed = _extract_json(content)
                    recommendation = self._coerce_recommendation(parsed, input_json)
                    elapsed_ms = int((time.perf_counter() - started) * 1000)
                    return recommendation, {
                        "engine": "ollama",
                        "model": model_name,
                        "latency_ms": elapsed_ms,
                        "format_attempt": attempt_number - 1,
                        "raw_content": content,
                        "ollama_response": data,
                    }
                except Exception as exc:  # noqa: BLE001
                    last_error = exc
                    LOGGER.warning(
                        "Ollama attempt %d failed (model=%s, format=%s): %s",
                        attempt_number,
                        model_name,
                        format_step,
                        exc,
                    )
                    text = str(exc).lower()
                    if any(
                        marker in text
                        for marker in ("not found", "out-of-memory", "unable to allocate")
                    ):
                        break

        raise OllamaError(f"Ollama did not return a valid recommendation: {last_error}")

    def _coerce_recommendation(
        self,
        parsed: dict[str, Any],
        input_json: dict[str, Any],
    ) -> Recommendation:
        """Repair small-model output before strict validation.

        A 4B local model often ignores the full JSON Schema: it may return action
        strings, a 'verified' status, or echo the input. We keep its useful text,
        fill missing fields from the severity engine/context, and validate.
        """
        if isinstance(parsed.get("recommendation"), dict):
            parsed = parsed["recommendation"]

        severity_input = input_json.get("severity") if isinstance(input_json.get("severity"), dict) else {}
        context = input_json.get("context") if isinstance(input_json.get("context"), dict) else {}
        detections = input_json.get("detections") if isinstance(input_json.get("detections"), list) else []
        detection_ids = [
            str(item.get("detection_id"))
            for item in detections
            if isinstance(item, dict) and item.get("detection_id")
        ]
        known_ids = set(detection_ids)

        engine_level_text = str(severity_input.get("level", "low")).lower()
        engine_level = SeverityLevel(engine_level_text) if engine_level_text in _LEVEL_RANK else SeverityLevel.low

        severity_raw = parsed.get("severity") if isinstance(parsed.get("severity"), dict) else {}
        level_text = str(severity_raw.get("level", engine_level.value)).lower()
        llm_level = SeverityLevel(level_text) if level_text in _LEVEL_RANK else engine_level

        severity_factors = _as_string_list(severity_raw.get("factors"), severity_input.get("factors", []))
        if not severity_factors:
            severity_factors = _as_string_list(severity_input.get("factors"), ["no severity factors"])

        priority_text = str(parsed.get("priority", "")).upper()
        priority = Priority(priority_text) if priority_text in _PRIORITIES else _priority_for_level(llm_level)

        raw_actions = parsed.get("recommended_actions")
        actions: list[tuple[str, str, int]] = []
        if isinstance(raw_actions, list):
            for item in raw_actions[:6]:
                if isinstance(item, dict):
                    action_text = _as_text(
                        item.get("action") or item.get("description") or item.get("text"),
                        "",
                    )
                    if not action_text:
                        continue
                    owner = str(item.get("owner", "ranger")).lower()
                    if owner not in _OWNERS:
                        owner = "ranger"
                    within = _as_int(item.get("within_hours", 48), 48)
                    actions.append((action_text, owner, within))
                elif isinstance(item, str) and item.strip():
                    actions.append((item.strip(), "ranger", 48))
        if not actions:
            actions = [(a.action, a.owner.value, a.within_hours) for a in _default_actions(str(input_json.get("surface_type", "unknown")))]
        recommended_actions = [
            RecommendedAction(order=index, action=text, owner=owner, within_hours=within)
            for index, (text, owner, within) in enumerate(actions, start=1)
        ]

        hotspots: list[Hotspot] = []
        raw_hotspots = parsed.get("hotspots")
        if isinstance(raw_hotspots, list):
            for item in raw_hotspots[:4]:
                if isinstance(item, dict):
                    zone = _as_text(item.get("zone") or item.get("area") or item.get("location"), "Image region")
                    ids = [str(x) for x in _as_string_list(item.get("detection_ids"), detection_ids) if str(x) in known_ids]
                    description = _as_text(item.get("description") or item.get("reason"), "")
                    if ids or description:
                        hotspots.append(
                            Hotspot(
                                zone=zone,
                                detection_ids=ids or detection_ids,
                                description=description or "See the annotated image.",
                            )
                        )
                elif isinstance(item, str) and item.strip():
                    hotspots.append(
                        Hotspot(
                            zone="Image region",
                            detection_ids=detection_ids,
                            description=item.strip(),
                        )
                    )
        spatial_summary = _as_text(
            parsed.get("spatial_summary"),
            _as_text(parsed.get("summary"), "No spatial description; see the annotated image."),
        )
        if not hotspots and detection_ids:
            hotspots = [
                Hotspot(
                    zone="Whole image",
                    detection_ids=detection_ids,
                    description=spatial_summary,
                )
            ]

        summary = _as_text(parsed.get("summary"), spatial_summary)

        raw_quality = parsed.get("data_quality") if isinstance(parsed.get("data_quality"), dict) else {}
        status_raw = str(raw_quality.get("status", "partial")).lower()
        status = _STATUS_MAP.get(status_raw, "partial")
        issues = _as_string_list(raw_quality.get("issues"), [])
        needs_review = bool(raw_quality.get("needs_human_review", False))

        if abs(_LEVEL_RANK[llm_level.value] - _LEVEL_RANK[engine_level.value]) > 1:
            needs_review = True
            issue = "LLM severity level differs from the severity engine by more than one step."
            if issue not in issues:
                issues.append(issue)
        if not detection_ids:
            needs_review = True
            issue = "No detections; recheck the image."
            if issue not in issues:
                issues.append(issue)
        if not raw_quality:
            needs_review = True
            issue = "LLM did not return data_quality; output was normalized."
            if issue not in issues:
                issues.append(issue)
        if status == "poor":
            needs_review = True

        coordinate_markers = ("bounding box", "bbox", "coordinates", "coordinates")
        if "[" in spatial_summary or any(marker in spatial_summary.lower() for marker in coordinate_markers):
            needs_review = True
            issue = "LLM described box coordinates instead of an image region; review the spatial summary."
            if issue not in issues:
                issues.append(issue)

        uncertainties = _as_string_list(parsed.get("uncertainties"), [])
        if not uncertainties:
            uncertainties = ["LLM output was normalized; review the spatial description and actions."]
        if not context.get("weight_calibrated"):
            weight_note = "Weight is not calibrated."
            if weight_note not in uncertainties:
                uncertainties.append(weight_note)

        evidence = [str(x) for x in _as_string_list(parsed.get("evidence_detection_ids"), detection_ids) if str(x) in known_ids]
        if not evidence:
            evidence = detection_ids

        return Recommendation(
            priority=priority,
            priority_reason=_as_text(parsed.get("priority_reason"), "No priority reason from the LLM."),
            severity=SeverityOut(
                level=llm_level,
                reason=_as_text(severity_raw.get("reason"), "The LLM did not explain the severity."),
                factors=severity_factors,
            ),
            summary=summary,
            spatial_summary=spatial_summary,
            hotspots=hotspots,
            recommended_actions=recommended_actions,
            equipment=_as_string_list(parsed.get("equipment"), _default_equipment(str(input_json.get("surface_type", "unknown")))),
            access_notes=_as_text(parsed.get("access_notes"), _default_access(str(input_json.get("surface_type", "unknown")))),
            recycling_notes=_as_text(parsed.get("recycling_notes"), _default_recycling()),
            safety_notes=_as_string_list(parsed.get("safety_notes"), _default_safety()),
            data_quality=DataQuality(
                status=status,
                issues=issues,
                needs_human_review=needs_review,
            ),
            uncertainties=uncertainties,
            evidence_detection_ids=evidence,
        )

    def fallback_recommendation(
        self,
        input_json: dict[str, Any],
        severity: SeverityAssessment,
    ) -> Recommendation:
        surface = str(input_json.get("surface_type", "unknown"))
        detections = input_json.get("detections", []) or []
        detection_ids = [str(item.get("detection_id", "")) for item in detections if item.get("detection_id")]

        if not detection_ids:
            return Recommendation(
                priority=Priority.P3,
                priority_reason="No detections; there is not enough evidence to create a cleanup task.",
                severity=SeverityOut(
                    level=severity.level,
                    reason="Kept the severity engine level; the image has no detections.",
                    factors=severity.factors,
                ),
                summary=(
                    "No detections in the image. Recheck or retake the image "
                    "before planning a cleanup."
                ),
                spatial_summary="No litter regions were marked.",
                hotspots=[],
                recommended_actions=[
                    RecommendedAction(
                        order=1,
                        action="Retake or inspect manually; do not create a cleanup task from this image.",
                        owner="admin",
                        within_hours=24,
                    )
                ],
                equipment=[],
                access_notes="No confirmed litter location.",
                recycling_notes="",
                safety_notes=[],
                data_quality=DataQuality(
                    status="poor",
                    issues=["No detections."],
                    needs_human_review=True,
                ),
                uncertainties=["No detections; recheck or retake the image."],
                evidence_detection_ids=[],
            )

        actions = _default_actions(surface)
        equipment = _default_equipment(surface)
        access_notes = _default_access(surface)

        priority = _priority_for_level(severity.level)
        return Recommendation(
            priority=priority,
            priority_reason=f"Fallback from severity level {severity.level.value}.",
            severity=SeverityOut(
                level=severity.level,
                reason="Kept the severity engine level because the LLM did not return a valid response.",
                factors=severity.factors,
            ),
            summary=(
                "Fallback template: the pipeline still runs, but there is no spatial explanation from the LLM. "
                "A human should review the annotated image and rerun when Ollama is ready."
            ),
            spatial_summary="No spatial description from the LLM; use the annotated image to locate the litter.",
            hotspots=[
                Hotspot(
                    zone="Whole image",
                    detection_ids=detection_ids,
                    description="Boxes shown on the annotated image; no LLM hotspot analysis yet.",
                )
            ]
            if detection_ids
            else [],
            recommended_actions=actions,
            equipment=equipment,
            access_notes=access_notes,
            recycling_notes=_default_recycling(),
            safety_notes=_default_safety(),
            data_quality=DataQuality(
                status="poor",
                issues=["Ollama unavailable or returned invalid JSON; fallback template used."],
                needs_human_review=True,
            ),
            uncertainties=[
                "No spatial summary from the LLM.",
                *(
                    ["Weight is not calibrated."]
                    if not input_json.get("context", {}).get("weight_calibrated")
                    else []
                ),
            ],
            evidence_detection_ids=detection_ids,
        )
