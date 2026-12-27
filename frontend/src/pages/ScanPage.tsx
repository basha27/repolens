import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitBranch,
  Home,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { ApiError, getScanStatus, startScan } from '../lib/api';
import type { ScanStatusResponse } from '../types/repolens';

const STAGES = [
  { key: 'validating_repository', label: 'Validating repository' },
  { key: 'fetching_metadata', label: 'Fetching repository metadata' },
  { key: 'inspecting_structure', label: 'Inspecting file structure' },
  { key: 'checking_documentation', label: 'Checking documentation' },
  { key: 'checking_tests_ci', label: 'Checking tests and CI' },
  { key: 'checking_collaboration', label: 'Checking collaboration readiness' },
  { key: 'evaluating_security', label: 'Evaluating dependency hygiene' },
  { key: 'calculating_score', label: 'Calculating score' },
  { key: 'preparing_report', label: 'Preparing report' },
];

export function ScanPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const scanIdParam = searchParams.get('scanId');
  const urlParam = searchParams.get('url');

  const [scan, setScan] = useState<ScanStatusResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const startedFromUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (scanIdParam || !urlParam) return;
    if (startedFromUrlRef.current === urlParam) return;
    startedFromUrlRef.current = urlParam;

    startScan(urlParam)
      .then((created) => {
        setScan(created);
        setSearchParams({ scanId: created.scan_id }, { replace: true });
      })
      .catch((err) => {
        setErrorMessage(
          err instanceof ApiError ? err.message : 'Unable to start scan for the provided URL.'
        );
      });
  }, [scanIdParam, urlParam, setSearchParams]);

  useEffect(() => {
    if (!scanIdParam) return;

    let cancelled = false;
    let timerId: number | undefined;

    const poll = async () => {
      try {
        const status = await getScanStatus(scanIdParam);
        if (cancelled) return;
        setScan(status);
        setErrorMessage(null);

        if (status.status === 'completed') {
          timerId = window.setTimeout(() => {
            if (!cancelled) {
              navigate(`/report/${encodeURIComponent(status.scan_id)}`, { replace: true });
            }
          }, 550);
          return;
        }

        if (status.status === 'failed') {
          return;
        }

        timerId = window.setTimeout(poll, 600);
      } catch (err) {
        if (cancelled) return;
        setErrorMessage(
          err instanceof ApiError
            ? err.message
            : 'Lost connection while checking scan progress. Please retry.'
        );
      }
    };

    poll();

    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [scanIdParam, navigate]);

  const handleRetry = async () => {
    const targetUrl = scan?.repository_url || urlParam;
    if (!targetUrl) {
      navigate('/');
      return;
    }
    setRetrying(true);
    setErrorMessage(null);
    try {
      const fresh = await startScan(targetUrl);
      setScan(fresh);
      setSearchParams({ scanId: fresh.scan_id }, { replace: true });
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Retry failed. Please try again.');
    } finally {
      setRetrying(false);
    }
  };

  if (!scanIdParam && !urlParam) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-[#C5A059] mx-auto" />
        <h1 className="text-2xl font-bold text-[#EFECE4]">No active scan specified</h1>
        <p className="text-sm text-[#B4B9C2]">
          Enter a public GitHub repository URL on the home page to begin an analysis.
        </p>
        <Link
          to="/"
          className="platinum-cta inline-flex items-center gap-2 rounded-lg px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.1em]"
        >
          <Home className="w-4 h-4" />
          Return Home
        </Link>
      </div>
    );
  }

  const isFailed = scan?.status === 'failed' || Boolean(errorMessage);
  const isCompleted = scan?.status === 'completed';
  const currentStageIdx = scan ? Math.max(0, scan.stage_index) : 0;
  const totalStages = scan?.total_stages || STAGES.length;
  const progressPct = isCompleted
    ? 100
    : Math.min(100, Math.round((currentStageIdx / totalStages) * 100));

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8"
    >
      <div className="chronometer-card rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2B3D54] pb-5">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#D6CEBC]">
              <GitBranch className="w-3.5 h-3.5 text-[#5B82A6]" />
              <span>Repository Scan</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#EFECE4] break-all">
              {scan ? `${scan.owner}/${scan.repo}` : 'Preparing repository scan...'}
            </h1>
            {scan && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#788290]">
                <a
                  href={scan.repository_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[#D6CEBC] font-mono break-all"
                >
                  {scan.repository_url}
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Clock className="w-3 h-3" />
                  Started: {new Date(scan.started_at).toLocaleTimeString()}
                </span>
              </div>
            )}
          </div>

          <div>
            {isCompleted ? (
              <motion.span
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="inline-flex items-center gap-1.5 rounded border border-[#6E9E8B]/45 bg-[#6E9E8B]/12 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.1em] font-semibold text-[#6E9E8B]"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Completed
              </motion.span>
            ) : isFailed ? (
              <span className="inline-flex items-center gap-1.5 rounded border border-[#B86B5E]/45 bg-[#B86B5E]/12 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.1em] font-semibold text-[#B86B5E]">
                <AlertCircle className="w-3.5 h-3.5" />
                Failed
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded border border-[#D6CEBC]/40 bg-[#1A283A] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.1em] font-semibold text-[#D6CEBC]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#5B82A6]" />
                {scan?.status === 'queued' ? 'Queued' : 'Scanning'}
              </span>
            )}
          </div>
        </div>

        {!isFailed && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#EFECE4] font-medium">
                {isCompleted
                  ? 'Scan complete — opening report...'
                  : scan?.current_stage_label || 'Initializing scan...'}
              </span>
              <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#788290] tabular-nums">
                Stage {isCompleted ? totalStages : currentStageIdx} / {totalStages}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#1A283A] overflow-hidden border border-[#2B3D54]/70">
              <motion.div
                className="h-full rounded-full"
                style={{ backgroundColor: isCompleted ? '#6E9E8B' : '#5B82A6' }}
                initial={{ width: 0 }}
                animate={{ width: `${progressPct}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
          </div>
        )}

        {isFailed ? (
          <div className="rounded-xl border border-[#B86B5E]/45 bg-[#B86B5E]/10 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#B86B5E] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#EFECE4]">Scan could not be completed</h2>
                <p className="text-sm text-[#B4B9C2] leading-relaxed">
                  {scan?.error_message || errorMessage}
                </p>
                {scan?.error_code && (
                  <p className="font-mono text-xs text-[#788290] pt-1">
                    Error code: {scan.error_code}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={handleRetry}
                disabled={retrying}
                className="platinum-cta inline-flex items-center gap-2 rounded-lg px-4 py-2 font-mono text-xs font-semibold uppercase tracking-[0.1em] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
                Retry Scan
              </button>
              <Link
                to="/"
                className="platinum-outline inline-flex items-center gap-2 rounded-lg px-4 py-2 font-mono text-xs uppercase tracking-[0.1em]"
              >
                <Home className="w-3.5 h-3.5" />
                Return Home
              </Link>
            </div>
          </div>
        ) : (
          <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {STAGES.map((stage, idx) => {
              const stageNum = idx + 1;
              const done = isCompleted || currentStageIdx > stageNum;
              const active = !isCompleted && currentStageIdx === stageNum;
              return (
                <li
                  key={stage.key}
                  className={`flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition-colors ${
                    done
                      ? 'border-[#6E9E8B]/35 bg-[#6E9E8B]/8 text-[#EFECE4]'
                      : active
                        ? 'border-[#D6CEBC]/55 bg-[#1A283A] text-[#EFECE4]'
                        : 'border-[#2B3D54]/70 bg-[#0F1722]/75 text-[#788290]'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="w-4 h-4 text-[#6E9E8B] shrink-0" />
                  ) : active ? (
                    <Loader2 className="w-4 h-4 text-[#D6CEBC] animate-spin shrink-0" />
                  ) : (
                    <span className="h-4 w-4 rounded-full border border-[#2B3D54] shrink-0" />
                  )}
                  <span className="truncate">{stage.label}</span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </motion.div>
  );
}
