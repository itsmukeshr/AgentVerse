"""SQLite persistence for documents, conversations, queries, agent runs, reports, and settings."""

from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class SQLiteDatabase:
    """Thread-safe SQLite manager using standard library sqlite3."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self.init_schema()

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(str(self.db_path), timeout=15.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA journal_mode = WAL;")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def init_schema(self) -> None:
        with self._lock, self.connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS documents (
                    id TEXT PRIMARY KEY,
                    filename TEXT NOT NULL,
                    stored_path TEXT NOT NULL,
                    file_type TEXT NOT NULL,
                    file_size_bytes INTEGER NOT NULL,
                    page_count INTEGER DEFAULT 0,
                    chunk_count INTEGER DEFAULT 0,
                    char_count INTEGER DEFAULT 0,
                    status TEXT NOT NULL DEFAULT 'processing',
                    error_message TEXT,
                    injection_warnings INTEGER DEFAULT 0,
                    chunk_size INTEGER DEFAULT 800,
                    chunk_overlap INTEGER DEFAULT 150,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS conversations (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS messages (
                    id TEXT PRIMARY KEY,
                    conversation_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    query_id TEXT,
                    mode TEXT,
                    citations_json TEXT DEFAULT '[]',
                    retrieved_chunks_json TEXT DEFAULT '[]',
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS query_logs (
                    id TEXT PRIMARY KEY,
                    conversation_id TEXT,
                    query TEXT NOT NULL,
                    answer TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    sufficient_context INTEGER DEFAULT 0,
                    llm_used INTEGER DEFAULT 0,
                    retrieved_count INTEGER DEFAULT 0,
                    context_relevance REAL DEFAULT 0.0,
                    answer_faithfulness REAL DEFAULT 0.0,
                    latency_ms REAL DEFAULT 0.0,
                    feedback TEXT,
                    feedback_comment TEXT,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS agent_runs (
                    task_id TEXT PRIMARY KEY,
                    task TEXT NOT NULL,
                    task_type TEXT DEFAULT 'general_research',
                    status TEXT NOT NULL,
                    route_json TEXT DEFAULT '[]',
                    final_answer TEXT DEFAULT '',
                    research_notes TEXT DEFAULT '',
                    analysis_notes TEXT DEFAULT '',
                    report_markdown TEXT DEFAULT '',
                    verification_json TEXT,
                    citations_json TEXT DEFAULT '[]',
                    retrieved_chunks_json TEXT DEFAULT '[]',
                    steps_json TEXT DEFAULT '[]',
                    error TEXT,
                    total_latency_ms REAL DEFAULT 0.0,
                    llm_used INTEGER DEFAULT 0,
                    created_at TEXT NOT NULL,
                    completed_at TEXT
                );

                CREATE TABLE IF NOT EXISTS reports (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    topic TEXT NOT NULL,
                    content_markdown TEXT NOT NULL,
                    citations_json TEXT DEFAULT '[]',
                    document_ids_json TEXT DEFAULT '[]',
                    pdf_path TEXT,
                    llm_used INTEGER DEFAULT 0,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS app_settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                """
            )

    def ping(self) -> bool:
        try:
            with self.connect() as conn:
                conn.execute("SELECT 1").fetchone()
            return True
        except Exception:
            return False

    # ---------- Documents ----------

    def insert_document(self, doc: Dict[str, Any]) -> Dict[str, Any]:
        now = utc_now_iso()
        record = {
            "id": doc.get("id") or uuid.uuid4().hex,
            "filename": doc["filename"],
            "stored_path": doc["stored_path"],
            "file_type": doc["file_type"],
            "file_size_bytes": int(doc["file_size_bytes"]),
            "page_count": int(doc.get("page_count", 0)),
            "chunk_count": int(doc.get("chunk_count", 0)),
            "char_count": int(doc.get("char_count", 0)),
            "status": doc.get("status", "processing"),
            "error_message": doc.get("error_message"),
            "injection_warnings": int(doc.get("injection_warnings", 0)),
            "chunk_size": int(doc.get("chunk_size", 800)),
            "chunk_overlap": int(doc.get("chunk_overlap", 150)),
            "created_at": doc.get("created_at", now),
            "updated_at": doc.get("updated_at", now),
        }
        with self._lock, self.connect() as conn:
            conn.execute(
                """
                INSERT INTO documents (
                    id, filename, stored_path, file_type, file_size_bytes,
                    page_count, chunk_count, char_count, status, error_message,
                    injection_warnings, chunk_size, chunk_overlap, created_at, updated_at
                ) VALUES (
                    :id, :filename, :stored_path, :file_type, :file_size_bytes,
                    :page_count, :chunk_count, :char_count, :status, :error_message,
                    :injection_warnings, :chunk_size, :chunk_overlap, :created_at, :updated_at
                )
                """,
                record,
            )
        return record

    def update_document(self, doc_id: str, **fields: Any) -> Optional[Dict[str, Any]]:
        if not fields:
            return self.get_document(doc_id)
        allowed = {
            "status", "error_message", "page_count", "chunk_count",
            "char_count", "injection_warnings", "chunk_size", "chunk_overlap",
        }
        updates = {k: v for k, v in fields.items() if k in allowed}
        updates["updated_at"] = utc_now_iso()
        assignments = ", ".join(f"{k} = :{k}" for k in updates)
        updates["id"] = doc_id
        with self._lock, self.connect() as conn:
            conn.execute(f"UPDATE documents SET {assignments} WHERE id = :id", updates)
        return self.get_document(doc_id)

    def get_document(self, doc_id: str) -> Optional[Dict[str, Any]]:
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        return dict(row) if row else None

    def list_documents(self) -> List[Dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute("SELECT * FROM documents ORDER BY created_at DESC").fetchall()
        return [dict(r) for r in rows]

    def delete_document(self, doc_id: str) -> Optional[Dict[str, Any]]:
        existing = self.get_document(doc_id)
        if not existing:
            return None
        with self._lock, self.connect() as conn:
            conn.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
        return existing

    # ---------- Conversations & Messages ----------

    def create_conversation(self, title: str, conversation_id: Optional[str] = None) -> Dict[str, Any]:
        now = utc_now_iso()
        cid = conversation_id or uuid.uuid4().hex
        safe_title = (title or "New Conversation").strip()[:120]
        with self._lock, self.connect() as conn:
            conn.execute(
                "INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)",
                (cid, safe_title, now, now),
            )
        return {"id": cid, "title": safe_title, "message_count": 0, "created_at": now, "updated_at": now}

    def get_conversation(self, conversation_id: str) -> Optional[Dict[str, Any]]:
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM conversations WHERE id = ?", (conversation_id,)).fetchone()
            if not row:
                return None
            msgs = conn.execute(
                "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
                (conversation_id,),
            ).fetchall()
        result = dict(row)
        result["messages"] = [
            {
                "id": m["id"],
                "conversation_id": m["conversation_id"],
                "role": m["role"],
                "content": m["content"],
                "query_id": m["query_id"],
                "mode": m["mode"],
                "citations": json.loads(m["citations_json"] or "[]"),
                "retrieved_chunks": json.loads(m["retrieved_chunks_json"] or "[]"),
                "created_at": m["created_at"],
            }
            for m in msgs
        ]
        return result

    def list_conversations(self) -> List[Dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT c.*, COUNT(m.id) AS message_count
                FROM conversations c
                LEFT JOIN messages m ON m.conversation_id = c.id
                GROUP BY c.id
                ORDER BY c.updated_at DESC
                """
            ).fetchall()
        return [dict(r) for r in rows]

    def delete_conversation(self, conversation_id: str) -> bool:
        with self._lock, self.connect() as conn:
            cur = conn.execute("DELETE FROM conversations WHERE id = ?", (conversation_id,))
        return cur.rowcount > 0

    def add_message(
        self,
        conversation_id: str,
        role: str,
        content: str,
        query_id: Optional[str] = None,
        mode: Optional[str] = None,
        citations: Optional[List[Dict[str, Any]]] = None,
        retrieved_chunks: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        now = utc_now_iso()
        mid = uuid.uuid4().hex
        with self._lock, self.connect() as conn:
            conn.execute(
                """
                INSERT INTO messages (
                    id, conversation_id, role, content, query_id, mode,
                    citations_json, retrieved_chunks_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    mid,
                    conversation_id,
                    role,
                    content,
                    query_id,
                    mode,
                    json.dumps(citations or []),
                    json.dumps(retrieved_chunks or []),
                    now,
                ),
            )
            conn.execute("UPDATE conversations SET updated_at = ? WHERE id = ?", (now, conversation_id))
        return {
            "id": mid,
            "conversation_id": conversation_id,
            "role": role,
            "content": content,
            "query_id": query_id,
            "mode": mode,
            "citations": citations or [],
            "retrieved_chunks": retrieved_chunks or [],
            "created_at": now,
        }

    # ---------- Query Logs & Feedback ----------

    def log_query(self, entry: Dict[str, Any]) -> str:
        qid = entry.get("id") or uuid.uuid4().hex
        now = entry.get("created_at") or utc_now_iso()
        with self._lock, self.connect() as conn:
            conn.execute(
                """
                INSERT INTO query_logs (
                    id, conversation_id, query, answer, mode, sufficient_context,
                    llm_used, retrieved_count, context_relevance, answer_faithfulness,
                    latency_ms, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    qid,
                    entry.get("conversation_id"),
                    entry["query"],
                    entry["answer"],
                    entry["mode"],
                    1 if entry.get("sufficient_context") else 0,
                    1 if entry.get("llm_used") else 0,
                    int(entry.get("retrieved_count", 0)),
                    float(entry.get("context_relevance", 0.0)),
                    float(entry.get("answer_faithfulness", 0.0)),
                    float(entry.get("latency_ms", 0.0)),
                    now,
                ),
            )
        return qid

    def set_query_feedback(self, query_id: str, rating: str, comment: Optional[str] = None) -> bool:
        with self._lock, self.connect() as conn:
            cur = conn.execute(
                "UPDATE query_logs SET feedback = ?, feedback_comment = ? WHERE id = ?",
                (rating, comment, query_id),
            )
        return cur.rowcount > 0

    def list_query_logs(self, limit: int = 50) -> List[Dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM query_logs ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [dict(r) for r in rows]

    # ---------- Agent Runs ----------

    def save_agent_run(self, run: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock, self.connect() as conn:
            conn.execute(
                """
                INSERT INTO agent_runs (
                    task_id, task, task_type, status, route_json, final_answer,
                    research_notes, analysis_notes, report_markdown, verification_json,
                    citations_json, retrieved_chunks_json, steps_json, error,
                    total_latency_ms, llm_used, created_at, completed_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(task_id) DO UPDATE SET
                    task_type = excluded.task_type,
                    status = excluded.status,
                    route_json = excluded.route_json,
                    final_answer = excluded.final_answer,
                    research_notes = excluded.research_notes,
                    analysis_notes = excluded.analysis_notes,
                    report_markdown = excluded.report_markdown,
                    verification_json = excluded.verification_json,
                    citations_json = excluded.citations_json,
                    retrieved_chunks_json = excluded.retrieved_chunks_json,
                    steps_json = excluded.steps_json,
                    error = excluded.error,
                    total_latency_ms = excluded.total_latency_ms,
                    llm_used = excluded.llm_used,
                    completed_at = excluded.completed_at
                """,
                (
                    run["task_id"],
                    run["task"],
                    run.get("task_type", "general_research"),
                    run["status"],
                    json.dumps(run.get("route", [])),
                    run.get("final_answer", ""),
                    run.get("research_notes", ""),
                    run.get("analysis_notes", ""),
                    run.get("report_markdown", ""),
                    json.dumps(run["verification"]) if run.get("verification") else None,
                    json.dumps(run.get("citations", [])),
                    json.dumps(run.get("retrieved_chunks", [])),
                    json.dumps(run.get("steps", [])),
                    run.get("error"),
                    float(run.get("total_latency_ms", 0.0)),
                    1 if run.get("llm_used") else 0,
                    run.get("created_at") or utc_now_iso(),
                    run.get("completed_at"),
                ),
            )
        return self.get_agent_run(run["task_id"]) or run

    def _deserialize_agent_run(self, row: sqlite3.Row) -> Dict[str, Any]:
        return {
            "task_id": row["task_id"],
            "task": row["task"],
            "task_type": row["task_type"],
            "status": row["status"],
            "route": json.loads(row["route_json"] or "[]"),
            "final_answer": row["final_answer"] or "",
            "research_notes": row["research_notes"] or "",
            "analysis_notes": row["analysis_notes"] or "",
            "report_markdown": row["report_markdown"] or "",
            "verification": json.loads(row["verification_json"]) if row["verification_json"] else None,
            "citations": json.loads(row["citations_json"] or "[]"),
            "retrieved_chunks": json.loads(row["retrieved_chunks_json"] or "[]"),
            "steps": json.loads(row["steps_json"] or "[]"),
            "error": row["error"],
            "total_latency_ms": float(row["total_latency_ms"] or 0.0),
            "llm_used": bool(row["llm_used"]),
            "created_at": row["created_at"],
            "completed_at": row["completed_at"],
        }

    def get_agent_run(self, task_id: str) -> Optional[Dict[str, Any]]:
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM agent_runs WHERE task_id = ?", (task_id,)).fetchone()
        return self._deserialize_agent_run(row) if row else None

    def list_agent_runs(self, limit: int = 25) -> List[Dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM agent_runs ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [self._deserialize_agent_run(r) for r in rows]

    # ---------- Reports ----------

    def insert_report(self, report: Dict[str, Any]) -> Dict[str, Any]:
        rid = report.get("id") or uuid.uuid4().hex
        now = report.get("created_at") or utc_now_iso()
        with self._lock, self.connect() as conn:
            conn.execute(
                """
                INSERT INTO reports (
                    id, title, topic, content_markdown, citations_json,
                    document_ids_json, pdf_path, llm_used, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    rid,
                    report["title"],
                    report["topic"],
                    report["content_markdown"],
                    json.dumps(report.get("citations", [])),
                    json.dumps(report.get("document_ids", [])),
                    report.get("pdf_path"),
                    1 if report.get("llm_used") else 0,
                    now,
                ),
            )
        return self.get_report(rid) or report

    def _deserialize_report(self, row: sqlite3.Row) -> Dict[str, Any]:
        pdf_path = row["pdf_path"]
        return {
            "id": row["id"],
            "title": row["title"],
            "topic": row["topic"],
            "content_markdown": row["content_markdown"],
            "citations": json.loads(row["citations_json"] or "[]"),
            "document_ids": json.loads(row["document_ids_json"] or "[]"),
            "pdf_path": pdf_path,
            "pdf_available": bool(pdf_path and Path(pdf_path).exists()),
            "llm_used": bool(row["llm_used"]),
            "created_at": row["created_at"],
        }

    def get_report(self, report_id: str) -> Optional[Dict[str, Any]]:
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
        return self._deserialize_report(row) if row else None

    def list_reports(self, limit: int = 50) -> List[Dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM reports ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [self._deserialize_report(r) for r in rows]

    def delete_report(self, report_id: str) -> Optional[Dict[str, Any]]:
        existing = self.get_report(report_id)
        if not existing:
            return None
        with self._lock, self.connect() as conn:
            conn.execute("DELETE FROM reports WHERE id = ?", (report_id,))
        return existing

    # ---------- App Settings ----------

    def get_settings_overrides(self) -> Dict[str, Any]:
        with self.connect() as conn:
            rows = conn.execute("SELECT key, value FROM app_settings").fetchall()
        overrides: Dict[str, Any] = {}
        for row in rows:
            try:
                overrides[row["key"]] = json.loads(row["value"])
            except Exception:
                overrides[row["key"]] = row["value"]
        return overrides

    def set_settings_overrides(self, values: Dict[str, Any]) -> Dict[str, Any]:
        now = utc_now_iso()
        with self._lock, self.connect() as conn:
            for key, value in values.items():
                if value is None:
                    continue
                conn.execute(
                    """
                    INSERT INTO app_settings (key, value, updated_at)
                    VALUES (?, ?, ?)
                    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
                    """,
                    (key, json.dumps(value), now),
                )
        return self.get_settings_overrides()

    # ---------- Aggregate Metrics ----------

    def get_dashboard_aggregates(self) -> Dict[str, Any]:
        with self.connect() as conn:
            doc_row = conn.execute(
                """
                SELECT
                    COUNT(*) AS total,
                    SUM(CASE WHEN status = 'ready' THEN 1 ELSE 0 END) AS ready,
                    COALESCE(SUM(chunk_count), 0) AS chunks
                FROM documents
                """
            ).fetchone()

            q_row = conn.execute(
                """
                SELECT
                    COUNT(*) AS total,
                    COALESCE(AVG(context_relevance), 0.0) AS avg_rel,
                    COALESCE(AVG(answer_faithfulness), 0.0) AS avg_faith,
                    COALESCE(AVG(latency_ms), 0.0) AS avg_lat,
                    SUM(CASE WHEN feedback = 'up' THEN 1 ELSE 0 END) AS fb_up,
                    SUM(CASE WHEN feedback = 'down' THEN 1 ELSE 0 END) AS fb_down
                FROM query_logs
                """
            ).fetchone()

            agent_count = conn.execute("SELECT COUNT(*) AS c FROM agent_runs").fetchone()["c"]
            report_count = conn.execute("SELECT COUNT(*) AS c FROM reports").fetchone()["c"]

            mode_rows = conn.execute(
                "SELECT mode, COUNT(*) AS c FROM query_logs GROUP BY mode"
            ).fetchall()

            recent_queries = conn.execute(
                """
                SELECT id, query, mode, sufficient_context, retrieved_count,
                       context_relevance, answer_faithfulness, latency_ms,
                       feedback, created_at
                FROM query_logs
                ORDER BY created_at DESC LIMIT 10
                """
            ).fetchall()

            recent_runs = conn.execute(
                """
                SELECT task_id, task, task_type, status, total_latency_ms,
                       llm_used, created_at, completed_at
                FROM agent_runs
                ORDER BY created_at DESC LIMIT 8
                """
            ).fetchall()

            daily_rows = conn.execute(
                """
                SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS queries,
                       COALESCE(AVG(context_relevance), 0.0) AS avg_relevance
                FROM query_logs
                GROUP BY day
                ORDER BY day ASC
                LIMIT 14
                """
            ).fetchall()

        return {
            "documents_count": int(doc_row["total"] or 0),
            "ready_documents": int(doc_row["ready"] or 0),
            "total_chunks": int(doc_row["chunks"] or 0),
            "total_queries": int(q_row["total"] or 0),
            "total_agent_runs": int(agent_count or 0),
            "total_reports": int(report_count or 0),
            "avg_context_relevance": round(float(q_row["avg_rel"] or 0.0), 3),
            "avg_answer_faithfulness": round(float(q_row["avg_faith"] or 0.0), 3),
            "avg_latency_ms": round(float(q_row["avg_lat"] or 0.0), 1),
            "feedback_up": int(q_row["fb_up"] or 0),
            "feedback_down": int(q_row["fb_down"] or 0),
            "query_mode_breakdown": {r["mode"]: int(r["c"]) for r in mode_rows},
            "recent_queries": [dict(r) for r in recent_queries],
            "recent_agent_runs": [dict(r) for r in recent_runs],
            "daily_activity": [
                {
                    "day": r["day"],
                    "queries": int(r["queries"]),
                    "avg_relevance": round(float(r["avg_relevance"] or 0.0), 3),
                }
                for r in daily_rows
            ],
        }
