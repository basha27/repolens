"""Security utilities: strict GitHub URL validation, SSRF protection, rate limiting, and HTML escaping."""

import html
import re
import time
from collections import defaultdict, deque
from dataclasses import dataclass
from threading import Lock
from urllib.parse import urlparse

ALLOWED_GITHUB_WEB_HOSTS = frozenset({"github.com", "www.github.com"})
ALLOWED_GITHUB_API_HOSTS = frozenset({"api.github.com"})

# GitHub usernames: 1-39 chars, alphanumeric or single hyphens, cannot start/end with hyphen
OWNER_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$")
# GitHub repo names: 1-100 chars, alphanumeric, hyphen, underscore, dot; cannot be '.' or '..'
REPO_RE = re.compile(r"^[A-Za-z0-9._-]{1,100}$")

RESERVED_GITHUB_OWNERS = frozenset(
    {
        "about",
        "account",
        "apps",
        "blog",
        "collections",
        "contact",
        "customer-stories",
        "enterprise",
        "events",
        "explore",
        "features",
        "gist",
        "issues",
        "join",
        "login",
        "logout",
        "marketplace",
        "new",
        "notifications",
        "organizations",
        "orgs",
        "pricing",
        "pulls",
        "search",
        "security",
        "sessions",
        "settings",
        "signup",
        "site",
        "sponsors",
        "team",
        "topics",
        "trending",
        "users",
    }
)


class InvalidRepositoryURLError(ValueError):
    """Raised when a user supplies a malformed or disallowed repository URL."""


class SSRFBlockedError(ValueError):
    """Raised when an outbound request targets a non-allowlisted host."""


@dataclass(frozen=True)
class ParsedGitHubRepo:
    owner: str
    repo: str
    canonical_url: str

    @property
    def full_name(self) -> str:
        return f"{self.owner}/{self.repo}"


def parse_github_url(raw_url: str) -> ParsedGitHubRepo:
    """Strictly validate and normalize a public GitHub repository root URL.

    Accepts:
      - https://github.com/owner/repo
      - https://github.com/owner/repo/
      - https://github.com/owner/repo.git
      - https://github.com/owner/repo?tab=readme-ov-file#section
      - https://www.github.com/owner/repo

    Rejects:
      - Non-HTTPS URLs, arbitrary domains, IP addresses, local file paths
      - Credentials in URL (user:pass@github.com)
      - GitHub subpaths beyond /owner/repo (e.g., /tree/main, /issues, /blob/...)
      - Reserved GitHub site routes (e.g., /settings/profile, /topics/python)
    """
    if not isinstance(raw_url, str):
        raise InvalidRepositoryURLError("Repository URL must be a string.")

    cleaned = raw_url.strip()
    if not cleaned:
        raise InvalidRepositoryURLError("Please enter a GitHub repository URL.")

    if len(cleaned) > 300:
        raise InvalidRepositoryURLError("Repository URL is too long.")

    # Reject local paths or control characters early
    if any(ch in cleaned for ch in ("\r", "\n", "\t", "\x00")) or cleaned.startswith(("/", "\\")):
        raise InvalidRepositoryURLError("Invalid repository URL format.")
    if re.match(r"^[A-Za-z]:\\", cleaned):
        raise InvalidRepositoryURLError("Local file paths are not supported.")

    parsed = urlparse(cleaned)

    if parsed.scheme != "https":
        raise InvalidRepositoryURLError(
            "Only HTTPS GitHub repository URLs are supported (e.g., https://github.com/owner/repository)."
        )

    if parsed.username or parsed.password:
        raise InvalidRepositoryURLError("Repository URL must not include embedded credentials.")

    if parsed.port is not None:
        raise InvalidRepositoryURLError("Custom ports are not allowed in GitHub repository URLs.")

    hostname = (parsed.hostname or "").lower()
    if hostname not in ALLOWED_GITHUB_WEB_HOSTS:
        raise InvalidRepositoryURLError(
            "Only github.com repository URLs are supported (e.g., https://github.com/owner/repository)."
        )

    # Split non-empty path segments
    segments = [seg for seg in parsed.path.split("/") if seg]
    if len(segments) < 2:
        raise InvalidRepositoryURLError(
            "Please provide a full repository URL including owner and repository name (https://github.com/owner/repository)."
        )

    if len(segments) > 2:
        raise InvalidRepositoryURLError(
            "Please enter the repository root URL (https://github.com/owner/repository) rather than a file, branch, or subpath."
        )

    owner, repo = segments[0], segments[1]

    if repo.endswith(".git"):
        repo = repo[:-4]

    if owner.lower() in RESERVED_GITHUB_OWNERS:
        raise InvalidRepositoryURLError(f"'{owner}' is a reserved GitHub route, not a repository owner.")

    if not OWNER_RE.match(owner):
        raise InvalidRepositoryURLError("Invalid GitHub repository owner name.")

    if not repo or repo in {".", ".."} or not REPO_RE.match(repo):
        raise InvalidRepositoryURLError("Invalid GitHub repository name.")

    canonical_url = f"https://github.com/{owner}/{repo}"
    return ParsedGitHubRepo(owner=owner, repo=repo, canonical_url=canonical_url)


def assert_allowed_github_api_url(url: str) -> None:
    """Enforce SSRF protection by allowing outbound calls only to api.github.com over HTTPS."""
    parsed = urlparse(url)
    if parsed.scheme != "https":
        raise SSRFBlockedError("Outbound GitHub API requests must use HTTPS.")
    host = (parsed.hostname or "").lower()
    if host not in ALLOWED_GITHUB_API_HOSTS:
        raise SSRFBlockedError(f"Outbound request to disallowed host '{host}' was blocked.")


def sanitize_html_text(value: str | None) -> str:
    """Safely escape untrusted repository strings for HTML output."""
    if not value:
        return ""
    return html.escape(str(value), quote=True)


def sanitize_safe_url(url: str | None) -> str:
    """Return an HTML-escaped HTTPS URL or '#' if invalid/unsafe."""
    if not url:
        return "#"
    parsed = urlparse(url.strip())
    if parsed.scheme not in {"https", "http"} or not parsed.netloc:
        return "#"
    return html.escape(url.strip(), quote=True)


class InMemoryRateLimiter:
    """Thread-safe sliding window rate limiter keyed by client identifier."""

    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def allow(self, key: str) -> tuple[bool, int]:
        """Return (allowed, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= self.max_requests:
                retry_after = max(1, int(self.window_seconds - (now - bucket[0])) + 1)
                return False, retry_after
            bucket.append(now)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()
