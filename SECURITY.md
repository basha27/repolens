# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 1.0.x   | Yes       |

## Security Design Principles

RepoLens is engineered around read-only public repository inspection:

- **Strict URL Validation**: Only HTTPS `https://github.com/owner/repository` root URLs are accepted.
- **SSRF Protection**: Outbound API requests are allowlisted strictly to `https://api.github.com`.
- **Zero Untrusted Execution**: RepoLens never executes repository code, setup scripts, Dockerfiles, or tests from scanned repositories.
- **Safe Output Encoding**: All untrusted repository metadata is HTML-escaped in exported HTML reports.
- **No Credential Exposure**: Optional server `GITHUB_TOKEN` values are redacted in structured logs and never returned in API responses.

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

Instead, use GitHub's **Private Vulnerability Reporting** feature on the `basha27/repolens` repository Security tab ("Report a vulnerability") with:

- A clear description of the vulnerability and potential impact
- Steps to reproduce or proof-of-concept details
- Affected version and environment details

Maintainers will acknowledge receipt within 72 hours and coordinate a fix and disclosure timeline.
