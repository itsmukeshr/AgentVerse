"""Persistent ChromaDB wrapper with strict per-user_id isolation and slim serverless fallback."""

from __future__ import annotations

import json
import logging
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np

logger = logging.getLogger(__name__)

try:
    import chromadb
    from chromadb.config import Settings as ChromaSettings

    _CHROMA_AVAILABLE = True
except ImportError:
    chromadb = None  # type: ignore[assignment]
    ChromaSettings = None  # type: ignore[assignment]
    _CHROMA_AVAILABLE = False


class ChromaVectorStore:
    """Uses persistent ChromaDB when installed, or a pure-NumPy cosine store on slim serverless."""

    def __init__(self, persist_dir: Path, collection_name: str = "agentverse_documents") -> None:
        self.persist_dir = Path(persist_dir)
        self.persist_dir.mkdir(parents=True, exist_ok=True)
        self.collection_name = collection_name
        self._lock = threading.Lock()
        self._use_chroma = _CHROMA_AVAILABLE

        if self._use_chroma:
            self._client = chromadb.PersistentClient(
                path=str(self.persist_dir),
                settings=ChromaSettings(anonymized_telemetry=False, allow_reset=False),
            )
            self._collection = self._client.get_or_create_collection(
                name=self.collection_name,
                metadata={"hnsw:space": "cosine"},
            )
        else:
            logger.info("chromadb not installed; using NumPy JSON cosine vector store fallback.")
            self._client = None
            self._collection = None
            self._store_file = self.persist_dir / f"{self.collection_name}.vectors.json"
            self._records: Dict[str, Dict[str, Any]] = self._load_fallback()

    def _load_fallback(self) -> Dict[str, Dict[str, Any]]:
        if not self._store_file.exists():
            return {}
        try:
            return json.loads(self._store_file.read_text(encoding="utf-8"))
        except Exception:
            return {}

    def _save_fallback(self) -> None:
        try:
            self._store_file.write_text(json.dumps(self._records), encoding="utf-8")
        except Exception as exc:
            logger.warning("Failed persisting fallback vector store: %s", exc)

    @staticmethod
    def _sanitize_meta(meta: Dict[str, Any]) -> Dict[str, Any]:
        clean: Dict[str, Any] = {}
        for k, v in meta.items():
            if v is None:
                continue
            clean[k] = v if isinstance(v, (str, int, float, bool)) else str(v)
        return clean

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

        sanitized_meta = [self._sanitize_meta(m) for m in metadatas]

        with self._lock:
            if self._use_chroma:
                batch_size = 200
                for start in range(0, len(chunk_ids), batch_size):
                    end = start + batch_size
                    self._collection.upsert(
                        ids=chunk_ids[start:end],
                        documents=texts[start:end],
                        embeddings=embeddings[start:end],
                        metadatas=sanitized_meta[start:end],
                    )
            else:
                for cid, text, emb, meta in zip(chunk_ids, texts, embeddings, sanitized_meta):
                    self._records[cid] = {
                        "chunk_id": cid,
                        "content": text,
                        "embedding": emb,
                        "metadata": meta,
                    }
                self._save_fallback()
        return len(chunk_ids)

    def similarity_search(
        self,
        query_embedding: List[float],
        top_k: int = 5,
        document_ids: Optional[List[str]] = None,
        metadata_filter: Optional[Dict[str, Any]] = None,
        user_id: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Query vectors strictly scoped to user_id when provided."""
        total = self.count()
        if total == 0:
            return []

        if self._use_chroma:
            return self._chroma_search(query_embedding, top_k, document_ids, metadata_filter, user_id, total)
        return self._fallback_search(query_embedding, top_k, document_ids, metadata_filter, user_id)

    def _chroma_search(
        self,
        query_embedding: List[float],
        top_k: int,
        document_ids: Optional[List[str]],
        metadata_filter: Optional[Dict[str, Any]],
        user_id: Optional[str],
        total: int,
    ) -> List[Dict[str, Any]]:
        where_clauses: List[Dict[str, Any]] = []
        if user_id:
            where_clauses.append({"user_id": str(user_id)})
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
            similarity = max(0.0, min(1.0, 1.0 - float(dist)))
            metadata = meta or {}
            if user_id and str(metadata.get("user_id", "")) != str(user_id):
                continue
            results.append(
                {
                    "chunk_id": cid,
                    "document_id": str(metadata.get("document_id", "")),
                    "user_id": str(metadata.get("user_id", "")),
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

    def _fallback_search(
        self,
        query_embedding: List[float],
        top_k: int,
        document_ids: Optional[List[str]],
        metadata_filter: Optional[Dict[str, Any]],
        user_id: Optional[str],
    ) -> List[Dict[str, Any]]:
        q = np.asarray(query_embedding, dtype=np.float32)
        q_norm = float(np.linalg.norm(q))
        doc_filter_set = set(document_ids) if document_ids else None

        scored: List[Dict[str, Any]] = []
        for rec in self._records.values():
            metadata = rec.get("metadata") or {}
            if user_id and str(metadata.get("user_id", "")) != str(user_id):
                continue
            if doc_filter_set is not None and str(metadata.get("document_id", "")) not in doc_filter_set:
                continue
            if metadata_filter and any(metadata.get(k) != v for k, v in metadata_filter.items()):
                continue

            vec = np.asarray(rec.get("embedding") or [], dtype=np.float32)
            if vec.size == 0 or vec.shape != q.shape or q_norm == 0.0:
                sim = 0.0
            else:
                denom = float(np.linalg.norm(vec) * q_norm)
                sim = float(np.dot(q, vec) / denom) if denom > 0.0 else 0.0
            sim = max(0.0, min(1.0, sim))
            scored.append(
                {
                    "chunk_id": rec["chunk_id"],
                    "document_id": str(metadata.get("document_id", "")),
                    "user_id": str(metadata.get("user_id", "")),
                    "filename": str(metadata.get("filename", "Unknown Document")),
                    "page_number": metadata.get("page_number"),
                    "chunk_index": int(metadata.get("chunk_index", 0)),
                    "content": rec.get("content") or "",
                    "vector_score": round(sim, 4),
                    "score": round(sim, 4),
                    "metadata": metadata,
                }
            )
        scored.sort(key=lambda r: r["score"], reverse=True)
        return scored[: max(1, top_k)]

    def get_document_chunks(
        self,
        document_id: str,
        user_id: Optional[str] = None,
        limit: int = 200,
    ) -> List[Dict[str, Any]]:
        """Return ordered chunks belonging to a single document owned by user_id."""
        if self._use_chroma:
            where: Dict[str, Any] = (
                {"$and": [{"document_id": document_id}, {"user_id": str(user_id)}]}
                if user_id
                else {"document_id": document_id}
            )
            raw = self._collection.get(where=where, include=["documents", "metadatas"], limit=limit)
            ids = raw.get("ids") or []
            docs = raw.get("documents") or []
            metas = raw.get("metadatas") or []
            chunks = []
            for cid, content, meta in zip(ids, docs, metas):
                metadata = meta or {}
                if user_id and str(metadata.get("user_id", "")) != str(user_id):
                    continue
                chunks.append(
                    {
                        "chunk_id": cid,
                        "document_id": str(metadata.get("document_id", document_id)),
                        "user_id": str(metadata.get("user_id", "")),
                        "filename": str(metadata.get("filename", "Unknown Document")),
                        "page_number": metadata.get("page_number"),
                        "chunk_index": int(metadata.get("chunk_index", 0)),
                        "content": content or "",
                        "score": 1.0,
                        "vector_score": 1.0,
                        "metadata": metadata,
                    }
                )
        else:
            chunks = []
            for rec in self._records.values():
                metadata = rec.get("metadata") or {}
                if str(metadata.get("document_id", "")) != document_id:
                    continue
                if user_id and str(metadata.get("user_id", "")) != str(user_id):
                    continue
                chunks.append(
                    {
                        "chunk_id": rec["chunk_id"],
                        "document_id": document_id,
                        "user_id": str(metadata.get("user_id", "")),
                        "filename": str(metadata.get("filename", "Unknown Document")),
                        "page_number": metadata.get("page_number"),
                        "chunk_index": int(metadata.get("chunk_index", 0)),
                        "content": rec.get("content") or "",
                        "score": 1.0,
                        "vector_score": 1.0,
                        "metadata": metadata,
                    }
                )

        chunks.sort(key=lambda c: (c.get("page_number") or 0, c.get("chunk_index") or 0))
        return chunks[:limit]

    def delete_document(self, document_id: str, user_id: Optional[str] = None) -> None:
        with self._lock:
            if self._use_chroma:
                where: Dict[str, Any] = (
                    {"$and": [{"document_id": document_id}, {"user_id": str(user_id)}]}
                    if user_id
                    else {"document_id": document_id}
                )
                self._collection.delete(where=where)
            else:
                to_delete = [
                    cid
                    for cid, rec in self._records.items()
                    if str((rec.get("metadata") or {}).get("document_id", "")) == document_id
                    and (not user_id or str((rec.get("metadata") or {}).get("user_id", "")) == str(user_id))
                ]
                for cid in to_delete:
                    self._records.pop(cid, None)
                self._save_fallback()

    def count(self) -> int:
        if self._use_chroma:
            try:
                return int(self._collection.count())
            except Exception:
                return 0
        return len(self._records)

    def ping(self) -> bool:
        if self._use_chroma:
            try:
                _ = self._collection.count()
                return True
            except Exception:
                return False
        return True
