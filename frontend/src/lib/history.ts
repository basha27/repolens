import type { ReportResponse, ScanSummaryItem } from '../types/repolens';

const STORAGE_KEY = 'repolens_scan_history_v1';
const MAX_ITEMS = 50;

export function getLocalHistory(): ScanSummaryItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ScanSummaryItem[]) : [];
  } catch {
    return [];
  }
}

export function saveReportToLocalHistory(report: ReportResponse): void {
  if (report.is_sample) return;
  try {
    const existing = getLocalHistory().filter((item) => item.scan_id !== report.scan_id);
    const entry: ScanSummaryItem = {
      scan_id: report.scan_id,
      owner: report.repository.owner,
      repo: report.repository.name,
      full_name: report.repository.full_name,
      repository_url: report.repository.url,
      status: report.status,
      overall_score: report.overall_score,
      grade: report.grade,
      health_label: report.health_label,
      scanned_at: report.scanned_at,
      duration_ms: report.duration_ms,
    };
    const next = [entry, ...existing].slice(0, MAX_ITEMS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota failures
  }
}

export function removeFromLocalHistory(scanId: string): ScanSummaryItem[] {
  const next = getLocalHistory().filter((item) => item.scan_id !== scanId);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage failures
  }
  return next;
}
