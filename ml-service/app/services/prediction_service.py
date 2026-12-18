from datetime import datetime, timezone
import time
from fastapi import HTTPException
import numpy as np
import pandas as pd
from app.ml.features import FEATURE_COLUMNS, normalize_category
from app.ml.model_registry import model_registry
from app.schemas.prediction import (
    PredictionMetadata,
    WaitTimePredictionRequest,
    WaitTimePredictionResponse,
)


def predict_wait_time(payload: WaitTimePredictionRequest) -> WaitTimePredictionResponse:
    if not model_registry.is_loaded:
        raise HTTPException(
            status_code=503,
            detail="Waiting-time prediction model is not loaded. Run training pipeline first.",
        )

    normalized_cat, is_known_cat = normalize_category(payload.queue_category)
    imputed_fields: list[str] = []
    if payload.historical_avg_service_duration_min is None:
        imputed_fields.append("historical_avg_service_duration_min")
    if payload.recent_avg_waiting_duration_min is None:
        imputed_fields.append("recent_avg_waiting_duration_min")

    row = {
        "people_ahead": payload.people_ahead,
        "hour_of_day": payload.hour_of_day,
        "day_of_week": payload.day_of_week,
        "queue_category": normalized_cat,
        "active_staff_count": payload.active_staff_count,
        "historical_avg_service_duration_min": (
            payload.historical_avg_service_duration_min
            if payload.historical_avg_service_duration_min is not None
            else np.nan
        ),
        "recent_avg_waiting_duration_min": (
            payload.recent_avg_waiting_duration_min
            if payload.recent_avg_waiting_duration_min is not None
            else np.nan
        ),
    }

    features_df = pd.DataFrame([row], columns=FEATURE_COLUMNS)

    started = time.perf_counter()
    predicted_minutes = model_registry.predict(features_df)
    elapsed_ms = round((time.perf_counter() - started) * 1000.0, 3)

    meta = model_registry.metadata
    test_metrics = meta.get("selected_test_metrics", {})

    return WaitTimePredictionResponse(
        predicted_wait_minutes=round(predicted_minutes, 2),
        model_version=model_registry.model_version,
        metadata=PredictionMetadata(
            model_type=str(meta.get("selected_model", "unknown")),
            dataset_source=str(meta.get("dataset_source", "unknown")),
            normalized_category=normalized_cat,
            unknown_category_fallback=not is_known_cat,
            imputed_fields=imputed_fields,
            test_mae_minutes=test_metrics.get("mae_minutes"),
            test_rmse_minutes=test_metrics.get("rmse_minutes"),
            inference_time_ms=elapsed_ms,
            predicted_at=datetime.now(timezone.utc).isoformat(),
            disclaimer=str(meta.get("disclaimer", "")),
        ),
    )
