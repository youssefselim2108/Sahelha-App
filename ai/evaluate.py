"""Every number in the report comes from here.  python evaluate.py  -> results/*.json, results/*.csv, confusion_matrix.png"""
import json
from pathlib import Path

import matplotlib
import numpy as np
import pandas as pd
from sklearn.dummy import DummyClassifier
from sklearn.metrics import ConfusionMatrixDisplay, accuracy_score, confusion_matrix, f1_score
from sklearn.model_selection import StratifiedGroupKFold, cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.svm import LinearSVC

import classify
import rank
import semantic

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

HERE = Path(__file__).parent
OUT = HERE / "results"
HOME_DEPOT = HERE / "public" / "home_depot.parquet"  # not in git: competition data
HOME_DEPOT_URL = "https://huggingface.co/datasets/bstds/home_depot/resolve/main/data/train-00000-of-00001-9de242b7603049c1.parquet"


# ---------- classification ----------
def classification():
    df = classify.load_requests()
    train, test = df[df.split == "train"], df[df.split == "test"]
    cv = StratifiedGroupKFold(5, shuffle=True, random_state=42)
    emb = np.stack([semantic._embed(t) for t in df.text])
    svm = lambda: make_pipeline(classify.features(), LinearSVC(C=1.0, random_state=0))
    frozen = lambda: LinearSVC(C=1.0, random_state=0)
    at = lambda part: emb[df.index.isin(part.index)]
    models = {
        "Majority baseline": (lambda: DummyClassifier(strategy="most_frequent"), df.text, train.text, test.text),
        "TF-IDF + linear SVM (used)": (svm, df.text, train.text, test.text),
        "Frozen MiniLM + linear SVM (optional)": (frozen, emb, at(train), at(test)),
    }
    rows, predictions = {}, {}
    for name, (build, X, X_train, X_test) in models.items():
        pred = build().fit(X_train, train.category).predict(X_test)
        folds = cross_val_score(build(), X, df.category, groups=df.scenario_group, cv=cv, scoring="f1_macro")
        ar = (test.language == "ar").to_numpy()
        rows[name] = {"accuracy": accuracy_score(test.category, pred), "macro_f1": f1_score(test.category, pred, average="macro", zero_division=0),
                      "accuracy_ar": accuracy_score(test.category[ar], pred[ar]), "accuracy_en": accuracy_score(test.category[~ar], pred[~ar]),
                      "cv_macro_f1": folds.mean(), "cv_std": folds.std()}
        predictions[name] = pred
    pred = predictions["TF-IDF + linear SVM (used)"]
    errors = test.assign(predicted=pred)[pred != test.category][["request_id", "text", "category", "predicted"]]
    labels = sorted(df.category.unique())
    return pd.DataFrame(rows).T.round(3), errors, confusion_matrix(test.category, pred, labels=labels), labels


def clarification_thresholds():
    """On the validation split: how often we ask, and how often we are right when we do not ask."""
    df = classify.load_requests()
    val = df[df.split == "val"]
    model = classify.train(df[df.split == "train"])
    s = np.sort(model.decision_function(val.text), axis=1)
    margin, right = s[:, -1] - s[:, -2], model.predict(val.text) == val.category
    return pd.DataFrame([{"min_margin": t, "asks_customer": (margin < t).mean(), "accuracy_when_not_asking": right[margin >= t].mean()}
                         for t in (0, .05, .1, .15, .2, .3, .4, .5)]).round(3)


# ---------- ranking metrics ----------
def ndcg(relevance_in_rank_order, k):
    gain = lambda r: sum((2 ** x - 1) / np.log2(i + 2) for i, x in enumerate(r[:k]))
    best = gain(sorted(relevance_in_rank_order, reverse=True))
    return gain(relevance_in_rank_order) / best if best else np.nan


def precision(relevance_in_rank_order, k, relevant=2):
    return sum(r >= relevant for r in relevance_in_rank_order[:k]) / k


def by_score(relevance, scores):
    return [r for r, _ in sorted(zip(relevance, scores), key=lambda p: -p[1])]


