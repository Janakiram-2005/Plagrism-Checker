# PlagRemover AI — Friends-Only AI Code Plagiarism Remover & Rewriter

A private **AI Code Plagiarism Checker & Clean Rewriter** powered by Google Vertex AI (`gemini-4-hydrogen`), local AST/style heuristics, 5-gram structural fingerprinting, sandboxed I/O equivalence verification, and invite-only **Google Sign-In + Admin Access Management** ready for **Google Cloud Run**.

---

## Key Features

- **Friends-Only Google Sign-In & Admin Access Manager**
  - Cryptographically verifies Google Sign-In ID tokens (`google-auth`) and checks an Admin-managed allowlist before granting `HttpOnly` signed session cookies.
  - **Admin Panel (`/admin`):** Open `/admin` directly in the browser URL or click the **Admin** tab in the top bar (visible only to `ADMIN_EMAIL`) to grant access by Gmail, approve or dismiss pending access requests, pause/enable friends, adjust daily Vertex API run quotas, and track daily usage.
  - **Persistent Allowlist Storage:** Supports **Google Cloud Storage** (`ALLOWLIST_GCS_BUCKET`) on Cloud Run or local JSON (`backend/data/allowlist.json`) during local development.
- **Hybrid AI Plagiarism Scan (`Check Plag`)**
  - Combines stateless Vertex AI evaluation (75%) with local style heuristics (25%) to flag docstrings, `Step 1` comments, defensive boilerplate, verbose naming, and ChatGPT-style blank-line paragraphing directly inside Monaco Editor.
- **3-Retry Clean Rewriter (`Remove Plag` & `Retry Better`)**
  - Rewrites code into a compact, human-idiomatic implementation (2-space indentation, zero blank lines inside functions/loops, tight contest spacing) with cooperative **Cancel** and side-by-side **Diff** view (`Monaco DiffEditor`).
- **Anti-Drift & Sandboxed I/O Equivalence Gate**
  - Locks an immutable **Problem Contract**, checks syntactic completeness, prevents retry oscillation via **5-gram + SequenceMatcher** fingerprinting, and verifies outputs across sample/adversarial inputs in isolated local sandboxes (`Python`, `Node.js`, `C++`, `C`).
- **Question Upload & Direct Code Synthesis (`Solve Question`)**
  - Upload `.txt`, `.md`, `.pdf`, or problem screenshots (`.png`, `.jpg`, `.webp`) to extract constraints or synthesize a complete, runnable, low-risk solution verified against sample tests.

---

## Project Structure

```text
Plagrism-Checker/
├── .gitignore
├── .dockerignore
├── Dockerfile                # Multi-stage Vite build + Python/Node/g++ Cloud Run runtime
├── README.md
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── app.py                # Flask API, Auth/Admin routes, SPA serving, SSE pipelines
│   ├── auth_store.py         # Google ID token verification, HMAC cookies, allowlist/quotas
│   ├── heuristics.py         # Local style tells, 5-gram diff, and compact formatter
│   ├── sandbox.py            # Completeness validator and isolated code runner
│   └── vertex_client.py      # Stateless Vertex AI client (key file, env JSON, or Cloud Run ADC)
└── frontend/
    ├── vite.config.js
    ├── package.json
    └── src/
        ├── App.jsx
        └── components/
            ├── AuthGate.jsx
            ├── AdminPanel.jsx
            ├── TopBar.jsx
            ├── CodePanes.jsx
            └── AuditPanel.jsx
```

---

## Local Development

```powershell
# Terminal 1 — Backend (http://127.0.0.1:5000)
cd backend
.venv\Scripts\activate
pip install -r requirements.txt
python app.py

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

- Copy `backend/.env.example` to `backend/.env` (`GOOGLE_CLOUD_LOCATION=global`, `MODEL_NAME=gemini-4-hydrogen`).
- Place your GCP service account key at `backend/vertex-api-key.json` (gitignored).
- When `GOOGLE_CLIENT_ID` is unset on `localhost`, local preview runs in `Local Dev` admin mode so you can inspect both the Rewriter and Admin tabs immediately; setting `GOOGLE_CLIENT_ID` enables Google Sign-In locally too.

---

## Deploying to Google Cloud Run

1. **Create a Google OAuth 2.0 Web Client ID** in Google Cloud Console (`Google Auth platform -> Clients`), adding your Cloud Run `https://*.run.app` origin (and `http://localhost:5173` for local auth testing) under **Authorized JavaScript origins**.
2. **Authenticate `gcloud` & deploy from repo root:**
   ```powershell
   gcloud auth login
   gcloud config set project convertionalai
   gcloud run deploy plagremover-ai `
     --source . `
     --region us-central1 `
     --allow-unauthenticated `
     --set-env-vars "GOOGLE_CLOUD_LOCATION=global,MODEL_NAME=gemini-4-hydrogen,ADMIN_EMAIL=msjanakiram2005@gmail.com,GOOGLE_CLIENT_ID=YOUR_CLIENT_ID,SESSION_SECRET=YOUR_RANDOM_SECRET,ALLOWLIST_GCS_BUCKET=YOUR_BUCKET_NAME"
   ```
3. Ensure the Cloud Run runtime service account has **Vertex AI User** (and **Storage Object Admin** on `ALLOWLIST_GCS_BUCKET`).
