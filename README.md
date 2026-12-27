<p align="center">
  <img src="docs/assets/agentverse-logo.svg" alt="AgentVerse Logo" width="104" height="104" />
</p>

<h1 align="center">AgentVerse — RAG-Powered Multi-Agent Autonomous AI System</h1>

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph-Multi--Agent-8B5CF6)
![ChromaDB](https://img.shields.io/badge/ChromaDB-Vector_DB-06B6D4)
![React](https://img.shields.io/badge/React-18_+_Vite-61DAFB?logo=react&logoColor=black)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-3.4-38BDF8?logo=tailwindcss&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-emerald)

**AgentVerse** is a full-stack, production-style Generative AI platform where **Retrieval-Augmented Generation (RAG)** is the core engine powering a collaborative **LangGraph multi-agent system**. Users upload documents (PDF, DOCX, TXT, MD), index them into **ChromaDB** using **Hugging Face Sentence Transformers**, ask grounded questions with exact source citations, run complex multi-agent research with automated fact verification, and export structured **PDF reports**.

---

## Problem Statement

General-purpose AI chatbots suffer from hallucinations, outdated training cutoffs, lack of visibility into private documents, and zero verifiable citations. Single-prompt chatbots also struggle with multi-step tasks such as comparing multiple documents, cross-checking claims against source passages, and generating executive reports.

## Project Objectives

- Make **RAG** the primary foundation for every AI workflow (chat, research, analysis, verification, and reporting).
- Coordinate **six specialized LangGraph agents** through a shared typed state graph with conditional routing and bounded self-correction loops.
- Provide **verifiable source citations** (document name, page number, relevance score, and exact snippet) and never fabricate references.
- Protect against **indirect prompt injection** in uploaded documents by treating all retrieved text as untrusted data.
- Stay honest and useful even when a Gemini API key is missing, rate-limited, or when uploaded documents lack sufficient evidence.

---

## System Architecture

```mermaid
flowchart LR
    U[User] --> FE[React + Vite Frontend]
    FE --> API[FastAPI Backend]
    API --> LG[LangGraph Orchestrator]
    LG --> AG["Specialized Agents<br/>(Router · Research · Analysis ·<br/>Generation · Verification · Report)"]
    AG --> RAG[RAG Pipeline & Hybrid Reranker]
    RAG --> ST[Sentence Transformers]
    ST --> CHROMA[(ChromaDB Vector Store)]
    AG --> GEM[Google Gemini API]
    GEM --> VER[Verification & Citations]
    VER --> U
```

---

## Key Features

- **Document Knowledge Base**: Multi-file upload (PDF, DOCX, TXT, MD), validation, safe storage, chunk inspection, bundled sample documents, semantic search, and clean deletion across disk, SQLite, and ChromaDB.
- **RAG Chat Assistant**: Multi-turn persisted conversations, per-document filtering, adjustable top-k and hybrid reranking, inline `[Source N]` citations, expandable retrieved-context panel, insufficient-context detection, and thumbs up/down feedback.
- **Multi-Agent Workspace**: Real `LangGraph StateGraph` orchestrating 6 distinct agents with live visual workflow graph, per-agent latency/status traces, expandable outputs, and bounded Verification → Generation retries.
- **Intelligent Document Analysis**: Summarize documents, extract key points & topics, generate Q&A study sets, and compare 2–6 documents side-by-side with Markdown matrices.
- **AI Report Generation**: Generate structured research reports grounded in retrieved chunks and download professionally styled **PDF** exports via ReportLab.
- **Evaluation Dashboard**: Live KPIs and charts (Recharts) for corpus size, context relevance, answer faithfulness, latency, response mode breakdown, and human feedback.
- **Settings & Diagnostics**: Backend health diagnostics for ChromaDB, SQLite, embedding model, and Gemini configuration (never exposing secrets) plus editable retrieval defaults.

---

## Core RAG Pipeline

1. **Ingestion**: Validates extension and file size, sanitizes filenames, extracts text with page numbers (`pypdf`, `python-docx`, UTF-8/Latin-1 text).
2. **Chunking & Security Scan**: Cleans artifacts, splits with `RecursiveCharacterTextSplitter` (configurable size & overlap), preserves chunk metadata, and flags prompt-injection patterns.
3. **Embeddings**: Uses Hugging Face `sentence-transformers/all-MiniLM-L6-v2` with L2 normalization — the exact same model embeds chunks and queries.
4. **Vector Database**: Persistent **ChromaDB** collection using cosine distance (`hnsw:space: cosine`), metadata filtering by `document_id`, and cascade delete.
5. **Hybrid Retrieval & Reranking**: Fetches candidate chunks, blends `70%` vector similarity + `30%` query-term lexical overlap + exact-phrase boost, and filters below `score_threshold`.
6. **Grounded Generation & Verification**: Frames chunks inside `<UNTRUSTED_DOCUMENT_CONTENT>` tags, generates answers via **Google Gemini**, enforces `[Source N]` citations, and audits claims with the Verification Agent.

---

## Multi-Agent Workflow (LangGraph)

| Agent | Responsibility |
| --- | --- |
| **1. Router Agent** | Classifies task (`qa`, `summary`, `comparison`, `research`, `report`) and computes conditional route |
| **2. Research Agent** | Executes RAG retrieval from ChromaDB, extracts concrete evidence and source references |
| **3. Analysis Agent** | Synthesizes multi-document evidence, identifies patterns, agreements, and differences |
| **4. Generation Agent** | Drafts cited answers using retrieved sources and incorporates Verification feedback on retries |
| **5. Verification Agent** | Runs deterministic citation bounds checking + Gemini claim audit; triggers bounded retry loop if unsupported |
| **6. Report Agent** | Compiles structured executive research reports ready for PDF download |

---

## Technology Stack

- **Authentication & Security**: **Supabase Auth** (Google OAuth + Email/Password + email verification + password reset), **Supabase PostgreSQL** (`profiles` table + Row Level Security), server-side FastAPI token verification, **RBAC (`USER` / `ADMIN` portals)**, and **strict per-user ChromaDB RAG isolation**
- **AI & LLM**: Google Gemini API (`langchain-google-genai`), Hugging Face, Sentence Transformers (`all-MiniLM-L6-v2`)
- **Agent & RAG Frameworks**: LangChain, LangGraph (`StateGraph`)
- **Vector & Relational Storage**: ChromaDB (persistent vectors), SQLite (metadata, chat history, agent traces, reports, metrics)
- **Backend**: Python 3.12, FastAPI, Pydantic, Uvicorn, pypdf, python-docx, ReportLab
- **Frontend**: React 18, Vite, Tailwind CSS, Axios, Lucide Icons, Recharts, React Markdown
- **Testing**: Pytest + FastAPI TestClient with offline deterministic embedder and mocked LLM

---

## Folder Structure

```text
AgentVerse/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app & middleware
│   │   ├── config.py            # Pydantic environment settings
│   │   ├── api/                 # REST route modules & DI container
│   │   ├── agents/              # LangGraph state, prompts, 6 nodes & graph
│   │   ├── rag/                 # Loader, chunker, reranker, retriever, pipeline
│   │   ├── embeddings/          # Sentence Transformers singleton
│   │   ├── vectorstore/         # Persistent ChromaDB wrapper
│   │   ├── database/            # SQLite persistence layer
│   │   ├── services/            # Gemini LLM, ingestion, analysis, reports, eval
│   │   ├── models/              # Pydantic request/response schemas
│   │   └── utils/               # Security, path guards, logging
│   ├── sample_docs/             # Ready-to-load technical sample documents
│   ├── tests/                   # Pytest unit & API integration tests
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/          # Layout, WorkflowGraph, MarkdownRenderer, UI
│   │   ├── pages/               # 8 complete dashboard pages
│   │   ├── services/api.js      # Typed Axios API client
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── .env.example
├── docs/
│   ├── architecture.md
│   ├── rag-pipeline.md
│   └── api-documentation.md
├── .gitignore
├── LICENSE
└── README.md
```

---

## Getting Started

### Prerequisites
- Python **3.11 or 3.12** (recommended)
- Node.js **18+** and npm
- A **Google Gemini API Key** from [Google AI Studio](https://aistudio.google.com/) *(optional for testing ingestion & retrieval-only mode; required for Gemini generation & verification)*

### 1. Clone the Repository
```bash
git clone https://github.com/itsmukeshr/AgentVerse.git
cd AgentVerse
```

### 2. Backend Setup
```bash
cd backend
python -m venv .venv

# Windows PowerShell
.venv\Scripts\Activate.ps1
# macOS / Linux
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env` and add your Gemini API key:
```env
GEMINI_API_KEY=your_actual_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```
*(Never commit `.env` to Git!)*

Run the FastAPI server:
```bash
uvicorn app.main:app --reload --port 8000
```
- API Root: `http://localhost:8000`
- Swagger Docs: `http://localhost:8000/docs`

### 3. Frontend Setup
Open a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser. Vite proxies `/api` requests directly to `http://127.0.0.1:8000`.

### 4. Quick Demo
1. Go to **Knowledge Base** and click **Load Sample Docs** (or upload your own PDF/DOCX/TXT files).
2. Open **RAG Chat** and ask: *"How does AgentVerse prevent indirect prompt injection?"*
3. Open **Multi-Agent Workspace**, check **Generate Executive Report**, and run: *"Compare single-agent RAG vs multi-agent RAG."*
4. Visit **Reports** to generate and download a formatted **PDF report**.
5. Check **Evaluation** to see real-time context relevance, faithfulness, latency, and feedback metrics.

---

## Authentication, Google OAuth & Admin Setup

AgentVerse v2.0 secures every user workspace, ChromaDB retrieval query, chat conversation, agent run, and PDF report using **Supabase Auth**, **Google OAuth**, **Email/Password verification (Resend SMTP)**, and **Role-Based Access Control (`USER` / `ADMIN`)**.

- Complete step-by-step setup guide: **[docs/supabase-auth-setup.md](docs/supabase-auth-setup.md)**
- PostgreSQL schema, triggers & RLS: **[supabase/migrations/001_agentverse_auth_schema.sql](supabase/migrations/001_agentverse_auth_schema.sql)**
- First Admin provisioning script: **[supabase/seed_first_admin.sql](supabase/seed_first_admin.sql)**
- Branded HTML email templates: `supabase/email-templates/`

---

## API Documentation

Full endpoint reference and `curl` examples are in [docs/api-documentation.md](docs/api-documentation.md), and interactive Swagger UI runs at `http://localhost:8000/docs`.

Key architecture guides:
- [docs/architecture.md](docs/architecture.md)
- [docs/rag-pipeline.md](docs/rag-pipeline.md)

---

## Running Tests

Tests run completely offline without spending paid Gemini API credits (using a deterministic test embedder and mocked LLM):

```bash
cd backend
pytest -v
```

Coverage includes:
- File validation, filename sanitization, path traversal defense
- PDF (multi-page), DOCX (paragraphs + tables), TXT extraction, empty & corrupted file handling
- Chunking, metadata preservation, and prompt-injection phrase detection
- ChromaDB indexing, cosine similarity search, metadata filtering, deletion, and hybrid reranking
- RAG insufficient-context handling, citation tracking, retrieval-only degradation, and faithfulness scoring
- LangGraph 6-agent routing and bounded verification retry loop
- Full FastAPI end-to-end API lifecycle including PDF report download

---

## Screenshots

> Add screenshots of your running dashboard here after launching locally (stored in `docs/screenshots/`):
> - Dashboard Overview (`docs/screenshots/dashboard.png`)
> - Knowledge Base & Semantic Search (`docs/screenshots/knowledge-base.png`)
> - RAG Chat with Citations & Context Panel (`docs/screenshots/rag-chat.png`)
> - Multi-Agent LangGraph Workspace (`docs/screenshots/multi-agent.png`)
> - Evaluation Dashboard (`docs/screenshots/evaluation.png`)

---

## Future Enhancements

- OCR support (Tesseract / Gemini Vision) for scanned image-only PDFs
- Streaming token responses over Server-Sent Events (SSE)
- Real-time per-node WebSocket updates inside the Multi-Agent Workspace
- Cross-encoder neural reranker option (e.g., `BAAI/bge-reranker-base`)
- Authentication and per-user isolated ChromaDB collections for multi-tenant SaaS deployment
- Docker Compose configuration for one-command deployment

---

## License

This project is licensed under the MIT License — see [LICENSE](LICENSE) for details.
