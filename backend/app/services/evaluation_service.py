"""Evaluation metrics and dashboard aggregation service."""

from __future__ import annotations

from typing import Any, Dict, Optional

from app.database.sqlite_db import SQLiteDatabase
from app.vectorstore.chroma_store import ChromaVectorStore


class EvaluationService:
    """Combines SQLite query/feedback logs with live ChromaDB counts."""

    def __init__(self, db: SQLiteDatabase, vectorstore: ChromaVectorStore) -> None:
        self.db = db
        self.vectorstore = vectorstore

    def get_dashboard_stats(self, user_id: Optional[str] = None) -> Dict[str, Any]:
        stats = self.db.get_dashboard_aggregates(user_id=user_id)
        if user_id is None:
            stats["total_chunks"] = max(stats["total_chunks"], self.vectorstore.count())
        return stats
