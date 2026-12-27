"""Tests for LangGraph 6-agent orchestration, routing, and bounded verification retries."""

from __future__ import annotations

import json

from app.agents.graph import MultiAgentOrchestrator


def test_agent_routing_and_full_report_flow(container, mock_llm):
    container.document_service.ingest_bytes(
        filename="architecture.txt",
        data=(
            "RAG grounds LLM generation using ChromaDB vectors and Sentence Transformers. "
            "Multi-agent workflows split tasks across Router, Research, Analysis, Generation, Verification, and Report agents."
        ).encode("utf-8"),
    )

    def handler(sys_prompt: str, user_prompt: str) -> str:
        if "Router Agent" in sys_prompt:
            return json.dumps({
                "task_type": "report",
                "needs_analysis": True,
                "needs_report": True,
                "rationale": "Formal report requested.",
            })
        if "Verification Agent" in sys_prompt:
            return json.dumps({
                "verdict": "verified",
                "is_supported": True,
                "confidence": 0.92,
                "unsupported_claims": [],
                "citation_issues": [],
                "feedback": "All claims supported by [Source 1].",
            })
        return "Grounded response citing [Source 1] with ChromaDB and LangGraph."

    mock_llm.handler = handler
    orchestrator = MultiAgentOrchestrator(retriever=container.retriever, llm=mock_llm, default_max_retries=2)
    result = orchestrator.run(task="Compare RAG and multi-agent systems and generate a report", include_report=True)

    assert result["status"] == "completed"
    assert result["route"] == ["Router", "Research", "Analysis", "Generation", "Verification", "Report"]
    assert result["verification"]["verdict"] == "verified"
    assert result["verification"]["is_supported"] is True
    assert result["report_markdown"] != ""
    assert len(result["steps"]) == 6


def test_verification_retry_loop_respects_max_retries(container, mock_llm):
    container.document_service.ingest_bytes(
        filename="facts.txt",
        data=b"AgentVerse stores embeddings in ChromaDB and tracks metadata in SQLite.",
    )
    gen_attempts = {"count": 0}

    def handler(sys_prompt: str, user_prompt: str) -> str:
        if "Router Agent" in sys_prompt:
            return json.dumps({
                "task_type": "qa",
                "needs_analysis": False,
                "needs_report": False,
                "rationale": "Direct QA",
            })
        if "Generation Agent" in sys_prompt:
            gen_attempts["count"] += 1
            return "Unsupported draft claim."
        if "Verification Agent" in sys_prompt:
            return json.dumps({
                "verdict": "unsupported",
                "is_supported": False,
                "confidence": 0.1,
                "unsupported_claims": ["Draft claim lacks source evidence."],
                "citation_issues": [],
                "feedback": "Ground answer in [Source 1].",
            })
        return "Notes [Source 1]."

    mock_llm.handler = handler
    orchestrator = MultiAgentOrchestrator(retriever=container.retriever, llm=mock_llm, default_max_retries=2)
    result = orchestrator.run(task="Where are embeddings stored?", max_retries=2)

    # 1 initial generation + 2 bounded retries = 3 total attempts (never infinite loop)
    assert gen_attempts["count"] == 3
    assert result["verification"]["verdict"] == "unsupported"
    assert result["verification"]["retries_used"] == 2
