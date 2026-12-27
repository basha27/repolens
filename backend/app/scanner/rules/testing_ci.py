"""Testing & CI rules (TEST-001, TEST-002, CI-001, CI-002; total weight = 20)."""

import re

from app.scanner.context import ScanContext
from app.scanner.rules.base import BaseRule, Category, CheckStatus, Confidence, RuleResult, Severity

TEST_CONFIG_FILES = {
    # Python
    "pytest.ini",
    "conftest.py",
    "tox.ini",
    "noxfile.py",
    ".coveragerc",
    # JS / TS
    "jest.config.js",
    "jest.config.ts",
    "jest.config.mjs",
    "jest.config.cjs",
    "jest.config.json",
    "vitest.config.ts",
    "vitest.config.js",
    "vitest.config.mts",
    "playwright.config.ts",
    "playwright.config.js",
    "cypress.config.ts",
    "cypress.config.js",
    "karma.conf.js",
    ".mocharc.json",
    ".mocharc.js",
    # PHP / Ruby / Dart / C++ / Java / .NET
    "phpunit.xml",
    "phpunit.xml.dist",
    ".rspec",
    "spec_helper.rb",
    "ctestconfig.cmake",
}

TEST_DIR_MARKERS = (
    "test/",
    "tests/",
    "__tests__/",
    "spec/",
    "specs/",
    "src/test/",
    "e2e/",
    "integration/",
)

TEST_FILE_PATTERNS = re.compile(
    r"(?i)(^|/)(test_[^/]+\.(py|c|cpp|rs|rb|php)|"
    r"[^/]+_test\.(py|go|rs|rb|ts|js|dart|swift)|"
    r"[^/]+\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs|rb|php|swift)|"
    r"[^/]+Test\.(java|kt|cs|scala|swift)|"
    r"[^/]+Tests\.(java|kt|cs|swift)|"
    r"[^/]+Spec\.(java|kt|scala|rb))$"
)

CI_CONFIG_FILES = {
    ".gitlab-ci.yml",
    ".travis.yml",
    "jenkinsfile",
    "azure-pipelines.yml",
    "bitbucket-pipelines.yml",
    ".circleci/config.yml",
    ".buildkite/pipeline.yml",
    ".drone.yml",
    "appveyor.yml",
}

CI_TEST_OR_BUILD_RE = re.compile(
    r"(?i)\b(pytest|unittest|python\s+-m\s+pytest|npm\s+test|npm\s+run\s+(test|build|lint|check)|"
    r"pnpm\s+(test|build|lint|run\s+test)|yarn\s+(test|build|lint)|vitest|jest|playwright|cypress|"
    r"mvn\s+(test|verify|package|check)|gradle\s+(test|check|build)|./gradlew\s+(test|check|build)|"
    r"go\s+(test|vet|build)|cargo\s+(test|check|clippy|build)|dotnet\s+(test|build)|"
    r"rspec|phpunit|bundle\s+exec|ctest|make\s+(test|check|build)|ruff\s+check|flake8|eslint|tsc)\b"
)


