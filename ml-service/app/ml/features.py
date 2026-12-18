import math
import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin

FEATURE_COLUMNS: list[str] = [
    "people_ahead",
    "hour_of_day",
    "day_of_week",
    "queue_category",
    "active_staff_count",
    "historical_avg_service_duration_min",
    "recent_avg_waiting_duration_min",
]

TARGET_COLUMN = "actual_wait_time_min"

ALLOWED_QUEUE_CATEGORIES: tuple[str, ...] = (
    "HEALTHCARE",
    "BANKING",
    "GOVERNMENT",
    "RETAIL",
    "TELECOM",
    "EDUCATION",
    "GENERAL",
)

CATEGORICAL_COLUMNS: list[str] = ["queue_category"]

NUMERIC_ENGINEERED_COLUMNS: list[str] = [
    "people_ahead",
    "hour_of_day",
    "day_of_week",
    "active_staff_count",
    "historical_avg_service_duration_min",
    "recent_avg_waiting_duration_min",
    "people_per_staff",
    "theoretical_wait_min",
    "hour_sin",
    "hour_cos",
    "day_sin",
    "day_cos",
    "is_weekend",
]

_NUMERIC_INPUT_COLS: tuple[str, ...] = (
    "people_ahead",
    "hour_of_day",
    "day_of_week",
    "active_staff_count",
    "historical_avg_service_duration_min",
    "recent_avg_waiting_duration_min",
)


def normalize_category(raw: str | None) -> tuple[str, bool]:
    """Normalizes category strings and reports whether it matches known categories."""
    if raw is None or not str(raw).strip():
        return "GENERAL", True
    cleaned = str(raw).strip().upper().replace("-", "_").replace(" ", "_")
    return cleaned, cleaned in ALLOWED_QUEUE_CATEGORIES


class QueueFeatureEngineer(BaseEstimator, TransformerMixin):
    """
    Deterministic row-wise feature engineering transformer shared identically
    between offline training and online FastAPI inference.

    Only computes row-local mathematical features (cyclical time encodings and
    queuing workload ratios) so zero cross-row statistics can leak across splits.
    """

    def fit(self, X: pd.DataFrame, y: pd.Series | None = None) -> "QueueFeatureEngineer":
        self.feature_names_in_ = np.asarray(FEATURE_COLUMNS, dtype=object)
        return self

    def transform(self, X: pd.DataFrame) -> pd.DataFrame:
        df = X.copy()
        for col in FEATURE_COLUMNS:
            if col not in df.columns:
                df[col] = np.nan

        for num_col in _NUMERIC_INPUT_COLS:
            df[num_col] = pd.to_numeric(df[num_col], errors="coerce").astype(float)

        df["queue_category"] = df["queue_category"].map(lambda val: normalize_category(val)[0])

        staff_safe = np.maximum(df["active_staff_count"].to_numpy(dtype=float), 1.0)
        people = df["people_ahead"].to_numpy(dtype=float)
        hist_service = df["historical_avg_service_duration_min"].to_numpy(dtype=float)
        hour = df["hour_of_day"].to_numpy(dtype=float)
        day = df["day_of_week"].to_numpy(dtype=float)

        people_per_staff = people / staff_safe
        df["people_per_staff"] = people_per_staff
        # Preserves NaN when historical service duration is missing so train-only SimpleImputer handles it
        df["theoretical_wait_min"] = people_per_staff * hist_service

        hour_rad = (2.0 * math.pi * hour) / 24.0
        day_rad = (2.0 * math.pi * day) / 7.0
        df["hour_sin"] = np.sin(hour_rad)
        df["hour_cos"] = np.cos(hour_rad)
        df["day_sin"] = np.sin(day_rad)
        df["day_cos"] = np.cos(day_rad)
        df["is_weekend"] = ((day == 5) | (day == 6)).astype(float)

        return df[NUMERIC_ENGINEERED_COLUMNS + CATEGORICAL_COLUMNS]
