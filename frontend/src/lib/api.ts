import type {
  ReportResponse,
  ScanComparisonResponse,
  ScanStatusResponse,
  ScanSummaryItem,
} from '../types/repolens';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  code: string;
  status: number;
  requestId?: string;

  constructor(message: string, code: string, status: number, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.requestId = requestId;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError(
      'Unable to reach the RepoLens API server. Check your connection or try again shortly.',
      'NETWORK_ERROR',
      0
    );
  }

  if (!response.ok) {
    let code = 'API_ERROR';
    let message = `Request failed with status ${response.status}.`;
    let requestId: string | undefined;
    try {
      const payload = await response.json();
      if (payload?.error) {
        code = payload.error.code || code;
        message = payload.error.message || message;
        requestId = payload.error.request_id;
      }
    } catch {
      // keep default error text
    }
    throw new ApiError(message, code, response.status, requestId);
  }

  return (await response.json()) as T;
}

export function startScan(url: string): Promise<ScanStatusResponse> {
  return apiFetch<ScanStatusResponse>('/api/v1/scans', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
}

export function getScanStatus(scanId: string): Promise<ScanStatusResponse> {
  return apiFetch<ScanStatusResponse>(`/api/v1/scans/${encodeURIComponent(scanId)}`);
}

export function getReport(scanId: string): Promise<ReportResponse> {
  return apiFetch<ReportResponse>(`/api/v1/reports/${encodeURIComponent(scanId)}`);
}

export function rescanRepository(scanId: string): Promise<ScanStatusResponse> {
  return apiFetch<ScanStatusResponse>(`/api/v1/scans/${encodeURIComponent(scanId)}/rescan`, {
    method: 'POST',
  });
}

export function listRecentScans(limit = 30): Promise<ScanSummaryItem[]> {
  return apiFetch<ScanSummaryItem[]>(`/api/v1/history?limit=${limit}`);
}

export function deleteScanRecord(scanId: string): Promise<{ deleted: boolean; scan_id: string }> {
  return apiFetch<{ deleted: boolean; scan_id: string }>(
    `/api/v1/history/${encodeURIComponent(scanId)}`,
    { method: 'DELETE' }
  );
}

export function compareScans(
  scanId1: string,
  scanId2: string,
  allowDifferentRepos = false
): Promise<ScanComparisonResponse> {
  const query = allowDifferentRepos ? '?allow_different_repos=true' : '';
  return apiFetch<ScanComparisonResponse>(
    `/api/v1/compare/${encodeURIComponent(scanId1)}/${encodeURIComponent(scanId2)}${query}`
  );
}

export function getReportJsonDownloadUrl(scanId: string): string {
  return `${API_BASE}/api/v1/reports/${encodeURIComponent(scanId)}/json`;
}

export function getReportHtmlDownloadUrl(scanId: string): string {
  return `${API_BASE}/api/v1/reports/${encodeURIComponent(scanId)}/html`;
}
