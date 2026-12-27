"""Unit tests for the prioritized recommendation engine."""

from app.scanner.engine import analyze_context

from .fixtures import make_poor_docs_context


def test_recommendations_sorted_by_priority_high_medium_low() -> None:
    ctx = make_poor_docs_context()
    _, _, recs = analyze_context(ctx)

    assert len(recs) > 0
    rank = {"high": 0, "medium": 1, "low": 2}
    ranks = [rank[r.priority] for r in recs]
    assert ranks == sorted(ranks)

    for rec in recs:
        assert rec.rule_id
        assert rec.title
        assert rec.problem
        assert rec.why_it_matters
        assert rec.suggested_fix
