"""Tests for JSON and sanitized HTML report generation."""

import json
from datetime import UTC, datetime

from app.reports.exporter import export_report_html, export_report_json
from app.schemas import CategoryScoreResponse, FindingResponse, ReportResponse, RepositoryInfo


def _sample_xss_report() -> ReportResponse:
    now = datetime.now(UTC)
    return ReportResponse(
        scan_id="rl_test123",
        is_sample=False,
        status="completed",
        scanner_version="1.0.0",
        rubric_version="1.0.0",
        scanned_at=now,
        completed_at=now,
        duration_ms=250,
        repository=RepositoryInfo(
            owner="acme",
            name="xss-test",
            full_name="acme/xss-test",
            url="https://github.com/acme/xss-test",
            description='<script>alert("xss")</script> Safe description',
            primary_language="Python",
            default_branch="main",
        ),
        overall_score=75.0,
        grade="C",
        health_label="Developing",
        score_explanation="Test explanation",
        disclaimer="Disclaimer text",
        limitations=[],
        categories=[
            CategoryScoreResponse(
                category="documentation",
                label="Documentation",
                weight=25.0,
                score=80.0,
                weighted_score=20.0,
                passed_count=4,
                warning_count=0,
                failed_count=1,
                not_evaluated_count=0,
                total_checks=5,
                explanation="4 passed, 1 failed",
            )
        ],
        findings=[
            FindingResponse(
                rule_id="DOC-001",
                rule_name="README Check",
                rule_version="1.0",
                category="documentation",
                category_label="Documentation",
                status="passed",
                severity="high",
                weight=5.0,
                score_contribution=5.0,
                max_score=5.0,
                confidence="high",
                explanation="Contains <img src=x onerror=alert(1)>",
                evidence=["README.md"],
            )
        ],
        recommendations=[],
    )


def test_json_export_preserves_versions_and_findings() -> None:
    report = _sample_xss_report()
    raw_json = export_report_json(report)
    parsed = json.loads(raw_json)
    assert parsed["scanner_version"] == "1.0.0"
    assert parsed["rubric_version"] == "1.0.0"
    assert parsed["scan_id"] == "rl_test123"
    assert len(parsed["findings"]) == 1


def test_html_export_sanitizes_untrusted_repository_text() -> None:
    report = _sample_xss_report()
    html_doc = export_report_html(report)
    assert "<script>alert" not in html_doc
    assert "<img src=x onerror" not in html_doc
    assert "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;" in html_doc
    assert "RepoLens Repository Health Report" in html_doc
