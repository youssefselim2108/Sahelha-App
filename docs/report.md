# Recommendation pilot: one-page report

A customer describes a problem in Egyptian Arabic or English. Sahelha finds the service category, removes technicians who do not qualify, ranks the rest and shows the top three with reasons. It runs in the live web app and can be repeated from the notebooks in `ai/notebooks`.

## Results

| Part | Result on held-out data | What it means |
| --- | --- | --- |
| Category (TF-IDF + linear SVM) | Accuracy 0.50, macro-F1 0.44 on 18 requests. Cross-validated macro-F1 0.62 ± 0.10 on all 120 | Better than the majority baseline (0.22 and 0.06), too weak to use without the customer confirming |
| Asking when unsure | On 18 validation requests it asks in 22% of cases, and accuracy on the rest goes from 0.61 to 0.79 | Asking helps |
| Frozen MiniLM classifier (optional) | Macro-F1 0.47, cross-validated 0.60 ± 0.11 | No clear gain, so the SVM stays |
| Skill matching on our pairs, NDCG@5 | MiniLM 0.91, TF-IDF 0.86 | On Arabic requests 0.91 against 0.75, because the skills are written in English |
| Skill matching on Home Depot, NDCG@5 | TF-IDF 0.81, MiniLM 0.80, random order 0.78 | On English product searches the two are close |

Ranking, same 20 requests and same eligible candidates for every method:

| Ranking | Precision@3 | NDCG@5 |
| --- | --- | --- |
| Fixed weights (the old ranking) | 0.42 | 0.77 |
| Context only | 0.42 | 0.75 |
| Semantic only (MiniLM) | 0.53 | 0.91 |
| Hybrid, 0.45 skills + 0.55 context | 0.50 | 0.87 |

The hybrid beats the old ranking and loses to the semantic score alone. The app still uses the hybrid because price, distance and urgency have to count. Its weights were set by hand, so it is not a trained model.

## Blockers

1. The 100 relevance labels are drafts. They are not the two independent judgments the guide asks for, so the ranking numbers are provisional. `python validate_data.py --sheets` writes two blank sheets, and `--merge` combines them and lists disagreements for the third reviewer.
2. The 120 requests and 24 technicians are simulated. The wording of the requests and the skills is probably closer than it would be with real customers.
3. The draft labels judge mostly how well the skills fit. That favours the semantic score over the hybrid.
4. Arabic Logistics Feedback could not be opened (HTTP 401). Yelp was not inspected. Both are optional in the guide.

## Owners and next steps

| Owner | Part | Next step |
| --- | --- | --- |
| Youssef Selim | Classification (`classify.py`, notebook 1) | Collect real requests, starting with appliances, which get confused with AC and plumbing |
| Mohamed Kilani | Semantic matching (`semantic.py`, notebook 2) | Add Arabic skill names and compare again |
| Mazen Mahmoud | Ranking and explanations (`rank.py`, notebook 3) | Rerun the comparison on judged labels, then revisit the 0.45 / 0.55 split |
| Marwan Maghraby | Data and integration (`validate_data.py`, `server.py`) | Run the double annotation and resolve disagreements |

The owners come from the implementation guide. Each owner should run their part and be ready to explain it at the meeting.
