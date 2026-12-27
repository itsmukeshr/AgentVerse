"""Execution logic for all 6 specialized LangGraph agents."""

from __future__ import annotations

import json
import re
import time
from typing import Any, Dict, List

from app.agents.prompts import (
    ANALYSIS_SYSTEM_PROMPT,
    GENERATION_SYSTEM_PROMPT,
    REPORT_SYSTEM_PROMPT,
    RESEARCH_SYSTEM_PROMPT,
    ROUTER_SYSTEM_PROMPT,
    VERIFICATION_SYSTEM_PROMPT,
)
from app.agents.state import AgentState
from app.database.sqlite_db import utc_now_iso
from app.rag.pipeline import build_citations, compute_answer_faithfulness
from app.rag.retriever import RAGRetriever
from app.services.llm_service import GeminiLLMService, LLMUnavailableError
from app.utils.security import format_untrusted_context

_JSON_BLOCK_RE = re.compile(r"\{.*\}", re.DOTALL)
_CITATION_RE = re.compile(r"\[Source\s+(\d+)\]", re.I)


def _extract_json(raw: str) -> Dict[str, Any]:
    text = (raw or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    match = _JSON_BLOCK_RE.search(text)
    if match:
        text = match.group(0)
    return json.loads(text)


def _heuristic_route(task: str, include_report: bool) -> Dict[str, Any]:
    lower = task.lower()
    if include_report or any(k in lower for k in ("report", "whitepaper", "executive brief", "formal memo", "pdf")):
        return {
            "task_type": "report",
            "needs_analysis": True,
            "needs_report": True,
            "rationale": "Task requests a formal structured report.",
        }
    if any(k in lower for k in ("compare", "contrast", "difference", "versus", " vs ", "relationship", "analyze", "analyse")):
        return {
            "task_type": "comparison",
            "needs_analysis": True,
            "needs_report": include_report,
            "rationale": "Task requires comparative or analytical synthesis across evidence.",
        }
    if any(k in lower for k in ("summarize", "summarise", "summary", "overview", "key points", "takeaways")):
        return {
            "task_type": "summary",
            "needs_analysis": False,
            "needs_report": include_report,
            "rationale": "Task asks to summarize uploaded knowledge.",
        }
    if any(k in lower for k in ("research", "investigate", "deep dive", "evaluate", "strategy", "architecture", "recommend")):
        return {
            "task_type": "research",
            "needs_analysis": True,
            "needs_report": include_report,
            "rationale": "Complex multi-step research request.",
        }
    return {
        "task_type": "qa",
        "needs_analysis": False,
        "needs_report": include_report,
        "rationale": "Direct grounded Q&A request.",
    }


def _append_step(
    state: AgentState,
    agent: str,
    role: str,
    status: str,
    summary: str,
    output: str,
    latency_ms: float,
    error: str | None = None,
) -> List[Dict[str, Any]]:
    steps = list(state.get("steps") or [])
    steps.append(
        {
            "agent": agent,
            "role": role,
            "status": status,
            "summary": summary,
            "output": output[:6000],
            "latency_ms": round(latency_ms, 1),
            "error": error,
            "timestamp": utc_now_iso(),
        }
    )
    return steps


class AgentNodes:
    """Encapsulates the 6 specialized agents bound to shared RAG and LLM services."""

    def __init__(self, retriever: RAGRetriever, llm: GeminiLLMService) -> None:
        self.retriever = retriever
        self.llm = llm

    # ---------- Agent 1: Router ----------
    def router_node(self, state: AgentState) -> Dict[str, Any]:
        started = time.perf_counter()
        task = state["task"]
        include_report = bool(state.get("include_report", False))
        llm_used = bool(state.get("llm_used", False))
        decision = _heuristic_route(task, include_report)
        error_msg = None

        if self.llm.is_configured:
            try:
                raw = self.llm.generate(
                    ROUTER_SYSTEM_PROMPT,
                    f"User Request: {task}\nExplicit report requested: {include_report}",
                    temperature=0.0,
                )
                llm_used = True
                parsed = _extract_json(raw)
                task_type = str(parsed.get("task_type", decision["task_type"])).lower()
                if task_type in {"qa", "summary", "comparison", "research", "report"}:
                    decision["task_type"] = task_type
                decision["needs_analysis"] = bool(parsed.get("needs_analysis", decision["needs_analysis"]))
                decision["needs_report"] = bool(include_report or parsed.get("needs_report", decision["needs_report"]))
                decision["rationale"] = str(parsed.get("rationale", decision["rationale"]))
            except Exception as exc:
                error_msg = f"Router LLM fallback used ({exc.__class__.__name__})"

        route = ["Router", "Research"]
        if decision["needs_analysis"]:
            route.append("Analysis")
        route.extend(["Generation", "Verification"])
        if decision["needs_report"]:
            route.append("Report")

        elapsed = (time.perf_counter() - started) * 1000.0
        output = (
            f"**Task Type:** `{decision['task_type']}`\n"
            f"**Execution Route:** {' → '.join(route)}\n"
            f"**Rationale:** {decision['rationale']}"
        )
        steps = _append_step(
            state,
            agent="Router Agent",
            role="Task Classification & Routing",
            status="completed",
            summary=f"Classified as '{decision['task_type']}' → {' → '.join(route)}",
            output=output,
            latency_ms=elapsed,
            error=error_msg,
        )
        return {
            "task_type": decision["task_type"],
            "route": route,
            "needs_analysis": decision["needs_analysis"],
            "needs_report": decision["needs_report"],
            "retry_count": 0,
            "llm_used": llm_used,
            "steps": steps,
        }

    # ---------- Agent 2: Research (RAG) ----------
    def research_node(self, state: AgentState) -> Dict[str, Any]:
        started = time.perf_counter()
        task = state["task"]
        chunks = self.retriever.retrieve(
            query=task,
            top_k=int(state.get("top_k", 6)),
            document_ids=state.get("document_ids"),
            score_threshold=0.12,
            enable_reranking=True,
            user_id=state.get("user_id"),
        )
        citations = build_citations(chunks)
        llm_used = bool(state.get("llm_used", False))
        error_msg = None

        if not chunks:
            notes = (
                "No sufficiently relevant document chunks were retrieved from ChromaDB "
                "for this task. Downstream agents must explicitly note the lack of document evidence."
            )
            status = "completed"
            summary = "No matching chunks found in knowledge base"
        else:
            doc_names = sorted({c["filename"] for c in chunks})
            if self.llm.is_configured:
                try:
                    context = format_untrusted_context(chunks)
                    notes = self.llm.generate(
                        RESEARCH_SYSTEM_PROMPT,
                        f"Research Task: {task}\n\nRetrieved Sources:\n{context}\n\n"
                        "Extract structured evidence notes, key facts, and note any gaps.",
                        temperature=0.1,
                    )
                    llm_used = True
                    status = "completed"
                except LLMUnavailableError as exc:
                    error_msg = str(exc)
                    notes = self._fallback_research_notes(chunks)
                    status = "completed"
            else:
                error_msg = "GEMINI_API_KEY not configured — raw RAG excerpts collected."
                notes = self._fallback_research_notes(chunks)
                status = "completed"
            summary = f"Retrieved {len(chunks)} chunks from {len(doc_names)} document(s)"

        elapsed = (time.perf_counter() - started) * 1000.0
        steps = _append_step(
            state,
            agent="Research Agent",
            role="RAG Retrieval & Evidence Extraction",
            status=status,
            summary=summary,
            output=notes,
            latency_ms=elapsed,
            error=error_msg,
        )
        return {
            "retrieved_chunks": chunks,
            "citations": citations,
            "research_notes": notes,
            "llm_used": llm_used,
            "steps": steps,
        }

    def _fallback_research_notes(self, chunks: List[Dict[str, Any]]) -> str:
        lines = [f"Collected **{len(chunks)}** relevant passage(s) from ChromaDB:"]
        for i, c in enumerate(chunks, start=1):
            page = f", Page {c['page_number']}" if c.get("page_number") else ""
            lines.append(
                f"- **[Source {i}] {c['filename']}{page}** (score `{c['score']:.2f}`): "
                f"{c['content'][:280].replace(chr(10), ' ')}"
            )
        return "\n".join(lines)

    # ---------- Agent 3: Analysis ----------
    def analysis_node(self, state: AgentState) -> Dict[str, Any]:
        started = time.perf_counter()
        chunks = state.get("retrieved_chunks") or []
        research_notes = state.get("research_notes", "")
        llm_used = bool(state.get("llm_used", False))
        error_msg = None

        if not chunks:
            notes = "No document evidence available to analyze or cross-compare."
            summary = "Skipped deep comparison — no retrieved sources"
        elif self.llm.is_configured:
            try:
                context = format_untrusted_context(chunks)
                notes = self.llm.generate(
                    ANALYSIS_SYSTEM_PROMPT,
                    f"Task: {state['task']}\n\n"
                    f"Research Notes:\n{research_notes}\n\n"
                    f"Source Chunks:\n{context}\n\n"
                    "Identify relationships, comparisons, key patterns, and structured findings.",
                    temperature=0.2,
                )
                llm_used = True
                summary = "Completed cross-document synthesis & structured analysis"
            except LLMUnavailableError as exc:
                error_msg = str(exc)
                notes = self._fallback_analysis_notes(chunks)
                summary = "Structural source breakdown prepared (Gemini unavailable)"
        else:
            error_msg = "GEMINI_API_KEY not configured — structural source breakdown generated."
            notes = self._fallback_analysis_notes(chunks)
            summary = f"Grouped {len(chunks)} excerpts across documents"

        elapsed = (time.perf_counter() - started) * 1000.0
        steps = _append_step(
            state,
            agent="Analysis Agent",
            role="Synthesis & Multi-Document Comparison",
            status="completed",
            summary=summary,
            output=notes,
            latency_ms=elapsed,
            error=error_msg,
        )
        return {
            "analysis_notes": notes,
            "llm_used": llm_used,
            "steps": steps,
        }

    def _fallback_analysis_notes(self, chunks: List[Dict[str, Any]]) -> str:
        by_doc: Dict[str, int] = {}
        for c in chunks:
            by_doc[c["filename"]] = by_doc.get(c["filename"], 0) + 1
        lines = ["**Evidence Distribution Across Documents:**"]
        for name, count in by_doc.items():
            lines.append(f"- `{name}`: {count} relevant chunk(s)")
        avg_score = sum(float(c.get("score", 0.0)) for c in chunks) / max(1, len(chunks))
        lines.append(f"\nAverage retrieval relevance: **{avg_score:.2f}**")
        return "\n".join(lines)

    # ---------- Agent 4: Generation ----------
    def generation_node(self, state: AgentState) -> Dict[str, Any]:
        started = time.perf_counter()
        chunks = state.get("retrieved_chunks") or []
        retry_count = int(state.get("retry_count", 0))
        feedback = state.get("verification_feedback", "")
        llm_used = bool(state.get("llm_used", False))
        error_msg = None

        if not chunks:
            if state.get("allow_general_knowledge") and self.llm.is_configured:
                try:
                    draft = self.llm.generate(
                        GENERATION_SYSTEM_PROMPT,
                        "No uploaded documents matched the request. Begin with a clear disclaimer stating "
                        "that the answer uses general AI knowledge rather than uploaded documents.\n\n"
                        f"Task: {state['task']}",
                    )
                    llm_used = True
                except LLMUnavailableError as exc:
                    error_msg = str(exc)
                    draft = (
                        "**Insufficient Context:** No relevant passages were found in your uploaded documents, "
                        f"and Gemini is unavailable ({exc})."
                    )
            else:
                draft = (
                    "**Insufficient Context:** Your uploaded knowledge base does not contain sufficient "
                    "evidence to answer this request. Upload relevant documents in the Knowledge Base and retry."
                )
        elif self.llm.is_configured:
            try:
                context = format_untrusted_context(chunks)
                retry_section = (
                    f"\n\nCRITICAL CORRECTION REQUESTED BY VERIFICATION AGENT (Attempt {retry_count}):\n{feedback}\n"
                    "Revise the answer to eliminate every unsupported claim and fix all citation references."
                    if feedback and retry_count > 0
                    else ""
                )
                analysis_section = (
                    f"\n\nAnalysis Agent Findings:\n{state['analysis_notes']}"
                    if state.get("analysis_notes")
                    else ""
                )
                user_prompt = (
                    f"Task: {state['task']}\n\n"
                    f"Research Agent Notes:\n{state.get('research_notes', '')}"
                    f"{analysis_section}\n\n"
                    f"Retrieved Sources:\n{context}"
                    f"{retry_section}\n\n"
                    "Write a well-structured, comprehensive response citing inline as [Source N]."
                )
                draft = self.llm.generate(GENERATION_SYSTEM_PROMPT, user_prompt, temperature=0.2)
                llm_used = True
            except LLMUnavailableError as exc:
                error_msg = str(exc)
                draft = self._fallback_generation(state["task"], chunks, str(exc))
        else:
            error_msg = "GEMINI_API_KEY not configured — retrieval-only summary returned."
            draft = self._fallback_generation(
                state["task"],
                chunks,
                "Configure GEMINI_API_KEY in backend/.env to enable Gemini synthesis.",
            )

        elapsed = (time.perf_counter() - started) * 1000.0
        status = "retried" if retry_count > 0 else "completed"
        summary = (
            f"Regenerated answer after verification feedback (attempt {retry_count + 1})"
            if retry_count > 0
            else "Generated source-grounded response"
        )
        steps = _append_step(
            state,
            agent="Generation Agent",
            role="Grounded Response Synthesis",
            status=status,
            summary=summary,
            output=draft,
            latency_ms=elapsed,
            error=error_msg,
        )
        return {
            "draft_answer": draft,
            "final_answer": draft,
            "llm_used": llm_used,
            "steps": steps,
        }

    def _fallback_generation(self, task: str, chunks: List[Dict[str, Any]], reason: str) -> str:
        lines = [
            f"> **Retrieval-Only Mode:** {reason}",
            "",
            f"Evidence retrieved for **{task}**:",
            "",
        ]
        for idx, c in enumerate(chunks, start=1):
            page = f", Page {c['page_number']}" if c.get("page_number") else ""
            lines.append(f"**[Source {idx}] {c['filename']}{page}** *(relevance: {c['score']:.2f})*")
            lines.append(f"> {c['content'][:400].strip()}")
            lines.append("")
        return "\n".join(lines).strip()

    # ---------- Agent 5: Verification ----------
    def verification_node(self, state: AgentState) -> Dict[str, Any]:
        started = time.perf_counter()
        chunks = state.get("retrieved_chunks") or []
        draft = state.get("draft_answer") or ""
        retry_count = int(state.get("retry_count", 0))
        max_retries = int(state.get("max_retries", 2))
        llm_used = bool(state.get("llm_used", False))
        error_msg = None

        # Always run deterministic citation bounds check first.
        cited_nums = [int(n) for n in _CITATION_RE.findall(draft)]
        citation_issues: List[str] = []
        if cited_nums:
            bad = sorted({n for n in cited_nums if n < 1 or n > len(chunks)})
            if bad:
                citation_issues.append(
                    f"Out-of-range citation(s) detected: {', '.join(f'[Source {n}]' for n in bad)} "
                    f"(valid range: 1..{len(chunks)})."
                )

        if not chunks:
            verification = {
                "is_supported": False,
                "confidence": 0.0,
                "verdict": "unsupported",
                "unsupported_claims": ["No retrieved documents support this request."],
                "citation_issues": [],
                "feedback": "Cannot verify without retrieved document evidence.",
                "retries_used": retry_count,
            }
        elif self.llm.is_configured and llm_used:
            faithfulness = compute_answer_faithfulness(draft, chunks)
            try:
                context = format_untrusted_context(chunks)
                raw = self.llm.generate(
                    VERIFICATION_SYSTEM_PROMPT,
                    f"Retrieved Sources (total {len(chunks)}):\n{context}\n\n"
                    f"Draft Answer to Verify:\n{draft}\n\n"
                    "Audit whether every factual claim and citation in the Draft Answer is supported.",
                    temperature=0.0,
                )
                parsed = _extract_json(raw)
                verdict = str(parsed.get("verdict", "partially_supported"))
                if verdict not in {"verified", "partially_supported", "unsupported"}:
                    verdict = "partially_supported"
                unsupported_claims = [str(x) for x in (parsed.get("unsupported_claims") or [])]
                llm_citation_issues = [str(x) for x in (parsed.get("citation_issues") or [])]
                all_cit_issues = list(dict.fromkeys(citation_issues + llm_citation_issues))
                is_supported = bool(parsed.get("is_supported", False)) and not citation_issues and verdict == "verified"
                confidence = round(max(0.0, min(1.0, float(parsed.get("confidence", faithfulness)))), 3)
                verification = {
                    "is_supported": is_supported,
                    "confidence": confidence,
                    "verdict": verdict if not citation_issues else "partially_supported",
                    "unsupported_claims": unsupported_claims,
                    "citation_issues": all_cit_issues,
                    "feedback": str(parsed.get("feedback", "")).strip(),
                    "retries_used": retry_count,
                }
            except Exception as exc:
                error_msg = f"Verification LLM fallback used ({exc.__class__.__name__})"
                verification = {
                    "is_supported": faithfulness >= 0.40 and not citation_issues,
                    "confidence": faithfulness,
                    "verdict": "partially_supported" if faithfulness >= 0.25 else "unsupported",
                    "unsupported_claims": [],
                    "citation_issues": citation_issues,
                    "feedback": f"Heuristic grounding score: {faithfulness:.2f}.",
                    "retries_used": retry_count,
                }
        else:
            # Never claim verified when LLM generation/verification did not run.
            verification = {
                "is_supported": False,
                "confidence": 0.0,
                "verdict": "unverified_no_llm",
                "unsupported_claims": [],
                "citation_issues": citation_issues,
                "feedback": "Raw retrieval-only output; Gemini verification skipped (no API key configured).",
                "retries_used": retry_count,
            }

        will_retry = (
            bool(chunks)
            and self.llm.is_configured
            and llm_used
            and verification["verdict"] == "unsupported"
            and retry_count < max_retries
        )
        next_retry = retry_count + 1 if will_retry else retry_count

        elapsed = (time.perf_counter() - started) * 1000.0
        output = (
            f"**Verdict:** `{verification['verdict']}` | "
            f"**Supported:** `{verification['is_supported']}` | "
            f"**Confidence:** `{verification['confidence']:.2f}`\n\n"
            f"**Feedback:** {verification['feedback'] or 'None'}\n"
            + (
                "\n**Unsupported Claims:**\n" + "\n".join(f"- {c}" for c in verification["unsupported_claims"])
                if verification["unsupported_claims"]
                else ""
            )
            + (
                "\n**Citation Issues:**\n" + "\n".join(f"- {c}" for c in verification["citation_issues"])
                if verification["citation_issues"]
                else ""
            )
            + ("\n\n*Triggering regeneration via Generation Agent...*" if will_retry else "")
        )
        steps = _append_step(
            state,
            agent="Verification Agent",
            role="Fact-Checking & Citation Auditing",
            status="retried" if will_retry else "completed",
            summary=f"Verdict: {verification['verdict']} (confidence {verification['confidence']:.2f})",
            output=output,
            latency_ms=elapsed,
            error=error_msg,
        )
        return {
            "verification": verification,
            "verification_feedback": verification["feedback"] + (
                " | Issues: " + "; ".join(verification["unsupported_claims"] + verification["citation_issues"])
                if (verification["unsupported_claims"] or verification["citation_issues"])
                else ""
            ),
            "retry_count": next_retry,
            "final_answer": draft,
            "steps": steps,
        }

    # ---------- Agent 6: Report ----------
    def report_node(self, state: AgentState) -> Dict[str, Any]:
        started = time.perf_counter()
        chunks = state.get("retrieved_chunks") or []
        verification = state.get("verification") or {}
        llm_used = bool(state.get("llm_used", False))
        error_msg = None

        if self.llm.is_configured and chunks:
            try:
                context = format_untrusted_context(chunks)
                report_md = self.llm.generate(
                    REPORT_SYSTEM_PROMPT,
                    f"Task: {state['task']}\n\n"
                    f"Verified Answer:\n{state.get('final_answer', '')}\n\n"
                    f"Analysis Findings:\n{state.get('analysis_notes', '')}\n\n"
                    f"Verification Verdict: {verification.get('verdict')} "
                    f"(confidence {verification.get('confidence', 0):.2f})\n"
                    f"Verification Notes: {verification.get('feedback', '')}\n\n"
                    f"Sources:\n{context}",
                    temperature=0.2,
                )
                llm_used = True
            except LLMUnavailableError as exc:
                error_msg = str(exc)
                report_md = self._fallback_report(state)
        else:
            if not self.llm.is_configured:
                error_msg = "GEMINI_API_KEY not configured — structured draft assembled from retrieved evidence."
            report_md = self._fallback_report(state)

        elapsed = (time.perf_counter() - started) * 1000.0
        steps = _append_step(
            state,
            agent="Report Agent",
            role="Executive Report Assembly",
            status="completed",
            summary="Structured research report compiled with citations",
            output=report_md,
            latency_ms=elapsed,
            error=error_msg,
        )
        return {
            "report_markdown": report_md,
            "llm_used": llm_used,
            "steps": steps,
        }

    def _fallback_report(self, state: AgentState) -> str:
        verification = state.get("verification") or {}
        citations = state.get("citations") or []
        ref_lines = [
            f"- **[Source {c['source_number']}]** {c['filename']}"
            + (f", Page {c['page_number']}" if c.get("page_number") else "")
            + f" (score `{c['score']:.2f}`)"
            for c in citations
        ]
        return "\n".join(
            [
                f"## 1. Executive Summary\nStructured research report for: **{state['task']}**.",
                f"## 2. Research Findings\n{state.get('final_answer', '')}",
                f"## 3. Verification Assessment\nVerdict: `{verification.get('verdict', 'unverified_no_llm')}` "
                f"— {verification.get('feedback', '')}",
                "## 4. References\n" + ("\n".join(ref_lines) if ref_lines else "No references available."),
            ]
        )
