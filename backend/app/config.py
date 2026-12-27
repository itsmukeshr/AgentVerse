"""Application configuration using Pydantic Settings."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Typed environment settings for AgentVerse."""

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # App metadata
    app_name: str = "AgentVerse API"
    app_version: str = "2.0.0"

    # Supabase Auth & PostgreSQL (server-side only; NEVER expose secret key to frontend)
    supabase_url: str = Field(default="", alias="SUPABASE_URL")
    supabase_publishable_key: str = Field(default="", alias="SUPABASE_PUBLISHABLE_KEY")
    supabase_secret_key: str = Field(default="", alias="SUPABASE_SECRET_KEY")

    # Gemini LLM
    gemini_api_key: str = Field(default="", alias="GEMINI_API_KEY")
    gemini_model: str = Field(default="gemini-3.5-flash-lite", alias="GEMINI_MODEL")

    # Embeddings (Hugging Face / Sentence Transformers)
    embedding_model: str = Field(
        default="sentence-transformers/all-MiniLM-L6-v2",
        alias="EMBEDDING_MODEL",
    )
    hf_token: str = Field(default="", alias="HF_TOKEN")

    # RAG defaults
    default_chunk_size: int = Field(default=800, ge=100, le=4000, alias="DEFAULT_CHUNK_SIZE")
    default_chunk_overlap: int = Field(default=150, ge=0, le=1000, alias="DEFAULT_CHUNK_OVERLAP")
    default_top_k: int = Field(default=5, ge=1, le=20, alias="DEFAULT_TOP_K")
    default_score_threshold: float = Field(default=0.20, ge=0.0, le=1.0, alias="DEFAULT_SCORE_THRESHOLD")
    enable_reranking: bool = Field(default=True, alias="ENABLE_RERANKING")

    # Multi-agent orchestration
    agent_max_retries: int = Field(default=2, ge=0, le=5, alias="AGENT_MAX_RETRIES")

    # Upload & security
    max_file_size_mb: int = Field(default=20, ge=1, le=100, alias="MAX_FILE_SIZE_MB")
    allowed_origins: str = Field(
        default="http://localhost:5173,http://127.0.0.1:5173",
        alias="ALLOWED_ORIGINS",
    )

    # Storage paths
    data_dir: str = Field(default="data", alias="DATA_DIR")
    chroma_collection_name: str = Field(default="agentverse_documents", alias="CHROMA_COLLECTION_NAME")

    # Logging
    log_level: str = Field(default="INFO", alias="LOG_LEVEL")

    @property
    def data_path(self) -> Path:
        p = Path(self.data_dir)
        if p.is_absolute():
            return p
        # Vercel serverless filesystem is read-only outside /tmp.
        if os.environ.get("VERCEL") == "1":
            return Path("/tmp") / "agentverse_data"
        return BACKEND_ROOT / p

    @property
    def uploads_dir(self) -> Path:
        return self.data_path / "uploads"

    @property
    def chroma_dir(self) -> Path:
        return self.data_path / "chroma_db"

    @property
    def sqlite_path(self) -> Path:
        return self.data_path / "agentverse.db"

    @property
    def reports_dir(self) -> Path:
        return self.data_path / "generated_reports"

    @property
    def sample_docs_dir(self) -> Path:
        return BACKEND_ROOT / "sample_docs"

    @property
    def max_file_size_bytes(self) -> int:
        return self.max_file_size_mb * 1024 * 1024

    @property
    def cors_origins(self) -> List[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def gemini_configured(self) -> bool:
        key = (self.gemini_api_key or "").strip()
        return bool(key) and key != "your_gemini_api_key_here"

    @property
    def supabase_configured(self) -> bool:
        url = (self.supabase_url or "").strip()
        key = (self.supabase_secret_key or "").strip()
        return (
            bool(url)
            and "your-project-ref" not in url
            and bool(key)
            and key != "sb_secret_your_key_here"
        )

    def ensure_directories(self) -> None:
        self.data_path.mkdir(parents=True, exist_ok=True)
        self.uploads_dir.mkdir(parents=True, exist_ok=True)
        self.chroma_dir.mkdir(parents=True, exist_ok=True)
        self.reports_dir.mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    """Return cached settings instance and make sure runtime folders exist."""
    settings = Settings()
    settings.ensure_directories()
    return settings
