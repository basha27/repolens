"""End-to-end FastAPI integration tests using mocked GitHub API responses and isolated SQLite DB."""

from .conftest import attach_mock_github
from .fixtures import EXCELLENT_README


def _mock_repo_bundle(with_security: bool = True) -> dict:
    tree = [
        {"path": "README.md", "type": "blob", "size": len(EXCELLENT_README)},
        {"path": "LICENSE", "type": "blob", "size": 1070},
        {"path": ".gitignore", "type": "blob", "size": 240},
        {"path": ".editorconfig", "type": "blob", "size": 120},
        {"path": "pyproject.toml", "type": "blob", "size": 520},
        {"path": "uv.lock", "type": "blob", "size": 3000},
        {"path": "src", "type": "tree", "size": 0},
        {"path": "src/main.py", "type": "blob", "size": 900},
        {"path": "tests", "type": "tree", "size": 0},
        {"path": "tests/test_main.py", "type": "blob", "size": 500},
        {"path": "tests/test_extra.py", "type": "blob", "size": 450},
        {"path": ".github/workflows/ci.yml", "type": "blob", "size": 340},
        {"path": "CONTRIBUTING.md", "type": "blob", "size": 500},
    ]
    if with_security:
        tree.append({"path": "SECURITY.md", "type": "blob", "size": 400})
        tree.append({"path": ".github/dependabot.yml", "type": "blob", "size": 220})

    return {
        "repo_data": {
            "name": "demo-app",
            "full_name": "acme/demo-app",
            "description": "Demo Python service for RepoLens API integration tests.",
            "language": "Python",
            "default_branch": "main",
            "private": False,
            "license": {"name": "MIT License", "spdx_id": "MIT"},
            "stargazers_count": 42,
            "forks_count": 5,
            "open_issues_count": 1,
            "updated_at": "2026-12-20T00:00:00Z",
        },
        "languages": {"Python": 12000},
        "tree": tree,
        "readme": EXCELLENT_README,
        "files": {
            "pyproject.toml": "[tool.pytest.ini_options]\n[tool.ruff]\n",
            ".github/workflows/ci.yml": "jobs:\n  test:\n    steps:\n      - run: pytest\n",
        },
        "releases": [{"tag_name": "v1.0.0"}],
    }


def test_health_endpoints(api_client) -> None:
    r1 = api_client.get("/health")
    assert r1.status_code == 200
    assert r1.json()["status"] == "ok"
    assert r1.json()["database"] == "ok"
    assert "x-request-id" in r1.headers

    r2 = api_client.get("/api/v1/health")
    assert r2.status_code == 200
    assert r2.json()["version"] == "1.0.0"


def test_invalid_url_returns_422_with_structured_error(api_client) -> None:
    resp = api_client.post("/api/v1/scans", json={"url": "https://evil.com/a/b"})
    assert resp.status_code == 422
    body = resp.json()
    assert body["error"]["code"] == "INVALID_REPOSITORY_URL"
    assert body["error"]["request_id"]


def test_full_scan_report_export_rescan_compare_and_delete(api_client) -> None:
    # 1st scan (without SECURITY.md & dependabot)
    attach_mock_github({"acme/demo-app": _mock_repo_bundle(with_security=False)})
    create1 = api_client.post(
        "/api/v1/scans?sync=true",
        json={"url": "https://github.com/acme/demo-app.git"},
    )
    assert create1.status_code == 202
    s1 = create1.json()
    assert s1["status"] == "completed"
    scan_id_1 = s1["scan_id"]

    # Fetch status & report
    status_resp = api_client.get(f"/api/v1/scans/{scan_id_1}")
    assert status_resp.status_code == 200
    assert status_resp.json()["overall_score"] is not None

    report_resp = api_client.get(f"/api/v1/reports/{scan_id_1}")
    assert report_resp.status_code == 200
    report = report_resp.json()
    assert report["repository"]["full_name"] == "acme/demo-app"
    assert len(report["categories"]) == 6
    assert len(report["findings"]) == 26

    # JSON & HTML exports
    json_dl = api_client.get(f"/api/v1/reports/{scan_id_1}/json")
    assert json_dl.status_code == 200
    assert "attachment" in json_dl.headers["content-disposition"]
    assert json_dl.json()["scan_id"] == scan_id_1

    html_dl = api_client.get(f"/api/v1/reports/{scan_id_1}/html")
    assert html_dl.status_code == 200
    assert "text/html" in html_dl.headers["content-type"]
    assert "acme/demo-app" in html_dl.text

    # 2nd scan via rescan (after adding SECURITY.md & dependabot -> higher score!)
    attach_mock_github({"acme/demo-app": _mock_repo_bundle(with_security=True)})
    rescan = api_client.post(f"/api/v1/scans/{scan_id_1}/rescan?sync=true")
    assert rescan.status_code == 202
    scan_id_2 = rescan.json()["scan_id"]
    assert scan_id_2 != scan_id_1

    # Compare scan 1 vs scan 2
    comp_resp = api_client.get(f"/api/v1/compare/{scan_id_1}/{scan_id_2}")
    assert comp_resp.status_code == 200
    comp = comp_resp.json()
    assert comp["same_repository"] is True
    assert comp["score_delta"] > 0
    newly_passed_ids = {item["rule_id"] for item in comp["newly_passed"]}
    assert "SEC-001" in newly_passed_ids
    assert "SEC-003" in newly_passed_ids

    # Repository history
    repo_hist = api_client.get("/api/v1/repositories/acme/demo-app")
    assert repo_hist.status_code == 200
    assert len(repo_hist.json()["scans"]) == 2

    # Delete history record
    del_resp = api_client.delete(f"/api/v1/history/{scan_id_1}")
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True

    # Deleted scan returns 404
    missing = api_client.get(f"/api/v1/reports/{scan_id_1}")
    assert missing.status_code == 404


def test_scan_404_repo_records_failed_status_gracefully(api_client) -> None:
    attach_mock_github({"acme/does-not-exist": {"repo_status": 404}})
    resp = api_client.post(
        "/api/v1/scans?sync=true",
        json={"url": "https://github.com/acme/does-not-exist"},
    )
    assert resp.status_code == 202
    body = resp.json()
    assert body["status"] == "failed"
    assert body["error_code"] == "REPOSITORY_NOT_FOUND"
    assert "not found or is private" in body["error_message"].lower()