class TestConfigRule(BaseRule):
    rule_id = "TEST-001"
    name = "Automated Test Configuration Detected"
    category = Category.TESTING_CI
    weight = 5.0
    severity = Severity.HIGH
    description = "Checks for language-appropriate automated testing setup or framework configuration."
    why_it_matters = (
        "A declared test runner or test configuration ensures tests can be executed consistently by contributors and CI."
    )
    docs_url = "/docs#rules-testing"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot check test configuration in an empty repository.",
                evidence=["Repository contains no files."],
            )

        evidence: list[str] = []

        # 1. Dedicated test config files
        config_matches = ctx.find_exact_files(TEST_CONFIG_FILES)
        for m in config_matches[:5]:
            evidence.append(f"Test config file: {m.path}")

        # 2. Language manifest test configurations
        for path, content in ctx.file_contents.items():
            lower = path.lower()
            name = lower.split("/")[-1]
            if name == "package.json" and ('"test"' in content or "vitest" in content or "jest" in content or "mocha" in content):
                if '"no test specified"' not in content.lower():
                    evidence.append(f"Test script/framework configured in {path}")
            elif name == "pyproject.toml" and ("pytest" in content.lower() or "unittest" in content.lower()):
                evidence.append(f"Pytest/test configuration declared in {path}")
            elif name in {"pom.xml", "build.gradle", "build.gradle.kts"} and any(
                k in content.lower() for k in ("junit", "testng", "spock", "usejunit", "surefire")
            ):
                evidence.append(f"JVM test framework declared in {path}")
            elif name == "cargo.toml" and ("[dev-dependencies]" in content.lower() or "[[test]]" in content.lower()):
                evidence.append(f"Rust test dependencies/targets declared in {path}")
            elif name == "go.mod":
                # Go has built-in `go test`; check if any *_test.go exists
                go_tests = [b.path for b in ctx.blobs if b.lower_name.endswith("_test.go")]
                if go_tests:
                    evidence.append(f"Go built-in test runner supported with {len(go_tests)} *_test.go file(s)")

        # Go / Rust built-in test ecosystems even if manifest not fetched
        if not evidence and any(b.lower_name.endswith("_test.go") for b in ctx.blobs):
            evidence.append("Go standard library `go test` files detected.")
        if not evidence and any(b.lower_name == "cargo.toml" for b in ctx.blobs) and any(
            b.lower_path.startswith("tests/") and b.suffix == ".rs" for b in ctx.blobs
        ):
            evidence.append("Rust Cargo integration tests detected.")

        if evidence:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Recognized automated test configuration or framework setup was detected.",
                evidence=evidence[:6],
            )

        # If test files exist even without explicit config, warn instead of hard failing
        test_files = [b.path for b in ctx.blobs if TEST_FILE_PATTERNS.search(b.path)]
        if test_files:
            return self.make_result(
                status=CheckStatus.WARNING,
                explanation="Test files were detected, but no explicit test runner configuration file was identified.",
                evidence=[f"Detected test file(s), e.g. {test_files[0]}"],
                recommendation="Add explicit test runner configuration (e.g., pytest settings in pyproject.toml, test script in package.json, or JUnit in pom.xml) so contributors can run tests with one command.",
                confidence=Confidence.MEDIUM,
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No recognized automated test configuration was detected.",
            evidence=["Scanned repository tree and primary manifests for language-appropriate test runner configs."],
            recommendation="Configure a test framework suitable for the repository's primary language and document the test command.",
            confidence=Confidence.MEDIUM if ctx.tree_truncated else Confidence.HIGH,
        )


class TestFilesDetectedRule(BaseRule):
    rule_id = "TEST-002"
    name = "Automated Test Files Detected"
    category = Category.TESTING_CI
    weight = 5.0
    severity = Severity.HIGH
    description = "Checks for recognizable unit, integration, or end-to-end test files."
    why_it_matters = (
        "Automated tests verify expected behavior and give maintainers confidence when reviewing pull requests."
    )
    docs_url = "/docs#rules-testing"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot search for test files in an empty repository.",
                evidence=["Repository contains no files."],
            )

        matched_files: list[str] = []
        test_code_exts = {
            ".py", ".ts", ".tsx", ".js", ".jsx", ".java", ".kt", ".go",
            ".rs", ".rb", ".php", ".cs", ".cpp", ".c", ".swift", ".dart",
        }
        for blob in ctx.blobs:
            is_test_name = bool(TEST_FILE_PATTERNS.search(blob.path))
            is_in_test_dir = (
                any(f"/{m}" in f"/{blob.lower_path}" for m in TEST_DIR_MARKERS)
                and blob.suffix in test_code_exts
            )
            if (is_test_name or is_in_test_dir) and ctx.has_meaningful_content(blob, min_bytes=15):
                matched_files.append(blob.path)

        matched_files = sorted(set(matched_files))

        if len(matched_files) >= 2:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation=f"Detected {len(matched_files)} test file(s) across the repository.",
                evidence=[f"Sample test files: {', '.join(matched_files[:5])}"],
            )

        if len(matched_files) == 1:
            return self.make_result(
                status=CheckStatus.WARNING,
                explanation="Only 1 recognized test file was detected.",
                evidence=[f"Detected: {matched_files[0]}"],
                recommendation="Expand test coverage across core modules and edge cases.",
                confidence=Confidence.MEDIUM,
            )

        if ctx.tree_truncated:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="No test files were found in the retrieved tree portion, but GitHub truncated the repository tree.",
                evidence=["GitHub git tree API response was truncated due to repository size."],
                confidence=Confidence.LOW,
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No conventional test files or test directories were detected. Note: inline or non-conventional tests may not be identified statically.",
            evidence=[f"Inspected {len(ctx.blobs)} files without finding conventional test filenames or directories."],
            recommendation="Add automated unit or integration tests in a clear test location (such as tests/, __tests__/, src/test/, or *_test.go).",
            confidence=Confidence.MEDIUM,
        )


