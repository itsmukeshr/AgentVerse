"""User-scoped multi-agent LangGraph execution and status monitoring endpoints."""

from __future__ import annotations

import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query

from app.api.auth_deps import get_current_user
from app.api.deps import AppContainer, get_container
from app.models.schemas import AgentRunRequest, AgentRunResponse
from app.services.supabase_auth_service import AuthenticatedUser

router = APIRouter(prefix="/api/agents", tags=["Multi-Agent"])


@router.post("/run", response_model=AgentRunResponse)
def run_agents(
    payload: AgentRunRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    eff = container.effective_settings()
    task_id = uuid.uuid4().hex
    max_retries = payload.max_retries if payload.max_retries is not None else eff["agent_max_retries"]

    result = container.orchestrator.run(
        task=payload.task,
        task_id=task_id,
        document_ids=payload.document_ids,
        top_k=payload.top_k,
        include_report=payload.include_report,
        allow_general_knowledge=payload.allow_general_knowledge,
        max_retries=max_retries,
        user_id=user.id,
    )
    result["user_id"] = user.id
    saved = container.db.save_agent_run(result)
    return AgentRunResponse(**saved)


@router.get("/status/{task_id}", response_model=AgentRunResponse)
def get_agent_status(
    task_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    run = container.db.get_agent_run(task_id, user_id=user.id)
    if not run:
        raise HTTPException(status_code=404, detail="Agent task not found.")
    return AgentRunResponse(**run)


@router.get("/history", response_model=List[AgentRunResponse])
def list_agent_history(
    limit: int = Query(default=20, ge=1, le=100),
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    return [AgentRunResponse(**r) for r in container.db.list_agent_runs(user_id=user.id, limit=limit)]


@router.get("/workflow")
def get_workflow_definition():
    """Return LangGraph nodes & conditional edges for frontend workflow visualization."""
    return {
        "nodes": [
            {"id": "Router", "label": "Router Agent", "role": "Classifies task & builds execution route"},
            {"id": "Research", "label": "Research Agent", "role": "User-scoped RAG retrieval from ChromaDB"},
            {"id": "Analysis", "label": "Analysis Agent", "role": "Cross-document comparison & structured synthesis"},
            {"id": "Generation", "label": "Generation Agent", "role": "Produces cited answer grounded in context"},
            {"id": "Verification", "label": "Verification Agent", "role": "Audits claims & citations (triggers retry if unsupported)"},
            {"id": "Report", "label": "Report Agent", "role": "Compiles executive research report with references"},
        ],
        "edges": [
            {"from": "Router", "to": "Research", "type": "always"},
            {"from": "Research", "to": "Analysis", "type": "conditional", "label": "complex/compare"},
            {"from": "Research", "to": "Generation", "type": "conditional", "label": "direct QA"},
            {"from": "Analysis", "to": "Generation", "type": "always"},
            {"from": "Generation", "to": "Verification", "type": "always"},
            {"from": "Verification", "to": "Generation", "type": "conditional", "label": "retry if unsupported"},
            {"from": "Verification", "to": "Report", "type": "conditional", "label": "report requested"},
        ],
    }
