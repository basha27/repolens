"""Documentation quality rules (DOC-001 to DOC-006, total weight = 25)."""

import re

from app.scanner.context import ScanContext
from app.scanner.rules.base import BaseRule, Category, CheckStatus, Confidence, RuleResult, Severity

HEADING_RE = re.compile(r"^\s{0,3}#{1,6}\s+(.+)$", re.MULTILINE)
ALT_HEADING_RE = re.compile(r"^([^\n]+)\n[=-]{3,}\s*$", re.MULTILINE)
CODE_FENCE_RE = re.compile(r"```[\s\S]*?```", re.MULTILINE)
INLINE_CODE_RE = re.compile(r"`[^`\n]{3,}`")

INSTALL_KEYWORDS = (
    "install",
    "installation",
    "getting started",
    "quick start",
    "quickstart",
    "setup",
    "set up",
    "prerequisites",
    "requirements",
    "building",
    "build from source",
    "deployment",
)

INSTALL_COMMAND_RE = re.compile(
    r"(?i)\b(pip\s+install|npm\s+install|npm\s+i\b|pnpm\s+install|yarn\s+add|yarn\s+install|"
    r"poetry\s+install|uv\s+sync|cargo\s+install|cargo\s+build|go\s+get|go\s+install|"
    r"mvn\s+|gradle\s+|./gradlew|docker\s+compose|docker\s+build|brew\s+install|apt\s+install|"
    r"composer\s+install|bundle\s+install|git\s+clone|dotnet\s+restore)\b"
)

USAGE_KEYWORDS = (
    "usage",
    "example",
    "examples",
    "how to use",
    "quickstart",
    "quick start",
    "demo",
    "api",
    "commands",
    "cli",
    "running",
    "run locally",
)

ARCH_KEYWORDS = (
    "architecture",
    "overview",
    "how it works",
    "design",
    "project structure",
    "directory structure",
    "folder structure",
    "system design",
    "components",
    "modules",
    "concepts",
    "internals",
)


def _extract_headings(text: str) -> list[str]:
    headings = [m.group(1).strip() for m in HEADING_RE.finditer(text)]
    headings.extend(m.group(1).strip() for m in ALT_HEADING_RE.finditer(text))
    return headings


def _strip_markdown_noise(text: str) -> str:
    no_code = CODE_FENCE_RE.sub(" ", text)
    no_badges = re.sub(r"!\[[^\]]*\]\([^)]+\)", " ", no_code)
    no_links = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", no_badges)
    no_html = re.sub(r"<[^>]+>", " ", no_links)
    return re.sub(r"\s+", " ", no_html).strip()


class DocReadmeExistsRule(BaseRule):
    rule_id = "DOC-001"
    name = "README Exists & Has Meaningful Content"
    category = Category.DOCUMENTATION
    weight = 5.0
    severity = Severity.HIGH
    description = "Checks that the repository contains a non-empty README file."
    why_it_matters = (
        "The README is the primary entry point for developers, contributors, and evaluators. "
        "Without a meaningful README, visitors cannot quickly understand what the project does."
    )
    docs_url = "/docs#rules-documentation"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.FAILED,
                explanation="Repository appears empty and has no README file.",
                evidence=["No files detected on default branch."],
                recommendation="Add a README.md explaining the project's purpose, setup, and usage.",
            )

        if not ctx.readme_path:
            return self.make_result(
                status=CheckStatus.FAILED,
                explanation="No README file was detected in the repository root or docs directory.",
                evidence=["Checked GitHub README endpoint and repository tree; no README found."],
                recommendation="Create a README.md at the repository root introducing the project, installation steps, and usage examples.",
            )

        content = (ctx.readme_content or "").strip()
        if not content:
            return self.make_result(
                status=CheckStatus.FAILED,
                explanation=f"Detected {ctx.readme_path}, but the file is empty or unreadable.",
                evidence=[f"Found {ctx.readme_path} with 0 characters of readable content."],
                recommendation=f"Populate {ctx.readme_path} with a clear overview, setup instructions, and usage examples.",
            )

        plain_words = _strip_markdown_noise(content).split()
        if len(plain_words) < 25:
            return self.make_result(
                status=CheckStatus.WARNING,
                explanation=f"{ctx.readme_path} exists but contains very little explanatory text ({len(plain_words)} words).",
                evidence=[
                    f"File: {ctx.readme_path}",
                    f"Readable prose length: {len(plain_words)} words ({len(content)} characters)",
                ],
                recommendation="Expand the README with a clear project summary, key features, setup steps, and usage examples.",
            )

        return self.make_result(
            status=CheckStatus.PASSED,
            explanation=f"{ctx.readme_path} exists and contains substantial content ({len(plain_words)} words).",
            evidence=[
                f"File: {ctx.readme_path}",
                f"Readable prose length: {len(plain_words)} words ({len(content.splitlines())} lines)",
            ],
        )


