"""Stage 3: how close is the request to what each technician says they can do?

Every skill phrase is compared with the request and the technician gets their best phrase,
so a leak specialist is not penalised for listing other skills. Scores are cosine
similarities clipped to 0-1. They are not probabilities.
"""
import re
from functools import lru_cache

import pandas as pd
from sklearn.metrics.pairwise import cosine_similarity

from classify import DATA, features, load_requests

MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"


@lru_cache(maxsize=1)
def _sbert():
    from sentence_transformers import SentenceTransformer  # slow import, and optional
    return SentenceTransformer(MODEL_NAME)


@lru_cache(maxsize=1)
def _tfidf():
    df = load_requests()
    skills = pd.read_csv(DATA / "technicians.csv").skills.str.split(";").explode()
    return features().fit([*df.text[df.split == "train"], *skills])


@lru_cache(maxsize=4096)
def _embed(phrase):
    return _sbert().encode(phrase, show_progress_bar=False)


def similarity(query, phrases, method="sbert"):
    if not phrases:
        return []
    # MiniLM does not read "AC" as air conditioner (seen on training requests)
    query, *phrases = [re.sub(r"\bac\b", "air conditioner", p, flags=re.I) for p in (query, *phrases)]
    if method == "sbert":
        sims = cosine_similarity([_embed(query)], [_embed(p) for p in phrases])[0]
    else:
        sims = cosine_similarity(_tfidf().transform([query]), _tfidf().transform(phrases))[0]
    return [float(min(1, max(0, s))) for s in sims]


def skill_match(query, skills, method="sbert"):
    """-> (best score, the skill phrase that gave it)"""
    skills = [s.strip() for s in skills if s.strip()]
    return max(zip(similarity(query, skills, method), skills), default=(0.0, None))
