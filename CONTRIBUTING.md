# Contributing to RepoLens

Thank you for your interest in improving **RepoLens**! Every bug report, documentation improvement, language-aware scanner rule, and UI enhancement helps make open-source repositories healthier.

## Code of Conduct

All contributors and community members are expected to follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## Local Development Setup

### Prerequisites

- Python 3.11+ (3.12 recommended)
- Node.js 20+ and npm 10+

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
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

Open `http://localhost:5173`. Vite proxies `/api` and `/health` to `http://localhost:8000`.

## Running Tests & Linting

Before opening a pull request, verify all checks pass:

```bash
# Backend
cd backend
ruff check app cli alembic ../tests/backend
pytest -v

# Frontend
cd frontend
npm run lint
npm test
npm run build
```

## Guidelines for New Scanner Rules

1. **Deterministic & Evidence-Based**: Every rule must produce reproducible results and cite concrete evidence (file paths, counts, matched headings).
2. **Language-Aware**: Do not assume every repository is Python or JavaScript. Support multiple ecosystems or mark inapplicable checks as `not_evaluated`.
3. **Never Reward Empty Files**: Always validate non-empty content or meaningful file size.
4. **Read-Only & Safe**: Never clone arbitrary repositories, execute repository scripts, or fetch non-allowlisted URLs.
5. **Unit Tested**: Add mocked fixture tests in `tests/backend/` covering pass, warning, fail, and edge cases.

## Submitting Pull Requests

1. Fork the repository and create a feature branch (`git checkout -b feat/your-change`).
2. Keep commits focused with clear, descriptive messages.
3. Fill out the pull request checklist completely.
4. Ensure GitHub Actions CI passes on your branch.
