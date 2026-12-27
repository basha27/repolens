"""RepoLens CLI — analyze public GitHub repositories from the terminal.

Usage:
  repolens analyze https://github.com/owner/repository [--format terminal|json|html] [--output file]
  repolens report <report.json> [--format html|terminal] [--output file]
  repolens compare <report1.json> <report2.json>
  repolens version
"""

import argparse
import asyncio
import json
import os
import sys
from datetime import UTC, datetime
from pathlib import Path

from app import APP_VERSION, RUBRIC_VERSION, SCANNER_VERSION
from app.github_client import GitHubAPIClient, GitHubClientError
from app.reports.exporter import export_report_html, export_report_json
from app.scanner.engine import analyze_context, build_scan_context, category_label_for
from app.schemas import (
    CategoryScoreResponse,
    FindingResponse,
    RecommendationResponse,
    ReportResponse,
    RepositoryInfo,
)
from app.security import InvalidRepositoryURLError, parse_github_url


def _supports_color() -> bool:
    return sys.stdout.isatty() and os.environ.get("NO_COLOR") is None


def _color(text: str, code: str) -> str:
    if not _supports_color():
        return text
    return f"\033[{code}m{text}\033[0m"


def _format_terminal(report: ReportResponse) -> str:
    lines: list[str] = []
    header = f"RepoLens v{report.scanner_version} — {report.repository.full_name}"
    lines.append(_color(header, "1;35"))
    lines.append("=" * len(header))
    lines.append(f"URL:      {report.repository.url}")
    lines.append(f"Language: {report.repository.primary_language or 'Not detected'}")
    lines.append(f"Branch:   {report.repository.default_branch or '—'}")
    lines.append("")

    score_color = "1;32" if report.overall_score >= 80 else "1;36" if report.overall_score >= 65 else "1;33" if report.overall_score >= 50 else "1;31"
    lines.append(
        f"Overall Health Score: {_color(f'{report.overall_score:.1f}/100', score_color)}  "
        f"(Grade {report.grade} — {report.health_label})"
    )
    lines.append(f"Note: {report.disclaimer}")
    lines.append("")

    lines.append(_color("Category Breakdown:", "1"))
    for cat in report.categories:
        score_str = f"{cat.score:5.1f}/100" if cat.score is not None else "   N/A  "
        lines.append(
            f"  - {cat.label:<30} {score_str}  (weight {cat.weight:2.0f}% | "
            f"{cat.passed_count}P/{cat.warning_count}W/{cat.failed_count}F/{cat.not_evaluated_count}NE)"
        )

    if report.recommendations:
        lines.append("")
        lines.append(_color(f"Top Recommendations ({len(report.recommendations)}):", "1"))
        for rec in report.recommendations[:8]:
            prio = rec.priority.upper()
            p_color = "31" if rec.priority == "high" else "33" if rec.priority == "medium" else "36"
            lines.append(f"  [{_color(prio, p_color)}] {rec.rule_id} — {rec.title}")
            lines.append(f"      Fix: {rec.suggested_fix}")

    return "\n".join(lines)


async def _run_analyze(url: str) -> ReportResponse:
    parsed = parse_github_url(url)
    client = GitHubAPIClient()
    ctx = await build_scan_context(client, parsed.owner, parsed.repo, parsed.canonical_url)
    results, score_summary, recommendations = analyze_context(ctx)

    now = datetime.now(UTC)
    license_meta = ctx.repo_data.get("license")
    license_name = (
        license_meta.get("name")
        if isinstance(license_meta, dict) and license_meta.get("spdx_id") != "NOASSERTION"
        else None
    )

    repo_info = RepositoryInfo(
        owner=ctx.owner,
        name=ctx.repo,
        full_name=ctx.full_name,
        url=ctx.canonical_url,
        description=ctx.repo_data.get("description"),
        primary_language=ctx.primary_language,
        languages=ctx.languages,
        default_branch=ctx.repo_data.get("default_branch"),
        visibility="public",
        stars=ctx.repo_data.get("stargazers_count"),
        forks=ctx.repo_data.get("forks_count"),
        open_issues=ctx.repo_data.get("open_issues_count"),
        license_name=license_name,
        archived=bool(ctx.repo_data.get("archived", False)),
        is_empty=ctx.is_empty,
        tree_truncated=ctx.tree_truncated,
        file_count=len(ctx.blobs),
        latest_release=ctx.releases[0].get("tag_name") if ctx.releases else None,
        updated_at=ctx.repo_data.get("updated_at"),
        pushed_at=ctx.repo_data.get("pushed_at"),
    )

    return ReportResponse(
        scan_id=f"cli_{now.strftime('%Y%m%d%H%M%S')}",
        is_sample=False,
        status="completed",
        scanner_version=SCANNER_VERSION,
        rubric_version=RUBRIC_VERSION,
        scanned_at=now,
        completed_at=now,
        duration_ms=0,
        repository=repo_info,
        overall_score=score_summary.overall_score,
        grade=score_summary.grade,
        health_label=score_summary.health_label,
        score_explanation=score_summary.score_explanation,
        disclaimer=score_summary.disclaimer,
        limitations=score_summary.limitations,
        categories=[
            CategoryScoreResponse(
                category=c.category.value,
                label=c.label,
                weight=c.weight,
                score=c.score,
                weighted_score=c.weighted_score,
                passed_count=c.passed_count,
                warning_count=c.warning_count,
                failed_count=c.failed_count,
                not_evaluated_count=c.not_evaluated_count,
                total_checks=c.total_checks,
                explanation=c.explanation,
            )
            for c in score_summary.categories
        ],
        findings=[
            FindingResponse(
                rule_id=r.rule_id,
                rule_name=r.rule_name,
                rule_version=r.rule_version,
                category=r.category.value,
                category_label=category_label_for(r.category.value),
                status=r.status.value,  # type: ignore[arg-type]
                severity=r.severity.value,  # type: ignore[arg-type]
                weight=r.weight,
                score_contribution=r.score_contribution,
                max_score=r.max_score,
                confidence=r.confidence.value,  # type: ignore[arg-type]
                explanation=r.explanation,
                evidence=r.evidence,
                recommendation=r.recommendation,
                docs_url=r.docs_url,
            )
            for r in results
        ],
        recommendations=[
            RecommendationResponse(
                rule_id=rec.rule_id,
                title=rec.title,
                priority=rec.priority,  # type: ignore[arg-type]
                severity=rec.severity,  # type: ignore[arg-type]
                category=rec.category,
                category_label=rec.category_label,
                problem=rec.problem,
                why_it_matters=rec.why_it_matters,
                evidence=rec.evidence,
                suggested_fix=rec.suggested_fix,
                docs_url=rec.docs_url,
            )
            for rec in recommendations
        ],
    )


