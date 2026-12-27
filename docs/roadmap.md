# RepoLens Product Roadmap

RepoLens is architected as a modular platform to support progressive expansion:

- **Stage 1 — Repository Health Analyzer (v1.0.0 — Completed)**
  - Public GitHub repository scanning via REST API
  - 26 language-aware rules across 6 weighted categories
  - Interactive React/TypeScript dashboard, JSON & printable HTML export, scan history, and side-by-side comparison
- **Stage 2 — RepoLens CLI (v1.0.0 — Included)**
  - Terminal analysis (`analyze`, `report`, `compare`, `version`), JSON/HTML export, optional `--min-score` threshold
- **Stage 3 — Reusable GitHub Action (Planned)**
  - Native workflow action with PR summary comments, report artifacts, and opt-in strict thresholds
- **Stage 4 — Repository Trends & Scheduled Monitoring (Planned)**
  - Longitudinal health charts and regression alerts across releases
- **Stage 5 — Multi-Repository & Organization Dashboards (Planned)**
  - Portfolio-wide standards, team quality benchmarks, and cross-repo filtering
- **Stage 6 — Expanded Ecosystem Rules & Custom Rubrics (Planned)**
  - Configurable rule weights, language-specific profiles, and optional opt-in AI guidance grounded strictly in verified scanner findings
