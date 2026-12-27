# System Architecture — AgentVerse

AgentVerse is designed as a modular, production-style **RAG-Powered Multi-Agent Autonomous AI System** where Retrieval-Augmented Generation (RAG) is the foundation for every reasoning, generation, verification, and reporting workflow.

## High-Level Data Flow

```mermaid
flowchart LR
    U[User] --> FE[React + Vite + Tailwind Frontend]
    FE -->|REST JSON / Multipart| API[FastAPI Backend]
    API --> DOCS[Document Ingestion Service]
    API --> LG[LangGraph StateGraph Orchestrator]

    DOCS --> LOADER[PDF / DOCX / TXT / MD Loader]
    LOADER --> CHUNK[RecursiveCharacterTextSplitter + Security Scan]
    CHUNK --> EMB[Sentence Transformers Embedder]
    EMB --> CHROMA[(ChromaDB Vector Store)]
    DOCS --> SQLITE[(SQLite Metadata DB)]

    LG --> R1[Router Agent]
    R1 --> R2[Research Agent]
    R2 --> RET[RAG Retriever + Hybrid Reranker]
    RET <--> CHROMA
    RET --> EMB
    R2 -->|complex/compare| R3[Analysis Agent]
    R2 -->|direct QA| R4[Generation Agent]
    R3 --> R4
    R4 <--> GEM[Google Gemini API]
    R4 --> R5[Verification Agent]
    R5 <--> GEM
    R5 -->|unsupported & retries < max| R4
    R5 -->|report requested| R6[Report Agent]
    R6 --> PDF[ReportLab PDF Exporter]
    R5 --> SQLITE
    R6 --> SQLITE
```

## Layer Responsibilities

### 1. Presentation Layer (`frontend/`)
- React 18 SPA bundled with Vite and styled with Tailwind CSS (dark SaaS theme).
- 8 dedicated pages covering Dashboard, Knowledge Base, RAG Chat, Multi-Agent Workspace, Document Analysis, Reports, Evaluation, and Settings.
- Communicates exclusively via documented FastAPI endpoints — zero API keys or LLM calls in the browser.

### 2. API & Validation Layer (`backend/app/api/`)
- FastAPI routers separated by domain: `routes_documents.py`, `routes_rag.py`, `routes_agents.py`, `routes_reports.py`, `routes_system.py`.
- Pydantic schemas (`backend/app/models/schemas.py`) enforce strict request/response typing.
- `AppContainer` (`backend/app/api/deps.py`) cleanly injects SQLite, ChromaDB, Embedder, LLM, RAGPipeline, and LangGraph Orchestrator so tests can swap in mocks cleanly.

### 3. Core RAG Layer (`backend/app/rag/`, `embeddings/`, `vectorstore/`)
- **Loader**: `pypdf` (page-preserving), `python-docx` (paragraphs + tables), UTF-8/Latin-1 text reader.
- **Chunker**: `RecursiveCharacterTextSplitter` with configurable size/overlap and prompt-injection phrase detection.
- **Embedder**: Lazy-loaded `SentenceTransformer` singleton (`sentence-transformers/all-MiniLM-L6-v2`) with L2-normalized vectors shared between ingestion and queries.
- **Vector Store**: Persistent ChromaDB collection configured with `hnsw:space: cosine`.
- **Retriever & Reranker**: Fetches candidate pool, blends 70% cosine similarity + 30% lexical coverage + exact-phrase boost, and filters below `score_threshold`.

### 4. Multi-Agent Layer (`backend/app/agents/`)
- True `langgraph.graph.StateGraph` operating on a typed `AgentState` dictionary.
- Six specialized nodes with distinct prompts, responsibilities, and execution traces:
  1. **Router Agent** — classifies task type and sets execution route.
  2. **Research Agent** — executes RAG retrieval and gathers cited evidence.
  3. **Analysis Agent** — compares multiple documents and extracts relationships.
  4. **Generation Agent** — writes cited responses and incorporates verification feedback on retry.
  5. **Verification Agent** — performs deterministic citation range checks + Gemini claim auditing, triggering bounded retry loops when unsupported.
  6. **Report Agent** — compiles executive reports ready for PDF export.

### 5. Persistence & Reliability (`backend/app/database/`, `utils/security.py`)
- **SQLite** stores documents, conversations, messages, query evaluation logs, feedback, agent runs, reports, and runtime setting overrides.
- **Security**: file extension & size validation, filename sanitization, path traversal blocking, untrusted-data XML delimiter wrapping, breakout-tag neutralization, and strict server-side API key isolation.
