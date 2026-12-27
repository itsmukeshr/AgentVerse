"""Persistent ChromaDB wrapper supporting similarity search, filtering, and deletion."""

from __future__ import annotations

import logging
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional

import chromadb
from chromadb.config import Settings as ChromaSettings

logger = logging.getLogger(__name__)


class ChromaVectorStore:
    """Manages document chunk vectors and metadata in a persistent ChromaDB collection."""

    def __init__(self, persist_dir: Path, collection_name: str = "agentverse_documents") -> None:
        self.persist_dir = Path(persist_dir)
        self.persist_dir.mkdir(parents=True, exist_ok=True)
        self.collection_name = collection_name
        self._lock = threading.Lock()
        self._client = chromadb.PersistentClient(
            path=str(self.persist_dir),
            settings=ChromaSettings(anonymized_telemetry=False, allow_reset=False),
        )
        # Use cosine distance so 1.0 - distance maps cleanly to similarity in [0, 1] for normalized vectors.
        self._collection = self._client.get_or_create_collection(
            name=self.collection_name,
            metadata={"hnsw:space": "cosine"},
        )

    def add_chunks(
        self,
        chunk_ids: List[str],
        texts: List[str],
        embeddings: List[List[float]],
        metadatas: List[Dict[str, Any]],
    ) -> int:
        if not chunk_ids:
            return 0
        if not (len(chunk_ids) == len(texts) == len(embeddings) == len(metadatas)):
            raise ValueError("chunk_ids, texts, embeddings, and metadatas must have equal length.")

        # Chroma metadata values must be str, int, float, or bool.
        sanitized_meta = []
        for meta in metadatas:
            clean = {}
            for k, v in meta.items():
                if v is None:
                    continue
                if isinstance(v, (str, int, float, bool)):
                    clean[k] = v
                else:
                    clean[k] = str(v)
            sanitized_meta.append(clean)

        with self._lock:
            batch_size = 200
            for start in range(0, len(chunk_ids), batch_size):
                end = start + batch_size
                self._collection.upsert(
                    ids=chunk_ids[start:end],
                    documents=texts[start:end],
                    embeddings=embeddings[start:end],
                    metadatas=sanitized_meta[start:end],
                )
        return len(chunk_ids)

    def similarity_search(
        self,
        query_embedding: List[float],
        top_k: int = 5,
        document_ids: Optional[List[str]] = None,
        metadata_filter: Optional[Dict[str, Any]] = None,
    ) -> List[Dict[str, Any]]:
        """Query ChromaDB and return chunks ordered by descending cosine similarity."""
        total = self.count()
        if total == 0:
            return []

        where_clauses: List[Dict[str, Any]] = []
        if document_ids:
            unique_ids = [d for d in dict.fromkeys(document_ids) if d]
            if len(unique_ids) == 1:
                where_clauses.append({"document_id": unique_ids[0]})
            elif len(unique_ids) > 1:
                where_clauses.append({"document_id": {"$in": unique_ids}})
        if metadata_filter:
            where_clauses.append(metadata_filter)

        where: Optional[Dict[str, Any]] = None
        if len(where_clauses) == 1:
            where = where_clauses[0]
        elif len(where_clauses) > 1:
            where = {"$and": where_clauses}

        n_results = max(1, min(top_k, total))
        try:
            raw = self._collection.query(
                query_embeddings=[query_embedding],
                n_results=n_results,
                where=where,
                include=["documents", "metadatas", "distances"],
            )
        except Exception as exc:
            logger.warning("ChromaDB query failed: %s", exc)
            return []

        ids = (raw.get("ids") or [[]])[0]
        docs = (raw.get("documents") or [[]])[0]
        metas = (raw.get("metadatas") or [[]])[0]
        distances = (raw.get("distances") or [[]])[0]

        results: List[Dict[str, Any]] = []
        for cid, content, meta, dist in zip(ids, docs, metas, distances):
            # Cosine distance is in [0, 2]; convert to similarity clipped to [0, 1].
            similarity = max(0.0, min(1.0, 1.0 - float(dist)))
            metadata = meta or {}
            results.append(
                {
                    "chunk_id": cid,
                    "document_id": str(metadata.get("document_id", "")),
                    "filename": str(metadata.get("filename", "Unknown Document")),
                    "page_number": metadata.get("page_number"),
                    "chunk_index": int(metadata.get("chunk_index", 0)),
                    "content": content or "",
                    "vector_score": round(similarity, 4),
                    "score": round(similarity, 4),
                    "metadata": metadata,
                }
            )
        return results

    def get_document_chunks(self, document_id: str, limit: int = 200) -> List[Dict[str, Any]]:
        """Return ordered chunks belonging to a single document."""
        raw = self._collection.get(
            where={"document_id": document_id},
            include=["documents", "metadatas"],
            limit=limit,
        )
        ids = raw.get("ids") or []
        docs = raw.get("documents") or []
        metas = raw.get("metadatas") or []
        chunks: List[Dict[str, Any]] = []
        for cid, content, meta in zip(ids, docs, metas):
            metadata = meta or {}
            chunks.append(
                {
                    "chunk_id": cid,
                    "document_id": str(metadata.get("document_id", document_id)),
                    "filename": str(metadata.get("filename", "Unknown Document")),
                    "page_number": metadata.get("page_number"),
                    "chunk_index": int(metadata.get("chunk_index", 0)),
                    "content": content or "",
                    "score": 1.0,
                    "vector_score": 1.0,
                    "metadata": metadata,
                }
            )
        chunks.sort(key=lambda c: (c.get("page_number") or 0, c.get("chunk_index") or 0))
        return chunks

    def delete_document(self, document_id: str) -> None:
        with self._lock:
            self._collection.delete(where={"document_id": document_id})

    def count(self) -> int:
        try:
            return int(self._collection.count())
        except Exception:
            return 0

    def ping(self) -> bool:
        try:
            _ = self._collection.count()
            return True
        except Exception:
            return False
