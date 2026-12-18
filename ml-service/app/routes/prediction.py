import hmac
from fastapi import APIRouter, Depends, Header, HTTPException
from app.config import settings
from app.ml.features import ALLOWED_QUEUE_CATEGORIES
from app.ml.model_registry import model_registry
from app.schemas.prediction import WaitTimePredictionRequest, WaitTimePredictionResponse
from app.services.prediction_service import predict_wait_time

PLACEHOLDER_KEY = "replace_with_shared_internal_api_key"


def verify_internal_api_key(
    x_internal_api_key: str | None = Header(default=None),
) -> None:
    if (
        settings.environment == "production"
        and settings.internal_api_key
        and settings.internal_api_key != PLACEHOLDER_KEY
    ):
        if not x_internal_api_key or not hmac.compare_digest(
            x_internal_api_key, settings.internal_api_key
        ):
            raise HTTPException(status_code=401, detail="Invalid internal ML API key")


router = APIRouter(tags=["Wait-Time Prediction"])


@router.post("/predict-wait-time", response_model=WaitTimePredictionResponse)
def predict_wait_time_endpoint(
    payload: WaitTimePredictionRequest,
    _auth: None = Depends(verify_internal_api_key),
) -> WaitTimePredictionResponse:
    return predict_wait_time(payload)


@router.get("/model-info")
def get_model_info(
    _auth: None = Depends(verify_internal_api_key),
) -> dict:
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
