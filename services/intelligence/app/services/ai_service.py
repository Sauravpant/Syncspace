import asyncio
import logging
import time
from collections.abc import AsyncGenerator, AsyncIterator, Callable
from dataclasses import dataclass
from typing import Any

from openai import AsyncOpenAI

from app.config import Settings
from app.models import ChatRequest, CompleteRequest

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = (
    "You are a writing assistant embedded in a collaborative document editor. "
    "Be concise, clear, and match the tone of the existing document. "
    'Do not add preamble like "Here\'s the rewritten text:" - output only the result. '
    "Preserve any formatting markers (markdown-like) in the input."
)

ACTION_PROMPTS: dict[str, str] = {
    "summarize": "Summarize the following text concisely:\n\n{text}",
    "rewrite": (
        "Rewrite the following text for clarity and readability, "
        "keeping the same meaning:\n\n{text}"
    ),
    "expand": "Expand on the following text with more detail and explanation:\n\n{text}",
    "shorten": "Make the following text more concise without losing key information:\n\n{text}",
    "fix": (
        "Fix any grammar, spelling, and punctuation errors in the following text. "
        "Only output the corrected text:\n\n{text}"
    ),
    "translate": (
        "Translate the following text to {language}. Only output the translation:\n\n{text}"
    ),
    "continue": (
        "Continue writing from where this text ends. Match the style and tone:\n\n{context}"
    ),
    "explain": "Explain the following text in simpler terms:\n\n{text}",
    "tone": "Rewrite the following text in a {tone} tone:\n\n{text}",
}

CONTEXT_LIMIT = 6_000  # characters of document context sent alongside a request

Messages = list[dict[str, str]]


@dataclass(frozen=True)
class Provider:
    name: str
    base_url: str
    api_key: str
    model: str
    first_token_timeout: float


def providers_from_settings(s: Settings) -> list[Provider]:
    chain = [
        Provider(
            "gemini",
            "https://generativelanguage.googleapis.com/v1beta/openai/",
            s.gemini_api_key,
            s.gemini_model,
            5.0,
        ),
        Provider("groq", "https://api.groq.com/openai/v1", s.groq_api_key, s.groq_model, 5.0),
        Provider(
            "openrouter",
            "https://openrouter.ai/api/v1",
            s.openrouter_api_key,
            s.openrouter_model,
            8.0,
        ),
    ]
    return [p for p in chain if p.api_key]


StreamFn = Callable[[Provider, Messages], AsyncGenerator[str, None]]


async def openai_stream(provider: Provider, messages: Messages) -> AsyncGenerator[str, None]:
    client = AsyncOpenAI(base_url=provider.base_url, api_key=provider.api_key, max_retries=0)
    stream = await client.chat.completions.create(
        model=provider.model,
        messages=messages,  # type: ignore[arg-type]
        stream=True,
        timeout=60,
    )
    async for chunk in stream:  # type: ignore[union-attr]
        if chunk.choices and (delta := chunk.choices[0].delta.content):
            yield delta


def build_complete_messages(req: CompleteRequest) -> Messages:
    template = ACTION_PROMPTS[req.action]
    prompt = template.format(
        text=req.selected_text,
        context=req.document_context[-CONTEXT_LIMIT:] or req.selected_text,
        language=req.language,
        tone=req.tone,
    )
    return [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": prompt}]


def build_chat_messages(req: ChatRequest) -> Messages:
    system = SYSTEM_PROMPT
    if req.document_context:
        system += f"\n\nDocument context:\n{req.document_context[:CONTEXT_LIMIT]}"
    if req.selected_text:
        system += f"\n\nThe user has selected this text:\n{req.selected_text}"
    history = [{"role": m.role, "content": m.content} for m in req.conversation_history]
    return [
        {"role": "system", "content": system},
        *history,
        {"role": "user", "content": req.message},
    ]


async def stream_with_fallback(
    messages: Messages, providers: list[Provider], stream_fn: StreamFn = openai_stream
) -> AsyncIterator[dict[str, Any]]:
    """Yields `{token, provider}` events, then `{done, ...}` or `{error}`."""
    for provider in providers:
        started = time.perf_counter()
        gen = stream_fn(provider, messages)
        try:
            first = await asyncio.wait_for(anext(gen), provider.first_token_timeout)
        except StopAsyncIteration:
            first = ""
        except Exception as exc:  # timeout, auth, rate limit, network...
            logger.warning("%s failed before first token: %r", provider.name, exc)
            await gen.aclose()
            continue

        parts = [first]
        if first:
            yield {"token": first, "provider": provider.name}
        try:
            async for token in gen:
                parts.append(token)
                yield {"token": token, "provider": provider.name}
        except Exception as exc:
            logger.warning("%s failed mid-stream: %r", provider.name, exc)
            yield {
                "error": "The AI response was interrupted. Please retry.",
                "provider": provider.name,
            }
            return

        yield {
            "done": True,
            "full_text": "".join(parts),
            "provider": provider.name,
            "latency_ms": round((time.perf_counter() - started) * 1000),
        }
        return

    yield {"error": "All AI providers are unavailable. Please try again later."}