class DocDescriptionRule(BaseRule):
    rule_id = "DOC-002"
    name = "Meaningful Project Description"
    category = Category.DOCUMENTATION
    weight = 4.0
    severity = Severity.HIGH
    description = "Checks for a clear project description in GitHub metadata and README introduction."
    why_it_matters = (
        "A concise description helps users decide whether the repository solves their problem "
        "within seconds of landing on the project."
    )
    docs_url = "/docs#rules-documentation"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        repo_desc = (ctx.repo_data.get("description") or "").strip()
        readme = (ctx.readme_content or "").strip()

        if not readme and not repo_desc:
            return self.make_result(
                status=CheckStatus.FAILED,
                explanation="Neither a GitHub repository description nor a README introduction was found.",
                evidence=["GitHub repository description is empty.", "No README content available."],
                recommendation="Add a concise GitHub repository description and an introductory paragraph in README.md.",
            )

        # Look for introductory prose in the first ~1200 chars of README
        intro_chunk = _strip_markdown_noise(readme[:1500]) if readme else ""
        intro_words = len(intro_chunk.split())

        evidence: list[str] = []
        if repo_desc:
            evidence.append(f'GitHub description ({len(repo_desc)} chars): "{repo_desc[:120]}"')
        else:
            evidence.append("GitHub repository description is not set.")

        if intro_words >= 20:
            evidence.append(f"README opening section contains ~{intro_words} words of descriptive prose.")
        else:
            evidence.append(f"README opening section has only ~{intro_words} words.")

        if len(repo_desc) >= 20 and intro_words >= 20:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Repository has both a clear GitHub description and an informative README introduction.",
                evidence=evidence,
            )

        if len(repo_desc) >= 15 or intro_words >= 20:
            return self.make_result(
                status=CheckStatus.WARNING,
                explanation="Project description is partially present, but either GitHub metadata or README introduction could be clearer.",
                evidence=evidence,
                recommendation="Ensure both the GitHub repository About description and the opening section of README.md clearly explain what the project does and who it is for.",
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="Project lacks a meaningful description explaining its purpose.",
            evidence=evidence,
            recommendation="Write a clear summary in the GitHub repository About field and the top of README.md.",
        )


