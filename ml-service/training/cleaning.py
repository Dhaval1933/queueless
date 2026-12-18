import numpy as np
import pandas as pd
from app.ml.features import FEATURE_COLUMNS, TARGET_COLUMN, normalize_category


def clean_queue_dataset(raw_df: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, int]]:
    """
    Cleans raw training data without computing dataset-wide imputation statistics
    (preventing train/test data leakage). Missing optional historical/recent durations
    remain NaN so the pipeline's train-only SimpleImputer fills them per split.
    """
    df = raw_df.copy()
    initial_rows = int(len(df))

    # Normalize category casing before deduplication so 'banking' & 'BANKING' match consistently
    if "queue_category" in df.columns:
        df["queue_category"] = df["queue_category"].map(lambda val: normalize_category(val)[0])

    # Coerce numeric columns cleanly
    numeric_cols = [
        "people_ahead",
        "hour_of_day",
        "day_of_week",
        "active_staff_count",
        "historical_avg_service_duration_min",
        "recent_avg_waiting_duration_min",
        TARGET_COLUMN,
    ]
    for col in numeric_cols:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")

    # Drop exact duplicates
    before_dedup = len(df)
    df = df.drop_duplicates().reset_index(drop=True)
    duplicates_removed = int(before_dedup - len(df))

    # Quarantine invalid optional durations to NaN (median-imputed strictly inside X_train later)
    if "historical_avg_service_duration_min" in df.columns:
        invalid_hist = (df["historical_avg_service_duration_min"] <= 0) | (
            df["historical_avg_service_duration_min"] > 180
        )
        df.loc[invalid_hist, "historical_avg_service_duration_min"] = np.nan

    if "recent_avg_waiting_duration_min" in df.columns:
        invalid_recent = (df["recent_avg_waiting_duration_min"] < 0) | (
            df["recent_avg_waiting_duration_min"] > 480
        )
        df.loc[invalid_recent, "recent_avg_waiting_duration_min"] = np.nan

    # Enforce hard domain bounds on required inputs & regression target
    valid_mask = (
        df["people_ahead"].between(0, 500, inclusive="both")
        & df["hour_of_day"].between(0, 23, inclusive="both")
        & df["day_of_week"].between(0, 6, inclusive="both")
        & df["active_staff_count"].between(1, 100, inclusive="both")
        & df[TARGET_COLUMN].between(0.0, 360.0, inclusive="both")
    )

    before_bounds = len(df)
    df = df.loc[valid_mask].copy()
    invalid_rows_removed = int(before_bounds - len(df))

    # Sort chronologically if timestamps exist to preserve causal train/test split ordering
    if "recorded_at" in df.columns:
        df["_parsed_ts"] = pd.to_datetime(df["recorded_at"], errors="coerce", utc=True)
        df = df.sort_values("_parsed_ts", kind="mergesort").drop(columns=["_parsed_ts"])

    df = df.reset_index(drop=True)

    # Cast integer structural columns cleanly
    for int_col in ("people_ahead", "hour_of_day", "day_of_week", "active_staff_count"):
        df[int_col] = df[int_col].astype(int)

    ordered_cols = (["recorded_at"] if "recorded_at" in df.columns else []) + FEATURE_COLUMNS + [TARGET_COLUMN]
    df = df[ordered_cols]

    report = {
        "initial_rows": initial_rows,
        "duplicates_removed": duplicates_removed,
        "invalid_rows_removed": invalid_rows_removed,
        "cleaned_rows": int(len(df)),
        "missing_historical_service_after_clean": int(
            df["historical_avg_service_duration_min"].isna().sum()
        ),
        "missing_recent_wait_after_clean": int(
            df["recent_avg_waiting_duration_min"].isna().sum()
        ),
    }
    return df, report
