"""Text cleaning and chunking using LangChain RecursiveCharacterTextSplitter."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Dict, List

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.rag.loader import ExtractedPage
from app.utils.security import detect_prompt_injection_signals

_MULTI_NEWLINE_RE = re.compile(r"\n{3,}")
_MULTI_SPACE_RE = re.compile(r"[ \t]{2,}")
_NULL_BYTE_RE = re.compile(r"\x00")


@dataclass
class TextChunk:
    chunk_id: str
    content: str
    metadata: Dict[str, Any]


def clean_text(text: str) -> str:
    """Normalize whitespace, line endings, and strip control artifacts."""
    if not text:
        return ""
    cleaned = _NULL_BYTE_RE.sub("", text)
    cleaned = cleaned.replace("\r\n", "\n").replace("\r", "\n")
    cleaned = "\n".join(line.strip() for line in cleaned.split("\n"))
    cleaned = _MULTI_SPACE_RE.sub(" ", cleaned)
    cleaned = _MULTI_NEWLINE_RE.sub("\n\n", cleaned)
    return cleaned.strip()


def chunk_pages(
    pages: List[ExtractedPage],
    document_id: str,
    filename: str,
    file_type: str,
    chunk_size: int = 800,
    chunk_overlap: int = 150,
    user_id: str = "",
) -> tuple[List[TextChunk], int]:
    """Split extracted pages into overlapping chunks with rich metadata.

    Returns (chunks, injection_warning_count).
    """
    if chunk_overlap >= chunk_size:
        chunk_overlap = max(0, chunk_size // 4)

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        separators=["\n\n", "\n", ". ", "? ", "! ", "; ", ", ", " ", ""],
        length_function=len,
        is_separator_regex=False,
    )

    chunks: List[TextChunk] = []
    injection_warnings = 0
    global_idx = 0

    for page in pages:
        cleaned_page = clean_text(page.text)
        if not cleaned_page:
            continue

        page_splits = splitter.split_text(cleaned_page)
        for split_text in page_splits:
            text = split_text.strip()
            if len(text) < 20:
                continue

            hits = detect_prompt_injection_signals(text)
            if hits:
                injection_warnings += 1

            chunk_id = f"{document_id}_chunk_{global_idx}"
            meta: Dict[str, Any] = {
                "user_id": str(user_id),
                "document_id": document_id,
                "filename": filename,
                "file_type": file_type.lower().lstrip("."),
                "page_number": int(page.page_number) if page.page_number is not None else 1,
                "chunk_index": global_idx,
                "char_count": len(text),
                "has_injection_signal": bool(hits),
            }
            chunks.append(TextChunk(chunk_id=chunk_id, content=text, metadata=meta))
            global_idx += 1

    if not chunks and pages:
        # Handle very short valid documents gracefully (e.g., 10-19 characters).
        combined = clean_text(" ".join(p.text for p in pages))
        if combined:
            hits = detect_prompt_injection_signals(combined)
            injection_warnings += 1 if hits else 0
            chunks.append(
                TextChunk(
                    chunk_id=f"{document_id}_chunk_0",
                    content=combined,
                    metadata={
                        "user_id": str(user_id),
                        "document_id": document_id,
                        "filename": filename,
                        "file_type": file_type.lower().lstrip("."),
                        "page_number": int(pages[0].page_number or 1),
                        "chunk_index": 0,
                        "char_count": len(combined),
                        "has_injection_signal": bool(hits),
                    },
                )
            )

    return chunks, injection_warnings
