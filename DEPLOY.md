# ScholarPath Deployment Guide

> **Security Warning:** Never use `AUTH_MODE=demo` in production with real student data. Use `AUTH_MODE=production` with Firebase Auth and PostgreSQL.

## 1. Backend Deployment (Render)

1. Push your branch (`final/complete` or `main`) to GitHub.
2. In Render, click **New +** -> **Blueprint** (or **Web Service**) and connect `yukthaprakash/ScholarPath`.
3. Render will detect `render.yaml` with:
   - **Build Command:** `npm ci && npm run build`
   - **Start Command:** `npm --workspace=backend run start`
   - **Health Check Path:** `/health`
4. Set the required environment variables in Render:
   - `NODE_ENV=production`
   - `AUTH_MODE=production` (or `demo` only for temporary evaluator sandboxes with no real PII)
   - `DATABASE_URL` (PostgreSQL connection string, e.g. Supabase or Render Postgres)
   - `CORS_ORIGIN` (your Vercel frontend URL, e.g. `https://scholarpath.vercel.app`)
   - `GEMINI_API_KEY` (optional; deterministic fallback is used if omitted)
   - `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (required when `AUTH_MODE=production`)
5. Run database migrations and seed schemes:
   ```bash
   npm --workspace=backend run migrate
   npm run seed:schemes
   ```

## 2. Frontend Deployment (Vercel)

1. In Vercel, click **Add New...** -> **Project** and import `yukthaprakash/ScholarPath`.
2. Configure:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add environment variable:
   - `VITE_API_BASE_URL=https://<your-render-backend>.onrender.com/api/v1`
4. Deploy. `frontend/vercel.json` handles SPA routing rewrites to `/index.html`.

## 3. Smoke Test

```bash
bash scripts/smoke.sh https://<your-vercel-app>.vercel.app https://<your-render-backend>.onrender.com
```