# ---------- semantic matching ----------
def home_depot(groups=100, seed=42):
    if not HOME_DEPOT.exists():
        import urllib.request
        HOME_DEPOT.parent.mkdir(exist_ok=True)
        urllib.request.urlretrieve(HOME_DEPOT_URL, HOME_DEPOT)
    d = pd.read_parquet(HOME_DEPOT, columns=["query", "name", "relevance"])
    usable = d.groupby("query").relevance.agg(["size", "nunique"])
    queries = usable[(usable["size"] >= 5) & (usable["nunique"] > 1)].index.to_series().sample(groups, random_state=seed)
    d = d[d["query"].isin(queries)]
    out = {"random order (expected)": [], "tfidf": [], "sbert": []}
    rng = np.random.default_rng(seed)
    for q, g in d.groupby("query"):
        rel, names = list(g.relevance - 1), list(g.name)  # raters used 1-3; 1 means not relevant
        out["random order (expected)"].append(np.mean([ndcg(list(rng.permutation(rel)), 5) for _ in range(50)]))
        for m in ("tfidf", "sbert"):
            out[m].append(ndcg(by_score(rel, semantic.similarity(q, names, m)), 5))
    return pd.DataFrame({"ndcg@5": {k: np.mean(v) for k, v in out.items()}}).round(3).assign(query_groups=groups, pairs=len(d))


# ---------- ranking ----------
def ranking():
    """Four rankings (and TF-IDF semantic) on the same eligible candidates of the same held-out requests."""
    req = pd.read_csv(classify.DATA / "requests.csv").set_index("request_id")
    pairs = pd.read_csv(classify.DATA / "pairs.csv").query("eligibility == 'yes'")
    rows = []
    for rid, g in pairs.groupby("request_id"):
        r = req.loc[rid]
        pool = {c["id"]: c for c in rank.pilot_candidates(r.district)}
        cands = [pool[t] for t in g.technician_id]
        ctx = rank.choose_context(r.urgency, r.budget)
        for c in cands:
            c["semantic"], _ = semantic.skill_match(r.text, c["skills"])
        total = lambda c, w: sum(rank.contributions(c, r.budget, ctx, w).values())
        scores = {
            "Fixed weights (old)": rank.fixed_scores(cands),
            "Context only": [total(c, 0) for c in cands],
            "Semantic only (TF-IDF)": [semantic.skill_match(r.text, c["skills"], "tfidf")[0] for c in cands],
            "Semantic only (MiniLM)": [c["semantic"] for c in cands],
            "Hybrid 0.45 / 0.55": [total(c, rank.SEMANTIC_WEIGHT) for c in cands],
        }
        for name, s in scores.items():
            order = by_score(list(g.final_relevance), s)
            rows.append({"request_id": rid, "language": r.language, "context": ctx, "candidates": len(cands), "ranking": name,
                         "precision@3": precision(order, 3), "ndcg@5": ndcg(order, 5), "best_first": order[0] == max(order)})
    detail = pd.DataFrame(rows)
    summary = detail.groupby("ranking", sort=False)[["precision@3", "ndcg@5", "best_first"]].mean()
    for lang in ("ar", "en"):
        summary[f"ndcg@5_{lang}"] = detail[detail.language == lang].groupby("ranking")["ndcg@5"].mean()
    return summary.astype(float).round(3), detail


def main():
    OUT.mkdir(exist_ok=True)
    table, errors, matrix, labels = classification()
    ax = ConfusionMatrixDisplay(matrix, display_labels=labels).plot(cmap="Blues", colorbar=False, xticks_rotation=45).ax_
    ax.set_title(f"TF-IDF + linear SVM, test split (n={matrix.sum()})")
    plt.tight_layout()
    plt.savefig(OUT / "confusion_matrix.png", dpi=150)
    errors.to_csv(OUT / "classification_errors.csv", index=False)
    rank_table, detail = ranking()
    detail.round(3).to_csv(OUT / "ranking_per_request.csv", index=False)
    tables = {"classification": table, "clarification_thresholds": clarification_thresholds(), "home_depot": home_depot(), "ranking": rank_table}
    for name, t in tables.items():
        print(f"\n{name}\n{t.to_string()}")
    print(f"\nclassification errors\n{errors.to_string(index=False)}")
    labels_used = pd.read_csv(classify.DATA / "pairs.csv").label_source.value_counts().to_dict()
    (OUT / "metrics.json").write_text(json.dumps({"relevance_labels": labels_used, **{n: json.loads(t.to_json(orient="index" if n != "clarification_thresholds" else "records")) for n, t in tables.items()}},
                                                 indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
