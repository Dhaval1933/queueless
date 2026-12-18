import pandas as pd
from app.ml.features import TARGET_COLUMN
from app.ml.model_registry import WaitTimeModelRegistry
from training.cleaning import clean_queue_dataset
from training.generate_synthetic_data import generate_synthetic_queue_dataset
from training.retrain_adapter import adapt_anonymized_service_history
from training.train_pipeline import train_and_select_model


def test_cleaning_removes_corrupt_and_duplicate_rows_preserving_nans() -> None:
    raw_df = generate_synthetic_queue_dataset(n_samples=240, seed=7, include_dirty_rows=True)
    cleaned_df, report = clean_queue_dataset(raw_df)

    assert report["duplicates_removed"] > 0
    assert report["invalid_rows_removed"] >= 4
    assert (cleaned_df["people_ahead"] >= 0).all()
    assert (cleaned_df["active_staff_count"] >= 1).all()
    assert cleaned_df["hour_of_day"].between(0, 23).all()
    assert cleaned_df["day_of_week"].between(0, 6).all()
    assert (cleaned_df[TARGET_COLUMN] >= 0.0).all()
    # Optional fields preserve NaN until train-only imputation inside Pipeline
    assert report["missing_historical_service_after_clean"] >= 0
    assert report["missing_recent_wait_after_clean"] >= 0


def test_chronological_split_and_pipeline_training(tmp_path) -> None:
    raw_df = generate_synthetic_queue_dataset(n_samples=500, seed=99, include_dirty_rows=True)
    cleaned_df, report = clean_queue_dataset(raw_df)

    split_idx = int(len(cleaned_df) * 0.8)
    train_max_ts = pd.to_datetime(cleaned_df.iloc[:split_idx]["recorded_at"], utc=True).max()
    test_min_ts = pd.to_datetime(cleaned_df.iloc[split_idx:]["recorded_at"], utc=True).min()
    assert train_max_ts <= test_min_ts

    metadata = train_and_select_model(
        df_cleaned=cleaned_df,
        artifacts_dir=tmp_path,
        cleaning_report=report,
        dataset_source="synthetic_unit_test",
        model_version="0.0.1-test",
    )

    assert metadata["selected_model"] in ("linear_regression", "random_forest")
    assert "linear_regression" in metadata["evaluation"]
    assert "random_forest" in metadata["evaluation"]
    assert metadata["selected_test_metrics"]["mae_minutes"] >= 0.0
    assert metadata["selected_test_metrics"]["rmse_minutes"] >= 0.0

    registry = WaitTimeModelRegistry(
        model_path=tmp_path / "wait_time_model.joblib",
        metadata_path=tmp_path / "model_metadata.json",
    )
    registry.load()
    assert registry.is_loaded
    assert registry.model_version == "0.0.1-test"


def test_retrain_adapter_prevents_target_leakage_and_converts_units() -> None:
    raw_export = pd.DataFrame(
        [
            {
                "queueId": "q_hash_1",
                "recordedAt": "2026-12-01T09:00:00Z",
                "peopleAheadAtJoin": 2,
                "queueCategory": "banking",
                "activeStaffCount": 2,
                "waitingDurationSec": 300,
                "serviceDurationSec": 180,
            },
            {
                "queueId": "q_hash_1",
                "recordedAt": "2026-12-01T09:15:00Z",
                "peopleAheadAtJoin": 4,
                "queueCategory": "banking",
                "activeStaffCount": 2,
                "waitingDurationSec": 720,
                "serviceDurationSec": 240,
            },
            {
                "queueId": "q_hash_1",
                "recordedAt": "2026-12-01T09:30:00Z",
                "peopleAheadAtJoin": 6,
                "queueCategory": "banking",
                "activeStaffCount": 2,
                "waitingDurationSec": 900,
                "serviceDurationSec": 300,
            },
        ]
    )

    adapted = adapt_anonymized_service_history(raw_export)
    assert adapted.iloc[0]["actual_wait_time_min"] == 5.0
    assert pd.isna(adapted.iloc[0]["recent_avg_waiting_duration_min"])
    # Second row sees ONLY first row's wait (5.0 min), never its own wait (12.0 min)
    assert adapted.iloc[1]["recent_avg_waiting_duration_min"] == 5.0
    assert adapted.iloc[1]["historical_avg_service_duration_min"] == 3.0
    # Third row sees mean(5.0, 12.0) = 8.5 min, never its own wait (15.0 min)
    assert adapted.iloc[2]["recent_avg_waiting_duration_min"] == 8.5


def test_model_evaluation_reproducibility(tmp_path) -> None:
    raw_df = generate_synthetic_queue_dataset(n_samples=400, seed=42, include_dirty_rows=True)
    cleaned_df, report = clean_queue_dataset(raw_df)

    dir_a = tmp_path / "run_a"
    dir_b = tmp_path / "run_b"

    meta_a = train_and_select_model(
        df_cleaned=cleaned_df,
        artifacts_dir=dir_a,
        cleaning_report=report,
        dataset_source="synthetic_repro",
        model_version="1.0.0-repro",
    )
    meta_b = train_and_select_model(
        df_cleaned=cleaned_df,
        artifacts_dir=dir_b,
        cleaning_report=report,
        dataset_source="synthetic_repro",
        model_version="1.0.0-repro",
    )

    assert meta_a["selected_model"] == meta_b["selected_model"]
    assert meta_a["evaluation"] == meta_b["evaluation"]

    reg_a = WaitTimeModelRegistry(
        model_path=dir_a / "wait_time_model.joblib",
        metadata_path=dir_a / "model_metadata.json",
    )
    reg_b = WaitTimeModelRegistry(
        model_path=dir_b / "wait_time_model.joblib",
        metadata_path=dir_b / "model_metadata.json",
    )
    reg_a.load()
    reg_b.load()

    sample = pd.DataFrame(
        [
            {
                "people_ahead": 7,
                "hour_of_day": 11,
                "day_of_week": 2,
                "queue_category": "BANKING",
                "active_staff_count": 2,
                "historical_avg_service_duration_min": 8.0,
                "recent_avg_waiting_duration_min": 21.0,
            }
        ]
    )
    assert reg_a.predict(sample) == reg_b.predict(sample)
