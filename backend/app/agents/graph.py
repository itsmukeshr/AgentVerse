"""LangGraph StateGraph compilation with conditional routing and bounded verification retries."""

from __future__ import annotations

import logging
import time
import uuid
from typing import Any, Dict, List, Optional

from langgraph.graph import END, StateGraph

from app.agents.nodes import AgentNodes
from app.agents.state import AgentState
from app.database.sqlite_db import utc_now_iso
from app.rag.retriever import RAGRetriever
from app.services.llm_service import GeminiLLMService

logger = logging.getLogger(__name__)


def _after_research(state: AgentState) -> str:
    return "analysis" if state.get("needs_analysis") else "generation"


def _after_verification(state: AgentState) -> str:
    verification = state.get("verification") or {}
    retry_count = int(state.get("retry_count", 0))
    max_retries = int(state.get("max_retries", 2))
    chunks = state.get("retrieved_chunks") or []
    # Check if verification_node incremented retry_count to signal regeneration.
    steps = state.get("steps") or []
    last_status = steps[-1]["status"] if steps else "completed"

    if (
        last_status == "retried"
        and verification.get("verdict") == "unsupported"
        and bool(chunks)
        and retry_count <= max_retries
    ):
        return "generation"
    if state.get("needs_report"):
        return "report"
    return END


def build_agent_graph(retriever: RAGRetriever, llm: GeminiLLMService):
    """Compile the 6-agent LangGraph StateGraph."""
    nodes = AgentNodes(retriever=retriever, llm=llm)

    workflow = StateGraph(AgentState)
    workflow.add_node("router", nodes.router_node)
    workflow.add_node("research", nodes.research_node)
    workflow.add_node("analysis", nodes.analysis_node)
    workflow.add_node("generation", nodes.generation_node)
    workflow.add_node("verification", nodes.verification_node)
    workflow.add_node("report", nodes.report_node)

    workflow.set_entry_point("router")
    workflow.add_edge("router", "research")
    workflow.add_conditional_edges(
        "research",
        _after_research,
        {"analysis": "analysis", "generation": "generation"},
    )
    workflow.add_edge("analysis", "generation")
    workflow.add_edge("generation", "verification")
    workflow.add_conditional_edges(
        "verification",
        _after_verification,
        {"generation": "generation", "report": "report", END: END},
    )
    workflow.add_edge("report", END)

    return workflow.compile()


class MultiAgentOrchestrator:
    """High-level runner around the compiled LangGraph workflow."""

    def __init__(self, retriever: RAGRetriever, llm: GeminiLLMService, default_max_retries: int = 2) -> None:
        self.retriever = retriever
        self.llm = llm
        self.default_max_retries = default_max_retries
        self.graph = build_agent_graph(retriever=retriever, llm=llm)

    def run(
        self,
        task: str,
        task_id: Optional[str] = None,
        document_ids: Optional[List[str]] = None,
        top_k: int = 6,
        include_report: bool = False,
        allow_general_knowledge: bool = False,
        max_retries: Optional[int] = None,
        user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        tid = task_id or uuid.uuid4().hex
        created_at = utc_now_iso()
        started = time.perf_counter()

        initial_state: AgentState = {
            "task_id": tid,
            "user_id": user_id,
            "task": task,
            "document_ids": document_ids,
            "top_k": top_k,
            "include_report": include_report,
            "allow_general_knowledge": allow_general_knowledge,
            "max_retries": self.default_max_retries if max_retries is None else max_retries,
            "retry_count": 0,
            "steps": [],
            "llm_used": False,
        }

        try:
            final_state = self.graph.invoke(initial_state)
            elapsed = (time.perf_counter() - started) * 1000.0
            return {
                "task_id": tid,
                "user_id": user_id or "",
                "task": task,
                "task_type": final_state.get("task_type", "research"),
                "status": "completed",
                "route": final_state.get("route", []),
                "final_answer": final_state.get("final_answer", ""),
                "research_notes": final_state.get("research_notes", ""),
                "analysis_notes": final_state.get("analysis_notes", ""),
                "report_markdown": final_state.get("report_markdown", ""),
                "verification": final_state.get("verification"),
                "citations": final_state.get("citations", []),
                "retrieved_chunks": final_state.get("retrieved_chunks", []),
                "steps": final_state.get("steps", []),
                "error": final_state.get("error"),
                "total_latency_ms": round(elapsed, 1),
                "llm_used": bool(final_state.get("llm_used", False)),
                "created_at": created_at,
                "completed_at": utc_now_iso(),
            }
        except Exception as exc:
            elapsed = (time.perf_counter() - started) * 1000.0
            logger.exception("Multi-agent workflow failed task_id=%s", tid[:8])
            return {
                "task_id": tid,
                "user_id": user_id or "",
                "task": task,
                "task_type": "research",
                "status": "failed",
                "route": [],
                "final_answer": "",
                "research_notes": "",
                "analysis_notes": "",
                "report_markdown": "",
                "verification": None,
                "citations": [],
                "retrieved_chunks": [],
                "steps": [],
                "error": f"Workflow execution error: {exc.__class__.__name__}: {exc}",
                "total_latency_ms": round(elapsed, 1),
                "llm_used": False,
                "created_at": created_at,
                "completed_at": utc_now_iso(),
            }
