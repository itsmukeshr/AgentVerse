"""Reusable FastAPI authentication and RBAC authorization dependencies."""

from __future__ import annotations

from fastapi import Depends, HTTPException, Request, status

from app.api.deps import AppContainer, get_container
from app.services.supabase_auth_service import (
    AuthConfigError,
    AuthenticatedUser,
    AuthenticationError,
    ForbiddenError,
)


def _extract_bearer_token(request: Request) -> str:
    header = request.headers.get("Authorization") or ""
    parts = header.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Provide a valid Bearer access token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return parts[1].strip()


def get_current_user(
    request: Request,
    container: AppContainer = Depends(get_container),
) -> AuthenticatedUser:
    """Verify the Supabase bearer token and return the trusted AuthenticatedUser."""
    token = _extract_bearer_token(request)
    try:
        return container.auth_service.verify_access_token(token)
    except AuthConfigError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except AuthenticationError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except ForbiddenError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc


def require_admin(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    """Strictly require verified ADMIN role."""
    if user.role != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required.",
        )
    return user
