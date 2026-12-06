import json
from collections.abc import AsyncIterator
from typing import Annotated, Any

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from app.config import Settings, get_settings
from app.models import ChatRequest, CompleteRequest, SuggestRequest
from app.services.ai_service import (
    Messages,
    build_chat_messages,
    build_complete_messages,
    providers_from_settings,
    stream_with_fallback,
    suggest,
)

router = APIRouter(prefix="/ai", tags=["ai"])
SettingsDep = Annotated[Settings, Depends(get_settings)]


async def _sse(events: AsyncIterator[dict[str, Any]]) -> AsyncIterator[str]:
    async for event in events:
        yield f"data: {json.dumps(event)}\n\n"


def _stream(messages: Messages, settings: Settings) -> StreamingResponse:
    events = stream_with_fallback(messages, providers_from_settings(settings))
    return StreamingResponse(
        _sse(events),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/complete")
async def complete(req: CompleteRequest, settings: SettingsDep) -> StreamingResponse:
    return _stream(build_complete_messages(req), settings)


@router.post("/chat")
async def chat(req: ChatRequest, settings: SettingsDep) -> StreamingResponse:
    return _stream(build_chat_messages(req), settings)


@router.post("/suggest")
async def suggest_route(req: SuggestRequest, settings: SettingsDep) -> dict[str, Any]:
    """Short inline completion for ghost text; JSON, not streamed."""
    return await suggest(req, providers_from_settings(settings))
