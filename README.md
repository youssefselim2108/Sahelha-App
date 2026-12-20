# Sahelha

Smart home services & maintenance platform for Egypt. Graduation Project, ESLSCA University.

| Folder | What | Status |
| --- | --- | --- |
| `/` (root) | Web app: customer and technician phones, and an admin website | Every screen reads and writes the API |
| `backend/` | Node.js + Express REST API on MongoDB | 35 tests |
| `ai/` | Python AI service: request category, skill matching, ranking with reasons (D12) | 22 tests |
| `docs/` | Report, dataset audit, papers, test report | |

## Run it

```bash
cd backend
npm install
npm test        # 35 tests
npm start       # open http://localhost:4000
./demo.sh       # in a second terminal: the API flow with curl, sign-in to completed job
```

Without `MONGO_URI` set, `npm start` runs an in-memory MongoDB filled with demo data, so everything resets on restart.
Start the AI service too (see below) for category suggestions and the top three. Without it the customer picks the service by hand and the ranking uses fixed weights.

Demo accounts (password `sahelha123`): customer `01001234567`, admin `01000000000`,
technicians `01110000000` (Ahmed, AC) to `01110000023`. A full run: book Ahmed in Customer view, switch to
Technician view and accept, drive, arrive, add a before photo, quote; approve in Customer view; start, add an after
photo, complete; pay and rate in Customer view. New technicians send ID photos and wait for the Admin view.

## What works

| Area | Endpoints | SRS |
| --- | --- | --- |
| Accounts | `POST /api/auth/register`, `/login`, `GET /me` (bcrypt, JWT, one role per account) | FR-AUTH |
| Verification | `POST /api/technicians/me/documents`; admin `GET /api/admin/technicians`, `.../documents`, `PATCH .../verify` | FR-VER |
| Request + AI | `POST /api/requests/classify` (3 s timeout, `null` when unsure or down), `POST /api/requests` | FR-REQ, FR-AI |
| Recommendation | `POST /api/matches/recommend` with the description, budget and urgency: top three with score and reasons, fixed weights if the AI service does not answer in 3 s | FR-MAT, FR-AI |
| Matching | `GET /api/matches?category&lat&lng&sort&urgency`, `GET /api/technicians/:id` with reviews | FR-MAT, FR-REL |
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

## AI service

```bash
cd ai
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn server:app --port 5001   # /classify and /rank; downloads the language model (about 470 MB) the first time
python -m pytest                 # 22 tests
python validate_data.py          # checks the CSV files
python evaluate.py               # rebuilds everything in results/
python demo.py                   # ten end-to-end scenarios
```

1. `classify.py` picks one of six categories from Arabic or English text (TF-IDF + linear SVM). If two categories are close it asks the customer.
2. `rank.py` drops technicians with the wrong trade, no verification, no free day or an area too far away.
3. `semantic.py` compares the description with each technician's skills (multilingual MiniLM, or TF-IDF if the model is missing).
4. `rank.py` scores the rest: 0.45 skills + 0.55 context, where context weighs reliability, rating, distance, price and experience differently for standard, urgent and budget requests. The weights are set by hand.
5. The top three come back with the skills and numbers that earned the score.

| Result | Value |
| --- | --- |
| Category, 18 held-out requests | accuracy 0.50, macro-F1 0.44 |
| Category, grouped 5-fold cross-validation | macro-F1 0.62 ± 0.10 |
| Ranking NDCG@5, 20 held-out requests | old fixed weights 0.77, hybrid 0.87, skills only 0.91 |

The requests and technicians are simulated and the relevance labels are drafts, so these numbers are provisional. Details are in [docs/report.md](docs/report.md).
