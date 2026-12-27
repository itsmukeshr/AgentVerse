"""End-to-end retrieval stage: embed query -> ChromaDB similarity search -> threshold -> optional rerank."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from app.embeddings.embedder import EmbeddingService
from app.rag.reranker import rerank_chunks
from app.vectorstore.chroma_store import ChromaVectorStore


class RAGRetriever:
    """Retrieves the most relevant document chunks with similarity scores and metadata."""

    def __init__(self, embedder: EmbeddingService, vectorstore: ChromaVectorStore) -> None:
        self.embedder = embedder
        self.vectorstore = vectorstore

    def retrieve(
        self,
        query: str,
        top_k: int = 5,
        document_ids: Optional[List[str]] = None,
        score_threshold: float = 0.20,
        enable_reranking: bool = True,
        metadata_filter: Optional[Dict[str, Any]] = None,
        user_id: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        if not query or not query.strip():
            return []
        if self.vectorstore.count() == 0:
            return []

        query_embedding = self.embedder.embed_query(query)
        # Fetch extra candidates when reranking so strong lexical matches can float up.
        fetch_k = min(max(top_k * 3, top_k + 4), 40) if enable_reranking else top_k

        candidates = self.vectorstore.similarity_search(
            query_embedding=query_embedding,
            top_k=fetch_k,
            document_ids=document_ids,
            metadata_filter=metadata_filter,
            user_id=user_id,
        )
        if not candidates:
            return []

        if enable_reranking:
            ranked = rerank_chunks(query, candidates, top_k=top_k)
        else:
            ranked = candidates[:top_k]

        # Filter out clearly unrelated chunks using the configured similarity threshold.
        filtered = [c for c in ranked if float(c.get("score", 0.0)) >= score_threshold]
        return filtered
