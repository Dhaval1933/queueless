import json
from pathlib import Path
from typing import Any
import joblib
import numpy as np
import pandas as pd
from app.config import settings


class WaitTimeModelRegistry:
    """Loads the trained Scikit-learn Pipeline and evaluation metadata once for FastAPI."""

    def __init__(
        self,
        model_path: Path | None = None,
        metadata_path: Path | None = None,
    ) -> None:
        self._model_path = model_path or settings.model_path
        self._metadata_path = metadata_path or settings.metadata_path
        self._model: Any = None
        self._metadata: dict[str, Any] = {}

    def load(
        self,
        model_path: Path | None = None,
        metadata_path: Path | None = None,
    ) -> None:
        target_model = model_path or self._model_path
        target_meta = metadata_path or self._metadata_path

        if not target_model.exists():
            self._model = None
            self._metadata = {}
            return

        self._model = joblib.load(target_model)
        if target_meta.exists():
            with target_meta.open("r", encoding="utf-8") as fh:
                self._metadata = json.load(fh)
        else:
            self._metadata = {}

    @property
    def is_loaded(self) -> bool:
        return self._model is not None

    @property
    def model_version(self) -> str:
        return str(self._metadata.get("model_version", "unknown"))

    @property
    def metadata(self) -> dict[str, Any]:
        return self._metadata

    def predict(self, features_df: pd.DataFrame) -> float:
        if self._model is None:
            raise RuntimeError("Wait-time ML model artifact is not loaded.")
        raw_pred = float(self._model.predict(features_df)[0])
        if np.isnan(raw_pred) or np.isinf(raw_pred):
            raise RuntimeError("Model returned a non-finite prediction.")
        return max(0.0, raw_pred)


model_registry = WaitTimeModelRegistry()
