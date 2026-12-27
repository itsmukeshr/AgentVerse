"""Shared state schema passed across all LangGraph agents."""

from __future__ import annotations

from typing import Any, Dict, List, Optional, TypedDict


class AgentState(TypedDict, total=False):
    # Input request
    task_id: str
    user_id: Optional[str]
    task: str
    document_ids: Optional[List[str]]
    top_k: int
    include_report: bool
    allow_general_knowledge: bool
    max_retries: int

    # Routing metadata (set by Router Agent)
    task_type: str  # qa | comparison | research | report | summary
    route: List[str]
    needs_analysis: bool
    needs_report: bool

    # Shared RAG context
    retrieved_chunks: List[Dict[str, Any]]
    citations: List[Dict[str, Any]]

    # Agent outputs
    research_notes: str
    analysis_notes: str
    draft_answer: str
    final_answer: str
    report_markdown: str

    # Verification loop control
    verification: Dict[str, Any]
    verification_feedback: str
    retry_count: int

    # Execution observability
    steps: List[Dict[str, Any]]
    llm_used: bool
    error: Optional[str]
