from fastapi.testclient import TestClient

from app.main import app
from app.services.analysis_service import (
    analyze_readability,
    build_toc,
    check_similarity,
    extract_entities,
)

TEXT = (
    "Saurav Pant joined Google in January 2026 to work on React and PostgreSQL. "
    "Google is based in Mountain View. React makes building interfaces easier."
)


def test_entities_include_spacy_and_tech_labels():
    result = extract_entities(TEXT)
    labels = {(e["text"], e["type"]) for e in result["entities"]}
    assert ("React", "TECH") in labels
    assert ("PostgreSQL", "TECH") in labels
    assert any(t == "ORG" and "Google" in name for name, t in labels)
    react = next(e for e in result["entities"] if e["text"] == "React")
    assert react["count"] == 2


def test_entities_filter_by_type():
    result = extract_entities(TEXT, ["TECH"])
    assert result["entities"] and all(e["type"] == "TECH" for e in result["entities"])


def test_readability_scores_and_stats():
    result = analyze_readability("The cat sat on the mat. It was happy.\n\nThe dog ran.")
    assert result["scores"]["flesch_reading_ease"] > 80
    assert result["level"] in {"Very easy", "Easy"}
    assert result["stats"]["paragraph_count"] == 2


def test_readability_empty_text():
    assert analyze_readability("   ")["stats"]["word_count"] == 0


def test_toc_levels_ids_and_section_words():
    html = (
        "<h1>Intro</h1><p>one two three</p>"
        "<h2>Setup</h2><p>four five</p><ul><li>six</li></ul>"
        "<h2>Setup</h2><p>seven</p>"
    )
    result = build_toc(html)
    assert [(e["level"], e["id"]) for e in result["toc"]] == [
        (1, "intro"),
        (2, "setup"),
        (2, "setup-2"),
    ]
    assert result["word_count_per_section"]["Intro"] == 3


def test_similarity():
    a = "The authentication flow uses JWT tokens stored in cookies for every request."
    same = check_similarity(a, a)
    assert same["cosine_similarity"] > 0.99 and same["is_similar"]
    assert same["similar_passages"]
    other = check_similarity(a, "Bananas are yellow fruits that grow in tropical climates.")
    assert other["cosine_similarity"] < 0.2 and not other["is_similar"]


def test_health_endpoint():
    with TestClient(app) as client:
        body = client.get("/health").json()
    assert body["status"] == "ok" and body["spacy_model"] == "en_core_web_sm"


def test_validation_rejects_unknown_action():
    with TestClient(app) as client:
        res = client.post("/ai/complete", json={"action": "hack", "selected_text": "x"})
    assert res.status_code == 422


def test_entities_do_not_span_paragraphs():
    result = extract_entities("Owner: Alice\n\nBob reviews the plan.")
    assert all("\n" not in e["text"] for e in result["entities"])
    assert all("\n" not in t for t in result["top_topics"])