class DocInstallationRule(BaseRule):
    rule_id = "DOC-003"
    name = "Installation & Setup Instructions"
    category = Category.DOCUMENTATION
    weight = 5.0
    severity = Severity.HIGH
    description = "Checks whether documentation explains how to install or set up the project."
    why_it_matters = (
        "Clear setup steps reduce developer onboarding friction and enable others to run or evaluate the project reliably."
    )
    docs_url = "/docs#rules-documentation"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        readme = ctx.readme_content or ""
        if not readme.strip():
            return self.make_result(
                status=CheckStatus.FAILED,
                explanation="No README content found to inspect for installation or setup instructions.",
                evidence=["README missing or empty."],
                recommendation="Add an Installation or Quick Start section to README.md with prerequisites and setup commands.",
            )

        headings = _extract_headings(readme)
        matched_headings = [
            h for h in headings if any(kw in h.lower() for kw in INSTALL_KEYWORDS)
        ]
        cmd_matches = sorted(set(m.group(0).strip() for m in INSTALL_COMMAND_RE.finditer(readme)))

        # Also check if dedicated install/setup doc exists under docs/
        install_docs = [
            b.path
            for b in ctx.blobs
            if b.lower_path.startswith("docs/")
            and any(k in b.lower_name for k in ("install", "setup", "getting-started", "quickstart"))
        ]

        evidence: list[str] = []
        if matched_headings:
            evidence.append(f"Matched README section heading(s): {', '.join(matched_headings[:3])}")
        if cmd_matches:
            evidence.append(f"Detected setup/install commands: {', '.join(cmd_matches[:4])}")
        if install_docs:
            evidence.append(f"Found setup documentation file(s): {', '.join(install_docs[:3])}")

        if (matched_headings and cmd_matches) or (matched_headings and install_docs):
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Documentation includes explicit installation/setup sections with concrete commands.",
                evidence=evidence,
            )

        if matched_headings or cmd_matches or install_docs:
            return self.make_result(
                status=CheckStatus.WARNING,
                explanation="Some installation hints were detected, but explicit setup sections and commands could be more complete.",
                evidence=evidence or ["Partial installation references found in README."],
                recommendation="Add a dedicated 'Installation' or 'Getting Started' heading with prerequisites and copy-pasteable setup commands.",
                confidence=Confidence.MEDIUM,
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No recognized installation or setup instructions were detected in the README or docs.",
            evidence=[f"Inspected {len(headings)} README heading(s) and found no installation/setup section or commands."],
            recommendation="Add an Installation section listing prerequisites, dependency installation commands, and environment setup.",
        )


class DocUsageExamplesRule(BaseRule):
    rule_id = "DOC-004"
    name = "Usage Examples & Code Snippets"
    category = Category.DOCUMENTATION
    weight = 4.0
    severity = Severity.MEDIUM
    description = "Checks whether the README provides usage guidance and code/command examples."
    why_it_matters = (
        "Practical examples demonstrate how to invoke the software and dramatically shorten time-to-first-success."
    )
    docs_url = "/docs#rules-documentation"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        readme = ctx.readme_content or ""
        if not readme.strip():
            return self.make_result(
                status=CheckStatus.FAILED,
                explanation="No README content available to evaluate usage examples.",
                evidence=["README missing or empty."],
                recommendation="Add a Usage section with runnable code snippets or CLI command examples.",
            )

        headings = _extract_headings(readme)
        usage_headings = [h for h in headings if any(kw in h.lower() for kw in USAGE_KEYWORDS)]
        code_blocks = CODE_FENCE_RE.findall(readme)
        inline_snippets = INLINE_CODE_RE.findall(readme)
        example_files = [
            b.path for b in ctx.blobs if b.lower_path.startswith(("examples/", "example/", "samples/"))
        ]

        evidence: list[str] = []
        if usage_headings:
            evidence.append(f"Usage section heading(s): {', '.join(usage_headings[:3])}")
        if code_blocks:
            evidence.append(f"Found {len(code_blocks)} fenced code block(s) in README.")
        if example_files:
            evidence.append(f"Found {len(example_files)} file(s) in examples directory (e.g., {example_files[0]}).")

        if (usage_headings and code_blocks) or (len(code_blocks) >= 2 and example_files):
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Documentation includes usage guidance backed by fenced code examples.",
                evidence=evidence,
            )

        if code_blocks or usage_headings or example_files or len(inline_snippets) >= 4:
            return self.make_result(
                status=CheckStatus.WARNING,
                explanation="Partial usage information found, but a dedicated Usage section with fenced examples would improve clarity.",
                evidence=evidence or [f"Detected {len(inline_snippets)} inline code snippet(s)."],
                recommendation="Include a clear 'Usage' section in README.md showing real inputs, commands, or API calls inside fenced code blocks.",
                confidence=Confidence.MEDIUM,
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No usage section or code examples were detected in the README.",
            evidence=["0 fenced code blocks and no Usage/Examples headings found."],
            recommendation="Add a 'Usage' section with concrete examples demonstrating common workflows.",
        )


