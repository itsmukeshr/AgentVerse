"""Document text extraction for PDF, DOCX, TXT, and MD files."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import List

from docx import Document as DocxDocument
from pypdf import PdfReader


@dataclass
class ExtractedPage:
    text: str
    page_number: int | None = None


def load_document(file_path: Path, file_type: str) -> List[ExtractedPage]:
    """Extract text pages from a supported document while preserving page numbers where available."""
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"File not found: {path.name}")

    ext = file_type.lower().lstrip(".")
    if ext == "pdf":
        return _load_pdf(path)
    if ext == "docx":
        return _load_docx(path)
    if ext in {"txt", "md"}:
        return _load_text(path)
    raise ValueError(f"Unsupported file format: .{ext}")


def _load_pdf(path: Path) -> List[ExtractedPage]:
    try:
        reader = PdfReader(str(path))
    except Exception as exc:
        raise ValueError(f"Unable to read PDF '{path.name}': file may be corrupted or invalid.") from exc

    if reader.is_encrypted:
        try:
            reader.decrypt("")
        except Exception as exc:
            raise ValueError(f"PDF '{path.name}' is password-protected and cannot be processed.") from exc

    pages: List[ExtractedPage] = []
    for idx, page in enumerate(reader.pages, start=1):
        try:
            text = page.extract_text() or ""
        except Exception:
            text = ""
        cleaned = text.strip()
        if cleaned:
            pages.append(ExtractedPage(text=cleaned, page_number=idx))

    if not pages:
        raise ValueError(
            f"PDF '{path.name}' contains no extractable text (it may be empty or scanned images)."
        )
    return pages


def _load_docx(path: Path) -> List[ExtractedPage]:
    try:
        doc = DocxDocument(str(path))
    except Exception as exc:
        raise ValueError(f"Unable to read DOCX '{path.name}': file may be corrupted or invalid.") from exc

    blocks: List[str] = []
    for para in doc.paragraphs:
        if para.text and para.text.strip():
            blocks.append(para.text.strip())

    # Include table text cleanly so structured specs/reports aren't lost.
    for table in doc.tables:
        for row in table.rows:
            cells = [c.text.strip() for c in row.cells if c.text and c.text.strip()]
            if cells:
                blocks.append(" | ".join(cells))

    full_text = "\n\n".join(blocks).strip()
    if not full_text:
        raise ValueError(f"DOCX '{path.name}' contains no extractable text.")

    return [ExtractedPage(text=full_text, page_number=1)]


def _load_text(path: Path) -> List[ExtractedPage]:
    raw_bytes = path.read_bytes()
    if not raw_bytes:
        raise ValueError(f"Text file '{path.name}' is empty.")

    text = None
    for encoding in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            text = raw_bytes.decode(encoding)
            break
        except UnicodeDecodeError:
            continue

    if text is None or not text.strip():
        raise ValueError(f"Text file '{path.name}' contains no readable text.")

    return [ExtractedPage(text=text.strip(), page_number=1)]
