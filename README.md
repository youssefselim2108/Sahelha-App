# Sahelha

Smart home services & maintenance platform for Egypt. Graduation Project, ESLSCA University.

| Folder | What | Status |
| --- | --- | --- |
| `/` (root) | Clickable prototype of the customer and technician apps (admin approval is a simulated button) | The technician list comes from the backend; the rest is simulated |
| `backend/` | Node.js + Express REST API on MongoDB | Matching + reliability score working |
| `classifier/` | Python AI request classifier (D12) | Trained & evaluated |

## Run it

```bash
cd backend
npm install
npm test        # 18 tests: scores, matching, auth, requests, bookings, quotation rule
npm start       # open http://localhost:4000
./demo.sh       # in a second terminal: the whole flow, sign-in to completed job
```

Without `MONGO_URI` set, `npm start` runs an in-memory MongoDB filled with 6 demo technicians.
In the prototype, sign in (the demo number and code `4829` are filled in), describe a problem and
tap **Find technicians**: the ranked list and the reliability scores come from the backend.

## Backend: what works now (40% milestone)

Done: D04 authentication, D05 booking, D07 matching, D12 AI classification, plus the verification step of D03
and the quotation rule of D09 that booking depends on. `npm test` runs 18 tests.

| Endpoint | Who | What | SRS |
| --- | --- | --- | --- |
| `POST /api/auth/register`, `/login`, `GET /me` | anyone | Phone + password, bcrypt hash, JWT, one role per account | FR-AUTH |
| `POST /api/requests/classify` | customer | Asks the Python classifier; after 3 s or on error returns `null` so the customer picks by hand | FR-AI-01/03 |
| `POST /api/requests`, `GET /mine` | customer | Category, description, location, future time slot | FR-REQ |
| `GET /api/matches` | anyone | Verified, online, right trade, in range; ranked by match score | FR-MAT, FR-REL |
| `POST /api/bookings` | customer | Book a matched technician; no second active booking, no double booking in the same hour | FR-BOK |
| `PATCH /api/bookings/:id/status` | customer / technician | Confirmed → Assigned → OnTheWay → Arrived → ServiceStarted → Completed; each move logged as a StatusEvent | FR-TRK, BR-01, BR-05 |
| `POST /api/bookings/:id/quote`, `/quote/approve` | technician / customer | Itemised quote, total computed by the server; work cannot start before approval | FR-QUO, BR-02 |
| `GET /api/admin/technicians`, `PATCH .../verify` | admin | Verification queue; unverified technicians are never matched | FR-VER |

Demo accounts (password `sahelha123`): customer `01001234567`, admin `01000000000`, technicians `01110000000`–`01110000005`.

Database: `User`, `Technician`, `Request`, `Booking` (with embedded quotation), `StatusEvent` (append-only).

Not built yet: reviews, history, notifications, chat, complaints, admin dashboard UI. The prototype UI still
simulates sign-in and booking; only "Find technicians" calls the backend.

## Classifier

```bash
cd classifier
pip install scikit-learn pandas joblib matplotlib
python train.py   # compares 4 models, writes results/metrics.json + confusion_matrix.png, saves model.joblib
python serve.py   # http://127.0.0.1:5001/classify (retrain first if your scikit-learn version differs)
```

Data: 120 team-written requests for the six SRS categories (20 per category, half Egyptian Arabic,
half English) in `data/requests.csv`. This is a small seed set, not real user data, so the scores below are a baseline.

| Model (TF-IDF char 2–5 n-grams) | Accuracy | Macro P | Macro R | Macro F1 | 5-fold CV F1 |
| --- | --- | --- | --- | --- | --- |
| Majority baseline | 0.17 | 0.03 | 0.17 | 0.05 | 0.05 |
| Multinomial Naive Bayes | 0.43 | 0.42 | 0.43 | 0.41 | 0.53 ± 0.14 |
| Logistic Regression | 0.53 | 0.55 | 0.53 | 0.53 | 0.60 ± 0.13 |
| **Linear SVM (selected)** | 0.47 | 0.46 | 0.47 | 0.45 | **0.60 ± 0.14** |

Hold-out test set: 30 requests (5 per class). Model chosen by cross-validated macro F1;
Logistic Regression is almost tied and does better on the hold-out set.
