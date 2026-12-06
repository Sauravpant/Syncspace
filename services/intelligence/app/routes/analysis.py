from typing import Any

from fastapi import APIRouter
from fastapi.concurrency import run_in_threadpool

from app.models import EntitiesRequest, SimilarityRequest, TextRequest, TocRequest
from app.services import analysis_service as svc

router = APIRouter(prefix="/analysis", tags=["analysis"])

# CPU-bound work runs in the thread pool so it does not block streaming requests.


@router.post("/entities")
async def entities(req: EntitiesRequest) -> dict[str, Any]:
    return await run_in_threadpool(svc.extract_entities, req.text, req.entity_types)


@router.post("/readability")
async def readability(req: TextRequest) -> dict[str, Any]:
    return await run_in_threadpool(svc.analyze_readability, req.text)


@router.post("/toc")
async def toc(req: TocRequest) -> dict[str, Any]:
    return await run_in_threadpool(svc.build_toc, req.html)


@router.post("/similarity")
async def similarity(req: SimilarityRequest) -> dict[str, Any]:
    return await run_in_threadpool(svc.check_similarity, req.text_a, req.text_b)
