from fastapi.testclient import TestClient
from app.main import app
from app.ml.model_registry import model_registry


def test_health_and_model_info_endpoints() -> None:
    with TestClient(app) as client:
        health_res = client.get("/health")
        assert health_res.status_code == 200
        health = health_res.json()
        assert health["status"] == "ok"
        assert health["modelLoaded"] is True
        assert health["modelVersion"] == "1.0.0-synthetic"

        info_res = client.get("/model-info")
        assert info_res.status_code == 200
        info = info_res.json()
        assert info["model_loaded"] is True
        assert info["selected_model"] in ("linear_regression", "random_forest")
        assert "disclaimer" in info and "synthetic" in info["disclaimer"].lower()


def test_predict_wait_time_valid_and_missing_optional_fields() -> None:
    with TestClient(app) as client:
        full_payload = {
            "people_ahead": 8,
            "hour_of_day": 11,
            "day_of_week": 2,
            "queue_category": "healthcare",
            "active_staff_count": 2,
            "historical_avg_service_duration_min": 10.5,
            "recent_avg_waiting_duration_min": 28.0,
        }
        res_full = client.post("/predict-wait-time", json=full_payload)
        assert res_full.status_code == 200
        body_full = res_full.json()
        assert body_full["predicted_wait_minutes"] > 0.0
        assert body_full["model_version"] == "1.0.0-synthetic"
        assert body_full["metadata"]["normalized_category"] == "HEALTHCARE"
        assert body_full["metadata"]["unknown_category_fallback"] is False
        assert body_full["metadata"]["imputed_fields"] == []

        # Missing optional historical/recent stats should be cleanly imputed
        missing_opt_payload = {
            "people_ahead": 6,
            "hour_of_day": 14,
            "day_of_week": 3,
            "queue_category": "CUSTOM_UNSEEN_DEPT",
            "active_staff_count": 2,
            "historical_avg_service_duration_min": None,
            "recent_avg_waiting_duration_min": None,
        }
        res_missing = client.post("/predict-wait-time", json=missing_opt_payload)
        assert res_missing.status_code == 200
        body_missing = res_missing.json()
        assert body_missing["predicted_wait_minutes"] >= 0.0
        assert body_missing["metadata"]["unknown_category_fallback"] is True
        assert set(body_missing["metadata"]["imputed_fields"]) == {
            "historical_avg_service_duration_min",
            "recent_avg_waiting_duration_min",
        }


def test_predict_wait_time_directional_sensitivity() -> None:
    with TestClient(app) as client:
        low_load = client.post(
            "/predict-wait-time",
            json={
                "people_ahead": 1,
                "hour_of_day": 10,
                "day_of_week": 1,
                "queue_category": "BANKING",
                "active_staff_count": 4,
                "historical_avg_service_duration_min": 8.0,
                "recent_avg_waiting_duration_min": 5.0,
            },
        ).json()["predicted_wait_minutes"]

        high_load = client.post(
            "/predict-wait-time",
            json={
                "people_ahead": 15,
                "hour_of_day": 10,
                "day_of_week": 1,
                "queue_category": "BANKING",
                "active_staff_count": 1,
                "historical_avg_service_duration_min": 8.0,
                "recent_avg_waiting_duration_min": 65.0,
            },
        ).json()["predicted_wait_minutes"]

        assert high_load > low_load


def test_predict_wait_time_validation_errors() -> None:
    with TestClient(app) as client:
        invalid_cases = [
            {"people_ahead": -1, "hour_of_day": 10, "day_of_week": 1, "queue_category": "BANKING", "active_staff_count": 2},
            {"people_ahead": 3, "hour_of_day": 25, "day_of_week": 1, "queue_category": "BANKING", "active_staff_count": 2},
            {"people_ahead": 3, "hour_of_day": 10, "day_of_week": 7, "queue_category": "BANKING", "active_staff_count": 2},
            {"people_ahead": 3, "hour_of_day": 10, "day_of_week": 1, "queue_category": "BANKING", "active_staff_count": 0},
            {"people_ahead": 3, "hour_of_day": 10, "day_of_week": 1, "queue_category": "   ", "active_staff_count": 2},
            {"people_ahead": 3, "hour_of_day": 10, "day_of_week": 1, "queue_category": "BANKING", "active_staff_count": 2, "historical_avg_service_duration_min": 0},
        ]

        for bad_payload in invalid_cases:
            res = client.post("/predict-wait-time", json=bad_payload)
            assert res.status_code == 422


def test_missing_model_artifact_returns_503(tmp_path) -> None:
    with TestClient(app) as client:
        # Simulate missing model artifact on disk
        model_registry.load(
            model_path=tmp_path / "does_not_exist.joblib",
            metadata_path=tmp_path / "does_not_exist.json",
        )
        try:
            health = client.get("/health").json()
            assert health["modelLoaded"] is False

            info_res = client.get("/model-info")
            assert info_res.status_code == 503

            pred_res = client.post(
                "/predict-wait-time",
                json={
                    "people_ahead": 4,
                    "hour_of_day": 10,
                    "day_of_week": 1,
                    "queue_category": "BANKING",
                    "active_staff_count": 2,
                },
            )
            assert pred_res.status_code == 503
        finally:
            model_registry.load()


def test_production_internal_api_key_enforcement(monkeypatch) -> None:
    from dataclasses import replace
    import app.routes.prediction as pred_routes
    from app.config import settings

    prod_settings = replace(
        settings,
        environment="production",
        internal_api_key="super-secret-prod-ml-key-123456",
    )
    monkeypatch.setattr(pred_routes, "settings", prod_settings)

    with TestClient(app) as client:
        # Missing / wrong internal API key -> 401
        res_unauth = client.post(
            "/predict-wait-time",
            json={
                "people_ahead": 3,
                "hour_of_day": 10,
                "day_of_week": 1,
                "queue_category": "BANKING",
                "active_staff_count": 2,
            },
        )
        assert res_unauth.status_code == 401

        res_info_unauth = client.get("/model-info")
        assert res_info_unauth.status_code == 401

        # Matching X-Internal-Api-Key -> 200
        res_ok = client.post(
            "/predict-wait-time",
            headers={"X-Internal-Api-Key": "super-secret-prod-ml-key-123456"},
            json={
                "people_ahead": 3,
                "hour_of_day": 10,
                "day_of_week": 1,
                "queue_category": "BANKING",
                "active_staff_count": 2,
            },
        )
        assert res_ok.status_code == 200
