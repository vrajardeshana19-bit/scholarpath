#!/usr/bin/env bash
set -euo pipefail

FRONTEND_URL="${1:-http://localhost:5173}"
BACKEND_URL="${2:-http://localhost:3001}"

echo "Checking backend health at ${BACKEND_URL}/health..."
curl -fsS "${BACKEND_URL}/health" | head -c 300
echo ""

echo "Checking frontend at ${FRONTEND_URL}..."
curl -fsSI "${FRONTEND_URL}" | head -n 5

echo "Smoke check passed."
