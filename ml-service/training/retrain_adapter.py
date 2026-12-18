import pandas as pd
from app.ml.features import FEATURE_COLUMNS, TARGET_COLUMN, normalize_category


def adapt_anonymized_service_history(raw_df: pd.DataFrame) -> pd.DataFrame:
    """
    Adapts anonymized QueueLess MongoDB `ServiceHistory` + queue snapshot exports
    into the exact leak-free ML training schema (`FEATURE_COLUMNS + [TARGET_COLUMN]`).

    Expected PII-free input columns from backend export:
    - `queueId`: anonymized/hashed queue identifier (for causal per-queue grouping)
    - `recordedAt` / `createdAt`: ISO timestamp of service completion
    - `peopleAheadAtJoin`: integer count of ahead tickets when customer joined
    - `queueCategory`: string (e.g., HEALTHCARE, BANKING, GENERAL)
    - `activeStaffCount`: integer active staff assigned at join time
    - `waitingDurationSec`: actual observed wait time in seconds
    - `serviceDurationSec`: observed service duration in seconds

    Notice: lagged `.shift(1)` rolling windows per `queueId` guarantee zero target leakage.
    """
    df = raw_df.copy()
    df["_ts"] = pd.to_datetime(df.get("recordedAt", df.get("createdAt")), errors="coerce", utc=True)
    df = df.sort_values(["queueId", "_ts"], kind="mergesort").reset_index(drop=True)

    df["recorded_at"] = df["_ts"].dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    df["hour_of_day"] = df["_ts"].dt.hour
    df["day_of_week"] = df["_ts"].dt.day_of_week
    df["people_ahead"] = pd.to_numeric(df["peopleAheadAtJoin"], errors="coerce")
    df["active_staff_count"] = pd.to_numeric(df["activeStaffCount"], errors="coerce")
    df["queue_category"] = df["queueCategory"].map(lambda c: normalize_category(c)[0])

    waiting_min = pd.to_numeric(df["waitingDurationSec"], errors="coerce") / 60.0
    service_min = pd.to_numeric(df["serviceDurationSec"], errors="coerce") / 60.0
    df[TARGET_COLUMN] = waiting_min.round(2)

    # Strictly lagged per-queue rolling averages (excludes current row via shift(1))
    grouped_service = service_min.groupby(df["queueId"], sort=False)
    grouped_wait = waiting_min.groupby(df["queueId"], sort=False)

    df["historical_avg_service_duration_min"] = (
        grouped_service.transform(lambda s: s.rolling(window=20, min_periods=1).mean().shift(1))
        .round(2)
    )
    df["recent_avg_waiting_duration_min"] = (
        grouped_wait.transform(lambda s: s.rolling(window=5, min_periods=1).mean().shift(1))
        .round(2)
    )

    cols = ["recorded_at"] + FEATURE_COLUMNS + [TARGET_COLUMN]
    return df[cols]
