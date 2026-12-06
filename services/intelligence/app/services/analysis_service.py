import re
import time
from collections import Counter
from functools import lru_cache
from typing import Any

import spacy
import textstat
from bs4 import BeautifulSoup
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from spacy.language import Language

SPACY_MODEL = "en_core_web_sm"

TECH_TERMS = [
    "React",
    "TypeScript",
    "JavaScript",
    "Node.js",
    "Python",
    "Docker",
    "Kubernetes",
    "PostgreSQL",
    "Redis",
    "FastAPI",
    "Express",
    "WebSocket",
    "GraphQL",
    "REST",
    "Yjs",
    "Tiptap",
    "Prisma",
    "Vite",
    "Tailwind",
    "AWS",
    "Azure",
    "GCP",
    "Linux",
    "Git",
    "GitHub",
    "CRDT",
    "JWT",
    "OAuth",
    "API",
    "SQL",
    "NoSQL",
    "MongoDB",
    "Rust",
    "Go",
    "Java",
]


@lru_cache
def get_nlp() -> Language:
    nlp = spacy.load(SPACY_MODEL)
    ruler = nlp.add_pipe("entity_ruler", before="ner")
    ruler.add_patterns([{"label": "TECH", "pattern": term} for term in TECH_TERMS])  # type: ignore[attr-defined]
    return nlp


def extract_entities(text: str, entity_types: list[str] | None = None) -> dict[str, Any]:
    started = time.perf_counter()
    doc = get_nlp()(text)
    wanted = {t.upper() for t in entity_types} if entity_types else None

    found: dict[tuple[str, str], dict[str, Any]] = {}
    for ent in doc.ents:
        if (wanted and ent.label_ not in wanted) or "\n" in ent.text:
            continue  # spans across a line break join separate blocks by mistake
        key = (ent.text.strip(), ent.label_)
        if key not in found:
            found[key] = {
                "text": key[0],
                "type": ent.label_,
                "start": ent.start_char,
                "end": ent.end_char,
                "count": 0,
            }
        found[key]["count"] += 1

    # Topics: most frequent noun chunks, without leading determiners/pronouns.
    chunks = Counter(
        " ".join(t.text for t in chunk if not (t.is_stop or t.is_punct or t.is_space)).strip()
        for chunk in doc.noun_chunks
        if "\n" not in chunk.text
    )
    topics = [c for c, _ in chunks.most_common(10) if len(c) > 2][:5]

    return {
        "entities": sorted(found.values(), key=lambda e: (-e["count"], e["start"])),
        "top_topics": topics,
        "processing_time_ms": round((time.perf_counter() - started) * 1000),
    }


READING_LEVELS = [
    (90, "Very easy", "Easily understood by an average 11-year-old"),
    (80, "Easy", "Conversational English for consumers"),
    (70, "Fairly easy", "Easily understood by 12- to 13-year-old students"),
    (60, "Standard", "Easily understood by 13- to 15-year-old students"),
    (50, "Fairly difficult", "Understood by high-school students"),
    (30, "Difficult", "Best understood by college graduates"),
    (float("-inf"), "Very difficult", "Best understood by university graduates"),
]


def _paragraphs(text: str) -> list[str]:
    return [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]


def analyze_readability(text: str) -> dict[str, Any]:
    if not text.strip():
        return {
            "scores": {},
            "level": None,
            "description": "No text to analyse",
            "stats": {
                "word_count": 0,
                "sentence_count": 0,
                "avg_sentence_length": 0,
                "avg_syllables_per_word": 0,
                "paragraph_count": 0,
            },
            "suggestions": [],
        }

    ease = textstat.flesch_reading_ease(text)
    level, description = next((lv, d) for floor, lv, d in READING_LEVELS if ease >= floor)
    paragraphs = _paragraphs(text)

    suggestions: list[str] = []
    for i, para in enumerate(paragraphs, start=1):
        if textstat.lexicon_count(para) < 30:
            continue
        avg_len = textstat.words_per_sentence(para)
        if avg_len >= 25:
            suggestions.append(
                f"Paragraph {i} averages {avg_len:.0f} words per sentence; "
                "consider splitting sentences."
            )
        fog = textstat.gunning_fog(para)
        if fog >= 14:
            suggestions.append(
                f"Paragraph {i} has a Gunning Fog score of {fog:.0f}; consider simpler wording."
            )

    return {
        "scores": {
            "flesch_reading_ease": round(ease, 1),
            "flesch_kincaid_grade": round(textstat.flesch_kincaid_grade(text), 1),
            "gunning_fog": round(textstat.gunning_fog(text), 1),
            "coleman_liau": round(textstat.coleman_liau_index(text), 1),
            "automated_readability": round(textstat.automated_readability_index(text), 1),
            "dale_chall": round(textstat.dale_chall_readability_score(text), 1),
        },
        "level": level,
        "description": description,
        "stats": {
            "word_count": textstat.lexicon_count(text),
            "sentence_count": textstat.sentence_count(text),
            "avg_sentence_length": round(textstat.words_per_sentence(text), 1),
            "avg_syllables_per_word": round(textstat.avg_syllables_per_word(text), 2),
            "paragraph_count": len(paragraphs),
        },
        "suggestions": suggestions[:10],
    }


