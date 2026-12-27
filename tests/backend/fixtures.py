"""Reusable mocked repository fixtures covering 7 distinct repository archetypes."""

from app.scanner.context import ScanContext, TreeEntry

EXCELLENT_README = """# Example Project

Example Project is a fast, deterministic developer library built to analyze project metadata
and generate actionable engineering reports for teams and open-source maintainers.

## Features

- Deterministic static checks across multiple languages
- Transparent scoring rubric with explicit evidence
- Exportable JSON and HTML reports

## Architecture

The codebase separates API transport (`src/api/`), core rule evaluation (`src/core/`),
and report serialization (`src/reports/`) into independent modules.

## Installation

Install prerequisites and dependencies:

```bash
git clone https://github.com/acme/example-project
cd example-project
pip install -e .
```

## Usage

Run an analysis from the command line:

```bash
example-cli analyze https://github.com/acme/demo
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup and pull request guidelines.
"""


def make_python_repo_context() -> ScanContext:
    return ScanContext(
        owner="acme",
        repo="py-service",
        canonical_url="https://github.com/acme/py-service",
        repo_data={
            "name": "py-service",
            "full_name": "acme/py-service",
            "description": "Production-grade Python FastAPI microservice template with comprehensive tests and docs.",
            "language": "Python",
            "default_branch": "main",
            "private": False,
            "license": {"name": "MIT License", "spdx_id": "MIT"},
            "stargazers_count": 120,
            "forks_count": 18,
            "open_issues_count": 2,
            "updated_at": "2026-12-01T10:00:00Z",
            "pushed_at": "2026-12-01T09:50:00Z",
        },
        languages={"Python": 45000, "Shell": 1200},
        tree=[
            TreeEntry("README.md", "blob", len(EXCELLENT_README)),
            TreeEntry("LICENSE", "blob", 1070),
            TreeEntry("CONTRIBUTING.md", "blob", 820),
            TreeEntry("CODE_OF_CONDUCT.md", "blob", 1500),
            TreeEntry("SECURITY.md", "blob", 640),
            TreeEntry("CHANGELOG.md", "blob", 420),
            TreeEntry(".gitignore", "blob", 280),
            TreeEntry(".editorconfig", "blob", 180),
            TreeEntry("pyproject.toml", "blob", 650),
            TreeEntry("uv.lock", "blob", 12000),
            TreeEntry("Dockerfile", "blob", 400),
            TreeEntry("src", "tree", 0),
            TreeEntry("src/app.py", "blob", 2400),
            TreeEntry("src/service.py", "blob", 3100),
            TreeEntry("tests", "tree", 0),
            TreeEntry("tests/test_app.py", "blob", 900),
            TreeEntry("tests/test_service.py", "blob", 1100),
            TreeEntry("docs", "tree", 0),
            TreeEntry("docs/architecture.md", "blob", 950),
            TreeEntry(".github/workflows/ci.yml", "blob", 580),
            TreeEntry(".github/dependabot.yml", "blob", 310),
            TreeEntry(".github/ISSUE_TEMPLATE/bug_report.md", "blob", 340),
            TreeEntry(".github/PULL_REQUEST_TEMPLATE.md", "blob", 280),
        ],
        readme_path="README.md",
        readme_content=EXCELLENT_README,
        file_contents={
            "pyproject.toml": (
                "[project]\nname = 'py-service'\n[tool.pytest.ini_options]\ntestpaths = ['tests']\n"
                "[tool.ruff]\nline-length = 100\n"
            ),
            ".github/workflows/ci.yml": "name: CI\non: [push]\njobs:\n  test:\n    steps:\n      - run: ruff check .\n      - run: pytest\n",
        },
        releases=[{"tag_name": "v1.2.0", "name": "v1.2.0"}],
    )


def make_java_repo_context() -> ScanContext:
    return ScanContext(
        owner="acme",
        repo="java-ledger",
        canonical_url="https://github.com/acme/java-ledger",
        repo_data={
            "name": "java-ledger",
            "full_name": "acme/java-ledger",
            "description": "High-throughput Java Maven ledger library with JUnit 5 tests and Checkstyle.",
            "language": "Java",
            "default_branch": "main",
            "private": False,
            "license": {"name": "Apache License 2.0", "spdx_id": "Apache-2.0"},
        },
        languages={"Java": 92000},
        tree=[
            TreeEntry("README.md", "blob", 900),
            TreeEntry("LICENSE", "blob", 11357),
            TreeEntry(".gitignore", "blob", 240),
            TreeEntry("pom.xml", "blob", 3400),
            TreeEntry("checkstyle.xml", "blob", 1200),
            TreeEntry("src", "tree", 0),
            TreeEntry("src/main/java/com/acme/Ledger.java", "blob", 4200),
            TreeEntry("src/test/java/com/acme/LedgerTest.java", "blob", 2100),
            TreeEntry("src/test/java/com/acme/BalanceTest.java", "blob", 1800),
            TreeEntry(".github/workflows/maven.yml", "blob", 420),
        ],
        readme_path="README.md",
        readme_content=(
            "# Java Ledger\n\nA deterministic Java library for financial ledger accounting and double-entry validation.\n\n"
            "## Installation\n\n```bash\nmvn test\n```\n\n## Usage\n\n```java\nLedger.create();\n```\n"
        ),
        file_contents={
            "pom.xml": "<project><dependencies><dependency><artifactId>junit-jupiter</artifactId></dependency></dependencies><plugins><plugin><artifactId>spotless-maven-plugin</artifactId></plugin></plugins></project>",
            ".github/workflows/maven.yml": "name: Maven CI\njobs:\n  build:\n    steps:\n      - run: mvn verify\n",
        },
    )


