import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any
import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from app.ml.features import (
    CATEGORICAL_COLUMNS,
    FEATURE_COLUMNS,
    NUMERIC_ENGINEERED_COLUMNS,
    TARGET_COLUMN,
    QueueFeatureEngineer,
)
from training.cleaning import clean_queue_dataset
from training.eda import run_eda
from training.generate_synthetic_data import save_synthetic_dataset

ML_SERVICE_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATA_PATH = ML_SERVICE_ROOT / "data" / "synthetic_queue_history.csv"
DEFAULT_ARTIFACTS_DIR = ML_SERVICE_ROOT / "artifacts"

SYNTHETIC_DISCLAIMER = (
    "Model trained and evaluated on a synthetic queuing dataset for Stage 9 validation. "
    "Metrics measure behavior on synthetic data and do NOT represent real-world production accuracy. "
    "Retrain with anonymized QueueLess ServiceHistory logs before production reliance."
)


def build_preprocessor() -> ColumnTransformer:
    numeric_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    categorical_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]
    )
    return ColumnTransformer(
        transformers=[
            ("numeric", numeric_pipeline, NUMERIC_ENGINEERED_COLUMNS),
            ("categorical", categorical_pipeline, CATEGORICAL_COLUMNS),
        ],
        remainder="drop",
    )


def build_model_pipeline(estimator: Any) -> Pipeline:
    return Pipeline(
        steps=[
            ("feature_engineer", QueueFeatureEngineer()),
            ("preprocessor", build_preprocessor()),
            ("regressor", estimator),
        ]
    )


def evaluate_predictions(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    clipped_pred = np.maximum(0.0, y_pred)
    return {
        "mae_minutes": round(float(mean_absolute_error(y_true, clipped_pred)), 4),
        "rmse_minutes": round(float(root_mean_squared_error(y_true, clipped_pred)), 4),
        "r2": round(float(r2_score(y_true, clipped_pred)), 4),
    }


def train_and_select_model(
    df_cleaned: pd.DataFrame,
    artifacts_dir: Path = DEFAULT_ARTIFACTS_DIR,
    cleaning_report: dict[str, int] | None = None,
    eda_summary: dict[str, Any] | None = None,
    dataset_source: str = "synthetic_v1",
    model_version: str = "1.0.0-synthetic",
) -> dict[str, Any]:
    """
    Performs a chronological 80/20 split, fits Linear Regression baseline and
    Random Forest Regressor strictly on X_train/y_train, evaluates MAE/RMSE on
    the held-out future test set, selects the winning model, and persists artifacts.
    """
    artifacts_dir.mkdir(parents=True, exist_ok=True)

    split_idx = int(len(df_cleaned) * 0.8)
    if split_idx < 20 or len(df_cleaned) - split_idx < 10:
        raise ValueError("Dataset is too small for chronological 80/20 train/test split.")

    train_df = df_cleaned.iloc[:split_idx].copy()
    test_df = df_cleaned.iloc[split_idx:].copy()

    X_train = train_df[FEATURE_COLUMNS]
    y_train = train_df[TARGET_COLUMN].to_numpy(dtype=float)
    X_test = test_df[FEATURE_COLUMNS]
    y_test = test_df[TARGET_COLUMN].to_numpy(dtype=float)

    candidates: dict[str, Any] = {
        "linear_regression": LinearRegression(),
        "random_forest": RandomForestRegressor(
            n_estimators=150,
            max_depth=16,
            min_samples_leaf=3,
            random_state=42,
            n_jobs=-1,
        ),
    }

    trained_pipelines: dict[str, Pipeline] = {}
    evaluation: dict[str, dict[str, dict[str, float]]] = {}

    for name, estimator in candidates.items():
        pipeline = build_model_pipeline(estimator)
        pipeline.fit(X_train, y_train)
        train_metrics = evaluate_predictions(y_train, pipeline.predict(X_train))
        test_metrics = evaluate_predictions(y_test, pipeline.predict(X_test))
        trained_pipelines[name] = pipeline
        evaluation[name] = {"train": train_metrics, "test": test_metrics}

    # Select best model by lowest held-out test RMSE (tie-break by lowest test MAE)
    selected_name = min(
        evaluation.keys(),
        key=lambda model_key: (
            evaluation[model_key]["test"]["rmse_minutes"],
            evaluation[model_key]["test"]["mae_minutes"],
        ),
    )
    selected_pipeline = trained_pipelines[selected_name]
    selected_metrics = evaluation[selected_name]["test"]

    model_artifact_path = artifacts_dir / "wait_time_model.joblib"
    metadata_path = artifacts_dir / "model_metadata.json"
    eda_path = artifacts_dir / "eda_summary.json"

    joblib.dump(selected_pipeline, model_artifact_path, compress=3)

    if eda_summary is None:
        eda_summary = run_eda(df_cleaned)

    with eda_path.open("w", encoding="utf-8") as fh:
        json.dump(eda_summary, fh, indent=2)

    metadata: dict[str, Any] = {
        "model_version": model_version,
        "selected_model": selected_name,
        "dataset_source": dataset_source,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "feature_columns": FEATURE_COLUMNS,
        "target_column": TARGET_COLUMN,
        "split_strategy": "chronological_80_20",
        "train_rows": int(len(train_df)),
        "test_rows": int(len(test_df)),
        "cleaning_summary": cleaning_report or {},
        "evaluation": evaluation,
        "selected_test_metrics": selected_metrics,
        "disclaimer": SYNTHETIC_DISCLAIMER if "synthetic" in dataset_source.lower() else "",
    }

    with metadata_path.open("w", encoding="utf-8") as fh:
        json.dump(metadata, fh, indent=2)

    return metadata


def run_full_training_pipeline(
    input_csv: Path | None = None,
    artifacts_dir: Path = DEFAULT_ARTIFACTS_DIR,
    dataset_source: str = "synthetic_v1",
    model_version: str = "1.0.0-synthetic",
) -> dict[str, Any]:
    csv_path = input_csv or DEFAULT_DATA_PATH
    if input_csv is None:
        save_synthetic_dataset(csv_path, n_samples=6000, seed=42)

    raw_df = pd.read_csv(csv_path)
    cleaned_df, cleaning_report = clean_queue_dataset(raw_df)
    eda_summary = run_eda(cleaned_df)

    return train_and_select_model(
        df_cleaned=cleaned_df,
        artifacts_dir=artifacts_dir,
        cleaning_report=cleaning_report,
        eda_summary=eda_summary,
        dataset_source=dataset_source,
        model_version=model_version,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Train QueueLess waiting-time prediction models.")
    parser.add_argument(
        "--input-csv",
        type=Path,
        default=None,
        help="Optional CSV dataset path (defaults to generating synthetic_queue_history.csv).",
    )
    parser.add_argument(
        "--artifacts-dir",
        type=Path,
        default=DEFAULT_ARTIFACTS_DIR,
        help="Directory to store trained joblib model and evaluation JSON metadata.",
    )
    parser.add_argument(
        "--dataset-source",
        type=str,
        default="synthetic_v1",
        help="Provenance tag stored in model_metadata.json.",
    )
    parser.add_argument(
        "--model-version",
        type=str,
        default="1.0.0-synthetic",
        help="Semantic model version string.",
    )
    args = parser.parse_args()

    metadata = run_full_training_pipeline(
        input_csv=args.input_csv,
        artifacts_dir=args.artifacts_dir,
        dataset_source=args.dataset_source,
        model_version=args.model_version,
    )
    print(json.dumps(metadata, indent=2))


if __name__ == "__main__":
    main()
