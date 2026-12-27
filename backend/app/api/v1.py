"""RepoLens REST API v1 endpoints."""

from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, Response
from fastapi.responses import HTMLResponse, PlainTextResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import APP_VERSION, RUBRIC_VERSION, SCANNER_VERSION
from app.config import get_settings
from app.database import get_db
from app.models import Repository, Scan
from app.reports.exporter import export_report_html, export_report_json
from app.scanner.engine import SCAN_STAGES, STAGE_LABELS, category_label_for, execute_scan
from app.scanner.scoring import SCORE_DISCLAIMER
from app.schemas import (
    CategoryDelta,
    CategoryScoreResponse,
    DeleteResponse,
    FindingResponse,
    FindingTransition,
    HealthResponse,
    RecommendationResponse,
    ReportResponse,
    RepositoryHistoryResponse,
    RepositoryInfo,
    ScanComparisonResponse,
    ScanCreateRequest,
    ScanStatusResponse,
    ScanSummaryItem,
)
from app.security import InMemoryRateLimiter, InvalidRepositoryURLError, parse_github_url

router = APIRouter(prefix="/api/v1", tags=["v1"])

_settings = get_settings()
scan_rate_limiter = InMemoryRateLimiter(
    max_requests=_settings.rate_limit_requests,
    window_seconds=_settings.rate_limit_window_seconds,
)


def _client_key(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _enforce_rate_limit(request: Request) -> None:
    allowed, retry_after = scan_rate_limiter.allow(_client_key(request))
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail={
                "code": "RATE_LIMIT_EXCEEDED",
                "message": f"Too many scan requests. Please wait {retry_after} second(s) and try again.",
            },
            headers={"Retry-After": str(retry_after)},
        )


def _scan_to_status(scan: Scan) -> ScanStatusResponse:
    return ScanStatusResponse(
        scan_id=scan.id,
        repository_url=scan.repo_url,
        owner=scan.repo_owner,
        repo=scan.repo_name,
        status=scan.status,  # type: ignore[arg-type]
        current_stage=scan.current_stage,
        current_stage_label=STAGE_LABELS.get(scan.current_stage, scan.current_stage),
        stage_index=scan.stage_index,
        total_stages=scan.total_stages or len(SCAN_STAGES),
        started_at=scan.created_at,
        completed_at=scan.completed_at,
        duration_ms=scan.duration_ms,
        overall_score=scan.overall_score,
        grade=scan.grade,
        health_label=scan.health_label,
        error_code=scan.error_code,
        error_message=scan.error_message,
    )


def _scan_to_summary(scan: Scan) -> ScanSummaryItem:
    return ScanSummaryItem(
        scan_id=scan.id,
        owner=scan.repo_owner,
        repo=scan.repo_name,
        full_name=f"{scan.repo_owner}/{scan.repo_name}",
        repository_url=scan.repo_url,
        status=scan.status,
        overall_score=scan.overall_score,
        grade=scan.grade,
        health_label=scan.health_label,
        scanned_at=scan.created_at,
        duration_ms=scan.duration_ms,
    )


def _build_report_response(scan: Scan) -> ReportResponse:
    if scan.status != "completed":
        raise HTTPException(
            status_code=409,
            detail={
                "code": "SCAN_NOT_COMPLETED",
                "message": (
                    f"Scan '{scan.id}' has status '{scan.status}' and does not have a completed report yet."
                ),
            },
        )

    meta: dict[str, Any] = scan.summary_metadata or {}
    snap: dict[str, Any] = meta.get("repository_snapshot") or {}

    repo_info = RepositoryInfo(
        owner=snap.get("owner", scan.repo_owner),
        name=snap.get("name", scan.repo_name),
        full_name=snap.get("full_name", f"{scan.repo_owner}/{scan.repo_name}"),
        url=snap.get("url", scan.repo_url),
        description=snap.get("description"),
        primary_language=snap.get("primary_language"),
        languages=snap.get("languages") or {},
        default_branch=snap.get("default_branch"),
        visibility=snap.get("visibility", "public"),
        stars=snap.get("stars"),
        forks=snap.get("forks"),
        open_issues=snap.get("open_issues"),
        license_name=snap.get("license_name"),
        archived=bool(snap.get("archived", False)),
        is_empty=bool(snap.get("is_empty", False)),
        tree_truncated=bool(snap.get("tree_truncated", False)),
        file_count=int(snap.get("file_count", 0)),
        latest_release=snap.get("latest_release"),
        updated_at=snap.get("updated_at"),
        pushed_at=snap.get("pushed_at"),
    )

    categories = [CategoryScoreResponse(**c) for c in (scan.category_scores or [])]
    findings = [
        FindingResponse(
            rule_id=f.rule_id,
            rule_name=f.rule_name,
            rule_version=f.rule_version,
            category=f.category,
            category_label=category_label_for(f.category),
            status=f.status,  # type: ignore[arg-type]
            severity=f.severity,  # type: ignore[arg-type]
            weight=f.weight,
            score_contribution=f.score_contribution,
            max_score=f.max_score,
            confidence=f.confidence,  # type: ignore[arg-type]
            explanation=f.explanation,
            evidence=list(f.evidence or []),
            recommendation=f.recommendation,
            docs_url=f.docs_url,
        )
        for f in scan.findings
    ]
    recommendations = [RecommendationResponse(**r) for r in (scan.recommendations or [])]

    return ReportResponse(
        scan_id=scan.id,
        is_sample=False,
        status=scan.status,
        scanner_version=scan.scanner_version,
        rubric_version=scan.rubric_version,
        scanned_at=scan.created_at,
        completed_at=scan.completed_at,
        duration_ms=scan.duration_ms,
        repository=repo_info,
        overall_score=scan.overall_score or 0.0,
        grade=scan.grade or "F",
        health_label=scan.health_label or "Poor",
        score_explanation=meta.get("score_explanation", ""),
        disclaimer=meta.get("disclaimer", SCORE_DISCLAIMER),
        limitations=list(meta.get("limitations") or []),
        categories=categories,
        findings=findings,
        recommendations=recommendations,
    )


