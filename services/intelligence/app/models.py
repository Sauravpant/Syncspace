from typing import Literal

from pydantic import BaseModel, Field

AIAction = Literal[
    "summarize", "rewrite", "expand", "shorten", "fix", "translate", "continue", "explain", "tone"
]

MAX_TEXT = 100_000


class CompleteRequest(BaseModel):
    action: AIAction
    selected_text: str = Field("", max_length=20_000)
    document_context: str = Field("", max_length=MAX_TEXT)
    language: str = Field("English", max_length=50)
    tone: str = Field("professional", max_length=50)


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=20_000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4_000)
    selected_text: str = Field("", max_length=20_000)
    document_context: str = Field("", max_length=MAX_TEXT)
    conversation_history: list[ChatMessage] = Field(default_factory=list, max_length=20)


class SuggestRequest(BaseModel):
    before: str = Field(max_length=8_000)
    after: str = Field("", max_length=2_000)
    # Set for code blocks (may be "" for an unspecified language); None means prose.
    language: str | None = Field(None, max_length=40)


class TextRequest(BaseModel):
    text: str = Field(max_length=MAX_TEXT)


class EntitiesRequest(TextRequest):
    entity_types: list[str] | None = None


class TocRequest(BaseModel):
    html: str = Field(max_length=2_000_000)


class SimilarityRequest(BaseModel):
    text_a: str = Field(max_length=MAX_TEXT)
    text_b: str = Field(max_length=MAX_TEXT)


class PdfOptions(BaseModel):
    page_size: Literal["A4", "Letter"] = "A4"
    margin: str = Field(default="2cm", pattern=r"^\d+(\.\d+)?(cm|mm|in)$")
    include_toc: bool = False
    header: bool = True
    footer_page_numbers: bool = True


class PdfRequest(BaseModel):
    html: str = Field(max_length=2_000_000)
    title: str = Field("Untitled", max_length=200)
    author: str = Field("", max_length=200)
    options: PdfOptions = Field(default_factory=lambda: PdfOptions())