def _emit_report(report: ReportResponse, fmt: str, output_path: str | None) -> None:
    if fmt == "json":
        content = export_report_json(report)
    elif fmt == "html":
        content = export_report_html(report)
    else:
        content = _format_terminal(report)

    if output_path:
        Path(output_path).write_text(content, encoding="utf-8")
        print(f"Wrote {fmt.upper()} report to {output_path}")
    else:
        print(content)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="repolens",
        description="RepoLens — Open-source GitHub repository health analyzer.",
    )
    sub = parser.add_subparsers(dest="command")

    p_analyze = sub.add_parser("analyze", help="Analyze a public GitHub repository URL")
    p_analyze.add_argument("url", help="Public GitHub repository URL (https://github.com/owner/repo)")
    p_analyze.add_argument("--format", choices=["terminal", "json", "html"], default="terminal")
    p_analyze.add_argument("--output", "-o", help="Write report to a file path")
    p_analyze.add_argument(
        "--min-score",
        type=float,
        default=None,
        help="Optional threshold: exit with code 2 if score is below this value",
    )

    p_report = sub.add_parser("report", help="Render a saved RepoLens JSON report to terminal or HTML")
    p_report.add_argument("file", help="Path to saved RepoLens JSON report")
    p_report.add_argument("--format", choices=["terminal", "html"], default="terminal")
    p_report.add_argument("--output", "-o", help="Write rendered report to file")

    p_compare = sub.add_parser("compare", help="Compare two saved RepoLens JSON reports")
    p_compare.add_argument("previous", help="Previous JSON report path")
    p_compare.add_argument("current", help="Current JSON report path")

    sub.add_parser("version", help="Print RepoLens CLI, scanner, and rubric versions")

    args = parser.parse_args(argv)

    if args.command == "version":
        print(f"RepoLens CLI v{APP_VERSION} (scanner v{SCANNER_VERSION}, rubric v{RUBRIC_VERSION})")
        return 0

    if args.command == "analyze":
        try:
            report = asyncio.run(_run_analyze(args.url))
        except (InvalidRepositoryURLError, GitHubClientError) as exc:
            print(f"Error: {exc}", file=sys.stderr)
            return 1
        _emit_report(report, args.format, args.output)
        if args.min_score is not None and report.overall_score < args.min_score:
            print(
                f"Score {report.overall_score:.1f} is below threshold {args.min_score:.1f}.",
                file=sys.stderr,
            )
            return 2
        return 0

    if args.command == "report":
        data = json.loads(Path(args.file).read_text(encoding="utf-8"))
        report = ReportResponse.model_validate(data)
        _emit_report(report, args.format, args.output)
        return 0

    if args.command == "compare":
        r1 = ReportResponse.model_validate(json.loads(Path(args.previous).read_text(encoding="utf-8")))
        r2 = ReportResponse.model_validate(json.loads(Path(args.current).read_text(encoding="utf-8")))
        delta = round(r2.overall_score - r1.overall_score, 1)
        sign = "+" if delta > 0 else ""
        print(f"Comparison: {r1.repository.full_name} -> {r2.repository.full_name}")
        print(f"Score: {r1.overall_score:.1f} ({r1.grade}) -> {r2.overall_score:.1f} ({r2.grade})  [{sign}{delta}]")
        return 0

    parser.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
