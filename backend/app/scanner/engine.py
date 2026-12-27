"""Repository scanner orchestrator coordinating GitHub API fetches, rules, scoring, and DB persistence."""

import logging
import time
from dataclasses import asdict
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.orm import Session

from app import RUBRIC_VERSION, SCANNER_VERSION
from app.database import SessionLocal
from app.github_client import GitHubAPIClient, GitHubClientError
from app.models import Finding, Repository, Scan
from app.scanner.context import ScanContext, TreeEntry
from app.scanner.recommendations import RecommendationItem, generate_recommendations
from app.scanner.rules import ALL_RULES, CATEGORY_META, Category, RuleResult
from app.scanner.scoring import ScoreSummary, calculate_scores

logger = logging.getLogger(__name__)

SCAN_STAGES: list[tuple[str, str]] = [
    ("validating_repository", "Validating repository"),
    ("fetching_metadata", "Fetching repository metadata"),
    ("inspecting_structure", "Inspecting file structure"),
    ("checking_documentation", "Checking documentation"),
    ("checking_tests_ci", "Checking tests and CI"),
    ("checking_collaboration", "Checking collaboration readiness"),
    ("evaluating_security", "Evaluating dependency hygiene"),
    ("calculating_score", "Calculating score"),
    ("preparing_report", "Preparing report"),
]

STAGE_LABELS: dict[str, str] = dict(SCAN_STAGES)

MANIFESTS_TO_INSPECT = {
    "package.json",
    "pyproject.toml",
    "requirements.txt",
    "pom.xml",
    "build.gradle",
    "build.gradle.kts",
    "cargo.toml",
    "go.mod",
}


def analyze_context(ctx: ScanContext) -> tuple[list[RuleResult], ScoreSummary, list[RecommendationItem]]:
    """Run all rules, scoring, and recommendations on an already-built ScanContext."""
    results = [rule.evaluate(ctx) for rule in ALL_RULES]
    score_summary = calculate_scores(
        results, tree_truncated=ctx.tree_truncated, is_empty=ctx.is_empty
    )
    recommendations = generate_recommendations(results)
    return results, score_summary, recommendations


def _update_scan_stage(db: Session, scan: Scan, stage_idx: int) -> None:
    key, _ = SCAN_STAGES[stage_idx]
    scan.status = "running"
    scan.current_stage = key
    scan.stage_index = stage_idx + 1
    scan.total_stages = len(SCAN_STAGES)
    db.commit()


async def build_scan_context(
    client: GitHubAPIClient,
    owner: str,
    repo: str,
    canonical_url: str,
    on_stage=None,
) -> ScanContext:
    """Fetch public repository data via GitHub API and construct a ScanContext."""
    if on_stage:
        on_stage(1)  # fetching_metadata

    repo_data = await client.get_repository(owner, repo)
    languages = await client.get_languages(owner, repo)
    releases = await client.get_releases(owner, repo)
    default_branch = repo_data.get("default_branch")

    if on_stage:
        on_stage(2)  # inspecting_structure

    raw_tree, tree_truncated, is_empty = await client.get_tree(owner, repo, default_branch)
    tree_entries = [
        TreeEntry(
            path=str(item.get("path", "")),
            type=str(item.get("type", "blob")),
            size=int(item.get("size") or 0),
        )
        for item in raw_tree
        if item.get("path")
    ]

    if on_stage:
        on_stage(3)  # checking_documentation

    readme_path: str | None = None
    readme_content: str | None = None
    if not is_empty:
        readme_path, readme_content = await client.get_readme(owner, repo)

    # Fetch selected key files (CI workflows & primary manifests) without cloning
    file_contents: dict[str, str] = {}
    if not is_empty:
        blobs = [e for e in tree_entries if e.type == "blob"]

        # Up to 4 workflow / CI files
        ci_candidates = [
            b.path
            for b in blobs
            if (b.lower_path.startswith(".github/workflows/") and b.suffix in {".yml", ".yaml"})
            or b.lower_path in {".gitlab-ci.yml", ".circleci/config.yml", "jenkinsfile"}
        ][:4]

        # Primary manifests (prefer root, fallback to 1-level subdirs like backend/frontend)
        manifest_candidates = sorted(
            [b for b in blobs if b.lower_name in MANIFESTS_TO_INSPECT and b.depth <= 1],
            key=lambda b: (b.depth, b.lower_path),
        )[:4]

        paths_to_fetch = list(dict.fromkeys([*ci_candidates, *(m.path for m in manifest_candidates)]))
        for path in paths_to_fetch:
            text = await client.get_file_content(owner, repo, path, ref=default_branch)
            if text is not None:
                file_contents[path] = text

    return ScanContext(
        owner=owner,
        repo=repo,
        canonical_url=canonical_url,
        repo_data=repo_data,
        languages=languages,
        tree=tree_entries,
        tree_truncated=tree_truncated,
        is_empty=is_empty,
        readme_path=readme_path,
        readme_content=readme_content,
        file_contents=file_contents,
        releases=releases,
    )


