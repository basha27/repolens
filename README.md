<p align="center">
  <img src="frontend/public/logo.svg" alt="RepoLens Logo" width="240" />
</p>

<h3 align="center">See your repository through a better lens.</h3>

<p align="center">
  Open-source repository health analyzer that evaluates documentation, testing, maintainability, project structure, collaboration readiness, and dependency hygiene for public GitHub repositories.
</p>

<p align="center">
  <a href="https://repolens-app.netlify.app"><img src="https://img.shields.io/badge/Live%20Demo-repolens--app.netlify.app-8B5CF6.svg" alt="Live Demo" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-34D399.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/python-3.11%2B-22D3EE.svg" alt="Python 3.11+" />
  <img src="https://img.shields.io/badge/react-19%20%2B%20TypeScript-34D399.svg" alt="React 19 + TypeScript" />
  <img src="https://img.shields.io/badge/rules-26%20checks-FBBF24.svg" alt="26 Rules" />
</p>

<p align="center">
  <strong>Live Application:</strong> <a href="https://repolens-app.netlify.app">https://repolens-app.netlify.app</a>
</p>

---

## 1. Introduction

**RepoLens** helps developers, students, open-source maintainers, and engineering teams measure how understandable, maintainable, and contributor-ready their public GitHub repositories are.

Paste a GitHub repository URL and RepoLens inspects it read-only through GitHub's REST API—producing an evidence-backed 0–100 health score, category breakdowns, prioritized recommendations, downloadable JSON and printable HTML reports, and scan-over-scan comparisons.

## 2. The Problem

Many repositories contain strong software but miss the engineering practices that make projects accessible and trustworthy to other developers: thin or missing READMEs, unclear setup steps, absent tests or CI pipelines, missing licenses, no contribution templates, or tracked cache files. RepoLens detects these measurable practices automatically, cites concrete evidence, and explains what to improve next.

## 3. Features

- **26 Language-Aware Rules Across 6 Pillars**: Documentation (25%), Testing & CI (20%), Project Structure (15%), Maintainability (15%), Collaboration Readiness (15%), and Security & Dependency Hygiene (10%).
- **Transparent, Deterministic Scoring**: Explicit rule weights, grade bands (`A`–`F`), and fair `Not Evaluated` normalization so inapplicable checks neither inflate nor penalize scores.
- **Prioritized Actionable Recommendations**: Sorted High → Medium → Low with evidence, rationale, and suggested fixes.
- **Real-Time 9-Stage Scan Progress**: Live polling against real backend scan stages—never fabricated progress bars.
- **Report Exports**: Formatted JSON (preserving scanner & rubric versions) and self-contained, HTML-sanitized printable HTML reports.
- **Scan History & Comparison**: Track repository progress across rescans with score deltas, newly passed checks, and regressions.
- **Built-In CLI**: Run `repolens analyze`, `repolens report`, and `repolens compare` directly from your terminal.

## 4. Screenshots

### Landing Page
![RepoLens Landing Page](docs/screenshots/landing-page.png)

### Live Repository Health Report (`pallets/flask`)
![RepoLens Health Report Dashboard](docs/screenshots/health-report.png)

## 5. Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Recharts, Lucide Icons, Vitest + React Testing Library
- **Backend**: Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, Async HTTPX, Pytest, Ruff
- **Database**: SQLite (local development) / PostgreSQL (production)
- **Infrastructure**: Docker, Docker Compose, GitHub Actions CI, Render / Netlify / Vercel configs

## 6. Architecture

RepoLens uses a modular monolith design separating API transport, allowlisted GitHub API access, deterministic rule evaluation, scoring, recommendations, and persistence. See [docs/architecture.md](docs/architecture.md) for details.

## 7. Quick Start (Local Development)

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Visit `http://localhost:5173` (Vite proxies `/api` and `/health` to `http://localhost:8000`).

### Docker Compose

```bash
cp .env.example .env
docker compose up --build
```

## 8. Environment Variables

Copy `.env.example` to `.env` (never commit `.env`):

| Variable | Default | Description |
| --- | --- | --- |
| `REPOLENS_ENV` | `development` | Environment label (`development` / `production`) |
| `REPOLENS_DATABASE_URL` | `sqlite:///./repolens.db` | SQLAlchemy DB URL (PostgreSQL in production) |
| `REPOLENS_CORS_ORIGINS` | `http://localhost:5173` | Comma-separated allowed frontend origins |
| `GITHUB_TOKEN` | _(empty)_ | Optional GitHub token raising API rate limit from 60 to 5,000 req/hr |
| `REPOLENS_RATE_LIMIT_REQUESTS` | `30` | Max scan requests per client per window |
| `REPOLENS_GITHUB_CACHE_TTL_SECONDS` | `300` | In-memory GitHub GET cache duration |
| `VITE_API_BASE_URL` | `http://localhost:8000` | Backend API base URL for frontend builds |

## 9. API & CLI Usage

### REST API

```bash
# Start a synchronous scan
curl -X POST "http://localhost:8000/api/v1/scans?sync=true" \
  -H "Content-Type: application/json" \
  -d '{"url": "https://github.com/pallets/flask"}'

# Fetch full report
curl "http://localhost:8000/api/v1/reports/<scan_id>"
```

Full API documentation: [docs/api-reference.md](docs/api-reference.md)

### CLI

```bash
pip install -e ./backend
repolens analyze https://github.com/pallets/flask
repolens analyze https://github.com/pallets/flask --format html -o report.html
```

Full CLI documentation: [docs/cli.md](docs/cli.md)

## 10. Example Scan Output (`pallets/flask`)

```text
Overall Health Score: 82.5/100 (Grade B — Good)
  - Documentation                  90.0/100  (weight 25%)
  - Testing & CI                   87.5/100  (weight 20%)
  - Project Structure             100.0/100  (weight 15%)
  - Maintainability               100.0/100  (weight 15%)
  - Collaboration Readiness        66.7/100  (weight 15%)
  - Security & Dependency Hygiene  25.0/100  (weight 10%)
```

## 11. Scoring Methodology

RepoLens evaluates 26 rules weighted to 100 points across 6 categories. Full rubric and normalization rules are documented in [docs/scoring-methodology.md](docs/scoring-methodology.md).

## 12. Limitations

> RepoLens health score is based on repository practices detected by its current ruleset. It is not a measure of code correctness, production readiness, or security certification.

RepoLens is **not** a replacement for code review, a bug-free guarantee, or a vulnerability/penetration audit. It analyzes public GitHub repositories only and communicates truncated GitHub trees or unevaluated checks transparently.

## 13. Security

- Strict HTTPS `github.com` repository root URL validation
- SSRF allowlist restricting outbound API calls strictly to `api.github.com`
- Zero cloning or execution of untrusted repository code
- Escaped HTML output in exported reports and token redaction in logs

See [SECURITY.md](SECURITY.md) for responsible vulnerability disclosure.

## 14. Deployment

Production deployment blueprints for **Render** (`render.yaml`), **Netlify** (`netlify.toml`), **Vercel** (`frontend/vercel.json`), and **Docker Compose** (`docker-compose.yml`) are documented in [docs/deployment.md](docs/deployment.md).

## 15. Contributing & Roadmap

- Contributions are welcome—read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- Product roadmap: [docs/roadmap.md](docs/roadmap.md).

## 16. License

Released under the [MIT License](LICENSE).
