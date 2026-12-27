"""Base rule definitions, enums, and scoring rubric metadata."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import StrEnum
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.scanner.context import ScanContext


class Category(StrEnum):
    DOCUMENTATION = "documentation"
    TESTING_CI = "testing_ci"
    STRUCTURE = "structure"
    MAINTAINABILITY = "maintainability"
    COLLABORATION = "collaboration"
    SECURITY = "security"


CATEGORY_META: dict[Category, dict[str, object]] = {
    Category.DOCUMENTATION: {"label": "Documentation", "weight": 25.0},
    Category.TESTING_CI: {"label": "Testing & CI", "weight": 20.0},
    Category.STRUCTURE: {"label": "Project Structure", "weight": 15.0},
    Category.MAINTAINABILITY: {"label": "Maintainability", "weight": 15.0},
    Category.COLLABORATION: {"label": "Collaboration Readiness", "weight": 15.0},
    Category.SECURITY: {"label": "Security & Dependency Hygiene", "weight": 10.0},
}


class CheckStatus(StrEnum):
    PASSED = "passed"
    WARNING = "warning"
    FAILED = "failed"
    NOT_EVALUATED = "not_evaluated"


class Severity(StrEnum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFO = "info"


class Confidence(StrEnum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


@dataclass
class RuleResult:
    rule_id: str
    rule_name: str
    rule_version: str
    category: Category
    status: CheckStatus
    severity: Severity
    weight: float
    explanation: str
    evidence: list[str] = field(default_factory=list)
    recommendation: str | None = None
    why_it_matters: str | None = None
    docs_url: str | None = None
    confidence: Confidence = Confidence.HIGH
    score_contribution: float = 0.0
    max_score: float = 0.0


class BaseRule(ABC):
    """Contract implemented by every deterministic RepoLens scanner rule."""

    rule_id: str
    name: str
    category: Category
    weight: float
    severity: Severity
    description: str
    why_it_matters: str
    docs_url: str | None = None
    version: str = "1.0"

    @abstractmethod
    def evaluate(self, ctx: "ScanContext") -> RuleResult:
        """Inspect ScanContext and return an evidence-backed RuleResult."""

    def make_result(
        self,
        *,
        status: CheckStatus,
        explanation: str,
        evidence: list[str] | None = None,
        recommendation: str | None = None,
        confidence: Confidence = Confidence.HIGH,
    ) -> RuleResult:
        return RuleResult(
            rule_id=self.rule_id,
            rule_name=self.name,
            rule_version=self.version,
            category=self.category,
            status=status,
            severity=self.severity,
            weight=self.weight,
            explanation=explanation,
            evidence=evidence or [],
            recommendation=recommendation,
            why_it_matters=self.why_it_matters,
            docs_url=self.docs_url,
            confidence=confidence,
        )
