#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-http://localhost:3001/api/v1}"
DEMO_USER="${DEMO_USER:-demo-student-001}"

echo "Waiting for backend at ${BASE_URL}..."
READY=0
for i in $(seq 1 20); do
  if curl -fsS "${BASE_URL}/schemes?limit=1" >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 1
done

if [ "$READY" -ne 1 ]; then
  echo "ERROR: Backend did not become ready at ${BASE_URL} within 20s" >&2
  exit 1
fi

echo "1/5 POST /auth/session"
curl -fsS -X POST "${BASE_URL}/auth/session" \
  -H "Content-Type: application/json" \
  -H "X-Demo-User-Id: ${DEMO_USER}" \
  -d '{}' >/dev/null

echo "2/5 PUT /profile"
curl -fsS -X PUT "${BASE_URL}/profile" \
  -H "Content-Type: application/json" \
  -H "X-Demo-User-Id: ${DEMO_USER}" \
  -d '{"fullName":"Test Student","domicileState":"Karnataka","category":"SC","educationLevel":"undergraduate","annualFamilyIncome":180000,"academicPercentage":82}' >/dev/null

echo "3/5 GET /schemes"
curl -fsS "${BASE_URL}/schemes?limit=3" -H "X-Demo-User-Id: ${DEMO_USER}" >/dev/null

echo "4/5 POST /eligibility/evaluate"
curl -fsS -X POST "${BASE_URL}/eligibility/evaluate" \
  -H "Content-Type: application/json" \
  -H "X-Demo-User-Id: ${DEMO_USER}" \
  -d '{}' >/dev/null

echo "5/5 POST /eligibility/explain"
curl -fsS -X POST "${BASE_URL}/eligibility/explain" \
  -H "Content-Type: application/json" \
  -H "X-Demo-User-Id: ${DEMO_USER}" \
  -d '{"schemeSlug":"karnataka-ssp-post-matric","language":"en"}' >/dev/null

echo "E2E flow passed."
