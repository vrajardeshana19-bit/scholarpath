# ScholarPath

**From Eligibility to Action — Deterministic Scholarship & Government Scheme Matcher**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-scholarpath.vercel.app-0f766e?style=for-the-badge)](https://scholarpath.vercel.app)
[![GitHub](https://img.shields.io/badge/GitHub-yukthaprakash%2FScholarPath-1e293b?style=for-the-badge&logo=github)](https://github.com/yukthaprakash/ScholarPath)

ScholarPath helps students discover scholarships and government welfare schemes they qualify for, understand *why* they qualify or what is missing, avoid incompatible scheme combinations, and plan document procurement backward from official deadlines.

> **Disclaimer:** Preliminary assessment. Final eligibility is determined by the respective offering authority.

---

## Key Features

- **Quick Check (`POST /quick-check`)**: Instant 30-second eligibility estimate from state, education level, course, category, and annual income—no sign-up required.
- **Scheme Explorer (`GET /schemes`, `GET /schemes/:slug`)**: Search and filter 13+ structured central and state scholarship datasets with trust scores and source citations.
- **Side-by-Side Comparison (`GET /compare`)**: Compare 2–3 schemes across benefit amounts, key eligibility rules, required documents, deadlines, and conflict warnings.
- **Backwards Deadline Planner (`GET /plan`)**: Reverse-schedules certificate procurement from portal deadlines with urgency indicators (`red` ≤ 7 days, `amber` ≤ 30 days, `green` > 30 days).
- **Pre-Flight & Conflict Checks (`POST /preflight/:slug`, `GET /conflicts`)**: Surfaces common rejection risks (Aadhaar-bank seeding, name/DOB mismatch, expired income certificate) and recommends non-conflicting scheme stacks (`bestStack`).
- **Saved Schemes & Application Tracker (`GET/POST/DELETE /saved`, `GET/PUT /applications`)**: Bookmark schemes with preparation statuses and track applications from `Submitted` through `Payment` with append-only stage history.
- **Grounded AI Explanations (`POST /eligibility/explain`)**: Optional Gemini-powered plain-language summaries with an answer guard and deterministic fallback when no API key is configured.

---

## Monorepo Architecture

```text
ScholarPath/
├── engine/          # Pure TypeScript deterministic rule engine (@scholarpath/engine)
├── ai/              # Gemini explanation layer, answer guard & fallback (@scholarpath/ai)
├── backend/         # Express + TypeScript REST API, PostgreSQL + demo in-memory fallback
├── frontend/        # React 18 + TypeScript + Vite + Tailwind CSS SPA
├── data/            # Canonical scheme JSONs (data/schemes/), conflicts.json, guides
├── tests/           # Golden tests per scheme
├── docs/            # Integration docs, handoffs, and progress tracking
└── scripts/         # Smoke test script (scripts/smoke.sh)
```

### Tech Stack
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router
- **Backend:** Node.js 20+, Express, Zod, PostgreSQL (`pg`) with automatic in-memory fallback in `AUTH_MODE=demo`
- **Rule Engine & AI:** Pure TypeScript (`@scholarpath/engine`), Gemini API (`@scholarpath/ai`) with deterministic fallback
- **Testing & CI:** Vitest, Supertest, ESLint, GitHub Actions (`.github/workflows/backend-ci.yml`)

---

## Local Development

### Prerequisites
- **Node.js** `>= 20.0.0` and **npm**
- *(Optional)* PostgreSQL if running in `AUTH_MODE=production`; not required for `AUTH_MODE=demo`

### 1. Install Dependencies
```bash
npm ci
```

### 2. Start Backend (Demo Mode, Port `3001`)
```bash
# PowerShell
$env:AUTH_MODE="demo"; npm --workspace=backend run dev

# Bash / macOS / Linux
AUTH_MODE=demo npm --workspace=backend run dev
```

### 3. Start Frontend (Port `5173`)
In a second terminal:
```bash
npm --workspace=frontend run dev
```
Open **http://localhost:5173** in your browser.

### 4. Run Verification Checks
```bash
npm run typecheck                 # Build engine & ai, typecheck backend
npm run test:all                  # Run root (141), backend (102), and frontend (26) tests
npm --workspace=frontend run build
npm run data:check                # Validate all scheme JSONs in data/schemes/
bash scripts/smoke.sh             # Smoke-check local frontend & backend /health
```

---

## Deployment

Full step-by-step deployment instructions are in **[DEPLOY.md](DEPLOY.md)**.

- **Backend (Render):** Configured via [`render.yaml`](render.yaml) (`npm ci && npm run build`, start `npm --workspace=backend run start`, health check `/health`).
- **Frontend (Vercel):** Configured via [`frontend/vercel.json`](frontend/vercel.json) with SPA rewrites to `/index.html` and `VITE_API_BASE_URL` pointing to the Render backend.
