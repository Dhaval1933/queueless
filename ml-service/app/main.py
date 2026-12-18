from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime, timezone
import sys
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import numpy as np
import pandas as pd
import sklearn
from app.config import settings
from app.ml.model_registry import model_registry
from app.routes.prediction import router as prediction_router


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    model_registry.load()
    yield


app = FastAPI(
    title="QueueLess 2.0 ML Service",
    version="0.2.0",
    description="Independent Machine Learning microservice for wait-time prediction and queue analytics.",
    lifespan=lifespan,
)

allowed_origins = [
    origin.strip() for origin in settings.cors_origin.split(",") if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(prediction_router)


@app.get("/health")
def health_check() -> dict:
    return {
        "status": "ok",
        "service": "queueless-ml-service",
        "environment": settings.environment,
        "pythonVersion": sys.version.split()[0],
        "modelLoaded": model_registry.is_loaded,
        "modelVersion": model_registry.model_version if model_registry.is_loaded else None,
        "libraries": {
            "pandas": pd.__version__,
            "numpy": np.__version__,
            "scikitLearn": sklearn.__version__,
        },
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
