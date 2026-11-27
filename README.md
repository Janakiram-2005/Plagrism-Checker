# CodeJudge AI — AI Code Plagiarism Checker & Clean Rewriter

A private, local-only full-stack **AI Code Plagiarism Checker** and **Evaluator–Optimizer Clean Code Rewriter** powered by Google Vertex AI (`gemini-4-hydrogen`), local style heuristics, structural fingerprinting, and sandboxed I/O verification.

Paste source code into the editor to run a hybrid AI-plagiarism audit with line-level diagnostics, or generate a plagiarism-free, compact, human-idiomatic rewrite (up to 3 adaptive retries against a configurable risk threshold).

---

## Key Features

- **Strict Hybrid Plagiarism Audit (`Check Code`)**
  - Combines stateless **Vertex AI forensic evaluation** (75%) with **local AST/regex style heuristics** (25%).
  - Detects AI generation tells: elevated comment-to-code ratios, textbook docstrings, `Step 1 / Complexity` banners, uniform multi-word enterprise naming, defensive boilerplate, and ChatGPT-style blank-line paragraphing.
  - Highlights flagged lines directly inside the Monaco Editor (`high` in red, `medium` in amber) with hover explanations and click-to-focus navigation.
- **3-Retry Evaluator–Optimizer Rewriter (`Regenerate Clean` & `Retry Better`)**
  - Rewrites flagged code into a compact, human-idiomatic version (`60%` fresh stateless AI audit + `20%` local style score + `20%` structural similarity).
  - Enforces **compact formatting** (2-space indentation, zero blank lines inside functions/loops, tight expression spacing) via a token-aware post-processor.
  - Supports **Retry Better** to run additional rounds seeded against prior attempts for even lower risk scores.
  - Includes a cooperative **Cancel** control (`POST /api/cancel` + `AbortController`) to stop in-flight runs immediately.
- **Anti-Drift & Sandboxed Equivalence Gate**
  - Extracts a locked **Problem Contract** (algorithm, I/O layout, constraints, and test inputs) to prevent logic or topic drift across retries.
  - Runs syntactic completeness checks across all languages and executes candidate vs original code in isolated local sandboxes (where local runtimes like Python and Node.js are available).
- **Structural Similarity Fingerprinting**
  - Blends normalized `difflib.SequenceMatcher` with order-independent **5-gram token Jaccard similarity** after stripping comments and normalizing identifiers—preventing variable renaming or function reordering from bypassing detection.
- **Question Upload & Direct Code Synthesis (`Solve Question`)**
  - Upload `.txt`, `.md`, `.pdf`, or problem screenshot images (`.png`, `.jpg`, `.webp`) to lock constraints or synthesize a complete, runnable, low-risk solution directly from the prompt and verify sample test cases.
- **Persistent Risk Threshold (`Save`)**
  - Configurable `Max Risk` slider (`10%–60%`, default `30%`) with local `Save` persistence across browser reloads.
- **Local-Only Architecture**
  - Runs strictly on `localhost` with zero user accounts, zero external databases, and local service-account authentication (`backend/vertex-api-key.json`).

---

## Tech Stack

- **Backend:** Python, Flask, `flask-cors`, `google-genai`, `google-auth`, `python-dotenv`, `pydantic`
- **Frontend:** React, Vite, Tailwind CSS, `@monaco-editor/react`, `lucide-react`
- **Supported Languages:** C++, Python, Java, JavaScript, C

---

## Project Structure

```text
Plagrism-Checker/
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example          # GOOGLE_CLOUD_LOCATION=global, MODEL_NAME=gemini-4-hydrogen
│   ├── requirements.txt
│   ├── app.py                # Flask API, SSE streams, and Evaluator–Optimizer loop
│   ├── heuristics.py         # Local AI style scoring, 5-gram diff, and compact formatter
│   ├── sandbox.py            # Completeness validator and isolated test execution
│   └── vertex_client.py      # Stateless Vertex AI client using vertex-api-key.json
└── frontend/
    ├── vite.config.js        # Proxies /api -> http://localhost:5000
    ├── package.json
    └── src/
        ├── App.jsx
        └── components/
            ├── TopBar.jsx
            ├── CodePanes.jsx
            └── AuditPanel.jsx
```

---

## Local Setup

### 1. Prerequisites
- Python 3.11+
- Node.js 18+ and npm
- A Google Cloud service account JSON key with **Vertex AI User** permissions

### 2. Backend Setup

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

Configure environment variables and credentials:
1. Copy `backend/.env.example` to `backend/.env` (uses `GOOGLE_CLOUD_LOCATION=global` and `MODEL_NAME=gemini-4-hydrogen` by default).
2. Place your GCP service account JSON file at `backend/vertex-api-key.json`.

> **Note:** Both `backend/vertex-api-key.json` and `backend/.env` are excluded via `.gitignore`. The Flask server starts cleanly even before the key file is placed and reports key readiness via `/api/health`.

### 3. Frontend Setup

```powershell
cd frontend
npm install
```

---

## Running Locally

Start the backend and frontend in two terminals:

**Terminal 1 — Backend (`http://127.0.0.1:5000`):**
```powershell
cd backend
.venv\Scripts\python.exe app.py
```

**Terminal 2 — Frontend (`http://localhost:5173`):**
```powershell
cd frontend
npm run dev
```

Open **`http://localhost:5173`** in your browser.

---

## API Overview

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/health` | `GET` | Checks server status, `vertex-api-key.json` validity, local runtimes, and optional `?probe=1` live API check |
| `/api/audit` / `/api/audit/stream` | `POST` | Runs the strict hybrid plagiarism audit only |
| `/api/regenerate` / `/api/regenerate/stream` | `POST` | Runs up to 3 Evaluator–Optimizer rewrites with equivalence and topic checks |
| `/api/solve-from-question` / `/stream` | `POST` | Synthesizes and verifies a clean solution directly from pasted or uploaded question files |
| `/api/extract-question` | `POST` | Extracts problem text and locked contract from uploaded `.txt`, `.md`, `.pdf`, or image files |
| `/api/judge` / `/api/judge/stream` | `POST` | Runs full end-to-end audit + 3-retry clean rewrite pipeline |
| `/api/cancel` | `POST` | Cooperatively cancels an active streaming request by `request_id` |
