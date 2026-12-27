"""Supabase Auth token verification and trusted server-side profile/admin operations."""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional

import httpx
from pydantic import BaseModel

logger = logging.getLogger(__name__)


class AuthConfigError(RuntimeError):
    """Raised when Supabase backend credentials are not configured."""


class AuthenticationError(RuntimeError):
    """Raised when a bearer token is missing, invalid, or expired."""


class ForbiddenError(RuntimeError):
    """Raised when a user lacks permission, is unverified, or is deactivated."""


class AuthenticatedUser(BaseModel):
    """Trusted user identity derived strictly from verified Supabase Auth + profiles table."""

    id: str
    email: str
    full_name: str = ""
    role: str = "USER"  # 'USER' | 'ADMIN'
    is_active: bool = True
    email_verified: bool = False
    auth_provider: str = "email"
    avatar_url: Optional[str] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class SupabaseAuthService:
    """Verifies Supabase access tokens server-side and manages profiles via secret key."""

    def __init__(
        self,
        supabase_url: str,
        secret_key: str,
        publishable_key: str = "",
        timeout: float = 12.0,
    ) -> None:
        self.supabase_url = (supabase_url or "").strip().rstrip("/")
        self.secret_key = (secret_key or "").strip()
        self.publishable_key = (publishable_key or "").strip()
        self.timeout = timeout

    @property
    def is_configured(self) -> bool:
        return (
            bool(self.supabase_url)
            and "your-project-ref" not in self.supabase_url
            and bool(self.secret_key)
            and self.secret_key != "sb_secret_your_key_here"
        )

    def _reload_env_if_missing(self) -> None:
        """Hot-reload backend/.env if credentials were added after server startup."""
        if self.is_configured:
            return
        try:
            from dotenv import dotenv_values
            from app.config import BACKEND_ROOT

            env_path = BACKEND_ROOT / ".env"
            if not env_path.exists():
                return
            vals = dotenv_values(str(env_path))
            url = str(vals.get("SUPABASE_URL") or "").strip().rstrip("/")
            secret = str(vals.get("SUPABASE_SECRET_KEY") or "").strip()
            pub = str(vals.get("SUPABASE_PUBLISHABLE_KEY") or "").strip()
            if url:
                self.supabase_url = url
            if secret:
                self.secret_key = secret
            if pub:
                self.publishable_key = pub
        except Exception:
            pass

    def _ensure_configured(self) -> None:
        self._reload_env_if_missing()
        if not self.is_configured:
            raise AuthConfigError(
                "Supabase backend credentials are not configured. Set SUPABASE_URL and "
                "SUPABASE_SECRET_KEY in backend/.env."
            )

    def _admin_headers(self, prefer: Optional[str] = None) -> Dict[str, str]:
        headers = {
            "apikey": self.secret_key,
            "Authorization": f"Bearer {self.secret_key}",
            "Content-Type": "application/json",
        }
        if prefer:
            headers["Prefer"] = prefer
        return headers

    def verify_access_token(self, access_token: str) -> AuthenticatedUser:
        """Verify access token directly with Supabase Auth (/auth/v1/user) and load profile role."""
        self._ensure_configured()
        token = (access_token or "").strip()
        if not token:
            raise AuthenticationError("Missing bearer access token.")

        api_key = self.publishable_key or self.secret_key
        try:
            with httpx.Client(timeout=self.timeout) as client:
                res = client.get(
                    f"{self.supabase_url}/auth/v1/user",
                    headers={
                        "apikey": api_key,
                        "Authorization": f"Bearer {token}",
                    },
                )
        except httpx.HTTPError as exc:
            logger.error("Supabase Auth verification request failed: %s", exc.__class__.__name__)
            raise AuthenticationError("Unable to verify authentication session.") from exc

        if res.status_code != 200:
            raise AuthenticationError("Invalid or expired authentication token.")

        user_data = res.json()
        user_id = str(user_data.get("id") or "")
        email = str(user_data.get("email") or "").strip().lower()
        if not user_id or not email:
            raise AuthenticationError("Verified Supabase user payload is incomplete.")

        email_confirmed_at = user_data.get("email_confirmed_at") or user_data.get("confirmed_at")
        email_verified = bool(email_confirmed_at)
        app_meta = user_data.get("app_metadata") or {}
        user_meta = user_data.get("user_metadata") or {}
        provider = str(app_meta.get("provider") or "email")
        meta_name = str(user_meta.get("full_name") or user_meta.get("name") or email.split("@")[0]).strip()
        avatar_url = user_meta.get("avatar_url") or user_meta.get("picture")

        # Require verified email address before granting API access.
        if not email_verified:
            raise ForbiddenError("Please verify your email address before accessing AgentVerse.")

        profile = self.get_or_create_profile(
            user_id=user_id,
            email=email,
            full_name=meta_name,
            email_verified=email_verified,
            auth_provider=provider,
            avatar_url=avatar_url,
        )

        if not profile.get("is_active", True):
            raise ForbiddenError("Your account has been deactivated. Contact an administrator.")

        role = str(profile.get("role") or "USER").upper()
        if role not in {"USER", "ADMIN"}:
            role = "USER"

        return AuthenticatedUser(
            id=user_id,
            email=email,
            full_name=str(profile.get("full_name") or meta_name),
            role=role,
            is_active=bool(profile.get("is_active", True)),
            email_verified=bool(profile.get("email_verified", email_verified)),
            auth_provider=str(profile.get("auth_provider") or provider),
            avatar_url=profile.get("avatar_url") or avatar_url,
            created_at=profile.get("created_at"),
            updated_at=profile.get("updated_at"),
        )

    def get_or_create_profile(
        self,
        user_id: str,
        email: str,
        full_name: str,
        email_verified: bool,
        auth_provider: str = "email",
        avatar_url: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Fetch trusted profile from public.profiles or recover safely with default USER role."""
        self._ensure_configured()
        url = f"{self.supabase_url}/rest/v1/profiles"
        try:
            with httpx.Client(timeout=self.timeout) as client:
                get_res = client.get(
                    url,
                    params={"id": f"eq.{user_id}", "select": "*"},
                    headers=self._admin_headers(),
                )
                if get_res.status_code == 200:
                    rows = get_res.json()
                    if rows:
                        return rows[0]

                # Recover missing profile strictly with role = 'USER'
                create_res = client.post(
                    url,
                    headers=self._admin_headers(prefer="return=representation"),
                    json={
                        "id": user_id,
                        "email": email.lower(),
                        "full_name": full_name or email.split("@")[0],
                        "role": "USER",
                        "is_active": True,
                        "email_verified": email_verified,
                        "auth_provider": auth_provider,
                        "avatar_url": avatar_url,
                    },
                )
                if create_res.status_code in {200, 201}:
                    created = create_res.json()
                    if isinstance(created, list) and created:
                        return created[0]
                    if isinstance(created, dict):
                        return created
        except httpx.HTTPError as exc:
            logger.error("Supabase profile fetch failed: %s", exc.__class__.__name__)

        # Safe fallback only if profile table read temporarily failed — strictly USER role.
        return {
            "id": user_id,
            "email": email.lower(),
            "full_name": full_name or email.split("@")[0],
            "role": "USER",
            "is_active": True,
            "email_verified": email_verified,
            "auth_provider": auth_provider,
            "avatar_url": avatar_url,
        }

    def list_profiles(self) -> List[Dict[str, Any]]:
        self._ensure_configured()
        with httpx.Client(timeout=self.timeout) as client:
            res = client.get(
                f"{self.supabase_url}/rest/v1/profiles",
                params={"select": "*", "order": "created_at.desc"},
                headers=self._admin_headers(),
            )
            if res.status_code == 404:
                raise RuntimeError(
                    "Supabase 'public.profiles' table not found. Run "
                    "supabase/migrations/001_agentverse_auth_schema.sql in Supabase SQL Editor."
                )
            res.raise_for_status()
            return res.json()

    def update_profile_admin(
        self,
        user_id: str,
        role: Optional[str] = None,
        is_active: Optional[bool] = None,
    ) -> Optional[Dict[str, Any]]:
        self._ensure_configured()
        payload: Dict[str, Any] = {}
        if role is not None:
            norm_role = role.upper()
            if norm_role not in {"USER", "ADMIN"}:
                raise ValueError("Invalid role. Must be 'USER' or 'ADMIN'.")
            payload["role"] = norm_role
        if is_active is not None:
            payload["is_active"] = bool(is_active)
        if not payload:
            return None

        with httpx.Client(timeout=self.timeout) as client:
            res = client.patch(
                f"{self.supabase_url}/rest/v1/profiles",
                params={"id": f"eq.{user_id}"},
                headers=self._admin_headers(prefer="return=representation"),
                json=payload,
            )
            res.raise_for_status()
            rows = res.json()
            return rows[0] if rows else None

    def update_own_full_name(self, user_id: str, full_name: str) -> Optional[Dict[str, Any]]:
        self._ensure_configured()
        clean_name = (full_name or "").strip()[:120]
        if not clean_name:
            raise ValueError("Full name cannot be empty.")
        with httpx.Client(timeout=self.timeout) as client:
            res = client.patch(
                f"{self.supabase_url}/rest/v1/profiles",
                params={"id": f"eq.{user_id}"},
                headers=self._admin_headers(prefer="return=representation"),
                json={"full_name": clean_name},
            )
            if res.status_code == 404:
                raise ValueError(
                    "Supabase 'public.profiles' table not found. Run "
                    "supabase/migrations/001_agentverse_auth_schema.sql in Supabase SQL Editor."
                )
            res.raise_for_status()
            rows = res.json()
            return rows[0] if rows else None

    def log_audit_event(
        self,
        user_id: Optional[str],
        event_type: str,
        status: str,
        message: str,
    ) -> None:
        if not self.is_configured:
            return
        try:
            with httpx.Client(timeout=6.0) as client:
                client.post(
                    f"{self.supabase_url}/rest/v1/audit_logs",
                    headers=self._admin_headers(),
                    json={
                        "user_id": user_id,
                        "event_type": event_type,
                        "status": status,
                        "message": message[:500],
                    },
                )
        except Exception:
            pass
