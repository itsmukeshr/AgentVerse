"""Security tests for Supabase Auth enforcement, RBAC, and strict per-user RAG isolation."""

from __future__ import annotations

import io


def test_rejects_missing_invalid_unverified_and_disabled_tokens(client):
    # No token
    assert client.get("/api/documents").status_code == 401
    assert client.get("/api/auth/me").status_code == 401

    # Invalid/expired token
    bad = {"Authorization": "Bearer expired-or-fake-token"}
    assert client.get("/api/documents", headers=bad).status_code == 401
    assert client.post("/api/rag/query", headers=bad, json={"query": "secret"}).status_code == 401

    # Unverified email rejected
    unverified = {"Authorization": "Bearer token-unverified"}
    res_unv = client.get("/api/auth/me", headers=unverified)
    assert res_unv.status_code == 403
    assert "verify" in res_unv.json()["detail"].lower()

    # Deactivated account rejected
    disabled = {"Authorization": "Bearer token-disabled"}
    res_dis = client.get("/api/auth/me", headers=disabled)
    assert res_dis.status_code == 403
    assert "deactivated" in res_dis.json()["detail"].lower()


def test_user_cannot_access_admin_endpoints_or_escalate_role(client, user_a_headers, admin_headers):
    # Normal user blocked from admin portal APIs
    assert client.get("/api/admin/overview", headers=user_a_headers).status_code == 403
    assert client.get("/api/admin/users", headers=user_a_headers).status_code == 403
    assert (
        client.patch(
            "/api/admin/users/user-a-uuid/role",
            headers=user_a_headers,
            json={"role": "ADMIN"},
        ).status_code
        == 403
    )

    # Profile update ignores any extra role field and keeps USER role
    prof = client.put(
        "/api/auth/profile",
        headers=user_a_headers,
        json={"full_name": "Alice Renamed", "role": "ADMIN"},
    )
    assert prof.status_code == 200
    assert prof.json()["full_name"] == "Alice Renamed"
    assert prof.json()["role"] == "USER"

    # Admin can view overview and manage another user's role/status
    ov = client.get("/api/admin/overview", headers=admin_headers)
    assert ov.status_code == 200
    assert ov.json()["users"]["total"] >= 3

    users_res = client.get("/api/admin/users", headers=admin_headers)
    assert users_res.status_code == 200

    # Admin cannot revoke own ADMIN role or deactivate self
    assert (
        client.patch(
            "/api/admin/users/admin-uuid/role",
            headers=admin_headers,
            json={"role": "USER"},
        ).status_code
        == 400
    )
    assert (
        client.patch(
            "/api/admin/users/admin-uuid/status",
            headers=admin_headers,
            json={"is_active": False},
        ).status_code
        == 400
    )

    # Admin can deactivate another user -> their subsequent requests get 403
    deact = client.patch(
        "/api/admin/users/user-b-uuid/status",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert deact.status_code == 200
    assert client.get("/api/documents", headers={"Authorization": "Bearer token-user-b"}).status_code == 403


def test_strict_user_rag_document_chat_and_report_isolation(client, user_a_headers, user_b_headers):
    # User A uploads Placement.txt
    up_a = client.post(
        "/api/documents/upload",
        headers=user_a_headers,
        files=[("files", ("Placement.txt", io.BytesIO(b"Placement offer package is 18 LPA at Acme Corp for Alice."), "text/plain"))],
    )
    assert up_a.status_code == 201
    doc_a_id = up_a.json()["uploaded"][0]["id"]

    # User B uploads Internship.txt
    up_b = client.post(
        "/api/documents/upload",
        headers=user_b_headers,
        files=[("files", ("Internship.txt", io.BytesIO(b"Internship stipend is 50000 per month at Nova Labs for Bob."), "text/plain"))],
    )
    assert up_b.status_code == 201
    doc_b_id = up_b.json()["uploaded"][0]["id"]

    # Each user sees ONLY their own documents
    docs_a = client.get("/api/documents", headers=user_a_headers).json()
    docs_b = client.get("/api/documents", headers=user_b_headers).json()
    assert [d["filename"] for d in docs_a] == ["Placement.txt"]
    assert [d["filename"] for d in docs_b] == ["Internship.txt"]

    # User A CANNOT read, inspect chunks, summarize, or delete User B's document
    assert client.get(f"/api/documents/{doc_b_id}", headers=user_a_headers).status_code == 404
    assert client.get(f"/api/documents/{doc_b_id}/chunks", headers=user_a_headers).status_code == 404
    assert client.delete(f"/api/documents/{doc_b_id}", headers=user_a_headers).status_code == 404
    assert (
        client.post("/api/documents/summarize", headers=user_a_headers, json={"document_id": doc_b_id}).status_code
        == 404
    )

    # User A's semantic search & RAG query NEVER retrieve User B's Internship chunks
    search_a = client.post(
        "/api/documents/search",
        headers=user_a_headers,
        json={"query": "Internship stipend Nova Labs Bob", "top_k": 5, "score_threshold": 0.0},
    ).json()
    assert all(r["filename"] != "Internship.txt" for r in search_a["results"])

    # Even if User A explicitly supplies User B's document_id in RAG query, Chroma filters by user_id!
    rag_cross = client.post(
        "/api/rag/query",
        headers=user_a_headers,
        json={"query": "What is Bob's internship stipend?", "document_ids": [doc_b_id], "score_threshold": 0.0},
    ).json()
    assert rag_cross["retrieved_chunks"] == []
    assert rag_cross["mode"] == "insufficient_context"

    # Chat conversation isolation
    conv_a_id = rag_cross["conversation_id"]
    assert client.get(f"/api/rag/conversations/{conv_a_id}", headers=user_b_headers).status_code == 404
    assert client.delete(f"/api/rag/conversations/{conv_a_id}", headers=user_b_headers).status_code == 404

    # Report ownership isolation
    rep_a = client.post(
        "/api/reports/generate",
        headers=user_a_headers,
        json={"title": "Alice Placement Brief", "topic": "Placement offer package"},
    ).json()
    assert client.get(f"/api/reports/{rep_a['id']}", headers=user_b_headers).status_code == 404
    assert client.get(f"/api/reports/{rep_a['id']}/download", headers=user_b_headers).status_code == 404
    assert client.delete(f"/api/reports/{rep_a['id']}", headers=user_b_headers).status_code == 404

    # Multi-agent run ownership isolation
    run_a = client.post(
        "/api/agents/run",
        headers=user_a_headers,
        json={"task": "Summarize Placement offer"},
    ).json()
    assert client.get(f"/api/agents/status/{run_a['task_id']}", headers=user_b_headers).status_code == 404
    assert all(c["filename"] != "Internship.txt" for c in run_a["citations"])
    assert client.get(f"/api/documents/{doc_a_id}", headers=user_a_headers).status_code == 200
