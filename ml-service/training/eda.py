from typing import Any
import pandas as pd
from app.ml.features import TARGET_COLUMN


def run_eda(df: pd.DataFrame) -> dict[str, Any]:
    """Computes exploratory statistics for queue dataset validation and documentation."""
    target = df[TARGET_COLUMN]

    missing_summary = {
        col: {
            "missing_count": int(df[col].isna().sum()),
            "missing_pct": round(float(df[col].isna().mean() * 100.0), 2),
        }
        for col in df.columns
        if col != "recorded_at"
    }

    target_distribution = {
        "mean_min": round(float(target.mean()), 2),
        "std_min": round(float(target.std()), 2),
        "min_min": round(float(target.min()), 2),
        "p25_min": round(float(target.quantile(0.25)), 2),
        "median_min": round(float(target.median()), 2),
        "p75_min": round(float(target.quantile(0.75)), 2),
        "p90_min": round(float(target.quantile(0.90)), 2),
        "max_min": round(float(target.max()), 2),
    }

    by_category_df = (
        df.groupby("queue_category")[TARGET_COLUMN]
        .agg(["count", "mean", "median"])
        .sort_values("mean", ascending=False)
    )
    category_summary = {
        str(cat): {
            "count": int(row["count"]),
            "mean_wait_min": round(float(row["mean"]), 2),
            "median_wait_min": round(float(row["median"]), 2),
        }
        for cat, row in by_category_df.iterrows()
    }

    by_hour_df = df.groupby("hour_of_day")[TARGET_COLUMN].mean().sort_values(ascending=False)
    peak_hours = [
        {"hour_of_day": int(hour), "mean_wait_min": round(float(val), 2)}
        for hour, val in by_hour_df.head(5).items()
    ]

    weekend_mask = df["day_of_week"].isin([5, 6])
    weekday_vs_weekend = {
        "weekday_mean_wait_min": round(float(df.loc[~weekend_mask, TARGET_COLUMN].mean()), 2),
        "weekend_mean_wait_min": round(float(df.loc[weekend_mask, TARGET_COLUMN].mean()), 2),
    }

    numeric_cols = [
        "people_ahead",
        "hour_of_day",
        "day_of_week",
        "active_staff_count",
        "historical_avg_service_duration_min",
        "recent_avg_waiting_duration_min",
    ]
    correlations = {
        col: round(float(df[col].corr(target)), 4)
        for col in numeric_cols
        if df[col].notna().sum() > 2
    }

    return {
        "total_rows": int(len(df)),
        "missing_values": missing_summary,
        "target_distribution": target_distribution,
        "category_summary": category_summary,
        "top_peak_hours": peak_hours,
        "weekday_vs_weekend": weekday_vs_weekend,
        "feature_correlations_with_wait_time": correlations,
    }
