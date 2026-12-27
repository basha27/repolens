import type { Config, Context } from '@netlify/functions';
import { getStore } from '@netlify/blobs';
import type {
  CategoryDelta,
  FindingTransition,
  ReportResponse,
  ScanComparisonResponse,
  ScanStatusResponse,
  ScanSummaryItem,
} from '../../src/types/repolens';
import {
  APP_VERSION,
  RUBRIC_VERSION,
  SCANNER_VERSION,
  ScannerApiError,
  generateScanId,
  renderHtmlReport,
  runLiveGitHubScan,
} from './scanner';
import { validateGitHubRepoUrl } from '../../src/lib/urlValidation';

interface StoredRecord {
  status: ScanStatusResponse;
  report: ReportResponse | null;
}

const memoryFallback = new Map<string, StoredRecord>();

function getScanStore() {
  try {
    return getStore({ name: 'repolens-scans-v1', consistency: 'strong' });
  } catch {
    return null;
  }
}

async function saveRecord(scanId: string, record: StoredRecord): Promise<void> {
  memoryFallback.set(scanId, record);
  const store = getScanStore();
  if (store) {
    await store.setJSON(scanId, record);
  }
}

async function loadRecord(scanId: string): Promise<StoredRecord | null> {
  const store = getScanStore();
  if (store) {
    const data = await store.get(scanId, { type: 'json' });
    if (data) return data as StoredRecord;
  }
  return memoryFallback.get(scanId) ?? null;
}

async function deleteRecord(scanId: string): Promise<boolean> {
  const existing = await loadRecord(scanId);
  memoryFallback.delete(scanId);
  const store = getScanStore();
  if (store) {
    await store.delete(scanId);
  }
  return existing !== null;
}

async function listRecords(limit = 30): Promise<ScanSummaryItem[]> {
  const summaries: ScanSummaryItem[] = [];
  const store = getScanStore();
  if (store) {
    const { blobs } = await store.list();
    const recent = blobs.slice(0, 60);
    const loaded = await Promise.all(
      recent.map((b) => store.get(b.key, { type: 'json' }).catch(() => null))
    );
    for (const item of loaded) {
      if (!item) continue;
      const rec = item as StoredRecord;
      summaries.push(toSummary(rec.status));
    }
  } else {
    for (const rec of memoryFallback.values()) {
      summaries.push(toSummary(rec.status));
    }
  }
  return summaries
    .sort((a, b) => new Date(b.scanned_at).getTime() - new Date(a.scanned_at).getTime())
    .slice(0, limit);
}

function toSummary(s: ScanStatusResponse): ScanSummaryItem {
  return {
    scan_id: s.scan_id,
    owner: s.owner,
    repo: s.repo,
    full_name: `${s.owner}/${s.repo}`,
    repository_url: s.repository_url,
    status: s.status,
    overall_score: s.overall_score,
    grade: s.grade,
    health_label: s.health_label,
    scanned_at: s.started_at,
    duration_ms: s.duration_ms,
  };
}

function jsonResponse(body: unknown, status = 200, requestId?: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      ...(requestId ? { 'x-request-id': requestId } : {}),
    },
  });
}

function errorResponse(code: string, message: string, status: number, requestId: string): Response {
  return jsonResponse({ error: { code, message, request_id: requestId } }, status, requestId);
}

async function executeAndStore(url: string, token?: string): Promise<ScanStatusResponse> {
  const parsed = validateGitHubRepoUrl(url);
  if (!parsed.valid || !parsed.owner || !parsed.repo || !parsed.canonicalUrl) {
    throw new ScannerApiError('INVALID_REPOSITORY_URL', parsed.error || 'Invalid GitHub repository URL.', 422);
  }

  const startedAt = new Date().toISOString();
  try {
    const report = await runLiveGitHubScan(parsed.canonicalUrl, token);
    const status: ScanStatusResponse = {
      scan_id: report.scan_id,
      repository_url: parsed.canonicalUrl,
      owner: parsed.owner,
      repo: parsed.repo,
      status: 'completed',
      current_stage: 'preparing_report',
      current_stage_label: 'Preparing report',
      stage_index: 9,
      total_stages: 9,
      started_at: startedAt,
      completed_at: report.completed_at,
      duration_ms: report.duration_ms,
      overall_score: report.overall_score,
      grade: report.grade,
      health_label: report.health_label,
      error_code: null,
      error_message: null,
    };
    await saveRecord(report.scan_id, { status, report });
    return status;
  } catch (err) {
    const apiErr = err instanceof ScannerApiError
      ? err
      : new ScannerApiError('INTERNAL_SCAN_ERROR', 'An unexpected error occurred while analyzing the repository.', 500);
    if (apiErr.status === 422) throw apiErr;

    const failedId = generateScanId();
    const status: ScanStatusResponse = {
      scan_id: failedId,
      repository_url: parsed.canonicalUrl,
      owner: parsed.owner,
      repo: parsed.repo,
      status: 'failed',
      current_stage: 'fetching_metadata',
      current_stage_label: 'Fetching repository metadata',
      stage_index: 2,
      total_stages: 9,
      started_at: startedAt,
      completed_at: new Date().toISOString(),
      duration_ms: 0,
      overall_score: null,
      grade: null,
      health_label: null,
      error_code: apiErr.code,
      error_message: apiErr.message,
    };
    await saveRecord(failedId, { status, report: null });
    return status;
  }
}