def get_health_payload(db: Session) -> HealthResponse:
    db_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "error"
    return HealthResponse(
        status="ok",
        version=APP_VERSION,
        scanner_version=SCANNER_VERSION,
        rubric_version=RUBRIC_VERSION,
        database=db_status,  # type: ignore[arg-type]
        timestamp=datetime.now(UTC),
    )


@router.get("/health", response_model=HealthResponse)
def api_health(db: Session = Depends(get_db)) -> HealthResponse:
    return get_health_payload(db)


@router.post("/scans", response_model=ScanStatusResponse, status_code=202)
async def create_scan(
    payload: ScanCreateRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    sync: bool = Query(default=False, description="Run synchronously before returning"),
    db: Session = Depends(get_db),
) -> ScanStatusResponse:
    _enforce_rate_limit(request)

    try:
        parsed = parse_github_url(payload.url)
    except InvalidRepositoryURLError as exc:
        raise HTTPException(
            status_code=422,
            detail={"code": "INVALID_REPOSITORY_URL", "message": str(exc)},
        ) from exc

    scan = Scan(
        repo_owner=parsed.owner,
        repo_name=parsed.repo,
        repo_url=parsed.canonical_url,
        status="queued",
        current_stage=SCAN_STAGES[0][0],
        stage_index=0,
        total_stages=len(SCAN_STAGES),
        scanner_version=SCANNER_VERSION,
        rubric_version=RUBRIC_VERSION,
    )
    db.add(scan)
    db.commit()
    db.refresh(scan)

    session_factory = getattr(request.app.state, "session_factory", None)
    client_factory = getattr(request.app.state, "github_client_factory", None)
    gh_client = client_factory() if client_factory else None

    if sync:
        kwargs: dict[str, Any] = {}
        if session_factory is not None:
            kwargs["session_factory"] = session_factory
        if gh_client is not None:
            kwargs["client"] = gh_client
        await execute_scan(scan.id, **kwargs)
        db.expire_all()
        refreshed = db.get(Scan, scan.id)
        return _scan_to_status(refreshed or scan)

    kwargs = {}
    if session_factory is not None:
        kwargs["session_factory"] = session_factory
    if gh_client is not None:
        kwargs["client"] = gh_client
    background_tasks.add_task(execute_scan, scan.id, **kwargs)
    return _scan_to_status(scan)


@router.get("/scans/{scan_id}", response_model=ScanStatusResponse)
def get_scan_status(scan_id: str, db: Session = Depends(get_db)) -> ScanStatusResponse:
    scan = db.get(Scan, scan_id)
    if scan is None:
        raise HTTPException(
            status_code=404,
            detail={"code": "SCAN_NOT_FOUND", "message": f"Scan '{scan_id}' was not found."},
        )
    return _scan_to_status(scan)