def _slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "section"


def build_toc(html: str) -> dict[str, Any]:
    soup = BeautifulSoup(html, "html.parser")
    toc: list[dict[str, Any]] = []
    words: dict[str, int] = {}
    seen: Counter[str] = Counter()
    current: str | None = None
    position = 0

    for el in soup.find_all(True):
        if el.name in {"h1", "h2", "h3", "h4", "h5", "h6"}:
            text = el.get_text(" ", strip=True)
            if not text:
                continue
            slug = _slugify(text)
            seen[slug] += 1
            if seen[slug] > 1:
                slug = f"{slug}-{seen[slug]}"
            toc.append({"level": int(el.name[1]), "text": text, "id": slug, "position": position})
            words.setdefault(text, 0)
            current = text
            position += len(text)
        elif el.name in {"p", "li", "td", "th", "pre", "blockquote"} and not el.find_parent(
            ["li", "td", "th", "blockquote"]
        ):
            text = el.get_text(" ", strip=True)
            position += len(text)
            if current:
                words[current] += len(text.split())

    return {"toc": toc, "word_count_per_section": words}


def _sentences(text: str) -> list[tuple[str, int, int]]:
    return [
        (m.group().strip(), m.start(), m.end())
        for m in re.finditer(r"[^.!?\n]+[.!?]?", text)
        if len(m.group().split()) >= 5
    ]


def check_similarity(text_a: str, text_b: str) -> dict[str, Any]:
    started = time.perf_counter()
    words_a, words_b = set(text_a.lower().split()), set(text_b.lower().split())
    union = words_a | words_b
    jaccard = len(words_a & words_b) / len(union) if union else 0.0

    try:
        matrix = TfidfVectorizer(stop_words="english").fit_transform([text_a, text_b])
        cosine = float(cosine_similarity(matrix[0:1], matrix[1:2])[0][0])
    except ValueError:  # empty vocabulary, e.g. only stop words
        cosine = 0.0

    passages: list[dict[str, Any]] = []
    sents_a, sents_b = _sentences(text_a), _sentences(text_b)
    if sents_a and sents_b:
        try:
            vec = TfidfVectorizer(stop_words="english").fit([s for s, _, _ in sents_a + sents_b])
            sim = cosine_similarity(
                vec.transform([s for s, _, _ in sents_a]), vec.transform([s for s, _, _ in sents_b])
            )
            pairs = sorted(
                (
                    (float(sim[i, j]), i, j)
                    for i in range(len(sents_a))
                    for j in range(len(sents_b))
                ),
                reverse=True,
            )
            used_a: set[int] = set()
            used_b: set[int] = set()
            for score, i, j in pairs:
                if score < 0.5 or len(passages) >= 5:
                    break
                if i in used_a or j in used_b:
                    continue
                used_a.add(i)
                used_b.add(j)
                a, b = sents_a[i], sents_b[j]
                passages.append(
                    {
                        "text_a_excerpt": a[0][:200],
                        "text_b_excerpt": b[0][:200],
                        "similarity": round(score, 4),
                        "position_a": {"start": a[1], "end": a[2]},
                        "position_b": {"start": b[1], "end": b[2]},
                    }
                )
        except ValueError:
            pass

    return {
        "cosine_similarity": round(cosine, 4),
        "jaccard_similarity": round(jaccard, 4),
        "is_similar": cosine > 0.7,
        "similar_passages": passages,
        "processing_time_ms": round((time.perf_counter() - started) * 1000),
    }