def _upsert_repository(db: Session, ctx: ScanContext) -> Repository:
    full_name = ctx.full_name.lower()
    repo_obj = db.query(Repository).filter(Repository.full_name == full_name).first()

    license_meta = ctx.repo_data.get("license")
    license_name = (
        license_meta.get("name")
        if isinstance(license_meta, dict) and license_meta.get("spdx_id") != "NOASSERTION"
        else None
    )
    latest_release = (
        ctx.releases[0].get("tag_name") or ctx.releases[0].get("name") if ctx.releases else None
    )

    metadata: dict[str, Any] = {
        "stars": ctx.repo_data.get("stargazers_count"),
        "forks": ctx.repo_data.get("forks_count"),
        "open_issues": ctx.repo_data.get("open_issues_count"),
        "license_name": license_name,
        "archived": bool(ctx.repo_data.get("archived", False)),
        "languages": ctx.languages,
        "is_empty": ctx.is_empty,
        "tree_truncated": ctx.tree_truncated,
        "file_count": len(ctx.blobs),
        "latest_release": latest_release,
        "updated_at": ctx.repo_data.get("updated_at"),
        "pushed_at": ctx.repo_data.get("pushed_at"),
    }

    if repo_obj is None:
        repo_obj = Repository(
            owner=ctx.owner,
            name=ctx.repo,
            full_name=full_name,
            url=ctx.canonical_url,
            default_branch=ctx.repo_data.get("default_branch"),
            primary_language=ctx.primary_language,
            description=ctx.repo_data.get("description"),
            visibility="public",
            repo_metadata=metadata,
        )
        db.add(repo_obj)
    else:
        repo_obj.owner = ctx.owner
        repo_obj.name = ctx.repo
        repo_obj.url = ctx.canonical_url
        repo_obj.default_branch = ctx.repo_data.get("default_branch")
        repo_obj.primary_language = ctx.primary_language
        repo_obj.description = ctx.repo_data.get("description")
        repo_obj.repo_metadata = metadata
    db.flush()
    return repo_obj


