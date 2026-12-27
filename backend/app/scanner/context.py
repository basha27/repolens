"""ScanContext: normalized read-only snapshot of a GitHub repository for rule evaluation."""

from dataclasses import dataclass, field
from pathlib import PurePosixPath
from typing import Any


@dataclass
class TreeEntry:
    path: str
    type: str  # "blob" or "tree"
    size: int = 0

    @property
    def lower_path(self) -> str:
        return self.path.lower()

    @property
    def name(self) -> str:
        return PurePosixPath(self.path).name

    @property
    def lower_name(self) -> str:
        return self.name.lower()

    @property
    def suffix(self) -> str:
        return PurePosixPath(self.path).suffix.lower()

    @property
    def depth(self) -> int:
        return len(PurePosixPath(self.path).parts) - 1


@dataclass
class ScanContext:
    owner: str
    repo: str
    canonical_url: str
    repo_data: dict[str, Any]
    languages: dict[str, int] = field(default_factory=dict)
    tree: list[TreeEntry] = field(default_factory=list)
    tree_truncated: bool = False
    is_empty: bool = False
    readme_path: str | None = None
    readme_content: str | None = None
    file_contents: dict[str, str] = field(default_factory=dict)
    releases: list[dict[str, Any]] = field(default_factory=list)

    def __post_init__(self) -> None:
        self._blobs: list[TreeEntry] = [e for e in self.tree if e.type == "blob"]
        self._dirs: list[TreeEntry] = [e for e in self.tree if e.type == "tree"]
        self._lower_path_map: dict[str, TreeEntry] = {e.lower_path: e for e in self._blobs}
        self._content_lower_map: dict[str, str] = {
            k.lower(): v for k, v in self.file_contents.items()
        }

    @property
    def full_name(self) -> str:
        return f"{self.owner}/{self.repo}"

    @property
    def primary_language(self) -> str | None:
        lang = self.repo_data.get("language")
        if isinstance(lang, str) and lang.strip():
            return lang.strip()
        if self.languages:
            return max(self.languages.items(), key=lambda item: item[1])[0]
        return None

    @property
    def detected_languages(self) -> set[str]:
        langs = {k.lower() for k in self.languages}
        if self.primary_language:
            langs.add(self.primary_language.lower())
        return langs

    @property
    def blobs(self) -> list[TreeEntry]:
        return self._blobs

    @property
    def dirs(self) -> list[TreeEntry]:
        return self._dirs

    @property
    def root_blobs(self) -> list[TreeEntry]:
        return [b for b in self._blobs if b.depth == 0]

    @property
    def root_dirs(self) -> list[TreeEntry]:
        return [d for d in self._dirs if d.depth == 0]

    def get_entry(self, path_lower: str) -> TreeEntry | None:
        return self._lower_path_map.get(path_lower.lower())

    def get_content(self, path: str) -> str | None:
        return self._content_lower_map.get(path.lower())

    def find_exact_files(self, names_lower: set[str], *, root_only: bool = False) -> list[TreeEntry]:
        matches: list[TreeEntry] = []
        for blob in self._blobs:
            if root_only and blob.depth != 0:
                continue
            if blob.lower_path in names_lower or blob.lower_name in names_lower:
                matches.append(blob)
        return matches

    def find_by_prefix(self, prefix_lower: str) -> list[TreeEntry]:
        pref = prefix_lower.lower()
        return [b for b in self._blobs if b.lower_path.startswith(pref)]

    def has_meaningful_content(self, entry: TreeEntry, min_bytes: int = 20) -> bool:
        """Check file is non-empty via fetched content (if available) or blob size."""
        content = self.get_content(entry.path)
        if content is not None:
            return len(content.strip()) >= min_bytes
        # If tree size is present, ensure file isn't 0 or trivially tiny
        return entry.size >= min_bytes if entry.size > 0 else True
