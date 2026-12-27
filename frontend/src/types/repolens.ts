export type CheckStatus = 'passed' | 'warning' | 'failed' | 'not_evaluated';
export type Severity = 'high' | 'medium' | 'low' | 'info';
export type Priority = 'high' | 'medium' | 'low';
export type ScanState = 'queued' | 'running' | 'completed' | 'failed';

export interface ScanStatusResponse {
  scan_id: string;
  repository_url: string;
  owner: string;
  repo: string;
  status: ScanState;
  current_stage: string;
  current_stage_label: string;
  stage_index: number;
  total_stages: number;
  started_at: string;
  completed_at: string | null;
  duration_ms: number | null;
  overall_score: number | null;
  grade: string | null;
  health_label: string | null;
  error_code: string | null;
  error_message: string | null;
}

export interface RepositoryInfo {
  owner: string;
  name: string;
  full_name: string;
  url: string;
  description: string | null;
  primary_language: string | null;
  languages: Record<string, number>;
  default_branch: string | null;
  visibility: string;
  stars: number | null;
  forks: number | null;
  open_issues: number | null;
  license_name: string | null;
  archived: boolean;
  is_empty: boolean;
  tree_truncated: boolean;
  file_count: number;
  latest_release: string | null;
  updated_at: string | null;
  pushed_at: string | null;
}

export interface CategoryScore {
  category: string;
  label: string;
  weight: number;
  score: number | null;
  weighted_score: number | null;
  passed_count: number;
  warning_count: number;
  failed_count: number;
  not_evaluated_count: number;
  total_checks: number;
  explanation: string;
}

export interface Finding {
  rule_id: string;
  rule_name: string;
  rule_version: string;
  category: string;
  category_label: string;
  status: CheckStatus;
  severity: Severity;
  weight: number;
  score_contribution: number;
  max_score: number;
  confidence: 'high' | 'medium' | 'low';
  explanation: string;
  evidence: string[];
  recommendation: string | null;
  docs_url: string | null;
}

export interface Recommendation {
  rule_id: string;
  title: string;
  priority: Priority;
  severity: Severity;
  category: string;
  category_label: string;
  problem: string;
  why_it_matters: string;
  evidence: string[];
  suggested_fix: string;
  docs_url: string | null;
}

export interface ReportResponse {
  scan_id: string;
  is_sample: boolean;
  status: string;
  scanner_version: string;
  rubric_version: string;
  scanned_at: string;
  completed_at: string | null;
  duration_ms: number | null;
  repository: RepositoryInfo;
  overall_score: number;
  grade: string;
  health_label: string;
  score_explanation: string;
  disclaimer: string;
  limitations: string[];
  categories: CategoryScore[];
  findings: Finding[];
  recommendations: Recommendation[];
}

export interface ScanSummaryItem {
  scan_id: string;
  owner: string;
  repo: string;
  full_name: string;
  repository_url: string;
  status: string;
  overall_score: number | null;
  grade: string | null;
  health_label: string | null;
  scanned_at: string;
  duration_ms: number | null;
}

export interface CategoryDelta {
  category: string;
  label: string;
  previous_score: number | null;
  current_score: number | null;
  delta: number | null;
}

export interface FindingTransition {
  rule_id: string;
  rule_name: string;
  category: string;
  previous_status: string;
  current_status: string;
}

export interface ScanComparisonResponse {
  same_repository: boolean;
  warning: string | null;
  previous_scan: ScanSummaryItem;
  current_scan: ScanSummaryItem;
  previous_score: number;
  current_score: number;
  score_delta: number;
  category_changes: CategoryDelta[];
  newly_passed: FindingTransition[];
  newly_failed: FindingTransition[];
  improvements: FindingTransition[];
  regressions: FindingTransition[];
}
