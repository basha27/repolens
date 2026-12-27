"""Shared Pytest fixtures for RepoLens backend tests."""

import base64
import json
from collections.abc import Generator

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.v1 import scan_rate_limiter
from app.config import Settings
from app.database import Base, get_db
from app.github_client import GitHubAPIClient
from app.main import app


def _b64(text: str) -> str:
    return base64.b64encode(text.encode("utf-8")).decode("ascii")


def build_mock_github_transport(repo_map: dict[str, dict]) -> httpx.MockTransport:
    """Create an httpx.MockTransport serving mocked GitHub REST API endpoints."""

    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        for key, spec in repo_map.items():
            prefix = f"/repos/{key}"
            if path == prefix:
                status = spec.get("repo_status", 200)
                if status != 200:
                    return httpx.Response(status, json=spec.get("repo_error", {"message": "Error"}), headers=spec.get("headers", {}))
                return httpx.Response(200, json=spec["repo_data"])
            if path == f"{prefix}/languages":
                return httpx.Response(200, json=spec.get("languages", {}))
            if path == f"{prefix}/releases":
                return httpx.Response(200, json=spec.get("releases", []))
            if path.startswith(f"{prefix}/git/trees/"):
                tree_status = spec.get("tree_status", 200)
                if tree_status != 200:
                    return httpx.Response(tree_status, json={"message": "Git Repository is empty."})
                return httpx.Response(
                    200,
                    json={
                        "tree": spec.get("tree", []),
                        "truncated": spec.get("truncated", False),
                    },
                )
            if path == f"{prefix}/readme":
                readme = spec.get("readme")
                if readme is None:
                    return httpx.Response(404, json={"message": "Not Found"})
                return httpx.Response(
                    200,
                    json={
                        "path": "README.md",
                        "encoding": "base64",
                        "content": _b64(readme),
                    },
                )
            if path.startswith(f"{prefix}/contents/"):
                rel = path[len(f"{prefix}/contents/"):]
                files = spec.get("files", {})
                if rel in files:
                    text = files[rel]
                    return httpx.Response(
                        200,
                        json={
                            "type": "file",
                            "path": rel,
                            "size": len(text),
                            "encoding": "base64",
                            "content": _b64(text),
                        },
                    )
                return httpx.Response(404, json={"message": "Not Found"})

        return httpx.Response(404, json={"message": f"Mock route not found: {path}"})

    return httpx.MockTransport(handler)


@pytest.fixture()
def db_session_factory():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    Base.metadata.create_all(bind=engine)
    factory = sessionmaker(bind=engine, autocommit=False, autoflush=False, expire_on_commit=False)
    yield factory
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.fixture()
def api_client(db_session_factory) -> Generator[TestClient, None, None]:
    scan_rate_limiter.reset()

    def override_get_db() -> Generator[Session, None, None]:
        db = db_session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.state.session_factory = db_session_factory
    app.state.github_client_factory = None

    with TestClient(app) as client:
        yield client

    app.dependency_overrides.clear()
    app.state.session_factory = None
    app.state.github_client_factory = None


def attach_mock_github(repo_map: dict[str, dict]) -> None:
    transport = build_mock_github_transport(repo_map)
    settings = Settings(REPOLENS_GITHUB_CACHE_TTL_SECONDS=0)
    app.state.github_client_factory = lambda: GitHubAPIClient(settings=settings, transport=transport)


def load_json_body(resp) -> dict:
    return json.loads(resp.text)
