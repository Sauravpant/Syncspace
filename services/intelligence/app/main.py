import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI

from app.config import get_settings
from app.routes import ai, analysis, export
from app.services.ai_service import providers_from_settings
from app.services.analysis_service import SPACY_MODEL, get_nlp

VERSION = "1.0.0"


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    logging.basicConfig(level=get_settings().log_level.upper())
    get_nlp()  # load spaCy once at startup, not on the first request
    yield


# Internal service: only the Node server calls it, so no CORS is configured.
app = FastAPI(title="SyncSpace Intelligence", version=VERSION, lifespan=lifespan)
app.include_router(ai.router)
app.include_router(analysis.router)
app.include_router(export.router)


@app.get("/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "spacy_model": SPACY_MODEL,
        "version": VERSION,
        "ai_providers": [p.name for p in providers_from_settings(get_settings())],
    }
