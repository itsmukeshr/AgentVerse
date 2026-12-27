"""User-scoped RAG chat, sources, conversation history, and answer feedback endpoints."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException

from app.api.auth_deps import get_current_user
from app.api.deps import AppContainer, get_container
from app.database.sqlite_db import utc_now_iso
from app.models.schemas import (
    ConversationDetail,
    ConversationSummary,
    FeedbackRequest,
    RAGQueryRequest,
    RAGQueryResponse,
)
from app.services.supabase_auth_service import AuthenticatedUser

router = APIRouter(prefix="/api/rag", tags=["RAG"])


@router.post("/query", response_model=RAGQueryResponse)
def rag_query(
    payload: RAGQueryRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    eff = container.effective_settings()
    conv_id = payload.conversation_id
    history = []

    if conv_id:
        existing_conv = container.db.get_conversation(conv_id, user_id=user.id)
        if not existing_conv:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        history = [{"role": m["role"], "content": m["content"]} for m in existing_conv["messages"]]
    else:
        title = payload.query.strip()[:60]
        if len(payload.query.strip()) > 60:
            title += "..."
        conv = container.db.create_conversation(title=title, user_id=user.id)
        conv_id = conv["id"]

    result = container.rag_pipeline.run(
        query=payload.query,
        document_ids=payload.document_ids,
        top_k=payload.top_k or eff["default_top_k"],
        score_threshold=(
            payload.score_threshold
            if payload.score_threshold is not None
            else eff["default_score_threshold"]
        ),
        enable_reranking=(
            payload.enable_reranking
            if payload.enable_reranking is not None
            else eff["enable_reranking"]
        ),
        allow_general_knowledge=payload.allow_general_knowledge,
        history=history,
        user_id=user.id,
    )

    now = utc_now_iso()
    query_id = container.db.log_query(
        {
            "user_id": user.id,
            "conversation_id": conv_id,
            "query": payload.query,
            "answer": result["answer"],
            "mode": result["mode"],
            "sufficient_context": result["sufficient_context"],
            "llm_used": result["llm_used"],
            "retrieved_count": len(result["retrieved_chunks"]),
            "context_relevance": result["context_relevance"],
            "answer_faithfulness": result["answer_faithfulness"],
            "latency_ms": result["latency_ms"],
            "created_at": now,
        }
    )

    container.db.add_message(conversation_id=conv_id, role="user", content=payload.query)
    container.db.add_message(
        conversation_id=conv_id,
        role="assistant",
        content=result["answer"],
        query_id=query_id,
        mode=result["mode"],
        citations=result["citations"],
        retrieved_chunks=result["retrieved_chunks"],
    )

    return RAGQueryResponse(
        query_id=query_id,
        conversation_id=conv_id,
        created_at=now,
        **result,
    )


@router.get("/sources")
def list_rag_sources(
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    docs = [d for d in container.db.list_documents(user_id=user.id) if d["status"] == "ready"]
    total_chunks = sum(int(d.get("chunk_count", 0)) for d in docs)
    return {
        "total_sources": len(docs),
        "total_chunks": total_chunks,
        "sources": [
            {
                "id": d["id"],
                "filename": d["filename"],
                "file_type": d["file_type"],
                "page_count": d["page_count"],
                "chunk_count": d["chunk_count"],
                "created_at": d["created_at"],
            }
            for d in docs
        ],
    }


@router.get("/conversations", response_model=List[ConversationSummary])
def list_conversations(
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    return [ConversationSummary(**c) for c in container.db.list_conversations(user_id=user.id)]


@router.get("/conversations/{conversation_id}", response_model=ConversationDetail)
def get_conversation(
    conversation_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    conv = container.db.get_conversation(conversation_id, user_id=user.id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return ConversationDetail(**conv)


@router.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    deleted = container.db.delete_conversation(conversation_id, user_id=user.id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"deleted": True, "conversation_id": conversation_id}


@router.post("/feedback")
def submit_feedback(
    payload: FeedbackRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    updated = container.db.set_query_feedback(
        query_id=payload.query_id,
        rating=payload.rating,
        comment=payload.comment,
        user_id=user.id,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Query log not found.")
    return {"saved": True, "query_id": payload.query_id, "rating": payload.rating}
