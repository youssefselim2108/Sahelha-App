# Sahelha

Smart home services & maintenance platform for Egypt. Graduation Project, ESLSCA University.

| Folder | What | Status |
| --- | --- | --- |
| `/` (root) | Web app with three phones side by side: customer, technician and admin | Every screen reads and writes the API |
| `backend/` | Node.js + Express REST API on MongoDB | 27 tests |
| `classifier/` | Python AI request classifier (D12) | Trained & evaluated |

## Run it

```bash
cd backend
npm install
npm test        # 27 tests
npm start       # open http://localhost:4000
./demo.sh       # in a second terminal: the API flow with curl, sign-in to completed job
```

Without `MONGO_URI` set, `npm start` runs an in-memory MongoDB filled with demo data, so everything resets on restart.
Start the classifier too (see below) to get AI category suggestions; without it the customer picks the service by hand.

Demo accounts (password `sahelha123`): customer `01001234567`, admin `01000000000`,
technicians `01110000000` (Ahmed, AC) to `01110000005`. A full run: book Ahmed in Customer view, switch to
Technician view and accept, drive, arrive, add a before photo, quote; approve in Customer view; start, add an after
photo, complete; pay and rate in Customer view. New technicians send ID photos and wait for the Admin view.

## What works

| Area | Endpoints | SRS |
| --- | --- | --- |
| Accounts | `POST /api/auth/register`, `/login`, `GET /me` (bcrypt, JWT, one role per account) | FR-AUTH |
| Verification | `POST /api/technicians/me/documents`; admin `GET /api/admin/technicians`, `.../documents`, `PATCH .../verify` | FR-VER |
| Request + AI | `POST /api/requests/classify` (3 s timeout, `null` when unsure or down), `POST /api/requests` | FR-REQ, FR-AI |
| Matching | `GET /api/matches?category&lat&lng&sort`, `GET /api/technicians/:id` with reviews | FR-MAT, FR-REL |
| Booking | `POST /api/bookings`, `PATCH /:id/status` (BR-01, BR-05), `PATCH /:id/slot` (reschedule); a technician who declined is not offered the same request again | FR-BOK, FR-TRK |
| Quotation | `POST /:id/quote`, `/quote/approve`, `/quote/reject`; versions; no start before approval (BR-02) | FR-QUO |
| Payment + invoice | `POST /:id/pay`: cash after the job (C4), invoice number, 30-day warranty | FR-QUO |
| Job record | `POST/GET /:id/photos` (before at Arrived, after while working), `GET /api/bookings/history` | FR-HIS |
| Reviews | `POST /:id/review`: one per completed booking, updates rating and reliability inputs | FR-REV |
| Notifications | `GET /api/notifications`, `POST /read`: every booking change alerts the other side; the apps poll every 4 s | FR-NOT |
| Chat | `GET/POST /:id/messages` while the job is active | FR-MSG |
| Admin | `GET /api/admin/bookings`, `/stats`; technician online/offline `PATCH /api/technicians/me` | FR-ADM (part) |

Database: `User`, `Technician`, `Request`, `Booking` (quotation, photos, payment embedded), `StatusEvent` (append-only),
`Review`, `Message`, `Notification`.

Not built yet: web push (alerts are in-app only), Google Maps (area centres and straight-line distance stand in),
complaints (FR-CMP), review moderation and weight settings for the admin, online payment.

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