export default async (req: Request, context: Context): Promise<Response> => {
  const requestId = context.requestId || `req_${Date.now().toString(36)}`;
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method.toUpperCase();
  const token = Netlify.env.get('GITHUB_TOKEN');

  try {
    // Health endpoints
    if (method === 'GET' && (path === '/health' || path === '/api/v1/health')) {
      return jsonResponse(
        {
          status: 'ok',
          service: 'repolens-api',
          version: APP_VERSION,
          scanner_version: SCANNER_VERSION,
          rubric_version: RUBRIC_VERSION,
          database: 'ok',
          timestamp: new Date().toISOString(),
        },
        200,
        requestId
      );
    }

    // POST /api/v1/scans
    if (method === 'POST' && path === '/api/v1/scans') {
      const body = (await req.json().catch(() => null)) as { url?: string } | null;
      if (!body || typeof body.url !== 'string') {
        return errorResponse('VALIDATION_ERROR', 'Request body must include a valid "url" string.', 422, requestId);
      }
      const status = await executeAndStore(body.url, token);
      return jsonResponse(status, 202, requestId);
    }

    // GET /api/v1/history
    if (method === 'GET' && path === '/api/v1/history') {
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 30)));
      const items = await listRecords(limit);
      return jsonResponse(items, 200, requestId);
    }

    // DELETE /api/v1/history/:scanId
    const delMatch = path.match(/^\/api\/v1\/history\/([^/]+)$/);
    if (method === 'DELETE' && delMatch) {
      const scanId = decodeURIComponent(delMatch[1]);
      const deleted = await deleteRecord(scanId);
      if (!deleted) return errorResponse('SCAN_NOT_FOUND', `Scan '${scanId}' was not found.`, 404, requestId);
      return jsonResponse({ deleted: true, scan_id: scanId }, 200, requestId);
    }

    // POST /api/v1/scans/:scanId/rescan
    const rescanMatch = path.match(/^\/api\/v1\/scans\/([^/]+)\/rescan$/);
    if (method === 'POST' && rescanMatch) {
      const scanId = decodeURIComponent(rescanMatch[1]);
      const existing = await loadRecord(scanId);
      if (!existing) return errorResponse('SCAN_NOT_FOUND', `Scan '${scanId}' was not found.`, 404, requestId);
      const next = await executeAndStore(existing.status.repository_url, token);
      return jsonResponse(next, 202, requestId);
    }

    // GET /api/v1/scans/:scanId
    const scanMatch = path.match(/^\/api\/v1\/scans\/([^/]+)$/);
    if (method === 'GET' && scanMatch) {
      const scanId = decodeURIComponent(scanMatch[1]);
      const existing = await loadRecord(scanId);
      if (!existing) return errorResponse('SCAN_NOT_FOUND', `Scan '${scanId}' was not found.`, 404, requestId);
      return jsonResponse(existing.status, 200, requestId);
    }

    // GET /api/v1/reports/:scanId/(json|html)
    const exportMatch = path.match(/^\/api\/v1\/reports\/([^/]+)\/(json|html)$/);
    if (method === 'GET' && exportMatch) {
      const scanId = decodeURIComponent(exportMatch[1]);
      const fmt = exportMatch[2];
      const existing = await loadRecord(scanId);
      if (!existing) return errorResponse('REPORT_NOT_FOUND', `Report '${scanId}' was not found.`, 404, requestId);
      if (!existing.report) return errorResponse('SCAN_NOT_COMPLETED', `Scan '${scanId}' did not complete.`, 409, requestId);

      const safeBase = `repolens-${existing.status.owner}-${existing.status.repo}-${scanId}`.replace(/[^A-Za-z0-9._-]/g, '_');
      if (fmt === 'json') {
        return new Response(JSON.stringify(existing.report, null, 2), {
          status: 200,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'content-disposition': `attachment; filename="${safeBase}.json"`,
            'x-request-id': requestId,
          },
        });
      }
      return new Response(renderHtmlReport(existing.report), {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'content-disposition': `attachment; filename="${safeBase}.html"`,
          'x-request-id': requestId,
        },
      });
    }

    // GET /api/v1/reports/:scanId
    const reportMatch = path.match(/^\/api\/v1\/reports\/([^/]+)$/);
    if (method === 'GET' && reportMatch) {
      const scanId = decodeURIComponent(reportMatch[1]);
      const existing = await loadRecord(scanId);
      if (!existing) return errorResponse('REPORT_NOT_FOUND', `Report '${scanId}' was not found.`, 404, requestId);
      if (!existing.report) return errorResponse('SCAN_NOT_COMPLETED', `Scan '${scanId}' is not completed.`, 409, requestId);
      return jsonResponse(existing.report, 200, requestId);
    }

    // GET /api/v1/compare/:id1/:id2
    const compareMatch = path.match(/^\/api\/v1\/compare\/([^/]+)\/([^/]+)$/);
    if (method === 'GET' && compareMatch) {
      const id1 = decodeURIComponent(compareMatch[1]);
      const id2 = decodeURIComponent(compareMatch[2]);
      const allowDiff = url.searchParams.get('allow_different_repos') === 'true';

      const r1 = await loadRecord(id1);
      const r2 = await loadRecord(id2);
      if (!r1 || !r2) {
        return errorResponse('SCAN_NOT_FOUND', `Scan '${!r1 ? id1 : id2}' was not found.`, 404, requestId);
      }
      if (!r1.report || !r2.report) {
        return errorResponse('SCAN_NOT_COMPLETED', 'Both scans must be completed before comparison.', 409, requestId);
      }

      const sameRepo =
        r1.status.owner.toLowerCase() === r2.status.owner.toLowerCase() &&
        r1.status.repo.toLowerCase() === r2.status.repo.toLowerCase();
      if (!sameRepo && !allowDiff) {
        return errorResponse(
          'DIFFERENT_REPOSITORIES',
          `Scans belong to different repositories (${r1.status.owner}/${r1.status.repo} vs ${r2.status.owner}/${r2.status.repo}). Pass allow_different_repos=true to compare them explicitly.`,
          400,
          requestId
        );
      }

      const c1Map = new Map(r1.report.categories.map((c) => [c.category, c]));
      const c2Map = new Map(r2.report.categories.map((c) => [c.category, c]));
      const categoryChanges: CategoryDelta[] = Array.from(new Set([...c1Map.keys(), ...c2Map.keys()])).map((key) => {
        const prev = c1Map.get(key);
        const curr = c2Map.get(key);
        const ps = prev?.score ?? null;
        const cs = curr?.score ?? null;
        return {
          category: key,
          label: curr?.label || prev?.label || key,
          previous_score: ps,
          current_score: cs,
          delta: ps !== null && cs !== null ? Number((cs - ps).toFixed(1)) : null,
        };
      });

      const rank: Record<string, number> = { failed: 0, warning: 1, passed: 2 };
      const f1Map = new Map(r1.report.findings.map((f) => [f.rule_id, f]));
      const f2Map = new Map(r2.report.findings.map((f) => [f.rule_id, f]));

      const newlyPassed: FindingTransition[] = [];
      const newlyFailed: FindingTransition[] = [];
      const improvements: FindingTransition[] = [];
      const regressions: FindingTransition[] = [];

      for (const ruleId of Array.from(new Set([...f1Map.keys(), ...f2Map.keys()])).sort()) {
        const pf = f1Map.get(ruleId);
        const cf = f2Map.get(ruleId);
        if (!pf || !cf || pf.status === cf.status) continue;
        const tr: FindingTransition = {
          rule_id: ruleId,
          rule_name: cf.rule_name,
          category: cf.category,
          previous_status: pf.status,
          current_status: cf.status,
        };
        if (cf.status === 'passed') newlyPassed.push(tr);
        if (cf.status === 'failed') newlyFailed.push(tr);
        if (pf.status in rank && cf.status in rank) {
          if (rank[cf.status] > rank[pf.status]) improvements.push(tr);
          else if (rank[cf.status] < rank[pf.status]) regressions.push(tr);
        }
      }

      const payload: ScanComparisonResponse = {
        same_repository: sameRepo,
        warning: sameRepo
          ? null
          : `Comparing two different repositories: ${r1.status.owner}/${r1.status.repo} vs ${r2.status.owner}/${r2.status.repo}.`,
        previous_scan: toSummary(r1.status),
        current_scan: toSummary(r2.status),
        previous_score: r1.report.overall_score,
        current_score: r2.report.overall_score,
        score_delta: Number((r2.report.overall_score - r1.report.overall_score).toFixed(1)),
        category_changes: categoryChanges,
        newly_passed: newlyPassed,
        newly_failed: newlyFailed,
        improvements,
        regressions,
      };
      return jsonResponse(payload, 200, requestId);
    }

    return errorResponse('NOT_FOUND', `Route '${method} ${path}' not found.`, 404, requestId);
  } catch (err) {
    if (err instanceof ScannerApiError) {
      return errorResponse(err.code, err.message, err.status, requestId);
    }
    return errorResponse('INTERNAL_SERVER_ERROR', 'An unexpected internal error occurred.', 500, requestId);
  }
};

export const config: Config = {
  path: ['/health', '/api/v1/*'],
};
