"""Shared pytest fixtures with deterministic offline embedder, mock LLM, and mock Supabase Auth."""

from __future__ import annotations

import hashlib
import math
import re
from pathlib import Path
from typing import Dict, List, Optional

import pytest
from fastapi.testclient import TestClient

from app.api.deps import AppContainer, build_container
from app.config import Settings
from app.main import create_app
from app.services.llm_service import LLMUnavailableError
from app.services.supabase_auth_service import (
    AuthenticatedUser,
    AuthenticationError,
    ForbiddenError,
)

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


class MockSupabaseAuthService:
    """Offline mock of SupabaseAuthService with token-to-user mapping."""

    def __init__(self) -> None:
        self.is_configured = True
        self.users_by_token: Dict[str, AuthenticatedUser] = {
            "token-user-a": AuthenticatedUser(
                id="user-a-uuid",
                email="alice@example.com",
                full_name="Alice Student",
                role="USER",
                is_active=True,
                email_verified=True,
                auth_provider="email",
            ),
            "token-user-b": AuthenticatedUser(
                id="user-b-uuid",
                email="bob@example.com",
                full_name="Bob Student",
                role="USER",
                is_active=True,
                email_verified=True,
                auth_provider="google",
            ),
            "token-admin": AuthenticatedUser(
                id="admin-uuid",
                email="admin@example.com",
                full_name="Platform Admin",
                role="ADMIN",
                is_active=True,
                email_verified=True,
                auth_provider="email",
            ),
            "token-unverified": AuthenticatedUser(
                id="unverified-uuid",
                email="pending@example.com",
                full_name="Pending User",
                role="USER",
                is_active=True,
                email_verified=False,
                auth_provider="email",
            ),
            "token-disabled": AuthenticatedUser(
                id="disabled-uuid",
                email="disabled@example.com",
                full_name="Disabled User",
                role="USER",
                is_active=False,
                email_verified=True,
                auth_provider="email",
            ),
        }
        self.profiles: Dict[str, dict] = {
            u.id: u.model_dump() for u in self.users_by_token.values()
        }
        self.audit_events: List[dict] = []

    def verify_access_token(self, access_token: str) -> AuthenticatedUser:
        user = self.users_by_token.get(access_token)
        if not user:
            raise AuthenticationError("Invalid or expired authentication token.")
        if not user.email_verified:
            raise ForbiddenError("Please verify your email address before accessing AgentVerse.")
        profile = self.profiles.get(user.id, user.model_dump())
        if not profile.get("is_active", True):
            raise ForbiddenError("Your account has been deactivated. Contact an administrator.")
        return AuthenticatedUser(**profile)

    def list_profiles(self) -> List[dict]:
        return list(self.profiles.values())

    def update_profile_admin(
        self,
        user_id: str,
        role: Optional[str] = None,
        is_active: Optional[bool] = None,
    ) -> Optional[dict]:
        prof = self.profiles.get(user_id)
        if not prof:
            return None
        if role is not None:
            prof["role"] = role.upper()
        if is_active is not None:
            prof["is_active"] = bool(is_active)
        return dict(prof)

    def update_own_full_name(self, user_id: str, full_name: str) -> Optional[dict]:
        prof = self.profiles.get(user_id)
        if not prof:
            return None
        prof["full_name"] = full_name.strip()
        return dict(prof)

    def log_audit_event(self, user_id, event_type, status, message) -> None:
        self.audit_events.append(
            {"user_id": user_id, "event_type": event_type, "status": status, "message": message}
        )


@pytest.fixture
def test_settings(tmp_path: Path) -> Settings:
    return Settings(
        DATA_DIR=str(tmp_path / "data"),
        CHROMA_COLLECTION_NAME="test_agentverse_docs",
        GEMINI_API_KEY="mock-key",
        SUPABASE_URL="https://test.supabase.co",
        SUPABASE_SECRET_KEY="mock-secret",
        DEFAULT_SCORE_THRESHOLD=0.05,
        AGENT_MAX_RETRIES=2,
    )


@pytest.fixture
def mock_llm() -> MockGeminiLLM:
    return MockGeminiLLM(configured=True)


@pytest.fixture
def mock_auth() -> MockSupabaseAuthService:
    return MockSupabaseAuthService()


@pytest.fixture
def test_embedder() -> DeterministicTestEmbedder:
    return DeterministicTestEmbedder()


@pytest.fixture
def container(
    test_settings: Settings,
    test_embedder: DeterministicTestEmbedder,
    mock_llm: MockGeminiLLM,
    mock_auth: MockSupabaseAuthService,
) -> AppContainer:
    return build_container(test_settings, embedder=test_embedder, llm=mock_llm, auth_service=mock_auth)


@pytest.fixture
def client(test_settings: Settings, container: AppContainer) -> TestClient:
    app = create_app(settings=test_settings, container=container)
    with TestClient(app) as tc:
        yield tc


@pytest.fixture
def user_a_headers() -> Dict[str, str]:
    return {"Authorization": "Bearer token-user-a"}


@pytest.fixture
def user_b_headers() -> Dict[str, str]:
    return {"Authorization": "Bearer token-user-b"}


@pytest.fixture
def admin_headers() -> Dict[str, str]:
    return {"Authorization": "Bearer token-admin"}
