"""Async GitHub REST API client with SSRF allowlisting, bounded retries, caching, and rate-limit handling."""

import asyncio
import base64
import logging
import time
from dataclasses import dataclass
from typing import Any
from urllib.parse import quote

import httpx

from app import APP_VERSION
from app.config import Settings, get_settings
from app.security import assert_allowed_github_api_url

logger = logging.getLogger(__name__)

MAX_DECODED_FILE_BYTES = 200_000
MAX_RETRIES = 2


class GitHubClientError(Exception):
    """Base exception for GitHub API failures mapped to clean user-facing errors."""

    def __init__(self, code: str, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


class RepositoryNotFoundError(GitHubClientError):
    def __init__(self, full_name: str) -> None:
        super().__init__(
            code="REPOSITORY_NOT_FOUND",
            message=(
                f"Repository '{full_name}' was not found or is private. "
                "RepoLens currently analyzes public GitHub repositories only."
            ),
            status_code=404,
        )


class GitHubRateLimitError(GitHubClientError):
    def __init__(self, reset_epoch: int | None = None) -> None:
        hint = ""
        if reset_epoch:
            wait_min = max(1, int((reset_epoch - time.time()) / 60))
            hint = f" Rate limit resets in approximately {wait_min} minute(s)."
        super().__init__(
            code="GITHUB_RATE_LIMITED",
            message=(
                "GitHub API rate limit was reached while fetching repository data."
                f"{hint} Configure a GITHUB_TOKEN on the server for higher limits or try again shortly."
            ),
            status_code=429,
        )


@dataclass
class _CacheEntry:
    expires_at: float
    value: Any


class GitHubAPIClient:
    """Read-only, allowlisted client for public GitHub repository inspection."""

    def __init__(
        self,
        settings: Settings | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self._transport = transport
        self._cache: dict[str, _CacheEntry] = {}
        self.base_url = self.settings.github_api_base_url.rstrip("/")

    def _headers(self) -> dict[str, str]:
        headers = {
            "Accept": "application/vnd.github+json",
            "User-Agent": f"RepoLens/{APP_VERSION} (+https://github.com/basha27/repolens)",
            "X-GitHub-Api-Version": "2022-11-28",
        }
        if self.settings.github_token:
            headers["Authorization"] = f"Bearer {self.settings.github_token}"
        return headers

    def _cache_get(self, key: str) -> tuple[bool, Any]:
        entry = self._cache.get(key)
        if entry is None:
            return False, None
        if time.monotonic() > entry.expires_at:
            self._cache.pop(key, None)
            return False, None
        return True, entry.value

    def _cache_set(self, key: str, value: Any) -> None:
        ttl = self.settings.github_cache_ttl_seconds
        if ttl > 0:
            self._cache[key] = _CacheEntry(expires_at=time.monotonic() + ttl, value=value)

    async def _get_json(
        self,
        path: str,
        *,
        allow_404: bool = False,
        allow_409: bool = False,
    ) -> tuple[int, Any]:
        url = f"{self.base_url}{path}"
        assert_allowed_github_api_url(url)

        found, cached = self._cache_get(url)
        if found:
            return cached

        timeout = httpx.Timeout(self.settings.github_timeout_seconds)
        last_exc: Exception | None = None

        async with httpx.AsyncClient(
            headers=self._headers(),
            timeout=timeout,
            follow_redirects=False,
            transport=self._transport,
        ) as client:
            for attempt in range(MAX_RETRIES + 1):
                try:
                    response = await client.get(url)
                except httpx.TimeoutException as exc:
                    last_exc = exc
                    if attempt < MAX_RETRIES:
                        await asyncio.sleep(0.4 * (2**attempt))
                        continue
                    raise GitHubClientError(
                        code="GITHUB_TIMEOUT",
                        message="Timed out while communicating with the GitHub API. Please retry.",
                        status_code=504,
                    ) from exc
                except httpx.HTTPError as exc:
                    last_exc = exc
                    if attempt < MAX_RETRIES:
                        await asyncio.sleep(0.4 * (2**attempt))
                        continue
                    raise GitHubClientError(
                        code="GITHUB_NETWORK_ERROR",
                        message="Unable to reach the GitHub API due to a network error.",
                        status_code=502,
                    ) from exc

                status = response.status_code

                if status == 404 and allow_404:
                    result = (404, None)
                    self._cache_set(url, result)
                    return result

                if status == 409 and allow_409:
                    result = (409, None)
                    self._cache_set(url, result)
                    return result

                if status == 429 or (
                    status == 403
                    and (
                        response.headers.get("x-ratelimit-remaining") == "0"
                        or "rate limit" in response.text.lower()
                    )
                ):
                    reset_raw = response.headers.get("x-ratelimit-reset")
                    reset_epoch = int(reset_raw) if reset_raw and reset_raw.isdigit() else None
                    raise GitHubRateLimitError(reset_epoch=reset_epoch)

                if status == 403:
                    raise GitHubClientError(
                        code="GITHUB_FORBIDDEN",
                        message="GitHub denied access to this resource. Ensure the repository is public.",
                        status_code=403,
                    )

                if status >= 500:
                    if attempt < MAX_RETRIES:
                        await asyncio.sleep(0.5 * (2**attempt))
                        continue
                    raise GitHubClientError(
                        code="GITHUB_UPSTREAM_ERROR",
                        message="GitHub API returned a server error. Please try again shortly.",
                        status_code=502,
                    )

                if status >= 400:
                    raise GitHubClientError(
                        code="GITHUB_API_ERROR",
                        message=f"GitHub API returned an unexpected status ({status}).",
                        status_code=502,
                    )

                try:
                    data = response.json()
                except ValueError as exc:
                    raise GitHubClientError(
                        code="GITHUB_MALFORMED_RESPONSE",
                        message="Received malformed JSON from the GitHub API.",
                        status_code=502,
                    ) from exc

                result = (status, data)
                self._cache_set(url, result)
                return result

        raise GitHubClientError(
            code="GITHUB_NETWORK_ERROR",
            message=f"Failed to query GitHub API: {last_exc}",
            status_code=502,
        )

    async def get_repository(self, owner: str, repo: str) -> dict[str, Any]:
        status, data = await self._get_json(f"/repos/{quote(owner)}/{quote(repo)}", allow_404=True)
        if status == 404 or not isinstance(data, dict):
            raise RepositoryNotFoundError(f"{owner}/{repo}")
        if data.get("private") is True:
            raise RepositoryNotFoundError(f"{owner}/{repo}")
        return data

    async def get_languages(self, owner: str, repo: str) -> dict[str, int]:
        status, data = await self._get_json(
            f"/repos/{quote(owner)}/{quote(repo)}/languages", allow_404=True
        )
        if status != 200 or not isinstance(data, dict):
            return {}
        return {str(k): int(v) for k, v in data.items() if isinstance(v, (int, float))}

    async def get_tree(
        self, owner: str, repo: str, default_branch: str | None
    ) -> tuple[list[dict[str, Any]], bool, bool]:
        """Return (tree_items, truncated, is_empty)."""
        if not default_branch:
            return [], False, True

        branch_ref = quote(default_branch, safe="")
        status, data = await self._get_json(
            f"/repos/{quote(owner)}/{quote(repo)}/git/trees/{branch_ref}?recursive=1",
            allow_404=True,
            allow_409=True,
        )
        if status == 409:
            return [], False, True
        if status == 404 or not isinstance(data, dict):
            # Fallback: inspect root contents when default branch tree isn't directly available
            root_status, root_data = await self._get_json(
                f"/repos/{quote(owner)}/{quote(repo)}/contents",
                allow_404=True,
                allow_409=True,
            )
            if root_status in (404, 409) or not isinstance(root_data, list):
                return [], False, True
            items = [
                {
                    "path": item.get("path", ""),
                    "type": "tree" if item.get("type") == "dir" else "blob",
                    "size": item.get("size", 0),
                }
                for item in root_data
                if isinstance(item, dict) and item.get("path")
            ]
            return items, True, len(items) == 0

        raw_tree = data.get("tree")
        if not isinstance(raw_tree, list):
            return [], False, True
        truncated = bool(data.get("truncated", False))
        items = [item for item in raw_tree if isinstance(item, dict) and item.get("path")]
        return items, truncated, len(items) == 0

    async def get_file_content(
        self, owner: str, repo: str, path: str, ref: str | None = None
    ) -> str | None:
        encoded_path = "/".join(quote(part, safe="") for part in path.split("/"))
        query = f"?ref={quote(ref, safe='')}" if ref else ""
        status, data = await self._get_json(
            f"/repos/{quote(owner)}/{quote(repo)}/contents/{encoded_path}{query}",
            allow_404=True,
            allow_409=True,
        )
        if status != 200 or not isinstance(data, dict):
            return None
        if data.get("type") != "file":
            return None
        size = data.get("size", 0)
        if isinstance(size, int) and size > MAX_DECODED_FILE_BYTES:
            logger.info("Skipping oversized file %s (%d bytes)", path, size)
            return None
        encoding = data.get("encoding")
        content = data.get("content")
        if encoding == "base64" and isinstance(content, str):
            try:
                raw_bytes = base64.b64decode(content, validate=False)
                return raw_bytes[:MAX_DECODED_FILE_BYTES].decode("utf-8", errors="replace")
            except Exception:
                return None
        if isinstance(content, str):
            return content[:MAX_DECODED_FILE_BYTES]
        return None

    async def get_readme(self, owner: str, repo: str) -> tuple[str | None, str | None]:
        """Return (readme_path, readme_text) via GitHub's README endpoint."""
        status, data = await self._get_json(
            f"/repos/{quote(owner)}/{quote(repo)}/readme",
            allow_404=True,
            allow_409=True,
        )
        if status != 200 or not isinstance(data, dict):
            return None, None
        path = data.get("path") or data.get("name") or "README.md"
        content = data.get("content")
        if data.get("encoding") == "base64" and isinstance(content, str):
            try:
                text = base64.b64decode(content, validate=False)[:MAX_DECODED_FILE_BYTES].decode(
                    "utf-8", errors="replace"
                )
                return str(path), text
            except Exception:
                return str(path), None
        return str(path), content if isinstance(content, str) else None

    async def get_releases(self, owner: str, repo: str) -> list[dict[str, Any]]:
        status, data = await self._get_json(
            f"/repos/{quote(owner)}/{quote(repo)}/releases?per_page=5",
            allow_404=True,
        )
        if status != 200 or not isinstance(data, list):
            return []
        return [item for item in data if isinstance(item, dict)]
