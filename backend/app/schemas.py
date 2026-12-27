"""Pydantic schemas for RepoLens REST API requests and responses."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class ErrorDetail(BaseModel):
    code: str
    message: str
    request_id: str | None = None
    details: dict[str, Any] | None = None


class ErrorResponse(BaseModel):
    error: ErrorDetail


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str = "repolens-api"
    version: str
    scanner_version: str
    rubric_version: str
    database: Literal["ok", "error"]
    timestamp: datetime


class ScanCreateRequest(BaseModel):
    url: str = Field(..., min_length=1, max_length=300, description="Public GitHub repository URL")


class ScanStageInfo(BaseModel):
    key: str
    label: str
    index: int
    total: int


class ScanStatusResponse(BaseModel):
    scan_id: str
    repository_url: str
    owner: str
    repo: str
    status: Literal["queued", "running", "completed", "failed"]
    current_stage: str
    current_stage_label: str
    stage_index: int
    total_stages: int
    started_at: datetime
    completed_at: datetime | None = None
    duration_ms: int | None = None
    overall_score: float | None = None
    grade: str | None = None
    health_label: str | None = None
    error_code: str | None = None
    error_message: str | None = None


class RepositoryInfo(BaseModel):
    owner: str
    name: str
    full_name: str
    url: str
    description: str | None = None
    primary_language: str | None = None
    languages: dict[str, int] = Field(default_factory=dict)
    default_branch: str | None = None
    visibility: str = "public"
    stars: int | None = None
    forks: int | None = None
    open_issues: int | None = None
    license_name: str | None = None
    archived: bool = False
    is_empty: bool = False
    tree_truncated: bool = False
    file_count: int = 0
    latest_release: str | None = None
    updated_at: str | None = None
    pushed_at: str | None = None


class FindingResponse(BaseModel):
    rule_id: str
    rule_name: str
    rule_version: str
    category: str
    category_label: str
    status: Literal["passed", "failed", "warning", "not_evaluated"]
    severity: Literal["high", "medium", "low", "info"]
    weight: float
    score_contribution: float
    max_score: float
    confidence: Literal["high", "medium", "low"]
    explanation: str
    evidence: list[str]
    recommendation: str | None = None
    docs_url: str | None = None


class CategoryScoreResponse(BaseModel):
    category: str
    label: str
    weight: float
    score: float | None = None
    weighted_score: float | None = None
    passed_count: int
    warning_count: int
    failed_count: int
    not_evaluated_count: int
    total_checks: int
    explanation: str


class RecommendationResponse(BaseModel):
    rule_id: str
    title: str
    priority: Literal["high", "medium", "low"]
    severity: Literal["high", "medium", "low", "info"]
    category: str
    category_label: str
    problem: str
    why_it_matters: str
    evidence: list[str]
    suggested_fix: str
    docs_url: str | None = None


class ReportResponse(BaseModel):
    scan_id: str
    is_sample: bool = False
    status: str
    scanner_version: str
    rubric_version: str
    scanned_at: datetime
    completed_at: datetime | None = None
    duration_ms: int | None = None
    repository: RepositoryInfo
    overall_score: float
    grade: str
    health_label: str
    score_explanation: str
    disclaimer: str
    limitations: list[str] = Field(default_factory=list)
    categories: list[CategoryScoreResponse]
    findings: list[FindingResponse]
    recommendations: list[RecommendationResponse]


class ScanSummaryItem(BaseModel):
    scan_id: str
    owner: str
    repo: str
    full_name: str
    repository_url: str
    status: str
    overall_score: float | None = None
    grade: str | None = None
    health_label: str | None = None
    scanned_at: datetime
    duration_ms: int | None = None


class RepositoryHistoryResponse(BaseModel):
    repository: RepositoryInfo
    scans: list[ScanSummaryItem]


class CategoryDelta(BaseModel):
    category: str
    label: str
    previous_score: float | None
    current_score: float | None
    delta: float | None


class FindingTransition(BaseModel):
    rule_id: str
    rule_name: str
    category: str
    previous_status: str
    current_status: str


class ScanComparisonResponse(BaseModel):
    same_repository: bool
    warning: str | None = None
    previous_scan: ScanSummaryItem
    current_scan: ScanSummaryItem
    previous_score: float
    current_score: float
    score_delta: float
    category_changes: list[CategoryDelta]
    newly_passed: list[FindingTransition]
    newly_failed: list[FindingTransition]
    improvements: list[FindingTransition]
    regressions: list[FindingTransition]


class DeleteResponse(BaseModel):
    deleted: bool
    scan_id: str
