"""Unit tests for the deterministic RepoLens scoring engine."""

from app.scanner.engine import analyze_context
from app.scanner.rules import CATEGORY_META, Category, CheckStatus, RuleResult, Severity
from app.scanner.scoring import SCORE_DISCLAIMER, assign_grade, calculate_scores

from .fixtures import make_python_repo_context


def test_category_weights_sum_to_100() -> None:
    total = sum(float(meta["weight"]) for meta in CATEGORY_META.values())
    assert total == 100.0


def test_scoring_is_deterministic() -> None:
    ctx = make_python_repo_context()
    _, score1, _ = analyze_context(ctx)
    _, score2, _ = analyze_context(ctx)

    assert score1.overall_score == score2.overall_score
    assert score1.grade == score2.grade
    assert [c.score for c in score1.categories] == [c.score for c in score2.categories]
    assert score1.disclaimer == SCORE_DISCLAIMER


def test_not_evaluated_rules_neither_pass_nor_fail() -> None:
    results = [
        RuleResult("DOC-1", "R1", "1.0", Category.DOCUMENTATION, CheckStatus.PASSED, Severity.HIGH, 5.0, "ok"),
        RuleResult("DOC-2", "R2", "1.0", Category.DOCUMENTATION, CheckStatus.NOT_EVALUATED, Severity.LOW, 5.0, "n/a"),
    ]
    summary = calculate_scores(results)
    doc_cat = next(c for c in summary.categories if c.category == Category.DOCUMENTATION)
    test_cat = next(c for c in summary.categories if c.category == Category.TESTING_CI)

    # DOC-1 passed out of 1 evaluated rule => 100%, NOT 50% (not silently failed)
    assert doc_cat.score == 100.0
    assert doc_cat.not_evaluated_count == 1
    assert "normalized" in doc_cat.explanation.lower()

    # Empty category (Testing & CI) has score None and limitation message
    assert test_cat.score is None
    assert summary.overall_score == 100.0


def test_grade_bands() -> None:
    assert assign_grade(95.0)[0:2] == ("A", "Excellent")
    assert assign_grade(84.0)[0:2] == ("B", "Good")
    assert assign_grade(70.0)[0:2] == ("C", "Developing")
    assert assign_grade(55.0)[0:2] == ("D", "Needs Improvement")
    assert assign_grade(20.0)[0:2] == ("F", "Poor")
