from collections import deque
from datetime import datetime, timedelta, timezone
from pathlib import Path
import numpy as np
import pandas as pd

CATEGORY_PROFILES: dict[str, dict[str, float]] = {
    "HEALTHCARE": {"base_service_min": 11.5, "rush_sensitivity": 1.30, "base_staff": 3.0},
    "BANKING": {"base_service_min": 8.0, "rush_sensitivity": 1.22, "base_staff": 3.0},
    "GOVERNMENT": {"base_service_min": 13.0, "rush_sensitivity": 1.35, "base_staff": 4.0},
    "RETAIL": {"base_service_min": 4.5, "rush_sensitivity": 1.15, "base_staff": 3.0},
    "TELECOM": {"base_service_min": 7.0, "rush_sensitivity": 1.18, "base_staff": 2.0},
    "EDUCATION": {"base_service_min": 9.5, "rush_sensitivity": 1.25, "base_staff": 2.0},
    "GENERAL": {"base_service_min": 6.5, "rush_sensitivity": 1.15, "base_staff": 2.0},
}


def _time_of_day_multiplier(hour: int, day_of_week: int) -> float:
    multiplier = 1.0
    if 10 <= hour <= 12:
        multiplier += 0.28
    elif 13 <= hour <= 14:
        multiplier += 0.18
    elif 16 <= hour <= 18:
        multiplier += 0.22
    elif hour < 9 or hour >= 20:
        multiplier -= 0.12

    # Saturday (5) & Sunday (6) show distinct weekend congestion for retail/general vs closed govt
    if day_of_week in (5, 6):
        multiplier += 0.08
    return max(0.75, multiplier)


