"""User-scoped document management, semantic search, summarization, and comparison endpoints."""

from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status

from app.api.auth_deps import get_current_user
from app.api.deps import AppContainer, get_container
from app.models.schemas import (
    AnalysisResponse,
    CompareRequest,
    DocumentInfo,
    DocumentSearchRequest,
    DocumentSearchResponse,
    DocumentUploadResponse,
    SummarizeRequest,
)
from app.services.supabase_auth_service import AuthenticatedUser

router = APIRouter(prefix="/api/documents", tags=["Documents"])


@router.post("/upload", response_model=DocumentUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_documents(
    files: List[UploadFile] = File(...),
    chunk_size: Optional[int] = Query(default=None, ge=100, le=4000),
    chunk_overlap: Optional[int] = Query(default=None, ge=0, le=1000),
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    if not files:
        raise HTTPException(status_code=400, detail="Please attach at least one file to upload.")

    eff = container.effective_settings()
    use_size = chunk_size or eff["default_chunk_size"]
    use_overlap = chunk_overlap if chunk_overlap is not None else eff["default_chunk_overlap"]

    uploaded: List[DocumentInfo] = []
    failed: List[dict] = []

    for upload in files:
        filename = upload.filename or "unnamed_document"
        try:
            content = await upload.read()
            doc = container.document_service.ingest_bytes(
                filename=filename,
                data=content,
                chunk_size=use_size,
                chunk_overlap=use_overlap,
                user_id=user.id,
            )
            uploaded.append(DocumentInfo(**doc))
        except Exception as exc:
            failed.append({"filename": filename, "error": str(exc)})

    if not uploaded and failed:
        raise HTTPException(
            status_code=400,
            detail={"message": "All uploaded files failed validation or processing.", "failed": failed},
        )

    return DocumentUploadResponse(uploaded=uploaded, failed=failed)


@router.post("/load-samples", response_model=DocumentUploadResponse)
def load_sample_documents(
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    try:
        ingested = container.document_service.load_sample_documents(user_id=user.id)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load sample documents: {exc}")
    return DocumentUploadResponse(uploaded=[DocumentInfo(**d) for d in ingested], failed=[])


@router.get("", response_model=List[DocumentInfo])
def list_documents(
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    docs = container.db.list_documents(user_id=user.id)
    return [DocumentInfo(**d) for d in docs]


@router.post("/search", response_model=DocumentSearchResponse)
def search_documents(
    payload: DocumentSearchRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    results = container.retriever.retrieve(
        query=payload.query,
        top_k=payload.top_k,
        document_ids=payload.document_ids,
        score_threshold=payload.score_threshold,
        enable_reranking=payload.enable_reranking,
        user_id=user.id,
    )
    return DocumentSearchResponse(query=payload.query, results=results, total_results=len(results))


@router.post("/summarize", response_model=AnalysisResponse)
def summarize_document(
    payload: SummarizeRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    try:
        result = container.analysis_service.analyze_document(
            document_id=payload.document_id,
            mode=payload.mode,
            num_items=payload.num_items,
            user_id=user.id,
        )
        return AnalysisResponse(**result)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Document not found.")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/compare", response_model=AnalysisResponse)
def compare_documents(
    payload: CompareRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    try:
        result = container.analysis_service.compare_documents(
            document_ids=payload.document_ids,
            focus=payload.focus,
            user_id=user.id,
        )
        return AnalysisResponse(**result)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/{document_id}", response_model=DocumentInfo)
def get_document(
    document_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    doc = container.db.get_document(document_id, user_id=user.id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    return DocumentInfo(**doc)


@router.get("/{document_id}/chunks")
def get_document_chunks(
    document_id: str,
    limit: int = Query(default=50, ge=1, le=200),
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    doc = container.db.get_document(document_id, user_id=user.id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    chunks = container.vectorstore.get_document_chunks(document_id, user_id=user.id, limit=limit)
    return {"document_id": document_id, "filename": doc["filename"], "chunks": chunks}


@router.delete("/{document_id}")
def delete_document(
    document_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    container: AppContainer = Depends(get_container),
):
    deleted = container.document_service.delete_document(document_id, user_id=user.id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Document not found.")
    return {"deleted": True, "document_id": document_id}
