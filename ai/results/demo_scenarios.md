# Ten end-to-end scenarios

Made by `python demo.py`. The technicians are simulated profiles.

## 1. Arabic, urgent (the guide's example)

> التكييف بينزل مياه ومش بيبرد

Nasr City, budget 300 EGP, urgent. AI category: ac.

Context: urgent

| # | Technician | Score | Fee | Distance | Why |
| --- | --- | --- | --- | --- | --- |
| 1 | T02 | 62.0 | 150 | 0.0 km | In your area; Closest skill: AC relocation; Rated 4.6 out of 5; Available today |
| 2 | T01 | 61.0 | 180 | 12.8 km | Relevant skill: AC water leak repair; Rated 4.8 out of 5; 9 years of experience; Available today |
| 3 | T07 | 57.7 | 220 | 3.9 km | Close to you (3.9 km); 10 years of experience; Rated 4.5 out of 5; Available today; Weak skill match, check the profile first |

## 2. Same request, not urgent

> التكييف بينزل مياه ومش بيبرد

Nasr City, budget 300 EGP, standard. AI category: ac.

Context: standard

| # | Technician | Score | Fee | Distance | Why |
| --- | --- | --- | --- | --- | --- |
| 1 | T01 | 65.3 | 180 | 12.8 km | Relevant skill: AC water leak repair; Rated 4.8 out of 5; Fee 180 EGP is within your 300 EGP budget; Available today |
| 2 | T03 | 59.4 | 250 | 11.5 km | Closest skill: fridge cooling repair; Rated 4.9 out of 5; 12 years of experience; Available today |
| 3 | T02 | 58.9 | 150 | 0.0 km | In your area; Closest skill: AC relocation; Rated 4.6 out of 5; Available today |

## 3. Same request, tight budget

> التكييف بينزل مياه ومش بيبرد

Nasr City, budget 150 EGP, standard. AI category: ac.

Context: budget

| # | Technician | Score | Fee | Distance | Why |
| --- | --- | --- | --- | --- | --- |
| 1 | T01 | 54.9 | 180 | 12.8 km | Relevant skill: AC water leak repair; Rated 4.8 out of 5; 9 years of experience; Available today; Fee 180 EGP is above your 150 EGP budget |
| 2 | T04 | 52.2 | 100 | 12.8 km | Fee 100 EGP is within your 150 EGP budget; Closest skill: AC filter cleaning; Rated 5.0 out of 5 |
| 3 | T02 | 50.0 | 150 | 0.0 km | Fee 150 EGP is within your 150 EGP budget; Closest skill: AC relocation; In your area; Available today |

## 4. English, standard

> The kitchen sink is leaking under the cabinet

Maadi, budget 300 EGP, standard. AI category: plumbing.

Context: standard

| # | Technician | Score | Fee | Distance | Why |
| --- | --- | --- | --- | --- | --- |
| 1 | T05 | 75.5 | 150 | 0.0 km | Relevant skill: sink and tap repair; In your area; Rated 4.7 out of 5; Available today |
| 2 | T08 | 66.3 | 200 | 12.8 km | Relevant skill: dishwasher repair; Rated 4.6 out of 5; 11 years of experience; Available today |
| 3 | T10 | 60.0 | 260 | 15.9 km | Closest skill: ceiling leak detection; Rated 4.8 out of 5; 14 years of experience; Available today |

## 5. English, urgent

> Sparks and a burning smell from the fuse box

Dokki, budget 400 EGP, urgent. AI category: electrical.

Context: urgent

| # | Technician | Score | Fee | Distance | Why |
| --- | --- | --- | --- | --- | --- |
| 1 | T13 | 90.8 | 240 | 0.0 km | Relevant skill: burning smell and sparks repair; In your area; 15 years of experience; Available today |
| 2 | T07 | 55.0 | 220 | 12.1 km | Closest skill: AC electrical faults; 10 years of experience; Rated 4.5 out of 5; Available today |
| 3 | T06 | 52.6 | 120 | 9.7 km | Close to you (9.7 km); Closest skill: wiring faults; Fee 120 EGP is within your 400 EGP budget; Available today |

## 6. Arabic, tight budget

> الغسالة مش بتعصر وبتعمل صوت

Heliopolis, budget 150 EGP, standard. AI category: appliances.

Context: budget

| # | Technician | Score | Fee | Distance | Why |
| --- | --- | --- | --- | --- | --- |
| 1 | T16 | 46.2 | 150 | 0.0 km | Fee 150 EGP is within your 150 EGP budget; In your area; Available today; Weak skill match, check the profile first |
| 2 | T15 | 44.1 | 190 | 15.9 km | Closest skill: compressor noise repair; Rated 4.7 out of 5; 9 years of experience; Available today; Fee 190 EGP is above your 150 EGP budget |
| 3 | T13 | 36.5 | 240 | 12.1 km | 15 years of experience; Rated 4.9 out of 5; Available today; Fee 240 EGP is above your 150 EGP budget; Weak skill match, check the profile first |

## 7. Arabic, painting

> الدهان بيقشر من الرطوبة في أوضة النوم

Nasr City, budget 250 EGP, standard. AI category: painting.

Context: standard

| # | Technician | Score | Fee | Distance | Why |
| --- | --- | --- | --- | --- | --- |
| 1 | T23 | 68.6 | 230 | 0.0 km | Closest skill: waterproof paint; In your area; Rated 4.8 out of 5; Available today |
| 2 | T18 | 50.6 | 130 | 12.8 km | Rated 4.5 out of 5; Fee 130 EGP is within your 250 EGP budget; Available today; Weak skill match, check the profile first |
| 3 | T20 | 50.2 | 110 | 11.5 km | Closest skill: paint touch up; Fee 110 EGP is within your 250 EGP budget; Available today |

## 8. Ambiguous, the customer chooses

> Water is coming from the machine

Maadi, budget 200 EGP, standard. AI category: unsure (appliances or plumbing), the customer chooses. Category used: appliances.

Context: budget

| # | Technician | Score | Fee | Distance | Why |
| --- | --- | --- | --- | --- | --- |
| 1 | T17 | 62.3 | 180 | 9.7 km | Relevant skill: water heater repair; Fee 180 EGP is within your 200 EGP budget; Close to you (9.7 km) |
| 2 | T08 | 61.0 | 200 | 12.8 km | Relevant skill: washing machine drain repair; Fee 200 EGP is within your 200 EGP budget; Rated 4.6 out of 5; Available today |
| 3 | T16 | 57.8 | 150 | 15.9 km | Relevant skill: washing machine repair; Fee 150 EGP is within your 200 EGP budget; Available today |

## 9. Unavailable: the painter nearby is free tomorrow

> I need the living room painted

Maadi, budget 300 EGP, urgent. AI category: painting.

Context: urgent

| # | Technician | Score | Fee | Distance | Why |
| --- | --- | --- | --- | --- | --- |
| 1 | T18 | 73.0 | 130 | 0.0 km | In your area; Relevant skill: door painting; Rated 4.5 out of 5; Available today |
| 2 | T23 | 53.8 | 230 | 12.8 km | Closest skill: waterproof paint; 13 years of experience; Rated 4.8 out of 5; Available today |
| 3 | T20 | 53.5 | 110 | 9.7 km | Close to you (9.7 km); Closest skill: furniture assembly; Fee 110 EGP is within your 300 EGP budget; Available today |

## 10. No eligible technician

> The bathroom tap is dripping

Sheikh Zayed, budget 200 EGP, urgent. AI category: plumbing.

No technician qualifies for this request. Try another time, area or service.

