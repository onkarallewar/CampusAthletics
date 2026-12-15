# Collegiate Athletics Super App MVP

A full-stack collegiate athletics operations and fan-experience super app built with **FastAPI**, **FastMCP**, **SQLite**, and **React (Vite + CSS)**, featuring human-in-the-loop (HITL) AI agents and deterministic operational workflows.

> **Demo Disclaimer:** This application uses illustrative demo data only. It does **not** issue official NCAA rulings or waivers, process real payments, or generate real event tickets. The 20-hour CARA threshold and all pricing/scheduling outputs are configurable demo workflows and must not be treated as official compliance determinations or production financial transactions.

---

## Implemented AI Agents

- **A1 Compliance Sentinel**
  - Tracks weekly Countable Athletically Related Activities (CARA) hours against a configurable **20-hour demo threshold**.
  - Routes threshold breaches into a **`HITL Pending`** Director approval/restriction workflow.
  - Records actions in a local **SQLite audit log**.
  - Supports **Gemini** compliance assessments with a clearly labelled **deterministic fallback** when `GEMINI_API_KEY` is unavailable or validation fails.

- **A2 AI Schedule Assistant**
  - Detects athlete commitment overlaps on **`2026-12-14`** across athletic and academic/team commitments.
  - Generates conflict-resolution alternatives via **Gemini** with a **deterministic fallback** slot generator.
  - Enforces **human approval** before persisting schedule updates.

- **A7 Dynamic Yield Pricing**
  - Calculates deterministic demand-based ticket pricing bounded strictly between each event's **`floor_price`** and **`ceiling_price`**.

- **A9 AI Fan Concierge (FastMCP)**
  - Exposes a Streamable HTTP **FastMCP** server mounted at **`/mcp/mcp`**.
  - Uses **Gemini function calling** across allowlisted read and analysis MCP tools only (excluding booking execution).

---

## Application Modes & Views

- **DI Enterprise / DII-III Turnkey Mode Toggle:** Switch between full-scale Division I Enterprise operations and streamlined Division II/III Turnkey configuration.
- **Staff Desktop & Mobile Mini-Apps Views:** Toggle between the athletic department Staff Desktop console and fan/athlete-facing Mobile Mini-Apps workflows.

---

## Local Development

### 1. Backend (FastAPI + FastMCP)

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Optional Gemini configuration (set in the backend shell before starting Uvicorn):

```powershell
$env:GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
$env:GEMINI_MODEL="gemini-2.5-flash"
```

### 2. Frontend (React + Vite)

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

---

## Verification & Testing

### Backend Tests (`pytest`)

```powershell
cd backend
pip install -r requirements-dev.txt
pytest -v
```

### Frontend Lint & Production Build

```powershell
cd frontend
npm run lint
npm run build
```

---

## Render Blueprint Deployment

This repository includes a root [`render.yaml`](./render.yaml) Blueprint defining:
1. **`collegiate-athletics-backend`** (`runtime: python`, `rootDir: backend`, health check `/api/health`)
2. **`collegiate-athletics-frontend`** (`runtime: static`, `rootDir: frontend`, SPA rewrite `/* -> /index.html`)

### Deployment Steps
1. Connect this repository in the Render Dashboard via **Blueprints** (`render.yaml`).
2. Deploy the backend first (or fill in the prompt values) and configure the required `sync: false` environment variables:
   - **`GEMINI_API_KEY`** *(backend)* — Your Google Gemini API key (optional if relying solely on deterministic fallbacks, recommended for live AI responses).
   - **`CORS_ORIGINS`** *(backend)* — Comma-separated allowed frontend origin(s), e.g. `https://collegiate-athletics-frontend.onrender.com`.
   - **`MCP_ALLOWED_HOSTS`** *(backend)* — Allowed host header(s) for FastMCP Streamable HTTP DNS-rebinding protection, e.g. `collegiate-athletics-backend.onrender.com`.
   - **`VITE_API_BASE_URL`** *(frontend)* — Public URL of the deployed backend service, e.g. `https://collegiate-athletics-backend.onrender.com`.
3. Trigger a frontend rebuild after updating `VITE_API_BASE_URL` so Vite bakes the backend URL into `dist/`.

---

## PWA & Google Play Store TWA Readiness

The frontend is structured for Progressive Web App (PWA) installation and **Trusted Web Activity (TWA)** packaging for the Google Play Store via a web app manifest (`manifest.json`), service worker (`sw.js`), and app icons (`icons`). Before submitting a TWA build via Bubblewrap or PWABuilder, serve the production bundle over HTTPS and verify `/.well-known/assetlinks.json` domain verification alongside your release signing key fingerprint.
