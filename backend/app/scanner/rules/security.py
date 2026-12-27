"""Security & Dependency Hygiene rules (SEC-001 to SEC-004; total weight = 10)."""

from app.scanner.context import ScanContext
from app.scanner.rules.base import BaseRule, Category, CheckStatus, Confidence, RuleResult, Severity

SECURITY_POLICY_PATHS = {
    "security.md", ".github/security.md", "docs/security.md",
}

LOCKFILE_NAMES = {
    # JS / TS
    "package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lockb", "bun.lock", "deno.lock",
    # Python
    "poetry.lock", "uv.lock", "pipfile.lock", "pdm.lock", "requirements.lock", "conda-lock.yml",
    # Go / Rust / Ruby / PHP / JVM / Dart / .NET / Swift
    "go.sum", "cargo.lock", "gemfile.lock", "composer.lock", "gradle.lockfile", "pubspec.lock",
    "packages.lock.json", "package.resolved", "mix.lock",
}

ECOSYSTEM_MANIFESTS = {
    "package.json", "pyproject.toml", "requirements.txt", "pipfile",
    "go.mod", "cargo.toml", "gemfile", "composer.json", "pubspec.yaml",
    "pom.xml", "build.gradle", "build.gradle.kts", "mix.exs",
}

DEPENDENCY_BOT_PATHS = {
    ".github/dependabot.yml",
    ".github/dependabot.yaml",
    "renovate.json",
    "renovate.json5",
    ".renovaterc",
    ".renovaterc.json",
    ".github/renovate.json",
    ".github/renovate.json5",
}

UNSAFE_COMMITTED_NAMES = {
    ".env",
    ".env.local",
    ".env.production",
    ".env.prod",
    ".env.development",
    "id_rsa",
    "id_dsa",
    "id_ecdsa",
    "id_ed25519",
    ".npmrc",
    ".pypirc",
    "credentials.json",
    "service-account.json",
    "secrets.yml",
    "secrets.yaml",
}

UNSAFE_EXTENSIONS = {".pem", ".key", ".p12", ".pfx", ".jks", ".keystore"}


class SecPolicyRule(BaseRule):
    rule_id = "SEC-001"
    name = "Security Policy (SECURITY.md)"
    category = Category.SECURITY
    weight = 3.0
    severity = Severity.MEDIUM
    description = "Checks for a SECURITY.md file explaining responsible vulnerability disclosure."
    why_it_matters = (
        "A security policy gives researchers and users a safe, private channel to report vulnerabilities instead of opening public issues."
    )
    docs_url = "/docs#rules-security"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot evaluate security policy on an empty repository.",
                evidence=["Repository has no files."],
            )

        matches = [
            b
            for b in ctx.blobs
            if b.lower_path in SECURITY_POLICY_PATHS and ctx.has_meaningful_content(b, min_bytes=40)
        ]
        if matches:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Repository provides a SECURITY.md vulnerability reporting policy.",
                evidence=[f"File: {matches[0].path} ({matches[0].size} bytes)"],
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No SECURITY.md file was detected.",
            evidence=["Checked root, .github/, and docs/ for SECURITY.md."],
            recommendation="Add a SECURITY.md file describing supported versions and how to report security issues privately.",
        )


class SecLockfileRule(BaseRule):
    rule_id = "SEC-002"
    name = "Dependency Lockfile or Version Pinning"
    category = Category.SECURITY
    weight = 2.5
    severity = Severity.MEDIUM
    description = "Checks for lockfiles or pinned dependency specifications when package manifests are present."
    why_it_matters = (
        "Lockfiles ensure deterministic builds and protect against unexpected transitive dependency drift."
    )
    docs_url = "/docs#rules-security"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot evaluate dependency lockfiles on an empty repository.",
                evidence=["Repository has no files."],
            )

        manifests = [b.path for b in ctx.blobs if b.lower_name in ECOSYSTEM_MANIFESTS]
        lockfiles = [
            b.path
            for b in ctx.blobs
            if b.lower_name in LOCKFILE_NAMES and ctx.has_meaningful_content(b, min_bytes=10)
        ]

        if lockfiles:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation=f"Detected {len(lockfiles)} dependency lockfile(s) supporting reproducible installs.",
                evidence=[f"Lockfile(s): {', '.join(lockfiles[:4])}"],
            )

        if not manifests:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="No standard package manifest was detected, so lockfile checking does not apply.",
                evidence=["No package ecosystem manifest found."],
                confidence=Confidence.MEDIUM,
            )

        # Check if requirements.txt pins versions with ==
        for path, content in ctx.file_contents.items():
            if path.lower().endswith("requirements.txt") and "==" in content:
                return self.make_result(
                    status=CheckStatus.PASSED,
                    explanation=f"Pinned dependency versions detected inside {path}.",
                    evidence=[f"Exact version specifiers ('==') found in {path}."],
                    confidence=Confidence.MEDIUM,
                )

        # Libraries (e.g., pure Python packages or Maven libraries) may intentionally omit lockfiles
        return self.make_result(
            status=CheckStatus.WARNING,
            explanation="Dependency manifest(s) detected without a corresponding lockfile (acceptable for reusable libraries, but applications benefit from lockfiles).",
            evidence=[f"Manifest(s) found: {', '.join(manifests[:4])}", "No lockfile detected."],
            recommendation="If this is an application, commit a lockfile (e.g., package-lock.json, pnpm-lock.yaml, uv.lock, poetry.lock, go.sum, or Cargo.lock) for reproducible builds.",
            confidence=Confidence.MEDIUM,
        )


