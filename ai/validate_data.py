"""Check the three CSV files and the frozen splits; build and merge the annotation sheets.

python validate_data.py            check everything (exit code 1 on an error)
python validate_data.py --sheets   write annotation/annotator_a.csv and annotator_b.csv (no scores, no draft labels)
python validate_data.py --merge    copy both filled sheets into pairs.csv; equal labels become final,
                                   disagreements are listed for the third reviewer
"""
import sys

import pandas as pd

from classify import DATA
from rank import DAYS, eligible, pilot_candidates

CATEGORIES = {"plumbing", "electrical", "ac", "carpentry", "painting", "appliances"}
COLUMNS = {
    "requests": ["request_id", "scenario_group", "text", "language", "category", "district", "budget", "urgency", "source"],
    "technicians": ["technician_id", "trade", "skills", "fee", "district", "availability", "verified", "rating", "experience", "source"],
    "pairs": ["request_id", "technician_id", "eligibility", "distance", "relevance_a", "relevance_b", "final_relevance", "label_source"],
    "splits": ["scenario_group", "split"],
}
SHEETS = DATA.parent / "annotation"


def load():
    return {n: pd.read_csv(DATA / f"{n}.csv") for n in COLUMNS}


def check(d):
    """-> (errors, warnings)"""
    errors, warnings = [], []
    for name, columns in COLUMNS.items():
        if list(d[name].columns) != columns:
            return [f"{name}.csv columns should be {columns}"], []
    req, tech, pairs, splits = (d[n] for n in COLUMNS)

    def need(ok, message):
        if not ok:
            errors.append(message)

    labels = ["relevance_a", "relevance_b"]
    for name in COLUMNS:
        need(not d[name].drop(columns=labels, errors="ignore").isna().any().any(), f"{name}.csv has missing values")
    need(req.request_id.is_unique and tech.technician_id.is_unique, "duplicate ids")
    need(not req.text.str.strip().str.lower().duplicated().any(), "duplicate request texts")
    need(not pairs.duplicated(["request_id", "technician_id"]).any(), "duplicate pairs")
    need(set(req.category) == CATEGORIES, "unknown or missing category in requests.csv")
    need(set("|".join(tech.trade).split("|")) <= CATEGORIES, "unknown trade in technicians.csv")
    need(set(req.language) <= {"ar", "en"} and set(req.urgency) <= {"standard", "urgent"}, "unknown language or urgency")
    need(set(tech.availability) <= set(DAYS) and set(tech.verified) <= {"yes", "no"}, "unknown availability or verified value")
    need((req.budget > 0).all() and (tech.fee >= 0).all() and tech.rating.between(0, 5).all() and (tech.experience >= 0).all(),
         "budget, fee, rating or experience out of range")
    for c in [*labels, "final_relevance"]:
        need(pairs[c].dropna().isin([0, 1, 2, 3]).all(), f"{c} must be 0, 1, 2 or 3")
    need(set(pairs.request_id) <= set(req.request_id) and set(pairs.technician_id) <= set(tech.technician_id), "pairs.csv has an unknown id")

    need(splits.scenario_group.is_unique and set(splits.scenario_group) == set(req.scenario_group), "every scenario group needs exactly one split")
    need((req.groupby("scenario_group").category.nunique() == 1).all(), "a scenario group mixes categories")
    train_groups = set(splits.scenario_group[splits.split == "train"])
    judged = req.set_index("request_id").scenario_group.reindex(pairs.request_id)
    need(not judged.isin(train_groups).any(), "pairs.csv uses requests from the training split")

    if not errors:
        for r in req[req.request_id.isin(pairs.request_id)].itertuples():
            pool = {c["id"]: c for c in pilot_candidates(r.district)}
            for p in pairs[pairs.request_id == r.request_id].itertuples():
                need((p.eligibility == "yes") == bool(eligible(pool[p.technician_id], r.category, r.urgency)),
                     f"{p.request_id}/{p.technician_id}: eligibility does not match the rules")
    for what, have, want in (("requests", len(req), 120), ("technicians", len(tech), 24), ("pairs", len(pairs), 100)):
        if have < want:
            warnings.append(f"{have} {what}, the target is {want}")
    drafts = int((pairs.label_source == "draft").sum())
    if drafts:
        warnings.append(f"{drafts} of {len(pairs)} relevance labels are drafts, not independent human judgments")
    return errors, warnings


def write_sheets(d):
    view = d["pairs"][["request_id", "technician_id", "distance", "eligibility"]] \
        .merge(d["requests"][["request_id", "text", "category", "district", "budget", "urgency"]]) \
        .merge(d["technicians"][["technician_id", "skills", "fee", "availability", "rating", "experience"]])
    SHEETS.mkdir(exist_ok=True)
    for who, seed in (("a", 1), ("b", 2)):  # different order, so one judge's drift is not the other's
        path = SHEETS / f"annotator_{who}.csv"
        if path.exists():
            sys.exit(f"{path} already exists; move it first so finished labels are not lost")
        view.sample(frac=1, random_state=seed).assign(relevance="").to_csv(path, index=False)


def merge_sheets(pairs, a, b):
    """-> (pairs with both judgments, rows where the judges disagree)"""
    key = ["request_id", "technician_id"]
    out = pairs.drop(columns=["relevance_a", "relevance_b"])
    for who, sheet in (("a", a), ("b", b)):
        if sheet.relevance.isna().any():
            raise ValueError(f"annotator {who} has {int(sheet.relevance.isna().sum())} empty labels")
        out = out.merge(sheet[key + ["relevance"]].rename(columns={"relevance": f"relevance_{who}"}), on=key, validate="one_to_one")
    agree = out.relevance_a == out.relevance_b
    out.loc[agree, "final_relevance"] = out.relevance_a[agree]
    out.loc[agree, "label_source"] = "two judges"
    out.loc[~agree, "label_source"] = "needs third reviewer"
    return out[COLUMNS["pairs"]], out[~agree]


if __name__ == "__main__":
    data = load()
    if "--sheets" in sys.argv:
        write_sheets(data)
    if "--merge" in sys.argv:
        merged, open_rows = merge_sheets(data["pairs"], *(pd.read_csv(SHEETS / f"annotator_{w}.csv") for w in "ab"))
        merged.to_csv(DATA / "pairs.csv", index=False)
        print(f"{len(open_rows)} disagreements: set final_relevance in pairs.csv and label_source to 'third reviewer'")
        print(open_rows[["request_id", "technician_id", "relevance_a", "relevance_b"]].to_string(index=False))
        data = load()
    errors, warnings = check(data)
    print("\n".join([f"ERROR   {e}" for e in errors] + [f"warning {w}" for w in warnings] + ([] if errors else ["Data is valid."])))
    sys.exit(bool(errors))