async def execute_scan(
    scan_id: str,
    *,
    client: GitHubAPIClient | None = None,
    session_factory=SessionLocal,
) -> None:
    """Execute an end-to-end repository scan and persist results to the database."""
    started = time.monotonic()
    db = session_factory()
    gh_client = client or GitHubAPIClient()

    try:
        scan = db.get(Scan, scan_id)
        if scan is None:
            logger.warning("Scan %s not found when starting execution", scan_id)
            return

        _update_scan_stage(db, scan, 0)  # validating_repository

        ctx = await build_scan_context(
            gh_client,
            scan.repo_owner,
            scan.repo_name,
            scan.repo_url,
            on_stage=lambda idx: _update_scan_stage(db, scan, idx),
        )

        # Evaluate rule groups while advancing real stages
        results: list[RuleResult] = []

        # Documentation rules (stage 3 already active, run doc rules)
        results.extend(r.evaluate(ctx) for r in ALL_RULES if r.category == Category.DOCUMENTATION)

        _update_scan_stage(db, scan, 4)  # checking_tests_ci
        results.extend(r.evaluate(ctx) for r in ALL_RULES if r.category == Category.TESTING_CI)
        results.extend(r.evaluate(ctx) for r in ALL_RULES if r.category == Category.STRUCTURE)
        results.extend(r.evaluate(ctx) for r in ALL_RULES if r.category == Category.MAINTAINABILITY)

        _update_scan_stage(db, scan, 5)  # checking_collaboration
        results.extend(r.evaluate(ctx) for r in ALL_RULES if r.category == Category.COLLABORATION)

        _update_scan_stage(db, scan, 6)  # evaluating_security
        results.extend(r.evaluate(ctx) for r in ALL_RULES if r.category == Category.SECURITY)

        _update_scan_stage(db, scan, 7)  # calculating_score
        score_summary = calculate_scores(
            results, tree_truncated=ctx.tree_truncated, is_empty=ctx.is_empty
        )
        recommendations = generate_recommendations(results)

        _update_scan_stage(db, scan, 8)  # preparing_report
        repo_obj = _upsert_repository(db, ctx)

        # Persist findings
        db.query(Finding).filter(Finding.scan_id == scan.id).delete()
        for res in results:
            db.add(
                Finding(
                    scan_id=scan.id,
                    rule_id=res.rule_id,
                    rule_name=res.rule_name,
                    rule_version=res.rule_version,
                    category=res.category.value,
                    status=res.status.value,
                    severity=res.severity.value,
                    weight=res.weight,
                    score_contribution=res.score_contribution,
                    max_score=res.max_score,
                    confidence=res.confidence.value,
                    explanation=res.explanation,
                    evidence=res.evidence,
                    recommendation=res.recommendation,
                    docs_url=res.docs_url,
                )
            )

        elapsed_ms = int((time.monotonic() - started) * 1000)
        scan.repository_id = repo_obj.id
        scan.status = "completed"
        scan.scanner_version = SCANNER_VERSION
        scan.rubric_version = RUBRIC_VERSION
        scan.overall_score = score_summary.overall_score
        scan.grade = score_summary.grade
        scan.health_label = score_summary.health_label
        scan.category_scores = [
            {
                "category": c.category.value,
                "label": c.label,
                "weight": c.weight,
                "score": c.score,
                "weighted_score": c.weighted_score,
                "passed_count": c.passed_count,
                "warning_count": c.warning_count,
                "failed_count": c.failed_count,
                "not_evaluated_count": c.not_evaluated_count,
                "total_checks": c.total_checks,
                "explanation": c.explanation,
            }
            for c in score_summary.categories
        ]
        scan.recommendations = [asdict(rec) for rec in recommendations]
        scan.summary_metadata = {
            "score_explanation": score_summary.score_explanation,
            "disclaimer": score_summary.disclaimer,
            "limitations": score_summary.limitations,
            "repository_snapshot": {
                "owner": ctx.owner,
                "name": ctx.repo,
                "full_name": ctx.full_name,
                "url": ctx.canonical_url,
                "description": ctx.repo_data.get("description"),
                "primary_language": ctx.primary_language,
                "languages": ctx.languages,
                "default_branch": ctx.repo_data.get("default_branch"),
                "visibility": "public",
                **repo_obj.repo_metadata,
            },
        }
        scan.duration_ms = elapsed_ms
        scan.completed_at = datetime.now(UTC)
        db.commit()

        logger.info(
            "Scan completed",
            extra={
                "scan_id": scan.id,
                "repo": ctx.full_name,
                "duration_ms": elapsed_ms,
            },
        )
    except GitHubClientError as exc:
        logger.warning(
            "Scan failed with GitHubClientError: %s",
            exc.code,
            extra={"scan_id": scan_id},
        )
        scan = db.get(Scan, scan_id)
        if scan is not None:
            scan.status = "failed"
            scan.error_code = exc.code
            scan.error_message = exc.message
            scan.duration_ms = int((time.monotonic() - started) * 1000)
            scan.completed_at = datetime.now(UTC)
            db.commit()
    except Exception:
        logger.exception("Unexpected error during scan execution", extra={"scan_id": scan_id})
        scan = db.get(Scan, scan_id)
        if scan is not None:
            scan.status = "failed"
            scan.error_code = "INTERNAL_SCAN_ERROR"
            scan.error_message = (
                "An unexpected error occurred while analyzing the repository. Please retry."
            )
            scan.duration_ms = int((time.monotonic() - started) * 1000)
            scan.completed_at = datetime.now(UTC)
            db.commit()
    finally:
        db.close()


def category_label_for(category_key: str) -> str:
    try:
        return str(CATEGORY_META[Category(category_key)]["label"])
    except (ValueError, KeyError):
        return category_key.replace("_", " ").title()
