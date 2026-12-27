"""Prioritized, evidence-backed recommendation engine."""

from dataclasses import dataclass

from app.scanner.rules.base import CATEGORY_META, CheckStatus, RuleResult, Severity


@dataclass
class RecommendationItem:
    rule_id: str
    title: str
    priority: str  # "high" | "medium" | "low"
    severity: str
    category: str
    category_label: str
    problem: str
    why_it_matters: str
    evidence: list[str]
    suggested_fix: str
    docs_url: str | None


PRIORITY_RANK = {"high": 0, "medium": 1, "low": 2}


def _compute_priority(result: RuleResult) -> str:
    if result.status == CheckStatus.FAILED:
        if result.severity == Severity.HIGH:
            return "high"
        if result.severity == Severity.MEDIUM:
            return "medium"
        return "low"
    # Warning status drops one tier unless high severity
    if result.severity == Severity.HIGH:
        return "medium"
    return "low"


def generate_recommendations(results: list[RuleResult]) -> list[RecommendationItem]:
    """Turn failed and warning findings into sorted, actionable recommendations."""
    items: list[tuple[int, float, str, RecommendationItem]] = []

    for res in results:
        if res.status not in (CheckStatus.FAILED, CheckStatus.WARNING):
            continue
        if not res.recommendation:
            continue

        priority = _compute_priority(res)
        cat_label = str(CATEGORY_META[res.category]["label"])
        potential_gain = max(0.0, res.max_score - res.score_contribution)

        prefix = "Missing or incomplete: " if res.status == CheckStatus.FAILED else "Improve: "
        item = RecommendationItem(
            rule_id=res.rule_id,
            title=f"{prefix}{res.rule_name}",
            priority=priority,
            severity=res.severity.value,
            category=res.category.value,
            category_label=cat_label,
            problem=res.explanation,
            why_it_matters=res.why_it_matters or "Improves overall repository clarity and engineering quality.",
            evidence=list(res.evidence),
            suggested_fix=res.recommendation,
            docs_url=res.docs_url,
        )
        items.append((PRIORITY_RANK[priority], -potential_gain, res.rule_id, item))

    items.sort(key=lambda tup: (tup[0], tup[1], tup[2]))
    return [tup[3] for tup in items]
