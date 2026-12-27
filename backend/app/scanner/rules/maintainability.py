"""Maintainability rules (MAINT-001 to MAINT-004; total weight = 15)."""

from app.scanner.context import ScanContext
from app.scanner.rules.base import BaseRule, Category, CheckStatus, Confidence, RuleResult, Severity

LINTER_CONFIG_FILES = {
    # Python
    "ruff.toml", ".ruff.toml", ".flake8", ".pylintrc", "pylintrc", "mypy.ini", ".mypy.ini", "pyrightconfig.json",
    # JS / TS
    ".eslintrc", ".eslintrc.js", ".eslintrc.cjs", ".eslintrc.json", ".eslintrc.yml", ".eslintrc.yaml",
    "eslint.config.js", "eslint.config.mjs", "eslint.config.cjs", "eslint.config.ts",
    "biome.json", "biome.jsonc", ".stylelintrc", ".stylelintrc.json",
    # Go / Rust / Java / Ruby / PHP / C++ / Shell / General
    ".golangci.yml", ".golangci.yaml", "clippy.toml", ".clippy.toml",
    "checkstyle.xml", "pmd.xml", "spotbugs-exclude.xml",
    ".rubocop.yml", "phpstan.neon", "phpstan.neon.dist", "psalm.xml",
    ".clang-tidy", ".hadolint.yaml", ".markdownlint.json", ".pre-commit-config.yaml",
}

FORMATTER_CONFIG_FILES = {
    ".prettierrc", ".prettierrc.json", ".prettierrc.yml", ".prettierrc.yaml",
    ".prettierrc.js", ".prettierrc.cjs", "prettier.config.js", "prettier.config.mjs",
    "biome.json", "biome.jsonc",
    "ruff.toml", ".ruff.toml",
    "rustfmt.toml", ".rustfmt.toml",
    ".clang-format",
    ".scalafmt.conf",
    ".php-cs-fixer.php", ".php-cs-fixer.dist.php",
    "dprint.json",
}

DEV_TOOLING_FILES = {
    "dockerfile", "docker-compose.yml", "docker-compose.yaml", "compose.yml", "compose.yaml",
    "makefile", "justfile", "taskfile.yml", "rakefile",
    ".nvmrc", ".node-version", ".python-version", ".tool-versions", ".ruby-version", ".java-version",
    ".pre-commit-config.yaml", "devcontainer.json",
}


class MaintEditorConfigRule(BaseRule):
    rule_id = "MAINT-001"
    name = "Editor Configuration (.editorconfig)"
    category = Category.MAINTAINABILITY
    weight = 3.0
    severity = Severity.LOW
    description = "Checks for an .editorconfig file to standardize indentation and line endings across editors."
    why_it_matters = (
        "An .editorconfig file prevents whitespace and line-ending churn across different developer IDEs and operating systems."
    )
    docs_url = "/docs#rules-maintainability"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot evaluate .editorconfig on an empty repository.",
                evidence=["Repository has no files."],
            )

        entry = ctx.get_entry(".editorconfig")
        if entry and ctx.has_meaningful_content(entry, min_bytes=15):
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Detected a non-empty .editorconfig file at the repository root.",
                evidence=[f"File: {entry.path} ({entry.size} bytes)"],
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No .editorconfig file was detected.",
            evidence=["Checked repository root for .editorconfig."],
            recommendation="Add an .editorconfig file defining charset, indentation style, indent size, and line endings.",
        )


class MaintLinterConfigRule(BaseRule):
    rule_id = "MAINT-002"
    name = "Static Analysis / Linter Configuration"
    category = Category.MAINTAINABILITY
    weight = 5.0
    severity = Severity.MEDIUM
    description = "Checks for language-appropriate linter or static analysis configuration."
    why_it_matters = (
        "Automated linting catches common bugs, dead code, and style inconsistencies early before code review."
    )
    docs_url = "/docs#rules-maintainability"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot evaluate linter configuration on an empty repository.",
                evidence=["Repository has no files."],
            )

        evidence: list[str] = []
        matches = [
            b
            for b in ctx.blobs
            if b.lower_name in LINTER_CONFIG_FILES and ctx.has_meaningful_content(b, min_bytes=10)
        ]
        for m in matches[:5]:
            evidence.append(f"Linter config: {m.path}")

        # Inspect manifest contents for embedded linter settings (pyproject.toml, package.json, pom.xml)
        for path, content in ctx.file_contents.items():
            lower_name = path.lower().split("/")[-1]
            lower_content = content.lower()
            if lower_name == "pyproject.toml" and any(
                k in lower_content for k in ("[tool.ruff", "[tool.flake8", "[tool.pylint", "[tool.mypy", "ruff")
            ):
                evidence.append(f"Python linter configuration in {path}")
            elif lower_name == "package.json" and any(
                k in lower_content for k in ('"eslint', '"biome', '"oxlint', '"lint"')
            ):
                evidence.append(f"JS/TS linter configuration or lint script in {path}")
            elif lower_name in {"pom.xml", "build.gradle", "build.gradle.kts"} and any(
                k in lower_content for k in ("checkstyle", "spotbugs", "pmd", "ktlint", "detekt")
            ):
                evidence.append(f"JVM static analysis plugin in {path}")

        if evidence:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Detected recognized static analysis or linter configuration.",
                evidence=evidence[:6],
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No recognized linter or static analysis configuration was detected.",
            evidence=[f"Primary language: {ctx.primary_language or 'Unknown'}; checked config files and manifests."],
            recommendation="Configure an ecosystem-appropriate linter (e.g., Ruff for Python, ESLint/Biome for JS/TS, Checkstyle/SpotBugs for Java, golangci-lint for Go, Clippy for Rust).",
            confidence=Confidence.MEDIUM,
        )


