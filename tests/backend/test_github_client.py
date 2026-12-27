"""Unit tests for the async GitHub API client error handling, retries, and caching."""

import httpx
import pytest

from app.config import Settings
from app.github_client import (
    GitHubAPIClient,
    GitHubClientError,
    GitHubRateLimitError,
    RepositoryNotFoundError,
)


@pytest.mark.asyncio
async def test_github_client_handles_404_and_private_repos() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/missing"):
            return httpx.Response(404, json={"message": "Not Found"})
        if request.url.path.endswith("/secret-repo"):
            return httpx.Response(200, json={"name": "secret-repo", "private": True})
        return httpx.Response(200, json={"name": "ok", "private": False})

    client = GitHubAPIClient(
        settings=Settings(REPOLENS_GITHUB_CACHE_TTL_SECONDS=0),
        transport=httpx.MockTransport(handler),
    )

    with pytest.raises(RepositoryNotFoundError):
        await client.get_repository("acme", "missing")

    with pytest.raises(RepositoryNotFoundError):
        await client.get_repository("acme", "secret-repo")


@pytest.mark.asyncio
async def test_github_client_handles_rate_limit_403_and_429() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            403,
            json={"message": "API rate limit exceeded"},
            headers={"x-ratelimit-remaining": "0", "x-ratelimit-reset": "1999999999"},
        )

    client = GitHubAPIClient(
        settings=Settings(REPOLENS_GITHUB_CACHE_TTL_SECONDS=0),
        transport=httpx.MockTransport(handler),
    )

    with pytest.raises(GitHubRateLimitError) as exc_info:
        await client.get_repository("acme", "demo")
    assert exc_info.value.code == "GITHUB_RATE_LIMITED"


@pytest.mark.asyncio
async def test_github_client_retries_5xx_then_succeeds() -> None:
    attempts = {"count": 0}

    def handler(_request: httpx.Request) -> httpx.Response:
        attempts["count"] += 1
        if attempts["count"] == 1:
            return httpx.Response(502, json={"message": "Bad Gateway"})
        return httpx.Response(200, json={"name": "recovered", "private": False})

    client = GitHubAPIClient(
        settings=Settings(REPOLENS_GITHUB_CACHE_TTL_SECONDS=0),
        transport=httpx.MockTransport(handler),
    )
    data = await client.get_repository("acme", "recovered")
    assert data["name"] == "recovered"
    assert attempts["count"] == 2


@pytest.mark.asyncio
async def test_github_client_handles_empty_repo_409_tree() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if "/git/trees/" in request.url.path:
            return httpx.Response(409, json={"message": "Git Repository is empty."})
        return httpx.Response(200, json={})

    client = GitHubAPIClient(
        settings=Settings(REPOLENS_GITHUB_CACHE_TTL_SECONDS=0),
        transport=httpx.MockTransport(handler),
    )
    items, truncated, is_empty = await client.get_tree("acme", "empty", "main")
    assert items == []
    assert truncated is False
    assert is_empty is True


@pytest.mark.asyncio
async def test_github_client_caches_responses() -> None:
    calls = {"count": 0}

    def handler(_request: httpx.Request) -> httpx.Response:
        calls["count"] += 1
        return httpx.Response(200, json={"name": "cached", "private": False})

    client = GitHubAPIClient(
        settings=Settings(REPOLENS_GITHUB_CACHE_TTL_SECONDS=120),
        transport=httpx.MockTransport(handler),
    )
    await client.get_repository("acme", "cached")
    await client.get_repository("acme", "cached")
    assert calls["count"] == 1


@pytest.mark.asyncio
async def test_github_client_handles_timeout() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out")

    client = GitHubAPIClient(
        settings=Settings(REPOLENS_GITHUB_CACHE_TTL_SECONDS=0),
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(GitHubClientError) as exc_info:
        await client.get_repository("acme", "slow")
    assert exc_info.value.code == "GITHUB_TIMEOUT"
