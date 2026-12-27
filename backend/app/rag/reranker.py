"""Optional lightweight hybrid reranker combining vector similarity and query-term overlap."""

from __future__ import annotations

import re
from typing import Dict, List, Set

_TOKEN_RE = re.compile(r"[a-zA-Z0-9]{2,}")

_STOPWORDS: Set[str] = {
    "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
    "have", "has", "had", "not", "but", "what", "which", "when", "where", "who",
    "how", "why", "can", "could", "should", "would", "about", "into", "their",
    "there", "been", "being", "will", "does", "did", "all", "any", "some", "more",
    "most", "than", "then", "also", "very", "just", "over", "such", "your", "our",
}


def tokenize(text: str) -> Set[str]:
    return {t.lower() for t in _TOKEN_RE.findall(text or "") if t.lower() not in _STOPWORDS}


def rerank_chunks(query: str, chunks: List[Dict], top_k: int) -> List[Dict]:
    """Blend ChromaDB cosine similarity (70%) with lexical coverage & exact phrase boost (30%)."""
    if not chunks:
        return []

    query_tokens = tokenize(query)
    lower_query = (query or "").strip().lower()

    rescored: List[Dict] = []
    for chunk in chunks:
        content = chunk.get("content", "")
        content_tokens = tokenize(content)
        vector_score = float(chunk.get("vector_score", chunk.get("score", 0.0)))

        if query_tokens:
            overlap = len(query_tokens & content_tokens) / len(query_tokens)
        else:
            overlap = 0.0

        phrase_boost = 0.12 if (len(lower_query) >= 6 and lower_query in content.lower()) else 0.0
        combined = min(1.0, max(0.0, 0.70 * vector_score + 0.30 * overlap + phrase_boost))

        item = dict(chunk)
        item["vector_score"] = round(vector_score, 4)
        item["rerank_score"] = round(combined, 4)
        item["score"] = round(combined, 4)
        rescored.append(item)

    rescored.sort(key=lambda c: c["score"], reverse=True)
    return rescored[:top_k]
