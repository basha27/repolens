"""Tests for strict GitHub URL validation and SSRF host allowlisting."""

import pytest

from app.security import (
    InvalidRepositoryURLError,
    SSRFBlockedError,
    assert_allowed_github_api_url,
    parse_github_url,
)


@pytest.mark.parametrize(
    ("raw_url", "expected_owner", "expected_repo"),
    [
        ("https://github.com/fastapi/fastapi", "fastapi", "fastapi"),
        ("https://github.com/fastapi/fastapi/", "fastapi", "fastapi"),
        ("https://github.com/fastapi/fastapi.git", "fastapi", "fastapi"),
        ("https://github.com/fastapi/fastapi?tab=readme-ov-file", "fastapi", "fastapi"),
        ("https://www.github.com/basha27/repolens#overview", "basha27", "repolens"),
        ("  https://github.com/my-org/repo_name.js  ", "my-org", "repo_name.js"),
    ],
)
def test_valid_github_urls(raw_url: str, expected_owner: str, expected_repo: str) -> None:
    parsed = parse_github_url(raw_url)
    assert parsed.owner == expected_owner
    assert parsed.repo == expected_repo
    assert parsed.canonical_url == f"https://github.com/{expected_owner}/{expected_repo}"


@pytest.mark.parametrize(
    "bad_url",
    [
        "",
        "   ",
        "http://github.com/owner/repo",
        "https://gitlab.com/owner/repo",
        "https://evil.example.com/owner/repo",
        "https://127.0.0.1/owner/repo",
        "https://user:pass@github.com/owner/repo",
        "https://github.com:8443/owner/repo",
        "https://github.com/only-owner",
        "https://github.com/owner/repo/tree/main",
        "https://github.com/owner/repo/blob/main/README.md",
        "https://github.com/owner/repo/issues",
        "https://github.com/settings/profile",
        "https://github.com/topics/python",
        "C:\\Users\\Dell\\repo",
        "/etc/passwd",
        "file:///etc/passwd",
        "not a url",
        "https://github.com/-bad-owner/repo",
        "https://github.com/owner/..",
    ],
)
def test_invalid_github_urls_rejected(bad_url: str) -> None:
    with pytest.raises(InvalidRepositoryURLError):
        parse_github_url(bad_url)


def test_ssrf_allowlist_permits_api_github_only() -> None:
    assert_allowed_github_api_url("https://api.github.com/repos/fastapi/fastapi")

    for forbidden in (
        "http://api.github.com/repos/fastapi/fastapi",
        "https://169.254.169.254/latest/meta-data/",
        "https://localhost:8000/health",
        "https://github.com/fastapi/fastapi",
        "https://api.github.com.evil.com/repos/a/b",
    ):
        with pytest.raises(SSRFBlockedError):
            assert_allowed_github_api_url(forbidden)
