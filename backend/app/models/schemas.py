"""Pydantic schemas for request/response validation across AgentVerse."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


# ---------- Documents ----------

class DocumentInfo(BaseModel):
    id: str
    filename: str
    file_type: str
    file_size_bytes: int
    page_count: int = 0
    chunk_count: int = 0
    char_count: int = 0
    status: Literal["processing", "ready", "failed"] = "ready"
    error_message: Optional[str] = None
    injection_warnings: int = 0
    chunk_size: int = 800
    chunk_overlap: int = 150
    created_at: str
    updated_at: str


class DocumentUploadResponse(BaseModel):
    uploaded: List[DocumentInfo]
    failed: List[Dict[str, str]] = Field(default_factory=list)


class DocumentSearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    document_ids: Optional[List[str]] = None
    top_k: int = Field(default=5, ge=1, le=20)
    score_threshold: float = Field(default=0.0, ge=0.0, le=1.0)
    enable_reranking: bool = True


class RetrievedChunk(BaseModel):
    chunk_id: str
    document_id: str
    filename: str
    page_number: Optional[int] = None
    chunk_index: int = 0
    content: str
    score: float
    vector_score: Optional[float] = None
    rerank_score: Optional[float] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)


class SourceCitation(BaseModel):
    source_number: int
    document_id: str
    filename: str
    page_number: Optional[int] = None
    chunk_index: int = 0
    score: float
    snippet: str


class DocumentSearchResponse(BaseModel):
    query: str
    results: List[RetrievedChunk]
    total_results: int


# ---------- RAG Chat ----------

class RAGQueryRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=4000)
    conversation_id: Optional[str] = None
    document_ids: Optional[List[str]] = None
    top_k: Optional[int] = Field(default=None, ge=1, le=20)
    score_threshold: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    enable_reranking: Optional[bool] = None
    allow_general_knowledge: bool = False


class RAGQueryResponse(BaseModel):
    query_id: str
    conversation_id: str
    query: str
    answer: str
    mode: Literal["rag_verified", "rag_limited", "insufficient_context", "retrieval_only", "error"]
    sufficient_context: bool
    llm_used: bool
    citations: List[SourceCitation] = Field(default_factory=list)
    retrieved_chunks: List[RetrievedChunk] = Field(default_factory=list)
    context_relevance: float = 0.0
    answer_faithfulness: float = 0.0
    latency_ms: float = 0.0
    warning: Optional[str] = None
    created_at: str


class ConversationSummary(BaseModel):
    id: str
    title: str
    message_count: int = 0
    created_at: str
    updated_at: str


class MessageRecord(BaseModel):
    id: str
    conversation_id: str
    role: Literal["user", "assistant"]
    content: str
    query_id: Optional[str] = None
    mode: Optional[str] = None
    citations: List[SourceCitation] = Field(default_factory=list)
    retrieved_chunks: List[RetrievedChunk] = Field(default_factory=list)
    created_at: str


class ConversationDetail(BaseModel):
    id: str
    title: str
    created_at: str
    updated_at: str
    messages: List[MessageRecord] = Field(default_factory=list)


class FeedbackRequest(BaseModel):
    query_id: str
    rating: Literal["up", "down"]
    comment: Optional[str] = Field(default=None, max_length=1000)


# ---------- Multi-Agent ----------

class AgentRunRequest(BaseModel):
    task: str = Field(..., min_length=3, max_length=5000)
    document_ids: Optional[List[str]] = None
    top_k: int = Field(default=6, ge=1, le=20)
    include_report: bool = False
    allow_general_knowledge: bool = False
    max_retries: Optional[int] = Field(default=None, ge=0, le=5)


class AgentStepTrace(BaseModel):
    agent: str
    role: str
    status: Literal["completed", "skipped", "failed", "retried"]
    summary: str
    output: str
    latency_ms: float = 0.0
    error: Optional[str] = None
    timestamp: str


class VerificationResult(BaseModel):
    is_supported: bool
    confidence: float
    verdict: Literal["verified", "partially_supported", "unsupported", "unverified_no_llm"]
    unsupported_claims: List[str] = Field(default_factory=list)
    citation_issues: List[str] = Field(default_factory=list)
    feedback: str = ""
    retries_used: int = 0


class AgentRunResponse(BaseModel):
    task_id: str
    task: str
    task_type: str
    status: Literal["queued", "running", "completed", "failed"]
    route: List[str] = Field(default_factory=list)
    final_answer: str = ""
    research_notes: str = ""
    analysis_notes: str = ""
    report_markdown: str = ""
    verification: Optional[VerificationResult] = None
    citations: List[SourceCitation] = Field(default_factory=list)
    retrieved_chunks: List[RetrievedChunk] = Field(default_factory=list)
    steps: List[AgentStepTrace] = Field(default_factory=list)
    error: Optional[str] = None
    total_latency_ms: float = 0.0
    llm_used: bool = False
    created_at: str
    completed_at: Optional[str] = None


# ---------- Document Analysis ----------

class SummarizeRequest(BaseModel):
    document_id: str
    mode: Literal["summary", "key_points", "topics", "qa_set"] = "summary"
    num_items: int = Field(default=6, ge=2, le=20)


class AnalysisResponse(BaseModel):
    document_ids: List[str]
    mode: str
    result_markdown: str
    citations: List[SourceCitation] = Field(default_factory=list)
    llm_used: bool = False
    warning: Optional[str] = None


class CompareRequest(BaseModel):
    document_ids: List[str] = Field(..., min_length=2, max_length=6)
    focus: Optional[str] = Field(default=None, max_length=1000)


# ---------- Reports ----------

class ReportGenerateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    topic: str = Field(..., min_length=3, max_length=2000)
    document_ids: Optional[List[str]] = None
    top_k: int = Field(default=8, ge=2, le=20)


class ReportInfo(BaseModel):
    id: str
    title: str
    topic: str
    content_markdown: str
    citations: List[SourceCitation] = Field(default_factory=list)
    document_ids: List[str] = Field(default_factory=list)
    pdf_available: bool = False
    llm_used: bool = False
    created_at: str


# ---------- Dashboard / System / Settings ----------

class RuntimeSettingsUpdate(BaseModel):
    default_chunk_size: Optional[int] = Field(default=None, ge=100, le=4000)
    default_chunk_overlap: Optional[int] = Field(default=None, ge=0, le=1000)
    default_top_k: Optional[int] = Field(default=None, ge=1, le=20)
    default_score_threshold: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    enable_reranking: Optional[bool] = None
    agent_max_retries: Optional[int] = Field(default=None, ge=0, le=5)


class RuntimeSettingsView(BaseModel):
    gemini_configured: bool
    gemini_model: str
    embedding_model: str
    default_chunk_size: int
    default_chunk_overlap: int
    default_top_k: int
    default_score_threshold: float
    enable_reranking: bool
    agent_max_retries: int
    max_file_size_mb: int
    chroma_collection_name: str


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    version: str
    gemini_configured: bool
    gemini_model: str
    embedding_model: str
    embedding_loaded: bool
    chromadb_status: str
    chromadb_chunks: int
    sqlite_status: str
    documents_count: int


class DashboardStatsResponse(BaseModel):
    documents_count: int
    ready_documents: int
    total_chunks: int
    total_queries: int
    total_agent_runs: int
    total_reports: int
    avg_context_relevance: float
    avg_answer_faithfulness: float
    avg_latency_ms: float
    feedback_up: int
    feedback_down: int
    recent_queries: List[Dict[str, Any]] = Field(default_factory=list)
    recent_agent_runs: List[Dict[str, Any]] = Field(default_factory=list)
    query_mode_breakdown: Dict[str, int] = Field(default_factory=dict)
    daily_activity: List[Dict[str, Any]] = Field(default_factory=list)
