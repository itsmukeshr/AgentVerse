# API Documentation — AgentVerse

When the FastAPI backend is running, interactive OpenAPI / Swagger documentation is available at:
- **Swagger UI**: `http://localhost:8000/docs`
- **ReDoc**: `http://localhost:8000/redoc`

## System & Evaluation

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health status of FastAPI, SQLite, ChromaDB, embedding model, and Gemini config flag |
| `GET` | `/api/dashboard/stats` | Aggregated counts, relevance/faithfulness averages, latency, feedback, daily activity |
| `GET` | `/api/settings` | Read safe runtime settings (never exposes `GEMINI_API_KEY`) |
| `PUT` | `/api/settings` | Persist RAG & agent defaults (chunk size, overlap, top-k, threshold, reranking, retries) |

## Documents & Semantic Search

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/documents/upload` | Multipart upload of one or more PDF, DOCX, TXT, or MD files |
| `POST` | `/api/documents/load-samples` | Load bundled sample technical documents into ChromaDB |
| `GET` | `/api/documents` | List all uploaded documents and processing metadata |
| `GET` | `/api/documents/{document_id}` | Get metadata for a single document |
| `GET` | `/api/documents/{document_id}/chunks` | Inspect stored text chunks for a document |
| `DELETE` | `/api/documents/{document_id}` | Delete document record, stored file, and ChromaDB vectors |
| `POST` | `/api/documents/search` | Direct semantic + reranked vector search across chunks |
| `POST` | `/api/documents/summarize` | Analyze a single doc (`summary`, `key_points`, `topics`, `qa_set`) |
| `POST` | `/api/documents/compare` | Compare 2–6 documents with structured matrix & citations |

## RAG Chat & Conversations

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/rag/query` | Run end-to-end RAG query with citations, retrieved chunks, and history persistence |
| `GET` | `/api/rag/sources` | List ready knowledge base sources and total chunk count |
| `GET` | `/api/rag/conversations` | List saved conversations |
| `GET` | `/api/rag/conversations/{conversation_id}` | Retrieve messages, citations, and chunks for a conversation |
| `DELETE` | `/api/rag/conversations/{conversation_id}` | Delete a conversation and its messages |
| `POST` | `/api/rag/feedback` | Save thumbs `up` / `down` feedback for a `query_id` |

## Multi-Agent (LangGraph)

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/agents/run` | Execute the 6-agent LangGraph `StateGraph` workflow |
| `GET` | `/api/agents/status/{task_id}` | Fetch saved result, verification verdict, and per-agent step traces |
| `GET` | `/api/agents/history` | List recent multi-agent runs |
| `GET` | `/api/agents/workflow` | Return graph nodes and conditional edges for visualization |

## Reports & PDF Export

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/reports/generate` | Generate structured research report + render PDF with ReportLab |
| `GET` | `/api/reports` | List all generated reports |
| `GET` | `/api/reports/{report_id}` | Get report Markdown and citations |
| `GET` | `/api/reports/{report_id}/download` | Download the rendered PDF report |
| `DELETE` | `/api/reports/{report_id}` | Delete a report record and its PDF file |

## Example `curl` Workflow

```bash
# 1. Load bundled sample documents
curl -X POST http://localhost:8000/api/documents/load-samples

# 2. Ask a grounded RAG question
curl -X POST http://localhost:8000/api/rag/query \
  -H "Content-Type: application/json" \
  -d '{"query": "How does AgentVerse prevent prompt injection?", "top_k": 5}'

# 3. Execute multi-agent research workflow
curl -X POST http://localhost:8000/api/agents/run \
  -H "Content-Type: application/json" \
  -d '{"task": "Compare single-agent RAG vs multi-agent RAG", "include_report": true}'
```
