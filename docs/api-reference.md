# RepoLens REST API Reference

Base URL: `/api/v1`  
Interactive Swagger UI: `/api/docs`

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Root health check including DB connectivity and versions |
| `GET` | `/api/v1/health` | Versioned health check |
| `POST` | `/api/v1/scans` | Start a new scan (`{"url": "https://github.com/owner/repo"}`); supports `?sync=true` |
| `GET` | `/api/v1/scans/{scan_id}` | Poll live scan status, stage progress, and error details |
| `POST` | `/api/v1/scans/{scan_id}/rescan` | Start a fresh scan for the same repository |
| `GET` | `/api/v1/reports/{scan_id}` | Fetch the complete structured health report |
| `GET` | `/api/v1/reports/{scan_id}/json` | Download formatted JSON report attachment |
| `GET` | `/api/v1/reports/{scan_id}/html` | Download self-contained, sanitized printable HTML report |
| `GET` | `/api/v1/repositories/{owner}/{repo}` | Fetch repository metadata and past scan summaries |
| `GET` | `/api/v1/history` | List recent scan summaries |
| `DELETE` | `/api/v1/history/{scan_id}` | Delete an individual scan record |
| `GET` | `/api/v1/compare/{scan_id_1}/{scan_id_2}` | Compare two completed scans (`?allow_different_repos=true` optional) |

## Error Envelope

All errors return a consistent JSON structure without raw stack traces:

```json
{
  "error": {
    "code": "INVALID_REPOSITORY_URL",
    "message": "Only github.com repository URLs are supported.",
    "request_id": "req_a1b2c3d4e5f6"
  }
}
```
