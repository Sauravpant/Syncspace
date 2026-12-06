import asyncio
from collections.abc import AsyncGenerator

from app.models import ChatMessage, ChatRequest, CompleteRequest
from app.services.ai_service import (
    Messages,
    Provider,
    build_chat_messages,
    build_complete_messages,
    stream_with_fallback,
)

A = Provider("a", "http://a", "key", "m", first_token_timeout=0.2)
B = Provider("b", "http://b", "key", "m", first_token_timeout=0.2)


def fake_stream(behaviour: dict[str, str]):
    """behaviour per provider: 'ok', 'error', 'slow' or 'midfail'."""

    async def stream(provider: Provider, _messages: Messages) -> AsyncGenerator[str, None]:
        mode = behaviour[provider.name]
        if mode == "error":
            raise RuntimeError("boom")
        if mode == "slow":
            await asyncio.sleep(1)
        yield f"{provider.name}-1"
        if mode == "midfail":
            raise RuntimeError("dropped")
        yield f"{provider.name}-2"

    return stream


async def collect(behaviour: dict[str, str]) -> list[dict]:
    return [e async for e in stream_with_fallback([], [A, B], fake_stream(behaviour))]


async def test_first_provider_used_when_healthy():
    events = await collect({"a": "ok", "b": "ok"})
    assert [e.get("token") for e in events[:-1]] == ["a-1", "a-2"]
    assert events[-1]["done"] and events[-1]["full_text"] == "a-1a-2"
    assert events[-1]["provider"] == "a"


async def test_falls_back_on_error():
    events = await collect({"a": "error", "b": "ok"})
    assert events[-1]["provider"] == "b" and events[-1]["full_text"] == "b-1b-2"


async def test_falls_back_on_first_token_timeout():
    events = await collect({"a": "slow", "b": "ok"})
    assert all(e.get("provider") == "b" for e in events)


async def test_no_fallback_after_first_token():
    events = await collect({"a": "midfail", "b": "ok"})
    assert events[0] == {"token": "a-1", "provider": "a"}
    assert "error" in events[-1]
    assert not any(e.get("provider") == "b" for e in events)


async def test_all_providers_fail():
    events = await collect({"a": "error", "b": "error"})
    assert events == [{"error": "All AI providers are unavailable. Please try again later."}]


async def test_no_providers_configured():
    events = [e async for e in stream_with_fallback([], [], fake_stream({}))]
    assert "error" in events[0]


def test_prompts():
    msgs = build_complete_messages(
        CompleteRequest(action="translate", selected_text="Hola", language="French")
    )
    assert msgs[0]["role"] == "system"
    assert "French" in msgs[1]["content"] and "Hola" in msgs[1]["content"]

    cont = build_complete_messages(
        CompleteRequest(action="continue", selected_text="", document_context="Once upon")
    )
    assert cont[1]["content"].endswith("Once upon")

    chat = build_chat_messages(
        ChatRequest(
            message="Make it formal",
            selected_text="hey",
            conversation_history=[ChatMessage(role="user", content="hi")],
        )
    )
    assert "hey" in chat[0]["content"]
    assert [m["role"] for m in chat] == ["system", "user", "user"]


def test_clean_suggestion_prose():
    from app.models import SuggestRequest
    from app.services.ai_service import clean_suggestion

    req = SuggestRequest(before="The quick brown fo", after="")
    assert clean_suggestion("fox jumps over the dog.", req) == "x jumps over the dog."
    req = SuggestRequest(before="We shipped it.", after="")
    assert clean_suggestion("Next we test.\n", req) == " Next we test."
    req = SuggestRequest(before="Hello ", after="")
    assert clean_suggestion(" world", req) == "world"


def test_clean_suggestion_code():
    from app.models import SuggestRequest
    from app.services.ai_service import clean_suggestion

    req = SuggestRequest(before="def add(a, b):\n    ", language="python")
    out = clean_suggestion("```python\nreturn a + b\n```", req)
    assert out == "return a + b"
    assert len(clean_suggestion("\n".join(["x"] * 9), req).split("\n")) == 4
