"""Stages 2, 4 and 5: filter eligible technicians, rank them for this customer, say why.

A candidate is a dict: id, trades, skills, fee, distance_km, available_in_days, verified,
rating (0-5 or None), experience (years), reliability (0-100 or None).
"""
import json
import math

import pandas as pd

from classify import DATA
from semantic import skill_match

SEMANTIC_WEIGHT = 0.45  # H = 0.45 M + 0.55 C; set by hand, not learned
CONTEXTS = {
    "standard": {"reliability": .30, "rating": .20, "distance": .20, "price": .15, "experience": .15},
    "urgent":   {"reliability": .25, "rating": .10, "distance": .45, "price": .05, "experience": .15},
    "budget":   {"reliability": .20, "rating": .10, "distance": .15, "price": .45, "experience": .10},
}
TIGHT_BUDGET = 200     # EGP; at or below this the customer is treated as budget-first
TYPICAL_FEE = 200      # EGP; stands in for the budget when the customer gives none
MAX_KM = 30
SERVICE_RADIUS_KM = 20  # pilot CSV only; the database has a radius per technician
GOOD_MATCH, WEAK_MATCH = .5, .3  # wording of the skill reason only; Arabic requests score lower than English ones
DAYS = {"today": 0, "tomorrow": 1, "this_week": 3}


def choose_context(urgency, budget):
    if urgency == "urgent":
        return "urgent"
    return "budget" if budget and budget <= TIGHT_BUDGET else "standard"


def eligible(c, category, urgency):
    """Hard rules. No score can bring back a technician who fails one."""
    return (c["verified"] and category in c["trades"] and c["distance_km"] <= c.get("radius_km", SERVICE_RADIUS_KM)
            and c["available_in_days"] <= (0 if urgency == "urgent" else 7))


def context_features(c, budget):
    clamp = lambda x: max(0.0, min(1.0, x))
    f = {
        "distance": clamp(1 - c["distance_km"] / MAX_KM),
        "price": clamp(1 - c["fee"] / (2 * (budget or TYPICAL_FEE))),  # free = 1, at budget = 0.5, double = 0
        "experience": clamp(c["experience"] / 15),
    }
    if c.get("rating") is not None:
        f["rating"] = c["rating"] / 5
    if c.get("reliability") is not None:
        f["reliability"] = c["reliability"] / 100
    return f


def contributions(c, budget, context, semantic_weight=SEMANTIC_WEIGHT):
    """Points each feature adds to the final 0-1 score. Missing features give their weight to the rest."""
    f = context_features(c, budget)
    weights = {k: w for k, w in CONTEXTS[context].items() if k in f}
    total = sum(weights.values())
    parts = {k: (1 - semantic_weight) * w / total * f[k] for k, w in weights.items()}
    parts["skills"] = semantic_weight * c["semantic"]
    return parts


def explain(c, parts, budget):
    """Facts behind the largest contributions, then anything the customer should watch out for."""
    say = {
        "skills": c["semantic"] >= WEAK_MATCH and f"{'Relevant' if c['semantic'] >= GOOD_MATCH else 'Closest'} skill: {c['matched_skill']}",
        "distance": c["distance_km"] <= 10 and ("In your area" if c["distance_km"] < 1 else f"Close to you ({c['distance_km']:.1f} km)"),
        "price": budget and c["fee"] <= budget and f"Fee {c['fee']:.0f} EGP is within your {budget:.0f} EGP budget",
        "rating": (c.get("rating") or 0) >= 4.5 and f"Rated {c['rating']:.1f} out of 5",
        "experience": c["experience"] >= 8 and f"{c['experience']:.0f} years of experience",
        "reliability": (c.get("reliability") or 0) >= 80 and f"Reliability score {c['reliability']:.0f} out of 100",
    }
    reasons = [say[k] for k in sorted(parts, key=parts.get, reverse=True) if say[k]][:3]
    if c["available_in_days"] == 0:
        reasons.append("Available today")
    warnings = []
    if budget and c["fee"] > budget:
        warnings.append(f"Fee {c['fee']:.0f} EGP is above your {budget:.0f} EGP budget")
    if c["semantic"] < WEAK_MATCH:
        warnings.append("Weak skill match, check the profile first")
    return reasons, warnings


def recommend(text, category, candidates, budget=None, urgency="standard", top=3, method="sbert"):
    context = choose_context(urgency, budget)
    out = []
    for c in candidates:
        if not eligible(c, category, urgency):
            continue
        m, skill = skill_match(text, c["skills"], method)
        c = {**c, "semantic": m, "matched_skill": skill}
        parts = contributions(c, budget, context)
        reasons, warnings = explain(c, parts, budget)
        out.append({"id": c["id"], "score": round(100 * sum(parts.values()), 1), "semantic": round(m, 3), "matched_skill": skill,
                    "contributions": {k: round(100 * v, 1) for k, v in parts.items()}, "reasons": reasons, "warnings": warnings,
                    "skills": c["skills"], "fee": c["fee"], "distance_km": round(c["distance_km"], 1), "available_in_days": c["available_in_days"]})
    out.sort(key=lambda r: -r["score"])
    message = None if out else "No technician qualifies for this request. Try another time, area or service."
    return {"context": context, "method": method, "results": out[:top], "message": message}


def fixed_scores(candidates):
    """The ranking the platform used before: one set of weights, no request text (backend matchScore)."""
    if not candidates:
        return []
    fees = [c["fee"] for c in candidates]
    low, high = min(fees), max(fees)
    w = CONTEXTS["standard"]
    return [w["reliability"] * (70 if c.get("reliability") is None else c["reliability"]) / 100
            + w["rating"] * (.8 if c.get("rating") is None else c["rating"] / 5)
            + w["distance"] * max(0, 1 - c["distance_km"] / MAX_KM)
            + w["price"] * (1 if high == low else 1 - (c["fee"] - low) / (high - low))
            + w["experience"] * min(1, c["experience"] / 15) for c in candidates]


def km(a, b):
    lat1, lng1, lat2, lng2 = map(math.radians, (a["lat"], a["lng"], b["lat"], b["lng"]))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def pilot_candidates(district):
    """The 24 simulated profiles as candidates for a customer in `district`. They have no job history, so no reliability."""
    places = json.loads((DATA / "districts.json").read_text())
    return [{"id": t.technician_id, "trades": t.trade.split("|"), "skills": t.skills.split(";"), "fee": t.fee, "district": t.district,
             "distance_km": km(places[district], places[t.district]), "available_in_days": DAYS[t.availability],
             "verified": t.verified == "yes", "rating": t.rating, "experience": t.experience, "reliability": None}
            for t in pd.read_csv(DATA / "technicians.csv").itertuples()]