class MaintFormatterConfigRule(BaseRule):
    rule_id = "MAINT-003"
    name = "Code Formatter Configuration"
    category = Category.MAINTAINABILITY
    weight = 4.0
    severity = Severity.LOW
    description = "Checks for automated code formatter configuration or language-standard formatting."
    why_it_matters = (
        "Automated formatting removes bikeshedding from code reviews and keeps diffs clean and readable."
    )
    docs_url = "/docs#rules-maintainability"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot evaluate formatter configuration on an empty repository.",
                evidence=["Repository has no files."],
            )

        evidence: list[str] = []
        matches = [
            b
            for b in ctx.blobs
            if b.lower_name in FORMATTER_CONFIG_FILES and ctx.has_meaningful_content(b, min_bytes=10)
        ]
        for m in matches[:5]:
            evidence.append(f"Formatter config: {m.path}")

        for path, content in ctx.file_contents.items():
            lower_name = path.lower().split("/")[-1]
            lower_content = content.lower()
            if lower_name == "pyproject.toml" and any(
                k in lower_content for k in ("[tool.black", "[tool.ruff", "[tool.isort", "ruff format")
            ):
                evidence.append(f"Python formatter configuration in {path}")
            elif lower_name == "package.json" and any(
                k in lower_content for k in ('"prettier', '"biome', '"format"')
            ):
                evidence.append(f"JS/TS formatter configuration in {path}")
            elif lower_name in {"pom.xml", "build.gradle", "build.gradle.kts"} and any(
                k in lower_content for k in ("spotless", "google-java-format", "ktfmt")
            ):
                evidence.append(f"JVM formatter plugin in {path}")

        # Go projects use built-in `gofmt` by convention; check if CI runs gofmt or go.mod exists
        if not evidence and "go" in ctx.detected_languages:
            evidence.append("Go ecosystem detected (uses standard `gofmt` convention).")
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Go repository benefits from standard `gofmt` formatting conventions.",
                evidence=evidence,
                confidence=Confidence.MEDIUM,
            )

        if evidence:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Detected automated code formatting configuration.",
                evidence=evidence[:6],
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No recognized automated code formatter configuration was detected.",
            evidence=["Checked repository root and manifests for Prettier, Ruff, Black, Biome, Rustfmt, Spotless, or clang-format."],
            recommendation="Adopt an automated formatter for your language (such as Ruff format/Black, Prettier/Biome, Spotless, or rustfmt) to keep code style consistent.",
        )


class MaintDevToolingRule(BaseRule):
    rule_id = "MAINT-004"
    name = "Development Tooling & Release Practices"
    category = Category.MAINTAINABILITY
    weight = 3.0
    severity = Severity.LOW
    description = "Checks for developer workflow tooling (Docker, Makefile, version pins, devcontainer, changelog, or releases)."
    why_it_matters = (
        "Reproducible dev tooling, changelogs, and versioned releases make projects easier to run, upgrade, and maintain."
    )
    docs_url = "/docs#rules-maintainability"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot evaluate development tooling on an empty repository.",
                evidence=["Repository has no files."],
            )

        evidence: list[str] = []
        tooling_matches = [
            b.path
            for b in ctx.blobs
            if (b.lower_name in DEV_TOOLING_FILES or b.lower_name.startswith("dockerfile"))
            and ctx.has_meaningful_content(b, min_bytes=10)
        ]
        if tooling_matches:
            evidence.append(f"Dev/build tooling: {', '.join(tooling_matches[:4])}")

        changelog = [
            b.path
            for b in ctx.blobs
            if b.lower_name in {"changelog.md", "changelog", "changes.md", "history.md"}
            and ctx.has_meaningful_content(b, min_bytes=20)
        ]
        if changelog:
            evidence.append(f"Changelog detected: {changelog[0]}")

        if ctx.releases:
            latest = ctx.releases[0].get("tag_name") or ctx.releases[0].get("name") or "release"
            evidence.append(f"Published GitHub releases detected ({len(ctx.releases)} recent, latest: {latest}).")

        if len(evidence) >= 2:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Repository provides reproducible development tooling and/or release tracking.",
                evidence=evidence,
            )

        if len(evidence) == 1:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Recognized development tooling or release practice detected.",
                evidence=evidence,
                confidence=Confidence.MEDIUM,
            )

        return self.make_result(
            status=CheckStatus.WARNING,
            explanation="No container config, task runner, runtime version pin, changelog, or published release was detected.",
            evidence=["Checked for Dockerfile, docker-compose, Makefile, runtime version files, CHANGELOG.md, and GitHub Releases."],
            recommendation="Consider adding a CHANGELOG.md, Docker/Makefile dev commands, or tagged GitHub Releases to improve maintainability.",
        )


MAINTAINABILITY_RULES: list[BaseRule] = [
    MaintEditorConfigRule(),
    MaintLinterConfigRule(),
    MaintFormatterConfigRule(),
    MaintDevToolingRule(),
]
