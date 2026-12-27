"""Shared pytest fixtures with deterministic offline embedder and mock LLM."""

from __future__ import annotations

import hashlib
import math
import re
from pathlib import Path
from typing import List, Optional

import pytest
from fastapi.testclient import TestClient

from app.api.deps import AppContainer, build_container
from app.config import Settings
from app.main import create_app
from app.services.llm_service import LLMUnavailableError

_WORD_RE = re.compile(r"[a-zA-Z0-9]+")


class DeterministicTestEmbedder:
    """Fast bag-of-words hashed embedding generator (normalized 64-d) for offline tests."""

    model_name = "test-deterministic-embedder"
    dim = 64

    @property
    def is_loaded(self) -> bool:
        return True

    def _encode_one(self, text: str) -> List[float]:
        vec = [0.0] * self.dim
        tokens = _WORD_RE.findall((text or "").lower())
        for tok in tokens:
            digest = hashlib.md5(tok.encode("utf-8")).digest()
            idx = digest[0] % self.dim
            sign = 1.0 if digest[1] % 2 == 0 else -1.0
            vec[idx] += sign
        norm = math.sqrt(sum(x * x for x in vec))
        if norm == 0.0:
            vec[0] = 1.0
            return vec
        return [x / norm for x in vec]

    def embed_documents(self, texts: List[str], batch_size: int = 32) -> List[List[float]]:
        return [self._encode_one(t) for t in texts]

    def embed_query(self, query: str) -> List[float]:
        return self._encode_one(query)


class MockGeminiLLM:
    """Mock LLM supporting custom handlers without making paid network calls."""

    def __init__(self, configured: bool = True, handler=None) -> None:
        self.configured = configured
        self.model = "mock-gemini"
        self.handler = handler
        self.calls: List[tuple[str, str]] = []

    @property
    def is_configured(self) -> bool:
        return self.configured

    def generate(self, system_prompt: str, user_prompt: str, temperature: Optional[float] = None) -> str:
        self.calls.append((system_prompt, user_prompt))
        if not self.configured:
            raise LLMUnavailableError("GEMINI_API_KEY is not configured.")
        if self.handler is not None:
            return self.handler(system_prompt, user_prompt)
        return "Based on the retrieved sources [Source 1], RAG grounds LLM outputs in ChromaDB vectors."


@pytest.fixture
def test_settings(tmp_path: Path) -> Settings:
    return Settings(
        DATA_DIR=str(tmp_path / "data"),
        CHROMA_COLLECTION_NAME="test_agentverse_docs",
        GEMINI_API_KEY="mock-key",
        DEFAULT_SCORE_THRESHOLD=0.05,
        AGENT_MAX_RETRIES=2,
    )


@pytest.fixture
def mock_llm() -> MockGeminiLLM:
    return MockGeminiLLM(configured=True)


@pytest.fixture
def test_embedder() -> DeterministicTestEmbedder:
    return DeterministicTestEmbedder()


@pytest.fixture
def container(test_settings: Settings, test_embedder: DeterministicTestEmbedder, mock_llm: MockGeminiLLM) -> AppContainer:
    return build_container(test_settings, embedder=test_embedder, llm=mock_llm)


@pytest.fixture
def client(test_settings: Settings, container: AppContainer) -> TestClient:
    app = create_app(settings=test_settings, container=container)
    with TestClient(app) as tc:
        yield tc
