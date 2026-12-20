"""AI service for the backend and the demo.  uvicorn server:app --port 5001

POST /classify {"text"}                                             -> category, or a request to clarify
POST /rank     {"text", "category", "budget", "urgency", "candidates" | "district"} -> top three with reasons
"""
from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel, Field, model_validator

import rank
import semantic
from classify import classify

CATEGORY = Literal["plumbing", "electrical", "ac", "carpentry", "painting", "appliances"]


def pick_method():
    try:
        semantic.similarity("warm up", ["warm up"])
        return "sbert"
    except Exception as e:  # not installed, or the model cannot be downloaded
        print(f"Sentence-BERT is not available, using TF-IDF: {e}")
        return "tfidf"


METHOD = pick_method()
app = FastAPI(title="Sahelha AI")


class Text(BaseModel):
    text: str = Field(min_length=1, max_length=1000)


class Candidate(BaseModel):
    id: str
    trades: list[CATEGORY]
    skills: list[str] = Field(max_length=20)
    fee: float = Field(ge=0)
    distance_km: float = Field(ge=0)
    radius_km: float = Field(ge=0)
    available_in_days: int = Field(ge=0)
    verified: bool
    rating: float | None = Field(None, ge=0, le=5)
    experience: float = Field(0, ge=0)
    reliability: float | None = Field(None, ge=0, le=100)


class RankRequest(Text):
    category: CATEGORY
    budget: float | None = Field(None, gt=0)
    urgency: Literal["standard", "urgent"] = "standard"
    candidates: list[Candidate] | None = Field(None, max_length=200)
    district: Literal["Maadi", "Nasr City", "New Cairo", "Sheikh Zayed", "Heliopolis", "Dokki"] | None = None
    top: int = Field(3, ge=1, le=10)

    @model_validator(mode="after")
    def one_source(self):
        if (self.candidates is None) == (self.district is None):
            raise ValueError("send either candidates or district")
        return self


@app.get("/health")
def health():
    return {"ok": True, "semantic": METHOD}


@app.post("/classify")
def classify_route(body: Text):
    return classify(body.text)


@app.post("/rank")
def rank_route(body: RankRequest):
    pool = rank.pilot_candidates(body.district) if body.district else [c.model_dump() for c in body.candidates]
    return rank.recommend(body.text, body.category, pool, body.budget, body.urgency, body.top, METHOD)
