# RepoLens Architecture

RepoLens is implemented as a **modular monolith** with a clear separation between the TypeScript web client, the FastAPI REST API, the deterministic scanner engine, and the persistence layer.

## High-Level Flow

```
Browser / CLI
     │
     ▼ HTTPS (JSON / HTML)
FastAPI API (/api/v1)
  ├── Security Middleware (Request ID, CORS, Rate Limit, URL Validation)
  ├── Scan Orchestrator (9 live stages)
  │     ├── GitHub API Client (SSRF allowlisted to api.github.com, TTL cache, backoff)
  │     ├── Rule Engine (26 language-aware static rules across 6 categories)
  │     ├── Scoring Engine (Weighted 0-100 rubric + Not Evaluated normalization)
  │     └── Recommendation Engine (High / Medium / Low prioritized fixes)
  ├── Report Exporter (JSON + sanitized printable HTML)
  └── SQLAlchemy ORM + Alembic (SQLite dev / PostgreSQL prod)
```

## Key Design Decisions

1. **Read-Only API Analysis**: RepoLens never clones arbitrary repositories or runs repository scripts, tests, or Dockerfiles.
2. **Modular Rule Registry**: Every check implements `BaseRule` (`backend/app/scanner/rules/base.py`) with a stable ID (`DOC-001`, `TEST-001`, etc.), weight, severity, evidence list, and recommendation.
3. **Real Stage Progress**: The scan orchestrator updates the database at each real stage (`validating_repository` → `preparing_report`) so `/scan` reflects live progress without fabricated percentages.
4. **Database Portability**: SQLAlchemy 2.0 + Alembic migrations run seamlessly against SQLite locally and managed PostgreSQL in production.
