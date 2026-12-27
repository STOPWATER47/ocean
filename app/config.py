from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")


def _env_bool(name: str, default: bool = False) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "y", "on"}


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)))
    except ValueError:
        return default


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, str(default)))
    except ValueError:
        return default


def _env_path(name: str, default: Path) -> Path:
    value = os.getenv(name, "").strip()
    return Path(value).expanduser() if value else default


# Deployment hosts usually mount one persistent volume; point both at it.
_DATA_DIR = _env_path("DATA_DIR", ROOT / "data")
_OUTPUT_DIR = _env_path("OUTPUT_DIR", ROOT / "outputs")


@dataclass(frozen=True)
class Settings:
    root: Path = ROOT
    data_dir: Path = _DATA_DIR
    upload_dir: Path = _DATA_DIR / "uploads"
    output_dir: Path = _OUTPUT_DIR
    db_path: Path = _env_path("DB_PATH", _DATA_DIR / "app.db")
    weights_dir: Path = ROOT / "weights"
    prompts_dir: Path = ROOT / "prompts"

    # Ollama. Local Ollama ignores the key, hosted Ollama-compatible endpoints may require it.
    ollama_base_url: str = os.getenv(
        "OLLAMA_BASE_URL", os.getenv("OLLAMA_HOST", "http://localhost:11434")
    ).rstrip("/")
    ollama_api_key: str = os.getenv("OLLAMA_API_KEY", "").strip()
    ollama_model: str = os.getenv("OLLAMA_MODEL", "gemma3:4b").strip()
    ollama_fallback_model: str = os.getenv("OLLAMA_FALLBACK_MODEL", "").strip()
    ollama_timeout: int = _env_int("OLLAMA_TIMEOUT", 240)
    ollama_num_gpu: int = _env_int("OLLAMA_NUM_GPU", 0)
    ollama_num_ctx: int = _env_int("OLLAMA_NUM_CTX", 3072)
    ollama_keep_alive: str = os.getenv("OLLAMA_KEEP_ALIVE", "5m").strip() or "5m"
    ollama_use_schema: bool = _env_bool("OLLAMA_USE_SCHEMA", False)
    allow_fallback_recommendation: bool = _env_bool("ALLOW_FALLBACK_RECOMMENDATION", True)

    # Detector. If weights/best.pt exists, use it. Otherwise try YOLO-World, then COCO YOLO11n.
    yolo_weights: str = os.getenv("YOLO_WEIGHTS", str(ROOT / "weights" / "best.pt"))
    yolo_fallback_weights: str = os.getenv("YOLO_FALLBACK_WEIGHTS", "yolo11n.pt")
    detector_mode: str = os.getenv("DETECTOR_MODE", "world").strip().lower()
    yolo_conf: float = _env_float("YOLO_CONF", 0.25)
    yolo_iou: float = _env_float("YOLO_IOU", 0.50)
    yolo_imgsz: int = _env_int("YOLO_IMGSZ", 1024)
    yolo_device: str = os.getenv("YOLO_DEVICE", "cpu").strip() or "cpu"
    max_upload_mb: int = _env_int("MAX_UPLOAD_MB", 20)
    max_image_pixels: int = _env_int("MAX_IMAGE_PIXELS", 60_000_000)

    # Security. Browsers may call the API only from these origins (comma separated).
    allowed_origins: tuple[str, ...] = tuple(
        o.strip()
        for o in os.getenv(
            "ALLOWED_ORIGINS",
            "http://localhost:3000,http://127.0.0.1:3000,https://stopwater47.github.io",
        ).split(",")
        if o.strip()
    )
    # Swagger /docs and internal hosts in /health. Keep false on a public server.
    enable_docs: bool = _env_bool("ENABLE_DOCS", True)

    def ensure_dirs(self) -> None:
        for directory in (
            self.data_dir,
            self.upload_dir,
            self.output_dir,
            self.weights_dir,
            self.prompts_dir,
        ):
            directory.mkdir(parents=True, exist_ok=True)


settings = Settings()
settings.ensure_dirs()