class DocArchitectureRule(BaseRule):
    rule_id = "DOC-005"
    name = "Architecture or Project Overview"
    category = Category.DOCUMENTATION
    weight = 4.0
    severity = Severity.MEDIUM
    description = "Checks for architecture documentation, docs directory, or structural overview."
    why_it_matters = (
        "Architecture and design docs help new contributors navigate modules and make consistent changes."
    )
    docs_url = "/docs#rules-documentation"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot evaluate architecture documentation for an empty repository.",
                evidence=["Repository contains no files."],
            )

        readme = ctx.readme_content or ""
        headings = _extract_headings(readme)
        arch_headings = [h for h in headings if any(kw in h.lower() for kw in ARCH_KEYWORDS)]

        arch_files = [
            b.path
            for b in ctx.blobs
            if (
                "architecture" in b.lower_name
                or "design" in b.lower_name
                or b.lower_path.startswith("docs/")
            )
            and b.suffix in {".md", ".rst", ".adoc", ".txt"}
            and ctx.has_meaningful_content(b, min_bytes=30)
        ]

        evidence: list[str] = []
        if arch_headings:
            evidence.append(f"README overview/architecture heading(s): {', '.join(arch_headings[:3])}")
        if arch_files:
            evidence.append(f"Documentation file(s): {', '.join(arch_files[:4])}")

        if arch_headings or len(arch_files) >= 2 or any("arch" in f.lower() for f in arch_files):
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Project provides architecture or technical overview documentation.",
                evidence=evidence,
            )

        if arch_files:
            return self.make_result(
                status=CheckStatus.WARNING,
                explanation="A docs file exists, but no explicit architecture or system overview section was identified.",
                evidence=evidence,
                recommendation="Add an Architecture or Project Overview section in README.md or docs/architecture.md describing major components.",
                confidence=Confidence.MEDIUM,
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No architecture documentation, docs/ guides, or project overview section was detected.",
            evidence=["Checked README headings and repository tree for docs/ or ARCHITECTURE.md."],
            recommendation="Add an 'Architecture' or 'Project Structure' section in README.md or create docs/architecture.md explaining how components fit together.",
        )


class DocStructureReadabilityRule(BaseRule):
    rule_id = "DOC-006"
    name = "README Structure & Readability"
    category = Category.DOCUMENTATION
    weight = 3.0
    severity = Severity.LOW
    description = "Checks whether the README uses structured headings, lists, and clear formatting."
    why_it_matters = (
        "Well-structured documentation with scannable headings and lists is far easier for developers to read quickly."
    )
    docs_url = "/docs#rules-documentation"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        readme = (ctx.readme_content or "").strip()
        if not readme:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="README readability could not be evaluated because no README content was found.",
                evidence=["No README content available."],
            )

        headings = _extract_headings(readme)
        has_lists = bool(re.search(r"^\s*(?:[-*+]|\d+\.)\s+\S+", readme, re.MULTILINE))
        has_links = bool(re.search(r"\[[^\]]+\]\([^)]+\)", readme))
        line_count = len(readme.splitlines())

        evidence = [
            f"Headings detected: {len(headings)}",
            f"Lines: {line_count}",
            f"Formatted lists: {'yes' if has_lists else 'no'}",
            f"Markdown links: {'yes' if has_links else 'no'}",
        ]

        if len(headings) >= 3 and has_lists and line_count >= 25:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="README is clearly structured with multiple sections, lists, and readable formatting.",
                evidence=evidence,
            )

        if len(headings) >= 2 and line_count >= 12:
            return self.make_result(
                status=CheckStatus.WARNING,
                explanation="README has basic structure, but additional section headings or bulleted summaries would improve scannability.",
                evidence=evidence,
                recommendation="Organize the README into clear sections (Overview, Features, Installation, Usage, Contributing, License) with lists and formatting.",
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="README lacks sufficient section headings and formatting for quick navigation.",
            evidence=evidence,
            recommendation="Break the README into clearly titled Markdown sections using headings, lists, and code blocks.",
        )


DOCUMENTATION_RULES: list[BaseRule] = [
    DocReadmeExistsRule(),
    DocDescriptionRule(),
    DocInstallationRule(),
    DocUsageExamplesRule(),
    DocArchitectureRule(),
    DocStructureReadabilityRule(),
]
