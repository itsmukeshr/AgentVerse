"""Administrator management and privacy-safe system monitoring endpoints."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.api.auth_deps import require_admin
from app.api.deps import AppContainer, get_container
from app.services.supabase_auth_service import AuthenticatedUser

router = APIRouter(prefix="/api/admin", tags=["Admin"])


class RoleUpdateRequest(BaseModel):
    role: Literal["USER", "ADMIN"]


class StatusUpdateRequest(BaseModel):
    is_active: bool


@router.get("/overview")
def admin_overview(
    admin: AuthenticatedUser = Depends(require_admin),
    container: AppContainer = Depends(get_container),
):
    """Return aggregate user counts, RAG usage, agent activity, and health — no private doc contents."""
    profiles = []
    if container.auth_service.is_configured:
        try:
            profiles = container.auth_service.list_profiles()
        except Exception as exc:
            raise HTTPException(status_code=502, detail=str(exc) or f"Failed loading Supabase profiles: {exc.__class__.__name__}") from exc

    total_users = len(profiles)
    verified_users = sum(1 for p in profiles if p.get("email_verified"))
    active_users = sum(1 for p in profiles if p.get("is_active", True))
    admin_users = sum(1 for p in profiles if str(p.get("role", "USER")).upper() == "ADMIN")

    sys_stats = container.db.get_admin_system_stats()
    chroma_ok = container.vectorstore.ping()
    sqlite_ok = container.db.ping()

    return {
        "users": {
            "total": total_users,
            "verified": verified_users,
            "active": active_users,
            "admins": admin_users,
        },
        "system": sys_stats,
        "health": {
            "status": "ok" if (chroma_ok and sqlite_ok) else "degraded",
            "chromadb_status": "connected" if chroma_ok else "error",
            "chromadb_chunks": container.vectorstore.count() if chroma_ok else 0,
            "sqlite_status": "connected" if sqlite_ok else "error",
            "gemini_configured": container.llm.is_configured,
            "supabase_configured": container.auth_service.is_configured,
        },
    }


@router.get("/users")
def list_users(
    admin: AuthenticatedUser = Depends(require_admin),
    container: AppContainer = Depends(get_container),
):
    try:
        profiles = container.auth_service.list_profiles()
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc) or f"Failed fetching users: {exc.__class__.__name__}") from exc
    return {"users": profiles, "total": len(profiles)}


@router.patch("/users/{user_id}/role")
def update_user_role(
    user_id: str,
    payload: RoleUpdateRequest,
    admin: AuthenticatedUser = Depends(require_admin),
    container: AppContainer = Depends(get_container),
):
    if user_id == admin.id and payload.role != "ADMIN":
        raise HTTPException(status_code=400, detail="Administrators cannot revoke their own ADMIN role.")
    try:
        updated = container.auth_service.update_profile_admin(user_id=user_id, role=payload.role)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Failed updating user role.") from exc

    if not updated:
        raise HTTPException(status_code=404, detail="User profile not found.")
    container.auth_service.log_audit_event(
        user_id=admin.id,
        event_type="admin_role_change",
        status="info",
        message=f"Updated role for user {user_id} to {payload.role}",
    )
    return {"updated": True, "user": updated}


@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: str,
    payload: StatusUpdateRequest,
    admin: AuthenticatedUser = Depends(require_admin),
    container: AppContainer = Depends(get_container),
):
    if user_id == admin.id and not payload.is_active:
        raise HTTPException(status_code=400, detail="Administrators cannot deactivate their own account.")
    try:
        updated = container.auth_service.update_profile_admin(user_id=user_id, is_active=payload.is_active)
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Failed updating account status.") from exc

    if not updated:
        raise HTTPException(status_code=404, detail="User profile not found.")
    container.auth_service.log_audit_event(
        user_id=admin.id,
        event_type="admin_status_change",
        status="info",
        message=f"Set is_active={payload.is_active} for user {user_id}",
    )
    return {"updated": True, "user": updated}


@router.get("/errors")
def list_system_errors(
    admin: AuthenticatedUser = Depends(require_admin),
    container: AppContainer = Depends(get_container),
):
    return {"errors": container.db.list_recent_errors(limit=30)}
