"""Shared application container providing clean dependency injection to API routes."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict

from fastapi import Request

from app.agents.graph import MultiAgentOrchestrator
from app.config import Settings
from app.database.sqlite_db import SQLiteDatabase
from app.embeddings.embedder import EmbeddingService, get_embedding_service
from app.rag.pipeline import RAGPipeline
from app.rag.retriever import RAGRetriever
from app.services.analysis_service import AnalysisService
from app.services.document_service import DocumentService
from app.services.evaluation_service import EvaluationService
from app.services.llm_service import GeminiLLMService
from app.services.report_service import ReportService
from app.services.supabase_auth_service import SupabaseAuthService
from app.vectorstore.chroma_store import ChromaVectorStore


@dataclass
class AppContainer:
    settings: Settings
    db: SQLiteDatabase
    embedder: EmbeddingService
    vectorstore: ChromaVectorStore
    retriever: RAGRetriever
    llm: GeminiLLMService
    auth_service: SupabaseAuthService
    rag_pipeline: RAGPipeline
    document_service: DocumentService
    analysis_service: AnalysisService
    report_service: ReportService
    evaluation_service: EvaluationService
    orchestrator: MultiAgentOrchestrator

    def effective_settings(self) -> Dict[str, Any]:
        overrides = self.db.get_settings_overrides()
        return {
            "gemini_configured": self.llm.is_configured,
            "gemini_model": self.settings.gemini_model,
            "supabase_configured": self.auth_service.is_configured,
            "embedding_model": self.settings.embedding_model,
            "default_chunk_size": int(overrides.get("default_chunk_size", self.settings.default_chunk_size)),
            "default_chunk_overlap": int(overrides.get("default_chunk_overlap", self.settings.default_chunk_overlap)),
            "default_top_k": int(overrides.get("default_top_k", self.settings.default_top_k)),
            "default_score_threshold": float(
                overrides.get("default_score_threshold", self.settings.default_score_threshold)
            ),
            "enable_reranking": bool(overrides.get("enable_reranking", self.settings.enable_reranking)),
            "agent_max_retries": int(overrides.get("agent_max_retries", self.settings.agent_max_retries)),
            "max_file_size_mb": self.settings.max_file_size_mb,
            "chroma_collection_name": self.settings.chroma_collection_name,
        }


def build_container(
    settings: Settings,
    embedder: EmbeddingService | None = None,
    llm: GeminiLLMService | None = None,
    auth_service: SupabaseAuthService | None = None,
) -> AppContainer:
    settings.ensure_directories()
    db = SQLiteDatabase(settings.sqlite_path)
    emb = embedder or get_embedding_service(settings.embedding_model, settings.hf_token)
    vectorstore = ChromaVectorStore(settings.chroma_dir, settings.chroma_collection_name)
    retriever = RAGRetriever(embedder=emb, vectorstore=vectorstore)
    gemini = llm or GeminiLLMService(api_key=settings.gemini_api_key, model=settings.gemini_model)
    auth = auth_service or SupabaseAuthService(
        supabase_url=settings.supabase_url,
        secret_key=settings.supabase_secret_key,
        publishable_key=settings.supabase_publishable_key,
    )
    rag_pipeline = RAGPipeline(retriever=retriever, llm=gemini)
    document_service = DocumentService(settings=settings, db=db, embedder=emb, vectorstore=vectorstore)
    analysis_service = AnalysisService(db=db, vectorstore=vectorstore, llm=gemini)
    report_service = ReportService(settings=settings, db=db, retriever=retriever, llm=gemini)
    evaluation_service = EvaluationService(db=db, vectorstore=vectorstore)
    orchestrator = MultiAgentOrchestrator(
        retriever=retriever,
        llm=gemini,
        default_max_retries=settings.agent_max_retries,
    )
    return AppContainer(
        settings=settings,
        db=db,
        embedder=emb,
        vectorstore=vectorstore,
        retriever=retriever,
        llm=gemini,
        auth_service=auth,
        rag_pipeline=rag_pipeline,
        document_service=document_service,
        analysis_service=analysis_service,
        report_service=report_service,
        evaluation_service=evaluation_service,
        orchestrator=orchestrator,
    )


def get_container(request: Request) -> AppContainer:
    return request.app.state.container
