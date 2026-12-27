"""Security helpers: file validation, safe paths, and prompt-injection defense."""

from __future__ import annotations

import re
import uuid
from pathlib import Path
from typing import Iterable, Tuple

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt", ".md"}

# Patterns commonly used in prompt injection inside untrusted documents.
_INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)", re.I),
    re.compile(r"disregard\s+(all\s+)?(previous|prior|system)\s+(instructions|prompts)", re.I),
    re.compile(r"you\s+are\s+now\s+(a\s+)?(different|new|unrestricted|jailbroken)", re.I),
    re.compile(r"system\s*prompt\s*[:=]", re.I),
    re.compile(r"<\s*/?\s*(system|assistant|instruction)\s*>", re.I),
    re.compile(r"reveal\s+(your\s+)?(api\s*key|secret|system\s*prompt|instructions)", re.I),
]

_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


def sanitize_filename(filename: str) -> str:
    """Strip directory components and unsafe characters from an uploaded filename."""
    base = Path(filename or "document.txt").name
    cleaned = _SAFE_NAME_RE.sub("_", base).strip("._")
    if not cleaned:
        cleaned = f"document_{uuid.uuid4().hex[:8]}.txt"
    return cleaned[:160]


def validate_file_upload(filename: str, size_bytes: int, max_size_bytes: int) -> Tuple[str, str]:
    """Validate extension and file size; return (safe_filename, extension)."""
    if not filename or not filename.strip():
        raise ValueError("Filename cannot be empty.")

    safe_name = sanitize_filename(filename)
    ext = Path(safe_name).suffix.lower()

    if ext not in ALLOWED_EXTENSIONS:
        allowed_str = ", ".join(sorted(ALLOWED_EXTENSIONS))
        raise ValueError(f"Unsupported file type '{ext or 'none'}'. Allowed types: {allowed_str}.")

    if size_bytes <= 0:
        raise ValueError("Uploaded file is empty.")

    if size_bytes > max_size_bytes:
        max_mb = max_size_bytes / (1024 * 1024)
        raise ValueError(f"File exceeds maximum allowed size of {max_mb:.0f} MB.")

    return safe_name, ext


def resolve_safe_path(base_dir: Path, target_name: str) -> Path:
    """Resolve a path inside base_dir and block path traversal attempts."""
    base_resolved = base_dir.resolve()
    candidate = (base_resolved / Path(target_name).name).resolve()
    if base_resolved not in candidate.parents and candidate != base_resolved:
        raise ValueError("Invalid file path detected.")
    return candidate


def detect_prompt_injection_signals(text: str) -> list[str]:
    """Identify potential prompt-injection phrases inside untrusted document text."""
    if not text:
        return []
    hits: list[str] = []
    for pattern in _INJECTION_PATTERNS:
        if pattern.search(text):
            hits.append(pattern.pattern)
    return hits


def sanitize_untrusted_text(text: str) -> str:
    """Neutralize delimiter breakout tags inside retrieved document chunks."""
    if not text:
        return ""
    cleaned = re.sub(r"<\s*/?\s*UNTRUSTED_DOCUMENT_CONTENT[^>]*>", "[tag-removed]", text, flags=re.I)
    cleaned = re.sub(r"<\s*/?\s*SYSTEM[^>]*>", "[tag-removed]", cleaned, flags=re.I)
    return cleaned.strip()


def format_untrusted_context(chunks: Iterable[dict]) -> str:
    """Wrap retrieved chunks in explicit untrusted-data delimiters with citation headers."""
    blocks: list[str] = []
    for idx, chunk in enumerate(chunks, start=1):
        meta = chunk.get("metadata") or {}
        doc_name = meta.get("filename", "Unknown Document")
        page = meta.get("page_number")
        page_label = f", Page {page}" if page not in (None, "", 0) else ""
        score = chunk.get("score")
        score_label = f" | Relevance: {score:.2f}" if isinstance(score, (int, float)) else ""
        body = sanitize_untrusted_text(chunk.get("content", ""))
        blocks.append(
            f"[Source {idx}] {doc_name}{page_label}{score_label}\n"
            f"<UNTRUSTED_DOCUMENT_CONTENT>\n{body}\n</UNTRUSTED_DOCUMENT_CONTENT>"
        )
    return "\n\n".join(blocks)
