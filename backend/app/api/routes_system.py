"""Health, user-scoped dashboard evaluation stats, and runtime settings endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.auth_deps import get_current_user, require_admin
from app.api.deps import AppContainer, get_container
from app.models.schemas import (
    DashboardStatsResponse,
    HealthResponse,
    RuntimeSettingsUpdate,
    RuntimeSettingsView,
)
from app.services.supabase_auth_service import AuthenticatedUser

router = APIRouter(prefix="/api", tags=["System"])


@router.get("/health", response_model=HealthResponse)
def health_check(container: AppContainer = Depends(get_container)):
    chroma_ok = container.vectorstore.ping()
    sqlite_ok = container.db.ping()
    chunks = container.vectorstore.count() if chroma_ok else 0
    docs = len(container.db.list_documents()) if sqlite_ok else 0

    return HealthResponse(
        status="ok" if (chroma_ok and sqlite_ok) else "degraded",
        version=container.settings.app_version,
        gemini_configured=container.llm.is_configured,
        gemini_model=container.settings.gemini_model,
        embedding_model=container.settings.embedding_model,
        embedding_loaded=container.embedder.is_loaded,
        chromadb_status="connected" if chroma_ok else "error",
        chromadb_chunks=chunks,
        sqlite_status="connected" if sqlite_ok else "error",
        documents_count=docs,
    )


@router.get("/dashboard/stats", response_model=DashboardStatsResponse)
def dashboard_stats(
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    return DashboardStatsResponse(**container.evaluation_service.get_dashboard_stats(user_id=user.id))


@router.get("/settings", response_model=RuntimeSettingsView)
def get_settings_view(
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    return RuntimeSettingsView(**container.effective_settings())


@router.put("/settings", response_model=RuntimeSettingsView)
def update_settings(
    payload: RuntimeSettingsUpdate,
    admin: AuthenticatedUser = Depends(require_admin),
    container: AppContainer = Depends(get_container),
):
    updates = payload.model_dump(exclude_none=True)
    if updates:
        container.db.set_settings_overrides(updates)
    return RuntimeSettingsView(**container.effective_settings())
