#!/usr/bin/env bash
# Demo of the API with curl. Start the API first (npm start), optionally the AI service (see README), then: ./demo.sh
set -euo pipefail
API=${API:-http://localhost:4000/api}
j() { python3 -c "import sys,json;d=json.load(sys.stdin);print($1)"; }
post() { curl -s -X "$1" "$API$2" -H 'Content-Type: application/json' ${3:+-H "Authorization: Bearer $3"} ${4:+-d "$4"}; }
step() { printf '\n\033[1;36m%s\033[0m\n' "$*"; }

step "1. Customer and technician sign in (D04)"
CUST=$(post POST /auth/login '' '{"phone":"01001234567","password":"sahelha123"}' | j "d['token']")
TECH=$(post POST /auth/login '' '{"phone":"01110000000","password":"sahelha123"}' | j "d['token']")
echo "Nour (customer) and Ahmed Salah (technician) have JWTs"

step "2. AI suggests a category (D12)"
post POST /requests/classify "$CUST" '{"text":"Water is dripping from my AC indoor unit"}'; echo

step "3. Customer confirms and creates the request (D05)"
SLOT=$(python3 -c "import datetime;print((datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(days=1)).isoformat())")
REQ=$(post POST /requests "$CUST" "{\"category\":\"ac\",\"description\":\"AC leaking water\",\"lat\":29.9602,\"lng\":31.2569,\"slot\":\"$SLOT\"}" | j "d['_id']")
echo "request $REQ"

step "4a. AI recommendation: urgent, 300 EGP (fixed weights if the AI service is off)"
post POST /matches/recommend "$CUST" '{"text":"AC leaking water","category":"ac","lat":29.9602,"lng":31.2569,"urgency":"urgent","budget":300}' |
  j "d['method'] + '\n' + '\n'.join(f\"{c['matchScore']:>3}  {c['name']:<16} {'; '.join(c.get('reasons') or [])}\" for c in d['candidates'])"

step "4b. All eligible technicians, fixed weights (D07)"
MATCH=$(curl -s "$API/matches?category=ac&lat=29.9602&lng=31.2569")
echo "$MATCH" | j "'\n'.join(f\"{c['matchScore']:>3}  {c['name']:<16} reliability {c['reliability'] or 'New'}  {c['distanceKm']} km  {c['diagnosticFee']} EGP\" for c in d['candidates'])"
AHMED=$(echo "$MATCH" | j "[c['id'] for c in d['candidates'] if c['name']=='Ahmed Salah'][0]")

step "5. Book Ahmed Salah"
B=$(post POST /bookings "$CUST" "{\"requestId\":\"$REQ\",\"technicianId\":\"$AHMED\"}" | j "d['_id']")
echo "booking $B: Confirmed"

move() { post PATCH "/bookings/$B/status" "$1" "{\"to\":\"$2\"}" | j "d.get('status') or d.get('error')"; }
step "6. Illegal jump Confirmed -> Completed (BR-01)"; move "$TECH" Completed
step "7. Technician: Assigned, OnTheWay, Arrived"; for s in Assigned OnTheWay Arrived; do move "$TECH" $s; done
step "8. Start without approved quote (BR-02)"; move "$TECH" ServiceStarted
step "9. Quote 180 + 350, customer approves"
post POST "/bookings/$B/quote" "$TECH" '{"items":[{"label":"Diagnostic fee","amount":180},{"label":"Drain cleaning","amount":350}]}' | j "'total ' + str(d['quote']['total']) + ' EGP'"
post POST "/bookings/$B/quote/approve" "$CUST" | j "'approved: ' + str(d['quote']['approved'])"
step "10. Start, try to cancel (BR-05), complete"
move "$TECH" ServiceStarted; move "$CUST" Cancelled; move "$TECH" Completed
step "11. Status history"
post GET "/bookings/$B" "$CUST" | j "'  ->  '.join(e['to'] for e in d['events'])"
