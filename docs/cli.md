# RepoLens CLI Guide

RepoLens ships with a Python CLI built on the exact same scanner, rubric, and report exporter used by the web platform.

## Installation

```bash
cd backend
pip install -e .
```

## Commands

```bash
# Show CLI, scanner, and rubric versions
repolens version

# Analyze a public GitHub repository and display a terminal summary
repolens analyze https://github.com/pallets/flask

# Save a JSON report
repolens analyze https://github.com/pallets/flask --format json --output flask-report.json

# Render a saved JSON report as printable HTML
repolens report flask-report.json --format html --output flask-report.html

# Compare two saved reports
repolens compare before.json after.json

# Optional CI threshold check (exits with code 2 if score < threshold)
repolens analyze https://github.com/owner/repo --min-score 75
```
