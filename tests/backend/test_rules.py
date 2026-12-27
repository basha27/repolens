"""Scanner rule tests across all 7 repository archetype fixtures."""

from app.scanner.engine import analyze_context
from app.scanner.rules import ALL_RULES, CheckStatus

from .fixtures import (
    make_empty_repo_context,
    make_excellent_docs_context,
    make_java_repo_context,
    make_js_repo_context,
    make_poor_docs_context,
    make_python_repo_context,
    make_unusual_structure_context,
)


def _by_rule(results):
    return {r.rule_id: r for r in results}


def test_rule_registry_has_unique_ids_and_expected_count() -> None:
    ids = [r.rule_id for r in ALL_RULES]
    assert len(ids) == len(set(ids))
    assert 20 <= len(ALL_RULES) <= 30


def test_python_repo_passes_core_practices() -> None:
    ctx = make_python_repo_context()
    results, score, recs = analyze_context(ctx)
    by_id = _by_rule(results)

    assert by_id["DOC-001"].status == CheckStatus.PASSED
    assert by_id["DOC-003"].status == CheckStatus.PASSED
    assert by_id["TEST-001"].status == CheckStatus.PASSED
    assert by_id["TEST-002"].status == CheckStatus.PASSED
    assert by_id["CI-001"].status == CheckStatus.PASSED
    assert by_id["CI-002"].status == CheckStatus.PASSED
    assert by_id["MAINT-002"].status == CheckStatus.PASSED
    assert by_id["COLLAB-001"].status == CheckStatus.PASSED
    assert by_id["SEC-001"].status == CheckStatus.PASSED
    assert by_id["SEC-004"].status == CheckStatus.PASSED
    assert score.overall_score >= 95.0
    assert score.grade == "A"
    assert len(recs) == 0


def test_java_repo_language_aware_without_python_files() -> None:
    ctx = make_java_repo_context()
    results, score, _ = analyze_context(ctx)
    by_id = _by_rule(results)

    assert by_id["STRUCT-002"].status == CheckStatus.PASSED  # pom.xml
    assert by_id["TEST-001"].status == CheckStatus.PASSED  # JUnit in pom.xml
    assert by_id["TEST-002"].status == CheckStatus.PASSED  # *Test.java in src/test/
    assert by_id["CI-002"].status == CheckStatus.PASSED  # mvn verify
    assert by_id["MAINT-002"].status == CheckStatus.PASSED  # checkstyle.xml
    assert by_id["MAINT-003"].status == CheckStatus.PASSED  # spotless plugin
    assert score.overall_score >= 65.0


def test_js_repo_language_aware_detection() -> None:
    ctx = make_js_repo_context()
    results, _, _ = analyze_context(ctx)
    by_id = _by_rule(results)

    assert by_id["TEST-001"].status == CheckStatus.PASSED  # vitest.config.ts + package.json
    assert by_id["TEST-002"].status == CheckStatus.PASSED  # *.test.tsx + *.spec.tsx
    assert by_id["MAINT-002"].status == CheckStatus.PASSED  # eslint.config.js
    assert by_id["MAINT-003"].status == CheckStatus.PASSED  # .prettierrc.json
    assert by_id["SEC-002"].status == CheckStatus.PASSED  # package-lock.json


def test_empty_repo_marks_inapplicable_rules_not_evaluated() -> None:
    ctx = make_empty_repo_context()
    results, score, _ = analyze_context(ctx)
    by_id = _by_rule(results)

    assert by_id["DOC-001"].status == CheckStatus.FAILED
    assert by_id["COLLAB-001"].status == CheckStatus.FAILED
    assert by_id["TEST-001"].status == CheckStatus.NOT_EVALUATED
    assert by_id["STRUCT-001"].status == CheckStatus.NOT_EVALUATED
    assert any("empty" in lim.lower() for lim in score.limitations)
    assert score.overall_score == 0.0
    assert score.grade == "F"


def test_excellent_vs_poor_documentation_scoring() -> None:
    good_results, good_score, _ = analyze_context(make_excellent_docs_context())
    poor_results, poor_score, _ = analyze_context(make_poor_docs_context())

    good_doc_cat = next(c for c in good_score.categories if c.category.value == "documentation")
    poor_doc_cat = next(c for c in poor_score.categories if c.category.value == "documentation")

    assert good_doc_cat.score == 100.0
    assert poor_doc_cat.score is not None and poor_doc_cat.score < 25.0
    assert _by_rule(poor_results)["DOC-001"].status == CheckStatus.WARNING
    assert _by_rule(poor_results)["DOC-003"].status == CheckStatus.FAILED
    assert _by_rule(good_results)["DOC-006"].status == CheckStatus.PASSED


def test_unusual_structure_flags_committed_env_and_truncation() -> None:
    ctx = make_unusual_structure_context()
    results, score, _ = analyze_context(ctx)
    by_id = _by_rule(results)

    assert by_id["SEC-004"].status == CheckStatus.FAILED  # committed .env
    assert by_id["STRUCT-001"].status == CheckStatus.WARNING  # flat root scripts
    assert by_id["TEST-002"].status == CheckStatus.NOT_EVALUATED  # truncated tree
    assert any("truncated" in lim.lower() for lim in score.limitations)
