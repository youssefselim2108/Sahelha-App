"""Ten end-to-end scenarios on the pilot data, through the same API the platform calls.  python demo.py -> results/demo_scenarios.md"""
from pathlib import Path

from fastapi.testclient import TestClient

from server import app

SCENARIOS = [  # name, text, district, budget, urgency, category chosen by the customer (None = accept the AI's)
    ("Arabic, urgent (the guide's example)", "التكييف بينزل مياه ومش بيبرد", "Nasr City", 300, "urgent", None),
    ("Same request, not urgent", "التكييف بينزل مياه ومش بيبرد", "Nasr City", 300, "standard", None),
    ("Same request, tight budget", "التكييف بينزل مياه ومش بيبرد", "Nasr City", 150, "standard", None),
    ("English, standard", "The kitchen sink is leaking under the cabinet", "Maadi", 300, "standard", None),
    ("English, urgent", "Sparks and a burning smell from the fuse box", "Dokki", 400, "urgent", None),
    ("Arabic, tight budget", "الغسالة مش بتعصر وبتعمل صوت", "Heliopolis", 150, "standard", None),
    ("Arabic, painting", "الدهان بيقشر من الرطوبة في أوضة النوم", "Nasr City", 250, "standard", None),
    ("Ambiguous, the customer chooses", "Water is coming from the machine", "Maadi", 200, "standard", "appliances"),
    ("Unavailable: the painter nearby is free tomorrow", "I need the living room painted", "Maadi", 300, "urgent", None),
    ("No eligible technician", "The bathroom tap is dripping", "Sheikh Zayed", 200, "urgent", None),
]


def run():
    api = TestClient(app)
    for name, text, district, budget, urgency, chosen in SCENARIOS:
        c = api.post("/classify", json={"text": text}).json()
        category = chosen or c["category"]
        body = {"text": text, "category": category, "district": district, "budget": budget, "urgency": urgency}
        yield name, body, c, api.post("/rank", json=body).json() if category else None


def markdown():
    lines = ["# Ten end-to-end scenarios", "", "Made by `python demo.py`. The technicians are simulated profiles.", ""]
    for i, (name, q, c, r) in enumerate(run(), 1):
        ai = c["category"] or f"unsure ({' or '.join(c['options'])}), the customer chooses"
        lines += [f"## {i}. {name}", "", f"> {q['text']}", "", f"{q['district']}, budget {q['budget']} EGP, {q['urgency']}. AI category: {ai}."
                  + (f" Category used: {q['category']}." if q["category"] != c["category"] else ""), ""]
        if r is None:
            lines += ["The AI asked for clarification, so nothing was ranked.", ""]
        elif not r["results"]:
            lines += [r["message"], ""]
        else:
            lines += [f"Context: {r['context']}", "", "| # | Technician | Score | Fee | Distance | Why |", "| --- | --- | --- | --- | --- | --- |"]
            lines += [f"| {n} | {x['id']} | {x['score']} | {x['fee']:.0f} | {x['distance_km']} km | {'; '.join(x['reasons'] + x['warnings'])} |"
                      for n, x in enumerate(r["results"], 1)] + [""]
    return "\n".join(lines)


if __name__ == "__main__":
    text = markdown()
    (Path(__file__).parent / "results" / "demo_scenarios.md").write_text(text + "\n", encoding="utf-8")
    print(text)
