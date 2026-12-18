from datetime import datetime, timezone
import sys
import numpy as np
import pandas as pd
import sklearn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings

app = FastAPI(
    title="QueueLess 2.0 ML Service",
    version="0.1.0",
    description="Independent Machine Learning microservice for wait-time prediction and queue analytics.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.cors_origin] if settings.cors_origin else [],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check() -> dict:
    return {
        "status": "ok",
        "service": "queueless-ml-service",
        "environment": settings.environment,
        "pythonVersion": sys.version.split()[0],
        "libraries": {
            "pandas": pd.__version__,
            "numpy": np.__version__,
            "scikitLearn": sklearn.__version__,
        },
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
