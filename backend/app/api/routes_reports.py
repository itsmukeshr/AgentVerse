"""User-scoped research report generation, listing, and PDF download endpoints."""

from __future__ import annotations

from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse

from app.api.auth_deps import get_current_user
from app.api.deps import AppContainer, get_container
from app.models.schemas import ReportGenerateRequest, ReportInfo
from app.services.supabase_auth_service import AuthenticatedUser
from app.utils.security import resolve_safe_path

router = APIRouter(prefix="/api/reports", tags=["Reports"])


@router.post("/generate", response_model=ReportInfo, status_code=status.HTTP_201_CREATED)
def generate_report(
    payload: ReportGenerateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    record = container.report_service.generate_report(
        title=payload.title,
        topic=payload.topic,
        document_ids=payload.document_ids,
        top_k=payload.top_k,
        user_id=user.id,
    )
    return ReportInfo(**record)


@router.get("", response_model=List[ReportInfo])
def list_reports(
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    return [ReportInfo(**r) for r in container.db.list_reports(user_id=user.id)]


@router.get("/{report_id}", response_model=ReportInfo)
def get_report(
    report_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    record = container.db.get_report(report_id, user_id=user.id)
    if not record:
        raise HTTPException(status_code=404, detail="Report not found.")
    return ReportInfo(**record)


@router.get("/{report_id}/download")
def download_report_pdf(
    report_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    record = container.db.get_report(report_id, user_id=user.id)
    if not record:
        raise HTTPException(status_code=404, detail="Report not found.")
    pdf_path = record.get("pdf_path")
    if not pdf_path:
        raise HTTPException(status_code=404, detail="PDF file is not available for this report.")
    safe_pdf = resolve_safe_path(container.settings.reports_dir, Path(pdf_path).name)
    if not safe_pdf.exists():
        raise HTTPException(status_code=404, detail="PDF file not found on server.")
    return FileResponse(
        path=str(safe_pdf),
        media_type="application/pdf",
        filename=safe_pdf.name,
    )


@router.delete("/{report_id}")
def delete_report(
    report_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    deleted = container.report_service.delete_report(report_id, user_id=user.id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Report not found.")
    return {"deleted": True, "report_id": report_id}