class SecDependencyUpdatesRule(BaseRule):
    rule_id = "SEC-003"
    name = "Automated Dependency Updates"
    category = Category.SECURITY
    weight = 2.0
    severity = Severity.LOW
    description = "Checks for Dependabot or Renovate configuration to keep dependencies updated."
    why_it_matters = (
        "Automated dependency update PRs help teams patch security advisories and avoid long-term dependency staleness."
    )
    docs_url = "/docs#rules-security"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot evaluate dependency automation on an empty repository.",
                evidence=["Repository has no files."],
            )

        manifests = [b.path for b in ctx.blobs if b.lower_name in ECOSYSTEM_MANIFESTS]
        bot_files = [
            b.path
            for b in ctx.blobs
            if b.lower_path in DEPENDENCY_BOT_PATHS and ctx.has_meaningful_content(b, min_bytes=10)
        ]

        if bot_files:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Automated dependency update configuration detected.",
                evidence=[f"Config: {', '.join(bot_files[:3])}"],
            )

        if not manifests:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="No dependency manifests were detected, so automated dependency update workflows may not apply.",
                evidence=["No package manifests found."],
                confidence=Confidence.MEDIUM,
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No Dependabot or Renovate configuration file was detected.",
            evidence=["Checked .github/dependabot.yml and Renovate config locations."],
            recommendation="Add .github/dependabot.yml (or Renovate) to schedule automated dependency update pull requests.",
        )


class SecStaticHygieneRule(BaseRule):
    rule_id = "SEC-004"
    name = "Static Repository Safety Hygiene"
    category = Category.SECURITY
    weight = 2.5
    severity = Severity.HIGH
    description = "Checks the repository tree for commonly miscommitted secret files such as .env or private keys."
    why_it_matters = (
        "Committing local .env files or private keys to a public repository exposes credentials immediately. "
        "Note: this is a lightweight filename check, not a full secret-scanning or security audit."
    )
    docs_url = "/docs#rules-security"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot perform static repository safety check on an empty repository.",
                evidence=["Repository has no files."],
            )

        flagged: list[str] = []
        for blob in ctx.blobs:
            lname = blob.lower_name
            lpath = blob.lower_path
            # Ignore obvious test fixtures or example templates
            if any(
                tok in lpath
                for tok in (
                    "example",
                    "sample",
                    "template",
                    "fixture",
                    "mock",
                    "testdata",
                    "tests/",
                    "test/",
                    "__tests__/",
                    "spec/",
                )
            ):
                continue
            if lname in UNSAFE_COMMITTED_NAMES or blob.suffix in UNSAFE_EXTENSIONS and "cert" not in lname and "public" not in lname and "ca" not in lname:
                flagged.append(blob.path)

        if flagged:
            return self.make_result(
                status=CheckStatus.FAILED,
                explanation=f"Detected {len(flagged)} file(s) matching sensitive credential or environment filename patterns.",
                evidence=[f"Flagged path(s): {', '.join(flagged[:5])}"],
                recommendation="Verify whether these files contain real secrets. Remove sensitive files from git, rotate any exposed credentials, and add them to .gitignore.",
                confidence=Confidence.MEDIUM,
            )

        return self.make_result(
            status=CheckStatus.PASSED,
            explanation="No commonly miscommitted .env or private key filenames were detected in the repository tree.",
            evidence=[
                f"Checked {len(ctx.blobs)} tracked file paths against common secret-file patterns.",
                "Limitation: RepoLens does not perform deep secret scanning or vulnerability auditing.",
            ],
            confidence=Confidence.MEDIUM if ctx.tree_truncated else Confidence.HIGH,
        )


SECURITY_RULES: list[BaseRule] = [
    SecPolicyRule(),
    SecLockfileRule(),
    SecDependencyUpdatesRule(),
    SecStaticHygieneRule(),
]
