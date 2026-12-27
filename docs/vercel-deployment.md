# Deploying AgentVerse on Vercel Services

AgentVerse includes a root-level [`vercel.json`](../vercel.json) configured for **Vercel Services**, serving both the **React + Vite frontend** and the **Python + FastAPI backend** under **one domain** with zero CORS issues.

## How Routing Works

| Request Path | Target Service | Purpose |
| --- | --- | --- |
| `/api/:path*` | `backend` (`backend/app/main.py` → `app`) | All 30+ FastAPI REST endpoints |
| `/docs` | `backend` | Interactive Swagger UI |
| `/redoc` | `backend` | ReDoc API documentation |
| `/openapi.json` | `backend` | OpenAPI JSON schema |
| `/(.*)` | `frontend` (`frontend/` Vite build) | React SPA, Auth pages, User & Admin portals |

## Step-by-Step Deployment

### 1. Import Repository in Vercel
1. Go to [vercel.com/new](https://vercel.com/new) and import `itsmukeshr/AgentVerse`.
2. **Root Directory**: leave as `.` (repository root, so Vercel reads the root `vercel.json`).
3. Do **not** override the framework preset manually — `vercel.json` defines both `frontend` (`vite`) and `backend` (`fastapi`).

### 2. Add Environment Variables in Vercel
In **Project Settings → Environment Variables**, add:

| Variable | Value / Notes | Scope |
| --- | --- | --- |
| `VERCEL_SUPPORT_LARGE_FUNCTIONS` | `1` *(required — backend ML packages total ~1.2 GB uncompressed)* | Production & Preview |
| `VITE_SUPABASE_URL` | `https://your-project-ref.supabase.co` | All |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | All |
| `VITE_API_BASE_URL` | *(leave empty — uses same-domain `/api/...` routes!)* | All |
| `SUPABASE_URL` | `https://your-project-ref.supabase.co` | Server |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | Server |
| `SUPABASE_SECRET_KEY` | `sb_secret_...` *(never prefix with `VITE_`)* | Server |
| `GEMINI_API_KEY` | Your Google AI Studio key | Server |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Server |
| `EMBEDDING_MODEL` | `sentence-transformers/all-MiniLM-L6-v2` | Server |
| `ALLOWED_ORIGINS` | `https://your-app.vercel.app` | Server |

> **Important:** Never commit `.env` files or paste `SUPABASE_SECRET_KEY` / `GEMINI_API_KEY` into `VITE_` variables.

### 3. Update Supabase Redirect URLs
After Vercel assigns your domain (e.g., `https://agentverse-xyz.vercel.app`), add these in **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**:
- `https://agentverse-xyz.vercel.app/auth/callback`
- `https://agentverse-xyz.vercel.app/reset-password`

Also add `https://agentverse-xyz.vercel.app` to **Authorized JavaScript origins** in Google Cloud Console for Google OAuth.

### 4. Local Multi-Service Testing
```bash
npm i -g vercel
vercel dev
```
This spins up both the Vite frontend and FastAPI backend under `http://localhost:3000` using the exact `vercel.json` routing rules.

## Important Serverless Notes (Read Before Production)
- **Slim Serverless Bundle (`requirements.txt`):** On Linux, `torch` + `sentence-transformers` + `chromadb` pulls ~6.1 GB of CUDA/GPU libraries, exceeding Vercel's 500 MB Python limit. To deploy cleanly without any beta flags, `backend/requirements.txt` now contains the slim serverless dependencies (~160 MB total), while `backend/requirements-local.txt` preserves the full **PyTorch + Sentence Transformers + ChromaDB** stack for local dev and container hosts (Docker / Render / Railway / Fly.io).
  - On Vercel, `EmbeddingService` automatically uses **Hugging Face Inference API** (if `HF_TOKEN` is set) or a lightweight **384-d NumPy n-gram dense embedder**, and `ChromaVectorStore` automatically uses a **pure-NumPy cosine vector store** with identical strict `user_id` isolation.
- **Ephemeral `/tmp` Storage:** When `VERCEL=1`, AgentVerse automatically stores runtime files, SQLite, and vectors under `/tmp/agentverse_data` because `/var/task` is read-only. Data in `/tmp` does **not** persist permanently across cold starts or redeploys. For permanent multi-user RAG storage in production, host `backend/` on a persistent-disk host (Render / Railway / Fly.io) using `requirements-local.txt` and set `VITE_API_BASE_URL` to that URL.
