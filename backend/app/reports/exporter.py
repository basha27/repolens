"""JSON and sanitized printable HTML report generators."""

import json

from app.schemas import ReportResponse
from app.security import sanitize_html_text, sanitize_safe_url


def export_report_json(report: ReportResponse) -> str:
    """Serialize report to formatted JSON preserving findings and scoring versions."""
    payload = report.model_dump(mode="json")
    return json.dumps(payload, indent=2, sort_keys=False)


def _score_color(score: float | None) -> str:
    if score is None:
        return "#606B78"
    if score >= 80:
        return "#6E9E8B"
    if score >= 65:
        return "#5B82A6"
    if score >= 50:
        return "#C5A059"
    return "#B86B5E"


def _status_badge(status: str) -> tuple[str, str]:
    mapping = {
        "passed": ("Passed", "#6E9E8B"),
        "warning": ("Warning", "#C5A059"),
        "failed": ("Failed", "#B86B5E"),
        "not_evaluated": ("Not Evaluated", "#606B78"),
    }
    return mapping.get(status, (status, "#606B78"))


def export_report_html(report: ReportResponse) -> str:
    """Generate a self-contained, sanitized, printable HTML repository health report."""
    repo = report.repository
    full_name = sanitize_html_text(repo.full_name)
    description = sanitize_html_text(repo.description or "No repository description provided.")
    repo_url = sanitize_safe_url(repo.url)
    primary_lang = sanitize_html_text(repo.primary_language or "Not detected")
    default_branch = sanitize_html_text(repo.default_branch or "—")
    scanned_at = sanitize_html_text(report.scanned_at.strftime("%Y-%m-%d %H:%M UTC"))
    overall_color = _score_color(report.overall_score)

    categories_html = []
    for cat in report.categories:
        c_score = f"{cat.score:.1f}/100" if cat.score is not None else "N/A"
        c_color = _score_color(cat.score)
        bar_width = min(100, max(0, cat.score or 0))
        categories_html.append(
            f"""
            <div class="card">
              <div class="cat-header">
                <div>
                  <div class="cat-title">{sanitize_html_text(cat.label)}</div>
                  <div class="muted">Weight: {cat.weight:.0f}%</div>
                </div>
                <div class="mono cat-score" style="color:{c_color}">{c_score}</div>
              </div>
              <div class="bar-track"><div class="bar-fill" style="width:{bar_width}%;background:{c_color}"></div></div>
              <div class="cat-meta">
                <span>Passed: {cat.passed_count}</span>
                <span>Warning: {cat.warning_count}</span>
                <span>Failed: {cat.failed_count}</span>
                <span>Not Evaluated: {cat.not_evaluated_count}</span>
              </div>
              <p class="small muted">{sanitize_html_text(cat.explanation)}</p>
            </div>
            """
        )

    recs_html = []
    for rec in report.recommendations:
        prio_color = (
            "#B86B5E"
            if rec.priority == "high"
            else "#C5A059"
            if rec.priority == "medium"
            else "#5B82A6"
        )
        evidence_list = "".join(f"<li>{sanitize_html_text(ev)}</li>" for ev in rec.evidence)
        recs_html.append(
            f"""
            <div class="card rec-card">
              <div class="rec-header">
                <span class="badge" style="border-color:{prio_color};color:{prio_color}">{sanitize_html_text(rec.priority.upper())} PRIORITY</span>
                <span class="mono muted">{sanitize_html_text(rec.rule_id)} · {sanitize_html_text(rec.category_label)}</span>
              </div>
              <h3>{sanitize_html_text(rec.title)}</h3>
              <p><strong>Issue:</strong> {sanitize_html_text(rec.problem)}</p>
              <p><strong>Why it matters:</strong> {sanitize_html_text(rec.why_it_matters)}</p>
              <p><strong>Suggested fix:</strong> {sanitize_html_text(rec.suggested_fix)}</p>
              {f'<ul class="evidence">{evidence_list}</ul>' if evidence_list else ''}
            </div>
            """
        )

    findings_rows = []
    for f in report.findings:
        st_label, st_color = _status_badge(f.status)
        ev_text = "; ".join(f.evidence) if f.evidence else "—"
        findings_rows.append(
            f"""
            <tr>
              <td class="mono">{sanitize_html_text(f.rule_id)}</td>
              <td>
                <strong>{sanitize_html_text(f.rule_name)}</strong>
                <div class="small muted">{sanitize_html_text(f.explanation)}</div>
              </td>
              <td>{sanitize_html_text(f.category_label)}</td>
              <td><span class="badge" style="border-color:{st_color};color:{st_color}">{st_label}</span></td>
              <td class="mono">{sanitize_html_text(f.severity)}</td>
              <td class="small muted">{sanitize_html_text(ev_text)}</td>
            </tr>
            """
        )

    limitations_html = ""
    if report.limitations:
        lim_items = "".join(f"<li>{sanitize_html_text(lim)}</li>" for lim in report.limitations)
        limitations_html = f'<div class="notice"><strong>Scan Limitations:</strong><ul>{lim_items}</ul></div>'

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>RepoLens Report — {full_name}</title>
  <style>
    :root {{
      --bg: #0A1018;
      --bg2: #0F1722;
      --card: #131E2C;
      --elevated: #1A283A;
      --border: #2B3D54;
      --text: #EFECE4;
      --muted: #B4B9C2;
      --meta: #788290;
      --platinum: #D6CEBC;
      --sapphire: #5B82A6;
    }}
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.55;
      padding: 32px 20px;
    }}
    .container {{ max-width: 1080px; margin: 0 auto; }}
    .header {{
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start;
      gap: 20px; padding-bottom: 20px; border-bottom: 1px solid var(--border); margin-bottom: 24px;
    }}
    .brand {{ font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--platinum); font-weight: 600; }}
    h1 {{ margin: 6px 0 8px; font-size: 28px; }}
    h2 {{ margin: 32px 0 14px; font-size: 20px; border-bottom: 1px solid var(--border); padding-bottom: 8px; }}
    h3 {{ margin: 8px 0; font-size: 16px; }}
    a {{ color: var(--sapphire); text-decoration: none; }}
    .mono {{ font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }}
    .muted {{ color: var(--muted); }}
    .small {{ font-size: 13px; }}
    .meta-row {{ display: flex; flex-wrap: wrap; gap: 14px; font-size: 13px; color: var(--meta); margin-top: 10px; }}
    .score-box {{
      background: var(--card); border: 1px solid var(--border); border-radius: 12px;
      padding: 18px 24px; min-width: 220px; text-align: center;
      box-shadow: inset 0 1px 0 rgba(214, 206, 188, 0.12);
    }}
    .score-val {{ font-size: 42px; font-weight: 700; color: {overall_color}; line-height: 1.1; }}
    .grade-pill {{
      display: inline-block; margin-top: 6px; padding: 3px 10px; border-radius: 6px;
      border: 1px solid rgba(214, 206, 188, 0.4); color: {overall_color}; font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; font-weight: 600;
    }}
    .grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; }}
    .card {{
      background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 16px;
    }}
    .cat-header {{ display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 10px; }}
    .cat-title {{ font-weight: 600; font-size: 15px; }}
    .cat-score {{ font-weight: 700; font-size: 16px; }}
    .bar-track {{ height: 6px; background: var(--elevated); border-radius: 999px; overflow: hidden; margin-bottom: 10px; }}
    .bar-fill {{ height: 100%; border-radius: 999px; }}
    .cat-meta {{ display: flex; flex-wrap: wrap; gap: 10px; font-size: 12px; color: var(--meta); }}
    .badge {{
      display: inline-block; padding: 2px 8px; border-radius: 4px; border: 1px solid var(--border);
      font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 10px; text-transform: uppercase;
      letter-spacing: 0.08em; font-weight: 600; white-space: nowrap;
    }}
    .rec-card {{ margin-bottom: 12px; }}
    .rec-header {{ display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }}
    .evidence {{ margin: 8px 0 0; padding-left: 18px; font-size: 13px; color: var(--muted); }}
    .notice {{
      background: var(--bg2); border: 1px solid var(--border); border-left: 3px solid var(--platinum);
      border-radius: 8px; padding: 12px 16px; margin: 16px 0; font-size: 13px; color: var(--muted);
    }}
    table {{ width: 100%; border-collapse: collapse; font-size: 13px; background: var(--card); border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }}
    th, td {{ text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--border); vertical-align: top; }}
    th {{ background: var(--bg2); color: var(--meta); font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; font-weight: 600; }}
    footer {{ margin-top: 36px; padding-top: 16px; border-top: 1px solid var(--border); font-size: 12px; color: var(--meta); display: flex; justify-content: space-between; flex-wrap: wrap; gap: 12px; }}
    @media print {{
      body {{ background: #F7F5EF; color: #0F1722; padding: 12px; }}
      .card, .score-box, table, .notice {{ background: #F7F5EF; border-color: #C7C2B5; color: #0F1722; }}
      th {{ background: #ECE8DD; color: #2B3D54; }}
      .muted {{ color: #4A5564; }}
      a {{ color: #365778; }}
    }}
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <div class="brand">RepoLens Repository Health Report</div>
        <h1>{full_name}</h1>
        <p class="muted">{description}</p>
        <div class="meta-row">
          <span>URL: <a href="{repo_url}" target="_blank" rel="noopener noreferrer">{repo_url}</a></span>
          <span>Language: <strong>{primary_lang}</strong></span>
          <span>Branch: <span class="mono">{default_branch}</span></span>
          <span>Scanned: <span class="mono">{scanned_at}</span></span>
        </div>
      </div>
      <div class="score-box">
        <div class="small muted">Overall Health Score</div>
        <div class="score-val mono">{report.overall_score:.1f}</div>
        <div class="grade-pill">Grade {sanitize_html_text(report.grade)} · {sanitize_html_text(report.health_label)}</div>
      </div>
    </div>

    <div class="notice">
      {sanitize_html_text(report.disclaimer)}
    </div>
    {limitations_html}

    <h2>Category Breakdown</h2>
    <div class="grid">
      {''.join(categories_html)}
    </div>

    <h2>Prioritized Recommendations ({len(report.recommendations)})</h2>
    {''.join(recs_html) if recs_html else '<div class="card muted">No high-priority gaps identified by the current ruleset.</div>'}

    <h2>All Checks ({len(report.findings)})</h2>
    <table>
      <thead>
        <tr>
          <th>Rule</th>
          <th>Check</th>
          <th>Category</th>
          <th>Status</th>
          <th>Severity</th>
          <th>Evidence</th>
        </tr>
      </thead>
      <tbody>
        {''.join(findings_rows)}
      </tbody>
    </table>

    <footer>
      <span>Generated by RepoLens v{sanitize_html_text(report.scanner_version)} (Rubric v{sanitize_html_text(report.rubric_version)})</span>
      <span class="mono">Scan ID: {sanitize_html_text(report.scan_id)}</span>
    </footer>
  </div>
</body>
</html>
"""
