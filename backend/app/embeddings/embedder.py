"""Sentence Transformers embedding service (lazy-loaded, reusable singleton)."""

from __future__ import annotations

import logging
import threading
from typing import List, Optional

import numpy as np

logger = logging.getLogger(__name__)


class EmbeddingService:
    """Generates normalized vector embeddings via Hugging Face Sentence Transformers."""

    def __init__(self, model_name: str = "sentence-transformers/all-MiniLM-L6-v2", hf_token: str = "") -> None:
        self.model_name = model_name
        self.hf_token = hf_token.strip() if hf_token else ""
        self._model = None
        self._lock = threading.Lock()

    @property
    def is_loaded(self) -> bool:
        return self._model is not None

    def _load_model(self):
        if self._model is None:
            with self._lock:
                if self._model is None:
                    logger.info("Loading SentenceTransformer embedding model: %s", self.model_name)
                    from sentence_transformers import SentenceTransformer

                    kwargs = {}
                    if self.hf_token:
                        kwargs["token"] = self.hf_token
                    self._model = SentenceTransformer(self.model_name, **kwargs)
                    logger.info("Embedding model loaded successfully: %s", self.model_name)
        return self._model

    def embed_documents(self, texts: List[str], batch_size: int = 32) -> List[List[float]]:
        """Embed a list of document chunk strings with L2 normalization."""
        if not texts:
            return []
        model = self._load_model()
        vectors = model.encode(
            texts,
            batch_size=batch_size,
            show_progress_bar=False,
            normalize_embeddings=True,
        )
        return np.asarray(vectors, dtype=np.float32).tolist()

    def embed_query(self, query: str) -> List[float]:
        """Embed a single user query using the exact same model and normalization."""
        cleaned = (query or "").strip()
        if not cleaned:
            raise ValueError("Cannot embed an empty query.")
        model = self._load_model()
        vector = model.encode(
            [cleaned],
            show_progress_bar=False,
            normalize_embeddings=True,
        )
        return np.asarray(vector[0], dtype=np.float32).tolist()


def cosine_similarity(vec_a: List[float], vec_b: List[float]) -> float:
    """Compute cosine similarity between two embedding vectors."""
    a = np.asarray(vec_a, dtype=np.float32)
    b = np.asarray(vec_b, dtype=np.float32)
    denom = float(np.linalg.norm(a) * np.linalg.norm(b))
    if denom == 0.0:
        return 0.0
    return float(np.dot(a, b) / denom)


_singleton_lock = threading.Lock()
_singleton_instance: Optional[EmbeddingService] = None


def get_embedding_service(model_name: str, hf_token: str = "") -> EmbeddingService:
    global _singleton_instance
    with _singleton_lock:
        if _singleton_instance is None or _singleton_instance.model_name != model_name:
            _singleton_instance = EmbeddingService(model_name=model_name, hf_token=hf_token)
        return _singleton_instance
