"""Embedding service: Sentence Transformers (local), HF Inference API (cloud), or NumPy fallback."""

from __future__ import annotations

import hashlib
import logging
import re
import threading
from typing import List, Optional

import httpx
import numpy as np

logger = logging.getLogger(__name__)

_TOKEN_RE = re.compile(r"[a-zA-Z0-9]{2,}")
_FALLBACK_DIM = 384


def _hashed_ngram_embedding(text: str, dim: int = _FALLBACK_DIM) -> List[float]:
    """Deterministic L2-normalized 384-d subword/token dense vector for slim serverless mode."""
    vec = np.zeros(dim, dtype=np.float32)
    tokens = [t.lower() for t in _TOKEN_RE.findall(text or "")]
    if not tokens:
        vec[0] = 1.0
        return vec.tolist()

    for tok in tokens:
        features = [tok]
        # Character 3-grams capture morphological/semantic similarity without PyTorch.
        if len(tok) >= 4:
            features.extend(tok[i : i + 3] for i in range(len(tok) - 2))
        for feat in features:
            digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
            idx = int.from_bytes(digest[:4], "little") % dim
            sign = 1.0 if (digest[4] & 1) == 0 else -1.0
            weight = 1.5 if feat == tok else 0.5
            vec[idx] += sign * weight

    norm = float(np.linalg.norm(vec))
    if norm > 0.0:
        vec /= norm
    else:
        vec[0] = 1.0
    return vec.tolist()


class EmbeddingService:
    """Generates normalized vector embeddings with zero-crash serverless fallbacks."""

    def __init__(self, model_name: str = "sentence-transformers/all-MiniLM-L6-v2", hf_token: str = "") -> None:
        self.model_name = model_name
        self.hf_token = hf_token.strip() if hf_token else ""
        self._model = None
        self._mode: Optional[str] = None  # "local" | "hf_api" | "hashed_numpy"
        self._lock = threading.Lock()

    @property
    def is_loaded(self) -> bool:
        return self._mode is not None

    @property
    def active_backend(self) -> str:
        return self._mode or "uninitialized"

    def _init_backend(self) -> None:
        if self._mode is not None:
            return
        with self._lock:
            if self._mode is not None:
                return
            try:
                from sentence_transformers import SentenceTransformer

                logger.info("Loading local SentenceTransformer model: %s", self.model_name)
                kwargs = {"token": self.hf_token} if self.hf_token else {}
                self._model = SentenceTransformer(self.model_name, **kwargs)
                self._mode = "local"
                logger.info("Local SentenceTransformer loaded: %s", self.model_name)
                return
            except ImportError:
                logger.info("sentence-transformers not installed; using cloud/serverless embedding backend.")
            except Exception as exc:
                logger.warning("Local SentenceTransformer unavailable (%s); falling back.", exc.__class__.__name__)

            if self.hf_token:
                self._mode = "hf_api"
                logger.info("Using Hugging Face Inference API embeddings: %s", self.model_name)
            else:
                self._mode = "hashed_numpy"
                logger.info("Using lightweight NumPy hashed n-gram embeddings (384-d).")

    def _hf_api_embed(self, texts: List[str]) -> Optional[List[List[float]]]:
        url = f"https://router.huggingface.co/hf-inference/models/{self.model_name}/pipeline/feature-extraction"
        headers = {"Authorization": f"Bearer {self.hf_token}", "Content-Type": "application/json"}
        try:
            with httpx.Client(timeout=25.0) as client:
                res = client.post(url, headers=headers, json={"inputs": texts, "options": {"wait_for_model": True}})
            if res.status_code != 200:
                logger.warning("HF Inference API returned HTTP %s; using NumPy fallback.", res.status_code)
                return None
            raw = res.json()
            out: List[List[float]] = []
            for item in raw:
                arr = np.asarray(item, dtype=np.float32)
                if arr.ndim == 2:
                    arr = arr.mean(axis=0)
                norm = float(np.linalg.norm(arr))
                if norm > 0.0:
                    arr /= norm
                out.append(arr.tolist())
            return out
        except Exception as exc:
            logger.warning("HF Inference API failed (%s); using NumPy fallback.", exc.__class__.__name__)
            return None

    def embed_documents(self, texts: List[str], batch_size: int = 32) -> List[List[float]]:
        """Embed a list of document chunk strings with L2 normalization."""
        if not texts:
            return []
        self._init_backend()

        if self._mode == "local" and self._model is not None:
            vectors = self._model.encode(
                texts,
                batch_size=batch_size,
                show_progress_bar=False,
                normalize_embeddings=True,
            )
            return np.asarray(vectors, dtype=np.float32).tolist()

        if self._mode == "hf_api":
            api_vecs = self._hf_api_embed(texts)
            if api_vecs is not None and len(api_vecs) == len(texts):
                return api_vecs

        return [_hashed_ngram_embedding(t) for t in texts]

    def embed_query(self, query: str) -> List[float]:
        """Embed a single user query using the exact same backend and normalization."""
        cleaned = (query or "").strip()
        if not cleaned:
            raise ValueError("Cannot embed an empty query.")
        return self.embed_documents([cleaned], batch_size=1)[0]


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
