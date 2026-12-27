"""Document ingestion service: validate -> store safely -> extract -> chunk -> embed -> index."""

from __future__ import annotations

import logging
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.config import Settings
from app.database.sqlite_db import SQLiteDatabase
from app.embeddings.embedder import EmbeddingService
from app.rag.chunker import chunk_pages
from app.rag.loader import load_document
from app.utils.security import resolve_safe_path, validate_file_upload
from app.vectorstore.chroma_store import ChromaVectorStore

logger = logging.getLogger(__name__)


class DocumentService:
    """Handles full lifecycle of uploaded documents across disk, SQLite, and ChromaDB."""

    def __init__(
        self,
        settings: Settings,
        db: SQLiteDatabase,
        embedder: EmbeddingService,
        vectorstore: ChromaVectorStore,
    ) -> None:
        self.settings = settings
        self.db = db
        self.embedder = embedder
        self.vectorstore = vectorstore

    def ingest_bytes(
        self,
        filename: str,
        data: bytes,
        chunk_size: Optional[int] = None,
        chunk_overlap: Optional[int] = None,
        user_id: str = "",
    ) -> Dict[str, Any]:
        """Validate, save, parse, chunk, embed, and store a document scoped to user_id."""
        safe_name, ext = validate_file_upload(
            filename=filename,
            size_bytes=len(data),
            max_size_bytes=self.settings.max_file_size_bytes,
        )
        file_type = ext.lstrip(".")
        doc_id = uuid.uuid4().hex
        stored_name = f"{doc_id}_{safe_name}"
        stored_path = resolve_safe_path(self.settings.uploads_dir, stored_name)

        eff_chunk_size = int(chunk_size or self.settings.default_chunk_size)
        eff_chunk_overlap = int(chunk_overlap if chunk_overlap is not None else self.settings.default_chunk_overlap)

        stored_path.write_bytes(data)

        self.db.insert_document(
            {
                "id": doc_id,
                "user_id": str(user_id),
                "filename": safe_name,
                "stored_path": str(stored_path),
                "file_type": file_type,
                "file_size_bytes": len(data),
                "status": "processing",
                "chunk_size": eff_chunk_size,
                "chunk_overlap": eff_chunk_overlap,
            }
        )

        try:
            pages = load_document(stored_path, file_type)
            total_chars = sum(len(p.text) for p in pages)
            chunks, injection_warnings = chunk_pages(
                pages=pages,
                document_id=doc_id,
                filename=safe_name,
                file_type=file_type,
                chunk_size=eff_chunk_size,
                chunk_overlap=eff_chunk_overlap,
                user_id=str(user_id),
            )
            if not chunks:
                raise ValueError(f"No meaningful text chunks could be created from '{safe_name}'.")

            texts = [c.content for c in chunks]
            embeddings = self.embedder.embed_documents(texts)
            self.vectorstore.add_chunks(
                chunk_ids=[c.chunk_id for c in chunks],
                texts=texts,
                embeddings=embeddings,
                metadatas=[c.metadata for c in chunks],
            )

            updated = self.db.update_document(
                doc_id,
                status="ready",
                error_message=None,
                page_count=len(pages),
                chunk_count=len(chunks),
                char_count=total_chars,
                injection_warnings=injection_warnings,
            )
            logger.info(
                "Ingested document id=%s type=%s pages=%d chunks=%d injection_warnings=%d",
                doc_id[:8],
                file_type,
                len(pages),
                len(chunks),
                injection_warnings,
            )
            return updated  # type: ignore[return-value]
        except Exception as exc:
            # Clean up any partial vector inserts on failure.
            try:
                self.vectorstore.delete_document(doc_id)
            except Exception:
                pass
            self.db.update_document(doc_id, status="failed", error_message=str(exc))
            logger.warning("Document ingestion failed id=%s error=%s", doc_id[:8], exc.__class__.__name__)
            raise

    def delete_document(self, doc_id: str, user_id: Optional[str] = None) -> bool:
        """Remove document record from SQLite, vectors from ChromaDB, and file from disk."""
        record = self.db.delete_document(doc_id, user_id=user_id)
        if not record:
            return False

        try:
            self.vectorstore.delete_document(doc_id, user_id=user_id)
        except Exception as exc:
            logger.warning("Failed deleting vectors for doc_id=%s: %s", doc_id[:8], exc)

        stored = record.get("stored_path")
        if stored:
            try:
                target = resolve_safe_path(self.settings.uploads_dir, Path(stored).name)
                if target.exists():
                    target.unlink()
            except Exception as exc:
                logger.warning("Failed removing stored file for doc_id=%s: %s", doc_id[:8], exc)
        return True

    def load_sample_documents(self, user_id: str = "") -> List[Dict[str, Any]]:
        """Ingest bundled sample documents for user_id that are not already loaded."""
        sample_dir = self.settings.sample_docs_dir
        if not sample_dir.exists():
            return []

        existing_names = {
            d["filename"] for d in self.db.list_documents(user_id=user_id) if d["status"] == "ready"
        }
        ingested: List[Dict[str, Any]] = []
        for path in sorted(sample_dir.iterdir()):
            if path.is_file() and path.suffix.lower() in {".txt", ".md", ".pdf", ".docx"}:
                if path.name in existing_names:
                    continue
                doc = self.ingest_bytes(filename=path.name, data=path.read_bytes(), user_id=user_id)
                ingested.append(doc)
        return ingested
