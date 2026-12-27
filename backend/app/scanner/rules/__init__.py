"""Registry of all deterministic RepoLens scanner rules."""

from app.scanner.rules.base import (
    CATEGORY_META,
    BaseRule,
    Category,
    CheckStatus,
    Confidence,
    RuleResult,
    Severity,
)
from app.scanner.rules.collaboration import COLLABORATION_RULES
from app.scanner.rules.documentation import DOCUMENTATION_RULES
from app.scanner.rules.maintainability import MAINTAINABILITY_RULES
from app.scanner.rules.security import SECURITY_RULES
from app.scanner.rules.structure import STRUCTURE_RULES
from app.scanner.rules.testing_ci import TESTING_CI_RULES

ALL_RULES: list[BaseRule] = [
    *DOCUMENTATION_RULES,
    *TESTING_CI_RULES,
    *STRUCTURE_RULES,
    *MAINTAINABILITY_RULES,
    *COLLABORATION_RULES,
    *SECURITY_RULES,
]

RULES_BY_ID: dict[str, BaseRule] = {rule.rule_id: rule for rule in ALL_RULES}

__all__ = [
    "ALL_RULES",
    "CATEGORY_META",
    "RULES_BY_ID",
    "BaseRule",
    "Category",
    "CheckStatus",
    "Confidence",
    "RuleResult",
    "Severity",
]
