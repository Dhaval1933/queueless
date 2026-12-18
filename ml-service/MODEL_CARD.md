# QueueLess 2.0 — Waiting-Time Prediction ML Documentation

> [!WARNING]
> **Synthetic Data Disclaimer:** The initial `1.0.0-synthetic` model was trained and evaluated exclusively on a deterministically generated synthetic dataset (`6,000` cleaned records). Its evaluation metrics measure fit to synthetic queuing physics and **do not represent real-world production accuracy**. Always retrain on anonymized QueueLess `ServiceHistory` data before relying on ML predictions in production.

---

## 1. Objective & Input Features

The standalone Python microservice (`ml-service/`) predicts **expected customer waiting time in minutes** (`actual_wait_time_min`) using a serialized Scikit-learn `Pipeline` served over FastAPI (`POST /predict-wait-time`).

### Feature Contract & Assumptions

| Feature | Type & Bounds | Modeling Role & Assumptions |
| --- | --- | --- |
| `people_ahead` | `int` (`0..500`) | Number of `WAITING` + in-progress customers ahead of the joining visitor. Dominant linear + super-linear driver of wait duration. |
| `hour_of_day` | `int` (`0..23`) | Arrival hour in 24-hour clock. Engineered into cyclical `sin`/`cos` encodings so `23:00` and `00:00` stay adjacent, plus captures rush-hour multipliers (`10-12`, `13-14`, `16-18`). |
| `day_of_week` | `int` (`0..6`, Mon=0) | Engineered into cyclical `day_sin`/`day_cos` encodings and binary `is_weekend` flag. |
| `queue_category` | `str` (`1..64` chars) | Domain service category (`HEALTHCARE`, `BANKING`, `GOVERNMENT`, `RETAIL`, `TELECOM`, `EDUCATION`, `GENERAL`). Normalized to uppercase and one-hot encoded with `handle_unknown="ignore"`. |
| `active_staff_count` | `int` (`1..100`) | Active servers working the queue (`>= 1`). Combined into derived `people_per_staff = people_ahead / active_staff_count`. |
| `historical_avg_service_duration_min` | `float \| None` (`>0..180`) | Long-window queue service pace in minutes. Multiplied by `people_per_staff` to form `theoretical_wait_min` (kept `NaN` when missing so train-only `SimpleImputer` handles it). |
| `recent_avg_waiting_duration_min` | `float \| None` (`0..480`) | Short-window momentum signal computed strictly from **prior** completions (`shift(1)`). Missing values are median-imputed inside the pipeline. |

---

## 2. Data Cleaning & Leakage Prevention

- **Cleaning (`training/cleaning.py`)**:
  - Normalized `queue_category` casing prior to deduplication (`6,094` raw rows -> `90` exact duplicates removed).
  - Removed `4` domain-corrupt records (negative `people_ahead`, `hour_of_day=26`, `active_staff_count=0`, negative target wait time), yielding `6,000` cleaned records.
  - Missing/out-of-range optional fields (`148` `historical_avg_service_duration_min`, `175` `recent_avg_waiting_duration_min`) were retained as `NaN` rather than filled globally before splitting.
- **Anti-Leakage Design**:
  1. **Causal Lagged Rolling Averages**: `recent_avg_waiting_duration_min` in both `generate_synthetic_data.py` and `retrain_adapter.py` uses strictly prior records (`shift(1)`), never the current or future ticket's target.
  2. **Chronological Train/Test Split**: Sorted by `recorded_at`, holding out the latest **20% (`1,200` rows)** strictly for testing against the earliest **80% (`4,800` rows)** training window.
  3. **Pipeline-Scoped Transformers**: `SimpleImputer(strategy="median")`, `StandardScaler()`, and `OneHotEncoder()` are fitted exclusively inside `pipeline.fit(X_train, y_train)` and applied identically during FastAPI inference.

---

## 3. Exploratory Data Analysis (`artifacts/eda_summary.json`)

- **Target Distribution (`actual_wait_time_min`, `n = 6,000`)**:
  - Mean: `31.61 min` | Std: `24.26 min` | Median: `24.99 min`
  - P25: `15.93 min` | P75: `39.25 min` | P90: `60.18 min` | Max: `289.03 min`
- **Mean Wait by Category**: `EDUCATION` (`49.85`), `HEALTHCARE` (`40.00`), `TELECOM` (`35.66`), `GOVERNMENT` (`32.80`), `GENERAL` (`31.76`), `BANKING` (`25.48`), `RETAIL` (`14.89`).
- **Peak Hours**: `10:00` (`41.02 min`), `11:00` (`40.00 min`), `12:00` (`39.00 min`), `17:00` (`37.23 min`), `16:00` (`37.04 min`).
- **Pearson Correlations with `actual_wait_time_min`**:
  - `people_ahead`: `+0.5364`
  - `active_staff_count`: `-0.4766`
  - `historical_avg_service_duration_min`: `+0.3181`
  - `recent_avg_waiting_duration_min`: `+0.299`

---

## 4. Model Comparison & Selection (`artifacts/model_metadata.json`)

Both models share identical `QueueFeatureEngineer` + `ColumnTransformer` preprocessing fitted only on `4,800` training rows and evaluated on `1,200` future test rows:

| Model | Train MAE | Train RMSE | Test MAE | Test RMSE | Test R² | Selected |
| --- | --- | --- | --- | --- | --- | --- |
| `LinearRegression` (Baseline) | `3.5402 min` | `5.8023 min` | `3.3917 min` | `5.2238 min` | `0.9437` | No |
| `RandomForestRegressor` (`n_estimators=150`, `max_depth=16`, `min_samples_leaf=3`) | `1.5760 min` | `2.9483 min` | **`2.5983 min`** | **`4.1138 min`** | **`0.9651`** | **Yes** |

**Selection Rationale:** `RandomForestRegressor` outperformed `LinearRegression` on held-out test error (reducing Test RMSE from `5.2238 min` to `4.1138 min` and Test MAE from `3.3917 min` to `2.5983 min`) because queuing delay exhibits nonlinear surge-hour and low-staffing interaction effects.

---

## 5. Standalone FastAPI Contract

- `GET /health` — Service readiness, Python/library versions, `modelLoaded`, and `modelVersion`.
- `GET /model-info` — Returns supported categories, evaluation metrics, cleaning report, and synthetic disclaimer.
- `POST /predict-wait-time` — Validates payload via Pydantic v2, executes the persisted `joblib` `Pipeline`, clamps negative outputs to `0.0`, and returns:
  - `predicted_wait_minutes` (`float`, rounded to 2 decimals)
  - `model_version` (`str`)
  - `metadata` (`model_type`, `dataset_source`, `normalized_category`, `unknown_category_fallback`, `imputed_fields`, `test_mae_minutes`, `test_rmse_minutes`, `inference_time_ms`, `predicted_at`, `disclaimer`).

---

## 6. Retraining with Anonymized QueueLess `ServiceHistory`

`training/retrain_adapter.py` defines `adapt_anonymized_service_history(raw_df)` to transform PII-free MongoDB exports (`queueId`, `recordedAt`, `peopleAheadAtJoin`, `queueCategory`, `activeStaffCount`, `waitingDurationSec`, `serviceDurationSec`) into exact ML training features without target leakage:

```powershell
cd ml-service
.\.venv\Scripts\python.exe -m training.train_pipeline --input-csv path/to/adapted_history.csv --dataset-source production_anonymized --model-version 1.1.0
```
