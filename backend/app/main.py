"""FastAPI application entry point for AgentVerse (Supabase Auth + RAG + Multi-Agent)."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.deps import AppContainer, build_container
from app.api.routes_admin import router as admin_router
from app.api.routes_agents import router as agents_router
from app.api.routes_auth import router as auth_router
from app.api.routes_documents import router as documents_router
from app.api.routes_rag import router as rag_router
from app.api.routes_reports import router as reports_router
from app.api.routes_system import router as system_router
from app.config import Settings, get_settings
from app.utils.logging_config import setup_logging

logger = logging.getLogger(__name__)


def create_app(
    settings: Settings | None = None,
    container: AppContainer | None = None,
) -> FastAPI:
    cfg = settings or get_settings()
    setup_logging(cfg.log_level)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if not hasattr(app.state, "container") or app.state.container is None:
            app.state.container = build_container(cfg)
        logger.info(
            "AgentVerse API started (version=%s, supabase_configured=%s, gemini_configured=%s)",
            cfg.app_version,
            app.state.container.auth_service.is_configured,
            app.state.container.llm.is_configured,
        )
        yield
        logger.info("AgentVerse API shutting down.")

    app = FastAPI(
        title="AgentVerse API",
        description=(
            "RAG-Powered Multi-Agent Autonomous AI System secured with Supabase Auth, "
            "role-based access control, and strict per-user ChromaDB isolation."
        ),
        version=cfg.app_version,
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    if container is not None:
        app.state.container = container

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception):
        logger.error("Unhandled error on %s %s: %s", request.method, request.url.path, exc.__class__.__name__)
        try:
            app.state.container.db.record_error(
                path=request.url.path,
                error_type=exc.__class__.__name__,
                message="Unhandled server exception",
            )
        except Exception:
            pass
        return JSONResponse(
            status_code=500,
            content={"detail": "An internal server error occurred. Please check server logs."},
        )

    app.include_router(system_router)
    app.include_router(auth_router)
    app.include_router(admin_router)
    app.include_router(documents_router)
    app.include_router(rag_router)
    app.include_router(agents_router)
    app.include_router(reports_router)

    @app.get("/", tags=["Root"])
    def root():
        return {
            "name": "AgentVerse API",
            "version": cfg.app_version,
            "docs": "/docs",
            "health": "/api/health",
        }

    return app


app = create_app()