class CIWorkflowExistsRule(BaseRule):
    rule_id = "CI-001"
    name = "Continuous Integration Workflow Exists"
    category = Category.TESTING_CI
    weight = 5.0
    severity = Severity.HIGH
    description = "Checks for GitHub Actions or other recognized CI/CD pipeline configuration."
    why_it_matters = (
        "Automated CI catches regressions, broken builds, and formatting drift on every pull request."
    )
    docs_url = "/docs#rules-testing"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot inspect CI configuration in an empty repository.",
                evidence=["Repository contains no files."],
            )

        gh_workflows = [
            b
            for b in ctx.find_by_prefix(".github/workflows/")
            if b.suffix in {".yml", ".yaml"} and ctx.has_meaningful_content(b, min_bytes=20)
        ]
        other_ci = [
            b
            for b in ctx.blobs
            if (b.lower_path in CI_CONFIG_FILES or b.lower_name in CI_CONFIG_FILES)
            and ctx.has_meaningful_content(b, min_bytes=20)
        ]

        all_ci = [b.path for b in gh_workflows] + [b.path for b in other_ci]
        if all_ci:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation=f"Detected {len(all_ci)} continuous integration workflow/configuration file(s).",
                evidence=[f"CI file(s): {', '.join(all_ci[:5])}"],
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No recognized CI/CD configuration (such as .github/workflows/*.yml) was detected.",
            evidence=["Checked .github/workflows/ and common CI provider configuration paths."],
            recommendation="Add a GitHub Actions workflow under .github/workflows/ci.yml to run linting, tests, and build checks on push and pull requests.",
        )


class CIExecutesChecksRule(BaseRule):
    rule_id = "CI-002"
    name = "CI Executes Build, Lint, or Test Checks"
    category = Category.TESTING_CI
    weight = 5.0
    severity = Severity.MEDIUM
    description = "Inspects detected CI workflows to verify they run recognized build, test, or lint commands."
    why_it_matters = (
        "Having a CI file is only valuable when it actively verifies builds, linting, or automated tests."
    )
    docs_url = "/docs#rules-testing"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        ci_paths = [
            b.path
            for b in ctx.blobs
            if (
                b.lower_path.startswith(".github/workflows/") and b.suffix in {".yml", ".yaml"}
            )
            or b.lower_path in CI_CONFIG_FILES
            or b.lower_name in CI_CONFIG_FILES
        ]

        if not ci_paths:
            return self.make_result(
                status=CheckStatus.FAILED,
                explanation="No CI workflow files exist to verify build or test execution.",
                evidence=["No CI configuration files detected."],
                recommendation="Create a CI pipeline that installs dependencies and executes your test suite and linter.",
            )

        inspected_contents: list[tuple[str, str]] = []
        for path in ci_paths:
            content = ctx.get_content(path)
            if content is not None and content.strip():
                inspected_contents.append((path, content))

        if not inspected_contents:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="CI files exist, but their contents could not be retrieved for static command inspection.",
                evidence=[f"Detected CI file(s): {', '.join(ci_paths[:4])}"],
                confidence=Confidence.LOW,
            )

        matched_cmds: list[str] = []
        matched_files: list[str] = []
        for path, content in inspected_contents:
            hits = sorted(set(m.group(0).strip() for m in CI_TEST_OR_BUILD_RE.finditer(content)))
            if hits:
                matched_files.append(path)
                matched_cmds.extend(hits)

        if matched_cmds:
            unique_cmds = sorted(set(matched_cmds))[:6]
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="CI workflows include recognized test, lint, or build verification commands.",
                evidence=[
                    f"Inspected workflow(s): {', '.join(matched_files[:3])}",
                    f"Detected verification command(s): {', '.join(unique_cmds)}",
                ],
            )

        return self.make_result(
            status=CheckStatus.WARNING,
            explanation="CI workflow files were found, but no conventional test/lint/build command pattern was recognized.",
            evidence=[f"Inspected: {', '.join(p for p, _ in inspected_contents[:3])}"],
            recommendation="Ensure your CI workflow runs automated tests, static checks, and build verification on every pull request.",
            confidence=Confidence.MEDIUM,
        )


TESTING_CI_RULES: list[BaseRule] = [
    TestConfigRule(),
    TestFilesDetectedRule(),
    CIWorkflowExistsRule(),
    CIExecutesChecksRule(),
]