def make_js_repo_context() -> ScanContext:
    return ScanContext(
        owner="acme",
        repo="ui-kit",
        canonical_url="https://github.com/acme/ui-kit",
        repo_data={
            "name": "ui-kit",
            "full_name": "acme/ui-kit",
            "description": "Accessible React and TypeScript component kit for developer dashboards.",
            "language": "TypeScript",
            "default_branch": "main",
            "private": False,
            "license": {"name": "MIT License", "spdx_id": "MIT"},
        },
        languages={"TypeScript": 61000, "CSS": 4200},
        tree=[
            TreeEntry("README.md", "blob", 800),
            TreeEntry("LICENSE", "blob", 1070),
            TreeEntry(".gitignore", "blob", 160),
            TreeEntry("package.json", "blob", 920),
            TreeEntry("package-lock.json", "blob", 45000),
            TreeEntry("vitest.config.ts", "blob", 250),
            TreeEntry("eslint.config.js", "blob", 310),
            TreeEntry(".prettierrc.json", "blob", 120),
            TreeEntry("src", "tree", 0),
            TreeEntry("src/Button.tsx", "blob", 1200),
            TreeEntry("src/Button.test.tsx", "blob", 800),
            TreeEntry("src/Modal.spec.tsx", "blob", 900),
            TreeEntry(".github/workflows/ci.yml", "blob", 400),
        ],
        readme_path="README.md",
        readme_content=(
            "# UI Kit\n\nAccessible TypeScript components built for dark-mode developer dashboards and analytics tools.\n\n"
            "## Installation\n\n```bash\nnpm install @acme/ui-kit\n```\n\n## Usage\n\n```tsx\n<Button>Analyze</Button>\n```\n"
        ),
        file_contents={
            "package.json": '{"name":"ui-kit","scripts":{"test":"vitest run","lint":"eslint .","build":"vite build"}}',
            ".github/workflows/ci.yml": "name: CI\njobs:\n  check:\n    steps:\n      - run: npm run lint\n      - run: npm test\n",
        },
    )


def make_empty_repo_context() -> ScanContext:
    return ScanContext(
        owner="acme",
        repo="empty-repo",
        canonical_url="https://github.com/acme/empty-repo",
        repo_data={
            "name": "empty-repo",
            "full_name": "acme/empty-repo",
            "description": None,
            "language": None,
            "default_branch": "main",
            "private": False,
        },
        languages={},
        tree=[],
        is_empty=True,
    )


def make_excellent_docs_context() -> ScanContext:
    ctx = make_python_repo_context()
    ctx.repo = "docs-gold-standard"
    ctx.canonical_url = "https://github.com/acme/docs-gold-standard"
    return ctx


def make_poor_docs_context() -> ScanContext:
    return ScanContext(
        owner="acme",
        repo="poor-docs",
        canonical_url="https://github.com/acme/poor-docs",
        repo_data={
            "name": "poor-docs",
            "full_name": "acme/poor-docs",
            "description": "",
            "language": "Python",
            "default_branch": "main",
            "private": False,
        },
        languages={"Python": 4000},
        tree=[
            TreeEntry("README.md", "blob", 12),
            TreeEntry("main.py", "blob", 2400),
            TreeEntry("utils.py", "blob", 1600),
        ],
        readme_path="README.md",
        readme_content="# poor-docs\n",
    )


def make_unusual_structure_context() -> ScanContext:
    """Flat root scripts, committed .env, truncated tree flag, and non-standard folders."""
    return ScanContext(
        owner="acme",
        repo="unusual-layout",
        canonical_url="https://github.com/acme/unusual-layout",
        repo_data={
            "name": "unusual-layout",
            "full_name": "acme/unusual-layout",
            "description": "Collection of flat scripts with unusual structure.",
            "language": "Python",
            "default_branch": "main",
            "private": False,
        },
        languages={"Python": 12000},
        tree=[
            TreeEntry("README.md", "blob", 400),
            TreeEntry(".env", "blob", 120),
            TreeEntry("script1.py", "blob", 500),
            TreeEntry("script2.py", "blob", 600),
            TreeEntry("script3.py", "blob", 700),
            TreeEntry("script4.py", "blob", 800),
            TreeEntry("script5.py", "blob", 900),
            TreeEntry("custom_stuff", "tree", 0),
            TreeEntry("custom_stuff/helper.py", "blob", 400),
        ],
        tree_truncated=True,
        readme_path="README.md",
        readme_content="# Unusual Layout\n\nA collection of utility scripts kept at the repository root.\n",
    )
