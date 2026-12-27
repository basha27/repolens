"""Project Structure rules (STRUCT-001 to STRUCT-004; total weight = 15)."""

from app.scanner.context import ScanContext
from app.scanner.rules.base import BaseRule, Category, CheckStatus, Confidence, RuleResult, Severity

SOURCE_EXTENSIONS = {
    ".py", ".js", ".jsx", ".ts", ".tsx", ".java", ".kt", ".go", ".rs", ".rb",
    ".php", ".cs", ".cpp", ".cc", ".c", ".h", ".hpp", ".swift", ".dart", ".scala", ".ex", ".exs",
}

ORGANIZED_DIRS = {
    "src", "app", "lib", "pkg", "cmd", "internal", "backend", "frontend",
    "packages", "modules", "services", "server", "client", "core", "api", "cli",
}

MANIFEST_FILES = {
    # Python
    "pyproject.toml", "requirements.txt", "setup.py", "setup.cfg", "pipfile", "poetry.lock", "environment.yml",
    # JS / TS
    "package.json", "deno.json", "deno.jsonc",
    # JVM
    "pom.xml", "build.gradle", "build.gradle.kts", "build.sbt",
    # Go / Rust / C / C++ / .NET / Ruby / PHP / Swift / Dart
    "go.mod", "cargo.toml", "cmakelists.txt", "meson.build", "makefile",
    "gemfile", "composer.json", "package.swift", "pubspec.yaml", "mix.exs",
}


class StructureSourceLayoutRule(BaseRule):
    rule_id = "STRUCT-001"
    name = "Organized Source Directory Layout"
    category = Category.STRUCTURE
    weight = 4.0
    severity = Severity.MEDIUM
    description = "Checks whether source code is organized into logical directories rather than dumped flat at the root."
    why_it_matters = (
        "Separating source modules from root config and documentation keeps repositories navigable as they grow."
    )
    docs_url = "/docs#rules-structure"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot evaluate source layout on an empty repository.",
                evidence=["Repository has no files."],
            )

        source_files = [b for b in ctx.blobs if b.suffix in SOURCE_EXTENSIONS]
        if not source_files:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="No conventional programming source files were detected (this may be a documentation, config, or data repository).",
                evidence=[f"Inspected {len(ctx.blobs)} files."],
                confidence=Confidence.MEDIUM,
            )

        nested_sources = [b for b in source_files if b.depth >= 1]
        root_dir_names = {d.lower_name for d in ctx.root_dirs}
        recognized_dirs = sorted(root_dir_names & ORGANIZED_DIRS)

        ratio = len(nested_sources) / len(source_files)
        evidence = [
            f"Source files: {len(source_files)} total ({len(nested_sources)} inside subdirectories).",
        ]
        if recognized_dirs:
            evidence.append(f"Recognized source/module directories: {', '.join(recognized_dirs[:5])}")

        if ratio >= 0.7 or recognized_dirs:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Source files are organized into structured directories.",
                evidence=evidence,
            )

        if len(source_files) <= 3:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Small single-module or utility project with minimal source files.",
                evidence=evidence,
                confidence=Confidence.MEDIUM,
            )

        return self.make_result(
            status=CheckStatus.WARNING,
            explanation=f"Many source files ({len(source_files) - len(nested_sources)} of {len(source_files)}) reside directly in the repository root.",
            evidence=evidence,
            recommendation="Group source files into a dedicated directory (such as src/, app/, pkg/, or language-conventional packages).",
        )


class StructureManifestRule(BaseRule):
    rule_id = "STRUCT-002"
    name = "Dependency or Build Manifest Exists"
    category = Category.STRUCTURE
    weight = 4.0
    severity = Severity.HIGH
    description = "Checks for a recognized dependency or build manifest appropriate for the project's ecosystem."
    why_it_matters = (
        "Manifest files declare dependencies, metadata, and build entry points so others can reproduce the environment."
    )
    docs_url = "/docs#rules-structure"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot evaluate dependency manifests on an empty repository.",
                evidence=["Repository has no files."],
            )

        manifests = [
            b
            for b in ctx.blobs
            if (
                b.lower_name in MANIFEST_FILES
                or b.suffix in {".csproj", ".fsproj", ".sln", ".gemspec", ".podspec"}
            )
            and ctx.has_meaningful_content(b, min_bytes=10)
        ]

        if manifests:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation=f"Detected {len(manifests)} dependency/build manifest file(s).",
                evidence=[f"Manifest(s): {', '.join(m.path for m in manifests[:6])}"],
            )

        source_files = [b for b in ctx.blobs if b.suffix in SOURCE_EXTENSIONS]
        if not source_files:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="No dependency manifest detected, and no standard code source files were found.",
                evidence=["Repository appears to be documentation or static assets only."],
                confidence=Confidence.MEDIUM,
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No recognized dependency or build manifest (e.g., pyproject.toml, package.json, pom.xml, go.mod, Cargo.toml) was detected.",
            evidence=[f"Primary language: {ctx.primary_language or 'Unknown'}; inspected {len(ctx.blobs)} files."],
            recommendation="Add a standard dependency/build manifest for your language ecosystem so dependencies can be installed reproducibly.",
        )


