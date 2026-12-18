import os
from dataclasses import dataclass
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


@dataclass(frozen=True)
class Settings:
    environment: str
    host: str
    port: int
    cors_origin: str
    internal_api_key: str
    artifacts_dir: Path
    model_path: Path
    metadata_path: Path


def _parse_port(raw_port: str | None, fallback: int = 8000) -> int:
    if not raw_port:
        return fallback
    port = int(raw_port)
    if port <= 0 or port > 65535:
        raise ValueError(f"Invalid PORT value: {raw_port}")
    return port


def _resolve_path(raw_value: str | None, default_path: Path) -> Path:
    if not raw_value or not raw_value.strip():
        return default_path
    candidate = Path(raw_value.strip())
    return candidate if candidate.is_absolute() else (BASE_DIR / candidate)


_artifacts_dir = _resolve_path(os.getenv("ML_ARTIFACTS_DIR"), BASE_DIR / "artifacts")

settings = Settings(
    environment=os.getenv("ENVIRONMENT", "development").strip(),
    host=os.getenv("HOST", "0.0.0.0").strip(),
    port=_parse_port(os.getenv("PORT"), 8000),
    cors_origin=os.getenv("CORS_ORIGIN", "http://localhost:5000").strip(),
    internal_api_key=os.getenv("ML_INTERNAL_API_KEY", "").strip(),
    artifacts_dir=_artifacts_dir,
    model_path=_resolve_path(os.getenv("ML_MODEL_PATH"), _artifacts_dir / "wait_time_model.joblib"),
    metadata_path=_resolve_path(
        os.getenv("ML_METADATA_PATH"), _artifacts_dir / "model_metadata.json"
    ),
)
