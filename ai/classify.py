"""Stage 1: request text -> one of the six maintenance categories (TF-IDF + linear SVM).

python classify.py "التكييف بينزل مياه ومش بيبرد"
"""
import re
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import make_pipeline
from sklearn.svm import LinearSVC

DATA = Path(__file__).parent / "data"
MIN_MARGIN = 0.15  # top two categories closer than this: ask the customer instead of guessing


def normalize(text):
    """Fold Arabic spelling variants so the same word always looks the same."""
    text = re.sub("[\u064b-\u0652\u0640]", "", str(text).lower())  # diacritics, tatweel
    for variants, letter in (("[إأآ]", "ا"), ("ى", "ي"), ("ة", "ه"), ("مياه|مايه", "ميه")):
        text = re.sub(variants, letter, text)
    return text


def features():
    # character n-grams cope with dialect spelling and mixed Arabic/English text
    return TfidfVectorizer(preprocessor=normalize, analyzer="char_wb", ngram_range=(2, 5), sublinear_tf=True)


def load_requests():
    return pd.read_csv(DATA / "requests.csv").merge(pd.read_csv(DATA / "splits.csv"), on="scenario_group", validate="many_to_one")


def train(df):
    return make_pipeline(features(), LinearSVC(C=1.0, random_state=0)).fit(df.text, df.category)


@lru_cache(maxsize=1)
def _model():
    return train(load_requests())  # takes well under a second, so no model file is stored


def classify(text, model=None):
    """category is None when the text is ambiguous; `options` then holds the two likeliest labels."""
    model = model or _model()
    scores = model.decision_function([text])[0]
    if model[0].transform([text]).nnz == 0:
        return {"category": None, "needs_clarification": True, "options": [], "margin": 0.0}
    first, second = np.argsort(scores)[::-1][:2]
    margin = float(scores[first] - scores[second])
    unsure = margin < MIN_MARGIN
    return {"category": None if unsure else str(model.classes_[first]), "needs_clarification": unsure,
            "options": [str(model.classes_[first]), str(model.classes_[second])], "margin": round(margin, 3)}


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        print(arg, "->", classify(arg))