class StructureIgnoreAndConfigRule(BaseRule):
    rule_id = "STRUCT-003"
    name = "Git Ignore & Environment Configuration Hygiene"
    category = Category.STRUCTURE
    weight = 4.0
    severity = Severity.MEDIUM
    description = "Checks for .gitignore and clean repository configuration conventions."
    why_it_matters = (
        "A proper .gitignore prevents build outputs, local caches, virtual environments, and secrets from polluting git history."
    )
    docs_url = "/docs#rules-structure"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot evaluate ignore rules on an empty repository.",
                evidence=["Repository has no files."],
            )

        gitignore = ctx.get_entry(".gitignore")
        env_example = [
            b.path
            for b in ctx.blobs
            if b.lower_name in {".env.example", ".env.sample", ".env.template", "env.example"}
        ]
        junk_artifacts = [
            b.path
            for b in ctx.blobs
            if any(
                seg in b.lower_path.split("/")
                for seg in ("node_modules", "__pycache__", ".pytest_cache", ".venv", "venv")
            )
            or b.lower_name in {".ds_store", "thumbs.db"}
        ]

        evidence: list[str] = []
        if gitignore and ctx.has_meaningful_content(gitignore, min_bytes=10):
            evidence.append(f".gitignore detected ({gitignore.size} bytes).")
        elif gitignore:
            evidence.append(".gitignore exists but appears empty.")
        else:
            evidence.append("No .gitignore file found at repository root.")

        if env_example:
            evidence.append(f"Environment template found: {', '.join(env_example[:3])}")
        if junk_artifacts:
            evidence.append(
                f"Detected {len(junk_artifacts)} tracked generated/OS artifact path(s), e.g. {junk_artifacts[0]}"
            )

        if gitignore and ctx.has_meaningful_content(gitignore, min_bytes=10) and not junk_artifacts:
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Repository includes a non-empty .gitignore and no obvious tracked cache or OS artifacts.",
                evidence=evidence,
            )

        if gitignore and junk_artifacts:
            return self.make_result(
                status=CheckStatus.WARNING,
                explanation=".gitignore exists, but generated cache, dependency, or OS artifact files appear committed in the repository.",
                evidence=evidence,
                recommendation="Remove committed cache/dependency artifacts (such as __pycache__, node_modules, or .DS_Store) from git tracking and verify .gitignore patterns.",
            )

        return self.make_result(
            status=CheckStatus.FAILED,
            explanation="No meaningful .gitignore file was detected at the repository root.",
            evidence=evidence,
            recommendation="Add a language-appropriate .gitignore file to exclude build artifacts, virtual environments, local caches, and .env files.",
        )


class StructureCoherenceRule(BaseRule):
    rule_id = "STRUCT-004"
    name = "Coherent Project Structure & Root Cleanliness"
    category = Category.STRUCTURE
    weight = 3.0
    severity = Severity.LOW
    description = "Evaluates root directory cleanliness and overall repository organization."
    why_it_matters = (
        "An uncluttered repository root with clear separation of concerns makes a project immediately approachable."
    )
    docs_url = "/docs#rules-structure"

    def evaluate(self, ctx: ScanContext) -> RuleResult:
        if ctx.is_empty:
            return self.make_result(
                status=CheckStatus.NOT_EVALUATED,
                explanation="Cannot evaluate directory coherence on an empty repository.",
                evidence=["Repository has no files."],
            )

        root_files = ctx.root_blobs
        root_dirs = ctx.root_dirs
        total_files = len(ctx.blobs)

        evidence = [
            f"Total files in tree: {total_files}",
            f"Root-level files: {len(root_files)}, root-level directories: {len(root_dirs)}",
        ]

        if len(root_files) > 25:
            return self.make_result(
                status=CheckStatus.WARNING,
                explanation=f"Repository root contains {len(root_files)} top-level files, which can feel cluttered.",
                evidence=evidence,
                recommendation="Move scripts, documentation, or source modules into dedicated subdirectories to keep the root clean.",
            )

        if total_files >= 3 and (len(root_dirs) >= 1 or total_files <= 10):
            return self.make_result(
                status=CheckStatus.PASSED,
                explanation="Repository maintains a clean, coherent root layout.",
                evidence=evidence,
            )

        return self.make_result(
            status=CheckStatus.WARNING,
            explanation="Repository structure is minimal and contains very few organized files or directories.",
            evidence=evidence,
            recommendation="Structure source code, tests, and documentation into clearly named directories.",
            confidence=Confidence.MEDIUM,
        )


STRUCTURE_RULES: list[BaseRule] = [
    StructureSourceLayoutRule(),
    StructureManifestRule(),
    StructureIgnoreAndConfigRule(),
    StructureCoherenceRule(),
]
