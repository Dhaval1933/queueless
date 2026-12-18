import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    environment: str
    host: str
    port: int
    cors_origin: str
    internal_api_key: str


def _parse_port(raw_port: str | None, fallback: int = 8000) -> int:
    if not raw_port:
        return fallback
    port = int(raw_port)
    if port <= 0 or port > 65535:
        raise ValueError(f"Invalid PORT value: {raw_port}")
    return port


settings = Settings(
    environment=os.getenv("ENVIRONMENT", "development").strip(),
    host=os.getenv("HOST", "0.0.0.0").strip(),
    port=_parse_port(os.getenv("PORT"), 8000),
    cors_origin=os.getenv("CORS_ORIGIN", "http://localhost:5000").strip(),
    internal_api_key=os.getenv("ML_INTERNAL_API_KEY", "").strip(),
)
