# Changelog

All notable changes to RepoLens will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-27

### Added

- **Modular FastAPI Backend (`/api/v1`)**:
  - Strict HTTPS GitHub repository root URL validation and SSRF host allowlisting (`api.github.com`).
  - Async GitHub REST API client with bounded retries, exponential backoff, in-memory TTL caching, and graceful rate-limit/404/409/timeout handling.
  - 26 deterministic, language-aware repository quality rules across 6 weighted categories (Documentation 25, Testing & CI 20, Project Structure 15, Maintainability 15, Collaboration Readiness 15, Security & Dependency Hygiene 10).
  - Transparent scoring engine with `not_evaluated` normalization, grade bands (A–F), and explicit scope disclaimers.
  - Prioritized recommendation engine (High / Medium / Low) with evidence and actionable remediation guidance.
  - JSON and sanitized printable HTML report exporters.
  - SQLAlchemy ORM models (`repositories`, `scans`, `findings`) with Alembic migrations supporting SQLite and PostgreSQL.
  - Scan comparison API (`/api/v1/compare/{scan_id_1}/{scan_id_2}`) tracking improvements and regressions.
  - Structured JSON logging with token redaction and per-IP sliding-window rate limiting.
- **React + TypeScript + Tailwind Frontend**:
  - Landing page with live GitHub URL validation, sample health preview, capabilities overview, and developer workflow guide.
  - Live stage-backed Scan Experience page (`/scan`) with real backend polling and failure recovery.
  - Repository Health Report dashboard (`/report/{scan_id}`) featuring animated circular score ring, Recharts category chart, expandable category cards, prioritized recommendations, multi-dimensional check filters, JSON/HTML export, rescan, and shareable links.
  - Scan History (`/history`) with browser-local caching, server record deletion, privacy notice, and side-by-side Scan Comparison (`/compare/{id1}/{id2}`).
  - Searchable Documentation portal (`/docs`).
- **RepoLens CLI**:
  - `repolens analyze`, `repolens report`, `repolens compare`, and `repolens version` commands with terminal, JSON, and HTML output.
- **Testing & CI**:
  - 51 backend unit & API integration tests covering 7 mocked repository archetypes (Python, Java, JS/TS, Empty, Excellent Docs, Poor Docs, Unusual Structure).
  - Frontend Vitest + React Testing Library tests and TypeScript type checks.
  - GitHub Actions CI workflow (`.github/workflows/ci.yml`), Dockerfiles, and `docker-compose.yml`.
