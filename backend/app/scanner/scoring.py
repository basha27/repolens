"""Deterministic, transparent RepoLens scoring engine."""

from dataclasses import dataclass

from app.scanner.rules.base import CATEGORY_META, Category, CheckStatus, RuleResult

SCORE_DISCLAIMER = (
    "RepoLens health score is based on repository practices detected by its current ruleset. "
    "It is not a measure of code correctness, production readiness, or security certification."
)

STATUS_MULTIPLIERS: dict[CheckStatus, float] = {
    CheckStatus.PASSED: 1.0,
    CheckStatus.WARNING: 0.5,
    CheckStatus.FAILED: 0.0,
}


@dataclass
class CategoryScore:
    category: Category
    label: str
    weight: float
    score: float | None  # 0-100 scale, None if no checks were evaluated
    weighted_score: float | None  # Contribution toward 100
    passed_count: int
    warning_count: int
    failed_count: int
    not_evaluated_count: int
    total_checks: int
    explanation: str


@dataclass
class ScoreSummary:
    overall_score: float
    grade: str
    health_label: str
    score_explanation: str
    disclaimer: str
    limitations: list[str]
    categories: list[CategoryScore]


def assign_grade(score: float) -> tuple[str, str, str]:
    """Map numeric score (0-100) to (grade, health_label, explanation)."""
    if score >= 90:
        return (
            "A",
            "Excellent",
            "Strong engineering, documentation, testing, and collaboration practices detected across categories.",
        )
    if score >= 80:
        return (
            "B",
            "Good",
            "Solid repository foundations with a few targeted opportunities to tighten documentation, tooling, or automation.",
        )
    if score >= 65:
        return (
            "C",
            "Developing",
            "Core project structure is present, but key practices such as testing, CI, or contributor docs have noticeable gaps.",
        )
    if score >= 50:
        return (
            "D",
            "Needs Improvement",
            "Several important engineering and documentation practices are missing or incomplete.",
        )
    return (
        "F",
        "Poor",
        "Few measurable repository health practices were detected. Addressing high-priority recommendations will substantially improve usability.",
    )


def calculate_scores(results: list[RuleResult], *, tree_truncated: bool = False, is_empty: bool = False) -> ScoreSummary:
    """Compute category scores and weighted overall score deterministically.

    Rules marked `not_evaluated` are excluded from the category denominator rather
    than being treated as silent passes or silent failures. When all rules in a
    category are `not_evaluated`, that category's score is reported as None and
    the overall score is normalized across evaluated categories with an explicit
    limitation notice.
    """
    by_category: dict[Category, list[RuleResult]] = {cat: [] for cat in Category}
    for res in results:
        by_category[res.category].append(res)

    category_scores: list[CategoryScore] = []
    limitations: list[str] = []

    if is_empty:
        limitations.append(
            "Repository appears empty on its default branch; most structural and tooling checks could not be evaluated."
        )
    if tree_truncated:
        limitations.append(
            "GitHub truncated the recursive repository tree because of repository size; deeply nested files may not have been inspected."
        )

    evaluated_category_weight = 0.0
    evaluated_weighted_sum = 0.0

    for category in Category:
        meta = CATEGORY_META[category]
        cat_label = str(meta["label"])
        cat_weight = float(meta["weight"])
        cat_results = by_category[category]

        passed = sum(1 for r in cat_results if r.status == CheckStatus.PASSED)
        warned = sum(1 for r in cat_results if r.status == CheckStatus.WARNING)
        failed = sum(1 for r in cat_results if r.status == CheckStatus.FAILED)
        not_eval = sum(1 for r in cat_results if r.status == CheckStatus.NOT_EVALUATED)

        evaluated_rules = [r for r in cat_results if r.status != CheckStatus.NOT_EVALUATED]
        total_eval_weight = sum(r.weight for r in evaluated_rules)

        if not evaluated_rules or total_eval_weight <= 0:
            for r in cat_results:
                r.score_contribution = 0.0
                r.max_score = 0.0
            cat_score = None
            weighted_contribution = None
            explanation = (
                f"None of the {len(cat_results)} check(s) in {cat_label} could be evaluated for this repository; "
                "this category was excluded from the weighted average rather than counted as a pass or failure."
            )
            limitations.append(f"Category '{cat_label}' had 0 evaluated checks and was excluded from weighting.")
        else:
            earned_raw = 0.0
            for r in cat_results:
                if r.status == CheckStatus.NOT_EVALUATED:
                    r.score_contribution = 0.0
                    r.max_score = 0.0
                else:
                    normalized_max = round((r.weight / total_eval_weight) * cat_weight, 2)
                    mult = STATUS_MULTIPLIERS[r.status]
                    r.max_score = normalized_max
                    r.score_contribution = round(normalized_max * mult, 2)
                    earned_raw += r.weight * mult

            cat_score = round((earned_raw / total_eval_weight) * 100.0, 1)
            weighted_contribution = round((cat_score / 100.0) * cat_weight, 2)
            evaluated_category_weight += cat_weight
            evaluated_weighted_sum += weighted_contribution

            if not_eval > 0:
                explanation = (
                    f"{passed} passed, {warned} warning, {failed} failed, {not_eval} not evaluated. "
                    f"Score normalized across the {len(evaluated_rules)} evaluated check(s) so unapplicable checks neither inflate nor penalize the score."
                )
            else:
                explanation = f"{passed} passed, {warned} warning, {failed} failed out of {len(cat_results)} checks."

        category_scores.append(
            CategoryScore(
                category=category,
                label=cat_label,
                weight=cat_weight,
                score=cat_score,
                weighted_score=weighted_contribution,
                passed_count=passed,
                warning_count=warned,
                failed_count=failed,
                not_evaluated_count=not_eval,
                total_checks=len(cat_results),
                explanation=explanation,
            )
        )

    if evaluated_category_weight > 0:
        overall = round((evaluated_weighted_sum / evaluated_category_weight) * 100.0, 1)
    else:
        overall = 0.0

    # Clamp defensively to [0, 100]
    overall = max(0.0, min(100.0, overall))
    grade, health_label, score_explanation = assign_grade(overall)

    return ScoreSummary(
        overall_score=overall,
        grade=grade,
        health_label=health_label,
        score_explanation=score_explanation,
        disclaimer=SCORE_DISCLAIMER,
        limitations=limitations,
        categories=category_scores,
    )
