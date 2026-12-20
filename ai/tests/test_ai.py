"""pytest (from ai/). The ranking tests use fixed similarities, so they do not need the language model."""
import sys
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).parent.parent))
import rank  # noqa: E402
import semantic  # noqa: E402
import validate_data  # noqa: E402
from classify import classify, normalize  # noqa: E402
from evaluate import ndcg, precision  # noqa: E402


def tech(id, semantic=0.8, **over):
    return {"id": id, "trades": ["ac"], "skills": ["AC water leak repair"], "fee": 200, "distance_km": 5, "available_in_days": 0,
            "verified": True, "rating": 4.5, "experience": 5, "reliability": None, **over}


@pytest.fixture(autouse=True)
def fixed_similarity(monkeypatch, request):
    if "real_model" not in request.keywords:
        monkeypatch.setattr(rank, "skill_match", lambda text, skills, method: (float(skills[0]) if skills[0][0].isdigit() else .8, skills[0]))


# ---- classification ----
def test_arabic_and_english_requests():
    assert classify("التكييف بينزل مياه ومش بيبرد")["category"] == "ac"
    assert classify("The bathroom drain is blocked")["category"] == "plumbing"


def test_unreadable_text_asks_the_customer():
    r = classify("xqz 999")
    assert r["category"] is None and r["needs_clarification"]


def test_arabic_spelling_variants_are_folded():
    assert normalize("أوضة") == normalize("اوضه") and normalize("مياه") == normalize("مية")


# ---- eligibility ----
@pytest.mark.parametrize("over", [{"verified": False}, {"trades": ["plumbing"]}, {"distance_km": 50}, {"available_in_days": 1}])
def test_a_perfect_score_never_overrides_eligibility(over):
    perfect = tech("X", skills=["1.0"], fee=0, rating=5, experience=30, **{"distance_km": 0, **over})
    r = rank.recommend("leak", "ac", [perfect, tech("B")], urgency="urgent")
    assert [x["id"] for x in r["results"]] == ["B"]


def test_empty_pool_gives_a_message():
    r = rank.recommend("leak", "ac", [])
    assert r["results"] == [] and "No technician" in r["message"]


# ---- ranking ----
def test_weights_sum_to_one():
    assert all(sum(w.values()) == pytest.approx(1) for w in rank.CONTEXTS.values())


def test_contributions_add_up_to_the_score_and_missing_reliability_is_renormalised():
    perfect = tech("A", semantic=1, fee=0, distance_km=0, rating=5, experience=15)
    for reliability in (None, 100):
        assert sum(rank.contributions({**perfect, "semantic": 1, "reliability": reliability}, 300, "standard").values()) == pytest.approx(1)
    assert "reliability" not in rank.contributions({**perfect, "semantic": 1}, 300, "standard")


def test_the_guide_example_urgent_request_today():
    """Ahmed has the best skills but comes tomorrow; Mohamed is close and cheap."""
    people = [tech("Ahmed", skills=["0.96"], fee=400, distance_km=10, available_in_days=1), tech("Mohamed", skills=["0.85"], fee=200, distance_km=2),
              tech("Karim", skills=["0.80"], fee=250, distance_km=5)]
    r = rank.recommend("leak", "ac", people, budget=300, urgency="urgent")
    assert r["context"] == "urgent" and [x["id"] for x in r["results"]] == ["Mohamed", "Karim"]


def test_ranking_follows_the_customers_context():
    near, cheap = tech("near", fee=280, distance_km=1), tech("cheap", fee=100, distance_km=12)
    first = lambda **kw: rank.recommend("leak", "ac", [near, cheap], **kw)["results"][0]["id"]
    assert first(budget=300, urgency="urgent") == "near"
    assert first(budget=150) == "cheap"


def test_reasons_are_true_and_over_budget_is_flagged():
    x = rank.recommend("leak", "ac", [tech("A", fee=300, distance_km=15)], budget=250)["results"][0]
    assert not any("budget" in r or "Close" in r for r in x["reasons"])
    assert any("above your 250" in w for w in x["warnings"])


# ---- metrics and data ----
def test_metrics():
    assert ndcg([3, 2, 1], 5) == 1 and ndcg([1, 2, 3], 5) < 1
    assert precision([3, 0, 2, 3], 3) == pytest.approx(2 / 3)


def test_data_is_valid_and_leaks_are_caught():
    d = validate_data.load()
    assert validate_data.check(d)[0] == []
    train_group = d["splits"].scenario_group[d["splits"].split == "train"].iloc[0]
    leaked = d["requests"].request_id[d["requests"].scenario_group == train_group].iloc[0]
    d["pairs"].loc[0, "request_id"] = leaked
    assert any("training split" in e for e in validate_data.check(d)[0])


def test_merging_two_judges():
    pairs = validate_data.load()["pairs"].head(2)
    sheet = lambda *labels: pairs[["request_id", "technician_id"]].assign(relevance=labels)
    merged, open_rows = validate_data.merge_sheets(pairs, sheet(3, 1), sheet(3, 2))
    assert list(merged.label_source) == ["two judges", "needs third reviewer"] and len(open_rows) == 1
    with pytest.raises(ValueError):
        validate_data.merge_sheets(pairs, sheet(3, None), sheet(3, 2))


# ---- API ----
@pytest.fixture(scope="module")
def client():
    import server
    return TestClient(server.app)


def test_api(client):
    assert client.post("/classify", json={"text": "التكييف مش بيبرد"}).json()["category"] == "ac"
    r = client.post("/rank", json={"text": "AC leaking", "category": "ac", "urgency": "urgent", "budget": 300, "district": "Nasr City"}).json()
    assert 0 < len(r["results"]) <= 3 and all(x["available_in_days"] == 0 for x in r["results"])


@pytest.mark.parametrize("body", [{"text": ""}, {"text": "x", "category": "cleaning", "district": "Maadi"}, {"text": "x", "category": "ac"},
                                  {"text": "x", "category": "ac", "district": "Maadi", "budget": -1}])
def test_api_refuses_bad_input(client, body):
    assert client.post("/rank", json=body).status_code == 422


@pytest.mark.real_model
def test_tfidf_still_matches_when_sentence_bert_is_missing():
    score, skill = semantic.skill_match("AC water leak", ["AC installation", "AC water leak repair"], "tfidf")
    assert skill == "AC water leak repair" and score > .5
