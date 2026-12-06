<div align="center">

# 🎓 ScholarPath

### From Eligibility to Action — Deterministic Scholarship & Government Scheme Matcher

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Visit-brightgreen?style=for-the-badge)](https://YOUR-LIVE-DEMO-URL)
[![GitHub](https://img.shields.io/badge/GitHub-Repository-181717?style=for-the-badge&logo=github)](https://github.com/YOUR-ORG/ScholarPath)

![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-Frontend-646CFF?logo=vite&logoColor=white)
![Node](https://img.shields.io/badge/Node.js-%E2%89%A520-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-API-000000?logo=express)
![Tailwind](https://img.shields.io/badge/Tailwind-CSS-06B6D4?logo=tailwindcss&logoColor=white)
![Tests](https://img.shields.io/badge/Tests-Vitest%20%2B%20Supertest-6E9F18?logo=vitest&logoColor=white)

</div>

---

> **Disclaimer:** ScholarPath provides a **preliminary assessment** only. Final eligibility is always determined by the respective offering authority.

## 📖 Table of Contents

1. [About](#-about)
2. [Key Features](#-key-features)
3. [Team](#-team)
4. [Architecture](#-monorepo-architecture)
5. [Tech Stack](#-tech-stack)
6. [Getting Started](#-getting-started)
7. [Configuration](#-configuration)
8. [API Reference](#-api-reference)
9. [How It Works](#-how-it-works)
10. [Testing & Verification](#-testing--verification)
11. [Demo Mode vs Production Mode](#-demo-mode-vs-production-mode)
12. [Deployment](#-deployment)
13. [Troubleshooting](#-troubleshooting)
14. [Contributing](#-contributing)

---

## 🧭 About

Students in India often miss scholarships and welfare schemes they qualify for because the information is scattered, the rules are complex, and deadlines are tight. **ScholarPath** helps students:

- **Discover** scholarships and government schemes they qualify for
- **Understand** why they qualify, or exactly what is missing
- **Avoid** incompatible scheme combinations
- **Plan** document procurement backward from official deadlines

Eligibility is decided by a **pure, deterministic TypeScript rule engine**, so every result is reproducible and explainable. AI (Gemini) is used only to *explain* results in plain language, never to decide them.

---

## ✨ Key Features

| Feature | Endpoint(s) | Description |
|---|---|---|
| ⚡ **Quick Check** | `POST /quick-check` | Instant 30-second eligibility estimate from state, education level, course, category, and annual income. No sign-up required. |
| 🔎 **Scheme Explorer** | `GET /schemes`, `GET /schemes/:slug` | Search and filter 13+ structured central and state scholarship datasets, with trust scores and source citations. |
| ⚖️ **Side-by-Side Comparison** | `GET /compare` | Compare 2–3 schemes across benefit amounts, key eligibility rules, required documents, deadlines, and conflict warnings. |
| 🗓️ **Backwards Deadline Planner** | `GET /plan` | Reverse-schedules certificate procurement from portal deadlines with urgency indicators (see below). |
| 🛫 **Pre-Flight & Conflict Checks** | `POST /preflight/:slug`, `GET /conflicts` | Surfaces common rejection risks (Aadhaar-bank seeding, name/DOB mismatch, expired income certificate) and recommends non-conflicting scheme stacks (`bestStack`). |
| 📌 **Saved Schemes & Application Tracker** | `GET/POST/DELETE /saved`, `GET/PUT /applications` | Bookmark schemes with preparation statuses and track applications from *Submitted* through *Payment* with append-only stage history. |
| 🤖 **Grounded AI Explanations** | `POST /eligibility/explain` | Optional Gemini-powered plain-language summaries with an **answer guard** and a **deterministic fallback** when no API key is configured. |

### Deadline urgency indicators

| Color | Meaning |
|---|---|
| 🔴 Red | 7 days or fewer remaining |
| 🟠 Amber | 30 days or fewer remaining |
| 🟢 Green | More than 30 days remaining |

---

## 👥 Team

| Name | Role |
|---|---|
| **Yuktha P** | Team Member |
| **Saksham Sharma** | Team Member |
| **Vraj Ardeshana** | Team Member |

> Add specific responsibilities (for example frontend, backend, engine, data) next to each name if you want them shown here.

---

## 🏗️ Monorepo Architecture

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

The project uses **npm workspaces**, so one `npm ci` at the root installs everything.

```text
┌──────────────┐   HTTP (X-Demo-User-Id / auth)   ┌──────────────────┐
│   Frontend   │ ───────────────────────────────▶ │  Backend (3001)  │
│ React + Vite │ ◀─────────────────────────────── │ Express + Zod    │
└──────────────┘                                  └───────┬──────────┘
                                                          │
                       ┌──────────────────────┬───────────┴───────────┐
                       ▼                      ▼                       ▼
              @scholarpath/engine     @scholarpath/ai          PostgreSQL / in-memory
              (deterministic rules)   (Gemini + guard +        (in-memory in demo mode)
                                       fallback)
                       ▲
                       │
                 data/schemes/*.json
```

---

## 🧰 Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, React Router |
| **Backend** | Node.js 20+, Express, Zod, PostgreSQL (`pg`) with automatic in-memory fallback in `AUTH_MODE=demo` |
| **Rule Engine** | Pure TypeScript (`@scholarpath/engine`) |
| **AI Layer** | Gemini API (`@scholarpath/ai`) with answer guard and deterministic fallback |
| **Testing & CI** | Vitest, Supertest, ESLint, GitHub Actions (`.github/workflows/backend-ci.yml`) |
| **Deployment** | Render (backend), Vercel (frontend) |

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** >= 20.0.0 and **npm**
- *(Optional)* **PostgreSQL**, needed only for `AUTH_MODE=production`. Not required for `AUTH_MODE=demo`.
- A terminal. On Windows, use **Git Bash**. The commands below also work on macOS and Linux.

### 1. Clone and install

```bash
git clone https://github.com/YOUR-ORG/ScholarPath.git
cd ScholarPath
npm ci
```

### 2. Configure the frontend environment

```bash
cp frontend/.env.example frontend/.env
```

Or create `frontend/.env` manually:

```env
VITE_API_BASE_URL=http://localhost:3001/api/v1
VITE_ENABLE_DEMO_MODE=true
```

### 3. Start the backend (demo mode, port 3001)

```bash
AUTH_MODE=demo npm --workspace=backend run dev
```

### 4. Start the frontend (port 5173)

In a **second** terminal:

```bash
npm --workspace=frontend run dev
```

Open **http://localhost:5173** in your browser.

---

## ⚙️ Configuration

### Frontend (`frontend/.env`, gitignored)

| Variable | Example | Description |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:3001/api/v1` | Base URL of the backend API. In production, point this to the Render backend. |
| `VITE_ENABLE_DEMO_MODE` | `true` | When `true`, the API client attaches the `X-Demo-User-Id` header to requests. |

### Backend

| Variable | Example | Description |
|---|---|---|
| `AUTH_MODE` | `demo` or `production` | `demo` uses a demo-header session and an in-memory store when PostgreSQL is unavailable. `production` requires PostgreSQL. |
| Gemini API key | *(see backend env example)* | Optional. Enables Gemini explanations. Without it, `/eligibility/explain` uses the deterministic fallback. |
| PostgreSQL connection settings | *(see backend env example)* | Required only in `production` mode. |

> Never commit `.env` files or secrets.

---

## 📡 API Reference

All routes are served under `/api/v1` (for example `http://localhost:3001/api/v1/schemes`).

### Auth and profile

| Method | Route | Description |
|---|---|---|
| `POST` | `/auth/session` | Creates a session. In demo mode, uses the `X-Demo-User-Id` header. |
| `PUT` | `/profile` | Create or update the student profile. |

### Discovery and comparison

| Method | Route | Description |
|---|---|---|
| `POST` | `/quick-check` | 30-second eligibility estimate with no sign-up. |
| `GET` | `/schemes` | List, search, and filter schemes (supports `limit`). |
| `GET` | `/schemes/:slug` | Full details for one scheme. |
| `GET` | `/compare` | Compare 2–3 schemes side by side. |

### Eligibility and AI

| Method | Route | Description |
|---|---|---|
| `POST` | `/eligibility/evaluate` | Run the deterministic engine against the profile. |
| `POST` | `/eligibility/explain` | Plain-language explanation (Gemini or deterministic fallback). |

### Planning and risk checks

| Method | Route | Description |
|---|---|---|
| `GET` | `/plan` | Backwards deadline planner. |
| `POST` | `/preflight/:slug` | Pre-flight rejection-risk check for a scheme. |
| `GET` | `/conflicts` | Scheme conflicts and recommended `bestStack`. |

### Saved schemes and applications

| Method | Route | Description |
|---|---|---|
| `GET` / `POST` / `DELETE` | `/saved` | List, bookmark, and remove saved schemes. |
| `GET` / `PUT` | `/applications` | Read and update application tracking. |

### Health

| Method | Route | Description |
|---|---|---|
| `GET` | `/health` | Backend health. Returns `503` when PostgreSQL is not running (see [Troubleshooting](#-troubleshooting)). |

---

## 🧠 How It Works

1. **Data layer:** Every scheme is a canonical JSON file in `data/schemes/`, with eligibility rules, documents, deadlines, trust score, and source citations. Scheme conflicts live in `data/conflicts.json`.
2. **Rule engine:** `@scholarpath/engine` evaluates a student profile against scheme rules deterministically. The same input always gives the same output. Golden tests in `tests/` lock the behavior per scheme.
3. **AI explanations:** `@scholarpath/ai` sends the engine's verdict to Gemini to produce a friendly summary. An **answer guard** checks the output against the engine's result, and a **deterministic fallback** is used if there is no API key or the guard rejects the answer.
4. **Planner and pre-flight:** The planner works backward from portal deadlines to schedule certificate procurement. Pre-flight checks flag common rejection causes before the student applies.
5. **Tracker:** Saved schemes and applications keep an append-only stage history, from *Submitted* through *Payment*.

---

## 🧪 Testing & Verification

```bash
npm run typecheck                 # Build engine & ai, typecheck backend
npm run test:all                  # Root (141), backend (102), and frontend (26) tests
npm --workspace=frontend run typecheck
npm --workspace=frontend run test
npm --workspace=frontend run build
npm run data:check                # Validate all scheme JSONs in data/schemes/
bash scripts/smoke.sh             # Smoke-check local frontend & backend /health
```

| Suite | Tool | Count |
|---|---|---|
| Root (engine and golden tests) | Vitest | 141 |
| Backend | Vitest + Supertest | 102 |
| Frontend | Vitest | 26 |

CI runs through GitHub Actions in `.github/workflows/backend-ci.yml`.

---

## 🔐 Demo Mode vs Production Mode

| | `AUTH_MODE=demo` | `AUTH_MODE=production` |
|---|---|---|
| Authentication | Demo header (`X-Demo-User-Id`), not real authentication | Real authentication |
| Storage | PostgreSQL if available, otherwise in-memory fallback | PostgreSQL required |
| Persistence | In-memory data is lost on restart | Persistent |
| Best for | Local development, demos, submissions | Real deployments |

When the backend is offline, the frontend's `login()` and `register()` fall back to a local session so the UI does not crash.

---

## ☁️ Deployment

Full step-by-step instructions are in [`DEPLOY.md`](./DEPLOY.md).

- **Backend (Render):** configured via `render.yaml`. Build: `npm ci && npm run build`. Start: `npm --workspace=backend run start`. Health check: `/health`.
- **Frontend (Vercel):** configured via `frontend/vercel.json` with SPA rewrites to `/index.html`. Set `VITE_API_BASE_URL` to the Render backend URL.

---

## 🛠️ Troubleshooting

| Problem | Cause | Fix |
|---|---|---|
| `GET /health` returns `503` | PostgreSQL is not running locally | Expected in demo mode. API routes still work through the in-memory fallback. Start PostgreSQL if you need persistence. |
| Frontend shows network errors | Backend not running or wrong port | Start the backend on port `3001` and check `VITE_API_BASE_URL` in `frontend/.env`. |
| Env changes have no effect | Vite reads `.env` at startup | Restart `npm --workspace=frontend run dev`. |
| Data disappears after restart | In-memory fallback is not persistent | Run with PostgreSQL in `production` mode. |
| `npm ci` fails | Wrong Node version | Use Node.js >= 20. |

---

## 🤝 Contributing

1. Create a feature branch from `main`.
2. Make your changes, then run `npm run typecheck` and `npm run test:all`.
3. Run `npm run data:check` if you touched anything in `data/schemes/`.
4. Open a pull request with a clear description.

---

## 👥 Authors

Built by **Yuktha P**, **Saksham Sharma**, and **Vraj Ardeshana**.

<div align="center">

*ScholarPath: helping every student find the support they deserve.*

</div>