def generate_synthetic_queue_dataset(
    n_samples: int = 6000,
    seed: int = 42,
    include_dirty_rows: bool = True,
) -> pd.DataFrame:
    """
    Generates a chronologically ordered synthetic dataset modeling queuing physics,
    staffing capacity, peak-hour congestion, and realistic missing/corrupt rows
    so the cleaning and imputation pipeline is thoroughly exercised.

    Strict anti-leakage guarantee: `recent_avg_waiting_duration_min` for row `i`
    is computed exclusively from the rolling window of PRIOR arrivals in the same
    queue category (`deque(maxlen=5)` updated AFTER row `i`'s target is generated).
    """
    rng = np.random.default_rng(seed)
    categories = list(CATEGORY_PROFILES.keys())
    category_weights = [0.20, 0.18, 0.14, 0.18, 0.10, 0.10, 0.10]

    start_ts = datetime(2026, 9, 1, 8, 0, tzinfo=timezone.utc)
    recent_waits_by_category: dict[str, deque[float]] = {
        cat: deque(maxlen=5) for cat in categories
    }

    rows: list[dict[str, object]] = []
    current_ts = start_ts

    for idx in range(n_samples):
        # Monotonic timestamps over ~90 days
        step_minutes = int(rng.integers(5, 35))
        current_ts = current_ts + timedelta(minutes=step_minutes)
        hour_of_day = current_ts.hour
        # Shift quiet overnight hours mostly into daytime service hours (08:00-21:00)
        if hour_of_day < 7:
            current_ts = current_ts.replace(hour=8)
            hour_of_day = 8

        day_of_week = current_ts.weekday()
        category = str(rng.choice(categories, p=category_weights))
        profile = CATEGORY_PROFILES[category]

        time_mult = _time_of_day_multiplier(hour_of_day, day_of_week)
        active_staff_count = int(
            np.clip(
                np.round(profile["base_staff"] + rng.normal(loc=0.2 if time_mult > 1.15 else 0.0, scale=1.0)),
                1,
                8,
            )
        )

        demand_lambda = 5.5 * time_mult * profile["rush_sensitivity"]
        people_ahead = int(np.clip(rng.poisson(lam=demand_lambda), 0, 45))

        hist_service_min = float(
            np.clip(
                profile["base_service_min"] * (1.0 + rng.normal(0.0, 0.14)),
                2.0,
                30.0,
            )
        )

        prior_window = recent_waits_by_category[category]
        if len(prior_window) > 0:
            recent_avg_wait_min = float(np.mean(prior_window))
        else:
            recent_avg_wait_min = float(
                max(0.5, (demand_lambda / max(active_staff_count, 1)) * profile["base_service_min"] * 0.7)
            )

        # Non-linear queuing physics (M/M/c-inspired handoff friction + peak-hour nonlinear stall)
        per_staff_load = people_ahead / active_staff_count
        handoff_overhead_min = 0.0 if people_ahead == 0 else (1.2 + 0.18 * (per_staff_load**1.15))
        surge_interaction = (
            1.0
            + (time_mult - 1.0) * 0.65 * profile["rush_sensitivity"]
            + (0.12 if active_staff_count == 1 and people_ahead >= 5 else 0.0)
        )
        base_wait = per_staff_load * hist_service_min * surge_interaction + handoff_overhead_min

        # Slight category persistence momentum + heteroscedastic realistic noise
        momentum_adjustment = 0.06 * (recent_avg_wait_min - base_wait) if len(prior_window) >= 3 else 0.0
        noise_std = 0.6 + 0.07 * max(base_wait, 0.0)
        actual_wait_min = float(max(0.0, round(base_wait + momentum_adjustment + rng.normal(0.0, noise_std), 2)))

        # Update causal prior window ONLY AFTER generating actual_wait_min
        prior_window.append(actual_wait_min)

        rows.append(
            {
                "recorded_at": current_ts.isoformat(),
                "people_ahead": people_ahead,
                "hour_of_day": hour_of_day,
                "day_of_week": day_of_week,
                "queue_category": category.lower() if idx % 17 == 0 else category,
                "active_staff_count": active_staff_count,
                "historical_avg_service_duration_min": round(hist_service_min, 2),
                "recent_avg_waiting_duration_min": round(recent_avg_wait_min, 2),
                "actual_wait_time_min": actual_wait_min,
            }
        )

    df = pd.DataFrame(rows)

    if include_dirty_rows:
        # 1. Realistic missing optional historical/recent stats (~2.5% and ~3%)
        hist_missing_mask = rng.random(len(df)) < 0.025
        recent_missing_mask = rng.random(len(df)) < 0.030
        df.loc[hist_missing_mask, "historical_avg_service_duration_min"] = np.nan
        df.loc[recent_missing_mask, "recent_avg_waiting_duration_min"] = np.nan

        # 2. Inject ~1% invalid corrupt records for cleaning step to catch & quarantine
        corrupt_rows = pd.DataFrame(
            [
                {
                    "recorded_at": df.iloc[10]["recorded_at"],
                    "people_ahead": -3,
                    "hour_of_day": 11,
                    "day_of_week": 2,
                    "queue_category": "BANKING",
                    "active_staff_count": 2,
                    "historical_avg_service_duration_min": 7.5,
                    "recent_avg_waiting_duration_min": 12.0,
                    "actual_wait_time_min": 10.0,
                },
                {
                    "recorded_at": df.iloc[50]["recorded_at"],
                    "people_ahead": 4,
                    "hour_of_day": 26,  # invalid hour
                    "day_of_week": 1,
                    "queue_category": "RETAIL",
                    "active_staff_count": 2,
                    "historical_avg_service_duration_min": 5.0,
                    "recent_avg_waiting_duration_min": 8.0,
                    "actual_wait_time_min": 9.0,
                },
                {
                    "recorded_at": df.iloc[90]["recorded_at"],
                    "people_ahead": 5,
                    "hour_of_day": 14,
                    "day_of_week": 3,
                    "queue_category": "HEALTHCARE",
                    "active_staff_count": 0,  # invalid 0 staff
                    "historical_avg_service_duration_min": 10.0,
                    "recent_avg_waiting_duration_min": 15.0,
                    "actual_wait_time_min": 20.0,
                },
                {
                    "recorded_at": df.iloc[120]["recorded_at"],
                    "people_ahead": 3,
                    "hour_of_day": 15,
                    "day_of_week": 4,
                    "queue_category": "TELECOM",
                    "active_staff_count": 2,
                    "historical_avg_service_duration_min": 6.0,
                    "recent_avg_waiting_duration_min": 9.0,
                    "actual_wait_time_min": -4.5,  # negative target
                },
            ]
        )

        # 3. Exact duplicate rows (~1.5%)
        dup_indices = rng.choice(len(df), size=max(10, int(len(df) * 0.015)), replace=False)
        dup_rows = df.iloc[dup_indices].copy()
        df = pd.concat([df, corrupt_rows, dup_rows], ignore_index=True)

    return df


def save_synthetic_dataset(output_path: Path, n_samples: int = 6000, seed: int = 42) -> Path:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    df = generate_synthetic_queue_dataset(n_samples=n_samples, seed=seed, include_dirty_rows=True)
    df.to_csv(output_path, index=False)
    return output_path


if __name__ == "__main__":
    default_out = Path(__file__).resolve().parent.parent / "data" / "synthetic_queue_history.csv"
    saved = save_synthetic_dataset(default_out)
    print(f"Generated synthetic dataset at {saved}")