@router.post("/scans/{scan_id}/rescan", response_model=ScanStatusResponse, status_code=202)
async def rescan_repository(
    scan_id: str,
    request: Request,
    background_tasks: BackgroundTasks,
    sync: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> ScanStatusResponse:
    _enforce_rate_limit(request)

    existing = db.get(Scan, scan_id)
    if existing is None:
        raise HTTPException(
            status_code=404,
            detail={"code": "SCAN_NOT_FOUND", "message": f"Scan '{scan_id}' was not found."},
        )

    new_scan = Scan(
        repo_owner=existing.repo_owner,
        repo_name=existing.repo_name,
        repo_url=existing.repo_url,
        status="queued",
        current_stage=SCAN_STAGES[0][0],
        stage_index=0,
        total_stages=len(SCAN_STAGES),
        scanner_version=SCANNER_VERSION,
        rubric_version=RUBRIC_VERSION,
    )
    db.add(new_scan)
    db.commit()
    db.refresh(new_scan)

    session_factory = getattr(request.app.state, "session_factory", None)
    client_factory = getattr(request.app.state, "github_client_factory", None)
    gh_client = client_factory() if client_factory else None

    kwargs: dict[str, Any] = {}
    if session_factory is not None:
        kwargs["session_factory"] = session_factory
    if gh_client is not None:
        kwargs["client"] = gh_client

    if sync:
        await execute_scan(new_scan.id, **kwargs)
        db.expire_all()
        refreshed = db.get(Scan, new_scan.id)
        return _scan_to_status(refreshed or new_scan)

    background_tasks.add_task(execute_scan, new_scan.id, **kwargs)
    return _scan_to_status(new_scan)


@router.get("/reports/{scan_id}", response_model=ReportResponse)
def get_report(scan_id: str, db: Session = Depends(get_db)) -> ReportResponse:
    scan = db.get(Scan, scan_id)
    if scan is None:
        raise HTTPException(
            status_code=404,
            detail={"code": "REPORT_NOT_FOUND", "message": f"Report '{scan_id}' was not found."},
        )
    return _build_report_response(scan)


@router.get("/reports/{scan_id}/json")
def download_report_json(scan_id: str, db: Session = Depends(get_db)) -> Response:
    scan = db.get(Scan, scan_id)
    if scan is None:
        raise HTTPException(
            status_code=404,
            detail={"code": "REPORT_NOT_FOUND", "message": f"Report '{scan_id}' was not found."},
        )
    report = _build_report_response(scan)
    body = export_report_json(report)
    filename = f"repolens-{scan.repo_owner}-{scan.repo_name}-{scan.id}.json"
    return PlainTextResponse(
        content=body,
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/reports/{scan_id}/html")
def download_report_html(scan_id: str, db: Session = Depends(get_db)) -> HTMLResponse:
    scan = db.get(Scan, scan_id)
    if scan is None:
        raise HTTPException(
            status_code=404,
            detail={"code": "REPORT_NOT_FOUND", "message": f"Report '{scan_id}' was not found."},
        )
    report = _build_report_response(scan)
    html_body = export_report_html(report)
    filename = f"repolens-{scan.repo_owner}-{scan.repo_name}-{scan.id}.html"
    return HTMLResponse(
        content=html_body,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/repositories/{owner}/{repo}", response_model=RepositoryHistoryResponse)
def get_repository_history(
    owner: str, repo: str, db: Session = Depends(get_db)
) -> RepositoryHistoryResponse:
    full_name = f"{owner}/{repo}".lower()
    repo_obj = db.query(Repository).filter(Repository.full_name == full_name).first()
    if repo_obj is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "REPOSITORY_HISTORY_NOT_FOUND",
                "message": f"No scans have been recorded for '{owner}/{repo}' yet.",
            },
        )

    scans = (
        db.query(Scan)
        .filter(Scan.repository_id == repo_obj.id)
        .order_by(Scan.created_at.desc())
        .limit(50)
        .all()
    )
    meta = repo_obj.repo_metadata or {}
    repo_info = RepositoryInfo(
        owner=repo_obj.owner,
        name=repo_obj.name,
        full_name=f"{repo_obj.owner}/{repo_obj.name}",
        url=repo_obj.url,
        description=repo_obj.description,
        primary_language=repo_obj.primary_language,
        languages=meta.get("languages") or {},
        default_branch=repo_obj.default_branch,
        visibility=repo_obj.visibility,
        stars=meta.get("stars"),
        forks=meta.get("forks"),
        open_issues=meta.get("open_issues"),
        license_name=meta.get("license_name"),
        archived=bool(meta.get("archived", False)),
        is_empty=bool(meta.get("is_empty", False)),
        tree_truncated=bool(meta.get("tree_truncated", False)),
        file_count=int(meta.get("file_count", 0)),
        latest_release=meta.get("latest_release"),
        updated_at=meta.get("updated_at"),
        pushed_at=meta.get("pushed_at"),
    )
    return RepositoryHistoryResponse(
        repository=repo_info,
        scans=[_scan_to_summary(s) for s in scans],
    )


@router.get("/history", response_model=list[ScanSummaryItem])
def list_recent_scans(
    limit: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
) -> list[ScanSummaryItem]:
    scans = db.query(Scan).order_by(Scan.created_at.desc()).limit(limit).all()
    return [_scan_to_summary(s) for s in scans]


@router.delete("/history/{scan_id}", response_model=DeleteResponse)
def delete_scan_history(scan_id: str, db: Session = Depends(get_db)) -> DeleteResponse:
    scan = db.get(Scan, scan_id)
    if scan is None:
        raise HTTPException(
            status_code=404,
            detail={"code": "SCAN_NOT_FOUND", "message": f"Scan '{scan_id}' was not found."},
        )
    db.delete(scan)
    db.commit()
    return DeleteResponse(deleted=True, scan_id=scan_id)


STATUS_QUALITY_RANK = {
    "failed": 0,
    "warning": 1,
    "passed": 2,
}


@router.get("/compare/{scan_id_1}/{scan_id_2}", response_model=ScanComparisonResponse)
def compare_scans(
    scan_id_1: str,
    scan_id_2: str,
    allow_different_repos: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> ScanComparisonResponse:
    s1 = db.get(Scan, scan_id_1)
    s2 = db.get(Scan, scan_id_2)
    if s1 is None or s2 is None:
        missing = scan_id_1 if s1 is None else scan_id_2
        raise HTTPException(
            status_code=404,
            detail={"code": "SCAN_NOT_FOUND", "message": f"Scan '{missing}' was not found."},
        )
    if s1.status != "completed" or s2.status != "completed":
        raise HTTPException(
            status_code=409,
            detail={
                "code": "SCAN_NOT_COMPLETED",
                "message": "Both scans must be completed before they can be compared.",
            },
        )

    same_repo = (
        s1.repo_owner.lower() == s2.repo_owner.lower()
        and s1.repo_name.lower() == s2.repo_name.lower()
    )
    if not same_repo and not allow_different_repos:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "DIFFERENT_REPOSITORIES",
                "message": (
                    f"Scans belong to different repositories ({s1.repo_owner}/{s1.repo_name} vs "
                    f"{s2.repo_owner}/{s2.repo_name}). Pass allow_different_repos=true to compare them explicitly."
                ),
            },
        )

    cats1 = {c["category"]: c for c in (s1.category_scores or [])}
    cats2 = {c["category"]: c for c in (s2.category_scores or [])}
    all_cat_keys = list(dict.fromkeys([*cats1.keys(), *cats2.keys()]))

    category_changes: list[CategoryDelta] = []
    for key in all_cat_keys:
        c1 = cats1.get(key)
        c2 = cats2.get(key)
        sc1 = c1.get("score") if c1 else None
        sc2 = c2.get("score") if c2 else None
        delta = round(sc2 - sc1, 1) if (sc1 is not None and sc2 is not None) else None
        label = (c2 or c1 or {}).get("label", category_label_for(key))
        category_changes.append(
            CategoryDelta(
                category=key,
                label=label,
                previous_score=sc1,
                current_score=sc2,
                delta=delta,
            )
        )

    f1_map = {f.rule_id: f for f in s1.findings}
    f2_map = {f.rule_id: f for f in s2.findings}

    newly_passed: list[FindingTransition] = []
    newly_failed: list[FindingTransition] = []
    improvements: list[FindingTransition] = []
    regressions: list[FindingTransition] = []

    for rule_id in sorted(set(f1_map.keys()) | set(f2_map.keys())):
        prev_f = f1_map.get(rule_id)
        curr_f = f2_map.get(rule_id)
        if prev_f is None or curr_f is None:
            continue
        if prev_f.status == curr_f.status:
            continue

        transition = FindingTransition(
            rule_id=rule_id,
            rule_name=curr_f.rule_name,
            category=curr_f.category,
            previous_status=prev_f.status,
            current_status=curr_f.status,
        )
        if curr_f.status == "passed" and prev_f.status != "passed":
            newly_passed.append(transition)
        if curr_f.status == "failed" and prev_f.status != "failed":
            newly_failed.append(transition)

        r_prev = STATUS_QUALITY_RANK.get(prev_f.status)
        r_curr = STATUS_QUALITY_RANK.get(curr_f.status)
        if r_prev is not None and r_curr is not None:
            if r_curr > r_prev:
                improvements.append(transition)
            elif r_curr < r_prev:
                regressions.append(transition)

    prev_score = round(s1.overall_score or 0.0, 1)
    curr_score = round(s2.overall_score or 0.0, 1)

    return ScanComparisonResponse(
        same_repository=same_repo,
        warning=(
            None
            if same_repo
            else f"Comparing two different repositories: {s1.repo_owner}/{s1.repo_name} vs {s2.repo_owner}/{s2.repo_name}."
        ),
        previous_scan=_scan_to_summary(s1),
        current_scan=_scan_to_summary(s2),
        previous_score=prev_score,
        current_score=curr_score,
        score_delta=round(curr_score - prev_score, 1),
        category_changes=category_changes,
        newly_passed=newly_passed,
        newly_failed=newly_failed,
        improvements=improvements,
        regressions=regressions,
    )
