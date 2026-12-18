from fastapi import APIRouter, HTTPException
from app.ml.features import ALLOWED_QUEUE_CATEGORIES
from app.ml.model_registry import model_registry
from app.schemas.prediction import WaitTimePredictionRequest, WaitTimePredictionResponse
from app.services.prediction_service import predict_wait_time

router = APIRouter(tags=["Wait-Time Prediction"])


@router.post("/predict-wait-time", response_model=WaitTimePredictionResponse)
def predict_wait_time_endpoint(
    payload: WaitTimePredictionRequest,
) -> WaitTimePredictionResponse:
    return predict_wait_time(payload)


@router.get("/model-info")
def get_model_info() -> dict:
    if not model_registry.is_loaded:
        raise HTTPException(
            status_code=503,
            detail="Model metadata unavailable because no trained artifact is loaded.",
        )

    return {
        "model_loaded": True,
        "supported_categories": list(ALLOWED_QUEUE_CATEGORIES),
        **model_registry.metadata,
    }
