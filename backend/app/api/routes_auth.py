"""Authenticated user profile endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api.auth_deps import get_current_user
from app.api.deps import AppContainer, get_container
from app.services.supabase_auth_service import AuthenticatedUser

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=120)


@router.get("/me", response_model=AuthenticatedUser)
def get_me(user: AuthenticatedUser = Depends(get_current_user)):
    """Return the verified authenticated user's profile and trusted role."""
    return user


@router.put("/profile", response_model=AuthenticatedUser)
def update_my_profile(
    payload: ProfileUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    """Allow a user to update ONLY safe fields (full_name); never role or is_active."""
    try:
        updated = container.auth_service.update_own_full_name(user.id, payload.full_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Failed to update profile.") from exc

    if updated:
        user.full_name = str(updated.get("full_name") or user.full_name)
    return user
