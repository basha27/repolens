"""Collaboration Readiness rules (COLLAB-001 to COLLAB-004; total weight = 15)."""

from app.scanner.context import ScanContext
from app.scanner.rules.base import BaseRule, Category, CheckStatus, RuleResult, Severity

LICENSE_FILES = {
    "license", "license.md", "license.txt", "licence", "licence.md", "licence.txt", "copying", "copying.md",
}

CONTRIBUTING_PATHS = {
    "contributing.md", "contributing.rst", "contributing.txt", "contributing",
    ".github/contributing.md", "docs/contributing.md",
}

CODE_OF_CONDUCT_PATHS = {
    "code_of_conduct.md", "code-of-conduct.md", "code_of_conduct.txt",
    ".github/code_of_conduct.md", "docs/code_of_conduct.md",
}

PR_TEMPLATE_PATHS = {
    "pull_request_template.md",
    ".github/pull_request_template.md",
    "docs/pull_request_template.md",
}


class CollabLicenseRule(BaseRule):
    rule_id = "COLLAB-001"
    name = "Open-Source License Detected"
    category = Category.COLLABORATION
    weight = 5.0
    severity = Severity.HIGH
    description = "Checks for a recognized license file or GitHub license metadata."
    why_it_matters = (
        "Without a clear license, other developers and organizations legally cannot safely reuse, modify, or contribute to the code."
    )
    docs_url = "/docs#rules-collaboration"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.FAILED,
                explanation="Repository is empty and has no license file.",
                evidence=["No files detected."],
                recommendation="Add a LICENSE file (such as MIT, Apache-2.0, or GPL-3.0) clarifying terms of use.",
            )

        license_meta = ctx.repo_data.get("license")
        spdx_id = None
        license_name = None
        if isinstance(license_meta, dict):
            spdx_id = license_meta.get("spdx_id")
            license_name = license_meta.get("name")

        license_files = [
            b for b in ctx.root_blobs if b.lower_name in LICENSE_FILES and ctx.has_meaningful_content(b, min_bytes=40)
        ]

        evidence: list[str] = []
        if license_name and spdx_id and spdx_id != "NOASSERTION":
            evidence.append(f"GitHub detected license: {license_name} ({spdx_id})")
        if license_files:
            evidence.append(f"License file: {license_files[0].path} ({license_files[0].size} bytes)")

        if evidence:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Repository declares a clear license.",
                evidence=evidence,
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No recognized LICENSE file was detected.",
            evidence=["Checked GitHub license metadata and repository root files."],
            recommendation="Add a standard open-source LICENSE file (e.g., MIT or Apache-2.0) at the repository root.",
        )


class CollabContributingRule(BaseRule):
    rule_id = "COLLAB-002"
    name = "Contribution Guidelines (CONTRIBUTING.md)"
    category = Category.COLLABORATION
    weight = 4.0
    severity = Severity.MEDIUM
    description = "Checks for non-empty contribution instructions."
    why_it_matters = (
        "Clear contribution guidelines explain branch workflows, coding standards, and testing expectations to prospective contributors."
    )
    docs_url = "/docs#rules-collaboration"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot evaluate contribution guidelines on an empty repository.",
                evidence=["Repository has no files."],
            )

        matches = [
            b
            for b in ctx.blobs
            if b.lower_path in CONTRIBUTING_PATHS and ctx.has_meaningful_content(b, min_bytes=50)
        ]
        if matches:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Repository provides contribution guidelines.",
                evidence=[f"File: {matches[0].path} ({matches[0].size} bytes)"],
            )

        # Check if README has a Contributing section
        readme = (ctx.readme_content or "").lower()
        if "## contributing" in readme or "# contributing" in readme:
            return self.make_result(
                status=CheckStatus.WARNING,
                explanation="A Contributing section was found inside README, but no standalone CONTRIBUTING.md file was detected.",
                evidence=["Detected 'Contributing' heading in README."],
                recommendation="Create a dedicated CONTRIBUTING.md (or .github/CONTRIBUTING.md) so GitHub surfaces contribution guidelines automatically on new issues and PRs.",
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No CONTRIBUTING.md file was detected.",
            evidence=["Checked root, .github/, and docs/ for CONTRIBUTING.md."],
            recommendation="Add a CONTRIBUTING.md explaining how to report bugs, set up a local dev environment, run tests, and submit pull requests.",
        )


