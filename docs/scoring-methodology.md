# Scoring Methodology (Rubric v1.0.0)

> **Important Disclaimer:** RepoLens health score is based on repository practices detected by its current ruleset. It is not a measure of code correctness, production readiness, or security certification.

## Category Weights

| Category | Weight | Rules |
| --- | ---: | --- |
| Documentation | 25% | `DOC-001` – `DOC-006` |
| Testing & CI | 20% | `TEST-001`, `TEST-002`, `CI-001`, `CI-002` |
| Project Structure | 15% | `STRUCT-001` – `STRUCT-004` |
| Maintainability | 15% | `MAINT-001` – `MAINT-004` |
| Collaboration Readiness | 15% | `COLLAB-001` – `COLLAB-004` |
| Security & Dependency Hygiene | 10% | `SEC-001` – `SEC-004` |
| **Total** | **100%** | **26 rules** |

## Status Multipliers

- **Passed**: `1.0 × weight`
- **Warning**: `0.5 × weight` (partial evidence)
- **Failed**: `0.0 × weight`
- **Not Evaluated**: Excluded from the category denominator

## Normalization of `Not Evaluated` Checks

When a rule cannot be evaluated (for example, a lockfile check on a pure documentation repository, or test file discovery when GitHub truncates an oversized repository tree), RepoLens marks it `not_evaluated` and normalizes the category score across the remaining evaluated rules.

If every rule in a category is `not_evaluated`, the category score is reported as `null` (`N/A`), excluded from the overall weighted average, and documented explicitly under **Scan Limitations**.

## Grade Bands

| Score Range | Grade | Label |
| --- | :---: | --- |
| 90–100 | **A** | Excellent |
| 80–89 | **B** | Good |
| 65–79 | **C** | Developing |
| 50–64 | **D** | Needs Improvement |
| 0–49 | **F** | Poor |
