"""Integration tests for authenticated FastAPI REST endpoints."""

from __future__ import annotations

import io
import json


def test_health_and_settings_endpoints(client, admin_headers, user_a_headers):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["chromadb_status"] == "connected"
    assert body["sqlite_status"] == "connected"

    s_res = client.get("/api/settings", headers=user_a_headers)
    assert s_res.status_code == 200
    assert "gemini_api_key" not in s_res.json()
    assert "supabase_secret_key" not in s_res.json()

    # Normal USER cannot mutate global defaults
    assert client.put("/api/settings", headers=user_a_headers, json={"default_top_k": 7}).status_code == 403

    # ADMIN can update global defaults
    upd = client.put("/api/settings", headers=admin_headers, json={"default_top_k": 7, "enable_reranking": False})
    assert upd.status_code == 200
    assert upd.json()["default_top_k"] == 7
    assert upd.json()["enable_reranking"] is False


def test_document_upload_query_feedback_analysis_report_lifecycle(client, mock_llm, user_a_headers):
    def handler(sys_prompt: str, user_prompt: str) -> str:
        if "Router Agent" in sys_prompt:
            return json.dumps({"task_type": "qa", "needs_analysis": False, "needs_report": False, "rationale": "QA"})
        if "Verification Agent" in sys_prompt:
            return json.dumps({
                "verdict": "verified", "is_supported": True, "confidence": 0.9,
                "unsupported_claims": [], "citation_issues": [], "feedback": "Verified.",
            })
        return "## Summary\nChromaDB stores RAG embeddings with cosine similarity [Source 1]."

    mock_llm.handler = handler

    files = [
        ("files", ("doc_a.txt", io.BytesIO(b"ChromaDB stores RAG embeddings using cosine similarity."), "text/plain")),
        ("files", ("doc_b.txt", io.BytesIO(b"LangGraph orchestrates Router, Research, and Verification agents."), "text/plain")),
    ]
    up = client.post("/api/documents/upload", headers=user_a_headers, files=files)
    assert up.status_code == 201
    uploaded = up.json()["uploaded"]
    assert len(uploaded) == 2
    doc_a_id, doc_b_id = uploaded[0]["id"], uploaded[1]["id"]

    # Reject unsupported file
    bad = client.post(
        "/api/documents/upload",
        headers=user_a_headers,
        files=[("files", ("malware.exe", io.BytesIO(b"MZ"), "application/octet-stream"))],
    )
    assert bad.status_code == 400

    # List & search
    assert len(client.get("/api/documents", headers=user_a_headers).json()) == 2
    search = client.post(
        "/api/documents/search",
        headers=user_a_headers,
        json={"query": "ChromaDB cosine similarity", "top_k": 3},
    )
    assert search.status_code == 200
    assert search.json()["total_results"] >= 1

    # RAG query & feedback
    rag = client.post("/api/rag/query", headers=user_a_headers, json={"query": "How does ChromaDB store embeddings?"})
    assert rag.status_code == 200
    rag_body = rag.json()
    assert rag_body["sufficient_context"] is True
    assert len(rag_body["citations"]) >= 1

    fb = client.post("/api/rag/feedback", headers=user_a_headers, json={"query_id": rag_body["query_id"], "rating": "up"})
    assert fb.status_code == 200

    # Summarize & compare
    summ = client.post("/api/documents/summarize", headers=user_a_headers, json={"document_id": doc_a_id, "mode": "summary"})
    assert summ.status_code == 200
    cmp_res = client.post("/api/documents/compare", headers=user_a_headers, json={"document_ids": [doc_a_id, doc_b_id]})
    assert cmp_res.status_code == 200

    # Multi-agent run & status
    agent_run = client.post("/api/agents/run", headers=user_a_headers, json={"task": "Explain ChromaDB in AgentVerse"})
    assert agent_run.status_code == 200
    task_id = agent_run.json()["task_id"]
    status_res = client.get(f"/api/agents/status/{task_id}", headers=user_a_headers)
    assert status_res.status_code == 200
    assert status_res.json()["status"] == "completed"

    # Generate report & download PDF
    rep = client.post(
        "/api/reports/generate",
        headers=user_a_headers,
        json={"title": "Test RAG Brief", "topic": "ChromaDB vector indexing"},
    )
    assert rep.status_code == 201
    rep_id = rep.json()["id"]
    assert rep.json()["pdf_available"] is True
    pdf = client.get(f"/api/reports/{rep_id}/download", headers=user_a_headers)
    assert pdf.status_code == 200
    assert pdf.headers["content-type"] == "application/pdf"
    assert pdf.content.startswith(b"%PDF")

    # Dashboard stats
    stats = client.get("/api/dashboard/stats", headers=user_a_headers).json()
    assert stats["documents_count"] == 2
    assert stats["total_queries"] >= 1
    assert stats["total_agent_runs"] >= 1
    assert stats["total_reports"] >= 1
    assert stats["feedback_up"] == 1

    # Delete document & verify cleanup
    assert client.delete(f"/api/documents/{doc_a_id}", headers=user_a_headers).status_code == 200
    assert client.get(f"/api/documents/{doc_a_id}", headers=user_a_headers).status_code == 404
