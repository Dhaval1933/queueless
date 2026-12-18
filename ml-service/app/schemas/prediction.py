from pydantic import BaseModel, Field, field_validator


class WaitTimePredictionRequest(BaseModel):
    people_ahead: int = Field(
        ..., ge=0, le=500, description="Number of active customers currently ahead in queue"
    )
    hour_of_day: int = Field(
        ..., ge=0, le=23, description="Hour of day in 24-hour clock (0-23)"
    )
    day_of_week: int = Field(
        ..., ge=0, le=6, description="Day of week (0=Monday, 6=Sunday)"
    )
    queue_category: str = Field(
        ..., min_length=1, max_length=64, description="Queue domain category (e.g., HEALTHCARE)"
    )
    active_staff_count: int = Field(
        ..., ge=1, le=100, description="Number of staff members actively serving this queue"
    )
    historical_avg_service_duration_min: float | None = Field(
        default=None,
        gt=0,
        le=180,
        allow_inf_nan=False,
        description="Historical average service time per ticket in minutes (optional)",
    )
    recent_avg_waiting_duration_min: float | None = Field(
        default=None,
        ge=0,
        le=480,
        allow_inf_nan=False,
        description="Recent lagged average wait time in minutes (optional)",
    )

    @field_validator("queue_category")
    @classmethod
    def validate_non_blank_category(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("queue_category must not be blank")
        return trimmed


class PredictionMetadata(BaseModel):
    model_type: str
    dataset_source: str
    normalized_category: str
    unknown_category_fallback: bool
    imputed_fields: list[str]
    test_mae_minutes: float | None
    test_rmse_minutes: float | None
    inference_time_ms: float
    predicted_at: str
    disclaimer: str


class WaitTimePredictionResponse(BaseModel):
    predicted_wait_minutes: float
    model_version: str
    metadata: PredictionMetadata