class CollabTemplatesRule(BaseRule):
    rule_id = "COLLAB-003"
    name = "Issue & Pull Request Templates"
    category = Category.COLLABORATION
    weight = 3.0
    severity = Severity.MEDIUM
    description = "Checks for structured GitHub issue templates and pull request templates."
    why_it_matters = (
        "Templates prompt contributors for reproduction steps, context, and verification checklists, saving maintainer triage time."
    )
    docs_url = "/docs#rules-collaboration"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot evaluate collaboration templates on an empty repository.",
                evidence=["Repository has no files."],
            )

        issue_templates = [
            b.path
            for b in ctx.blobs
            if (
                b.lower_path.startswith(".github/issue_template/")
                or b.lower_path in {"issue_template.md", ".github/issue_template.md", "docs/issue_template.md"}
            )
            and ctx.has_meaningful_content(b, min_bytes=30)
        ]
        pr_templates = [
            b.path
            for b in ctx.blobs
            if (
                b.lower_path in PR_TEMPLATE_PATHS
                or b.lower_path.startswith(".github/pull_request_template/")
            )
            and ctx.has_meaningful_content(b, min_bytes=30)
        ]

        evidence: list[str] = []
        if issue_templates:
            evidence.append(f"Issue template(s): {', '.join(issue_templates[:3])}")
        if pr_templates:
            evidence.append(f"PR template(s): {', '.join(pr_templates[:2])}")

        if issue_templates and pr_templates:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Both issue templates and a pull request template were detected.",
                evidence=evidence,
            )

        if issue_templates or pr_templates:
            missing = "pull request template" if issue_templates else "issue templates"
            return self.make_result(
                status=CheckStatus.WARNING,
                explanation=f"Partial template setup detected; missing {missing}.",
                evidence=evidence,
                recommendation=f"Add {missing} under .github/ to standardize bug reports, feature requests, and PR reviews.",
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="Neither issue templates nor a pull request template were detected.",
            evidence=["Checked .github/ISSUE_TEMPLATE/ and .github/PULL_REQUEST_TEMPLATE.md."],
            recommendation="Add bug/feature templates under .github/ISSUE_TEMPLATE/ and a .github/PULL_REQUEST_TEMPLATE.md checklist.",
        )


class CollabCodeOfConductRule(BaseRule):
    rule_id = "COLLAB-004"
    name = "Code of Conduct"
    category = Category.COLLABORATION
    weight = 3.0
    severity = Severity.LOW
    description = "Checks for a community Code of Conduct file."
    why_it_matters = (
        "A Code of Conduct establishes welcoming community standards and clear expectations for collaborative discussions."
    )
    docs_url = "/docs#rules-collaboration"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot evaluate Code of Conduct on an empty repository.",
                evidence=["Repository has no files."],
            )

        matches = [
            b
            for b in ctx.blobs
            if b.lower_path in CODE_OF_CONDUCT_PATHS and ctx.has_meaningful_content(b, min_bytes=50)
        ]
        if matches:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Community Code of Conduct file detected.",
                evidence=[f"File: {matches[0].path} ({matches[0].size} bytes)"],
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No CODE_OF_CONDUCT.md file was detected.",
            evidence=["Checked repository root, .github/, and docs/ for CODE_OF_CONDUCT.md."],
            recommendation="Add a CODE_OF_CONDUCT.md (such as the Contributor Covenant) to set clear community participation standards.",
        )


COLLABORATION_RULES: list[BaseRule] = [
    CollabLicenseRule(),
    CollabContributingRule(),
    CollabTemplatesRule(),
    CollabCodeOfConductRule(),
]
