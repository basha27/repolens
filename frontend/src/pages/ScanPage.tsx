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

  // Support deep-linking /scan?url=https://github.com/owner/repo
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

  // Poll real backend scan status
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
        <AlertCircle className="w-10 h-10 text-[#FBBF24] mx-auto" />
        <h1 className="text-2xl font-bold text-[#F3F4F6]">No active scan specified</h1>
        <p className="text-sm text-[#A1A1AA]">
          Enter a public GitHub repository URL on the home page to begin an analysis.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-lg bg-[#8B5CF6] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#7C3AED]"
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
      <div className="rounded-2xl border border-[#2B3342] bg-[#171C27] p-6 sm:p-8 space-y-6">
        {/* Repo header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2B3342] pb-5">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-[#22D3EE]">
              <GitBranch className="w-3.5 h-3.5" />
              <span>Repository Scan</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#F3F4F6] break-all">
              {scan ? `${scan.owner}/${scan.repo}` : 'Preparing repository scan...'}
            </h1>
            {scan && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A1A1AA]">
                <a
                  href={scan.repository_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[#22D3EE] font-mono break-all"
                >
                  {scan.repository_url}
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
                <span className="inline-flex items-center gap-1 font-mono">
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
                className="inline-flex items-center gap-1.5 rounded-full border border-[#34D399]/40 bg-[#34D399]/10 px-3 py-1 text-xs font-semibold text-[#34D399]"
              >
                <CheckCircle2 className="w-4 h-4" />
                Completed
              </motion.span>
            ) : isFailed ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F87171]/40 bg-[#F87171]/10 px-3 py-1 text-xs font-semibold text-[#F87171]">
                <AlertCircle className="w-4 h-4" />
                Failed
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 px-3 py-1 text-xs font-semibold text-[#8B5CF6]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {scan?.status === 'queued' ? 'Queued' : 'Scanning'}
              </span>
            )}
          </div>
        </div>

        {/* Real stage-backed progress bar */}
        {!isFailed && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#F3F4F6] font-medium">
                {isCompleted
                  ? 'Scan complete — opening report...'
                  : scan?.current_stage_label || 'Initializing scan...'}
              </span>
              <span className="font-mono text-[#A1A1AA]">
                Stage {isCompleted ? totalStages : currentStageIdx} / {totalStages}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#202735] overflow-hidden">
              <motion.div
                className="h-full rounded-full"
                style={{ backgroundColor: isCompleted ? '#34D399' : '#8B5CF6' }}
                initial={{ width: 0 }}
                animate={{ width: `${progressPct}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
          </div>
        )}

        {/* Failure panel */}
        {isFailed ? (
          <div className="rounded-xl border border-[#F87171]/40 bg-[#F87171]/10 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#F87171] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#F3F4F6]">Scan could not be completed</h2>
                <p className="text-sm text-[#F3F4F6]/90 leading-relaxed">
                  {scan?.error_message || errorMessage}
                </p>
                {scan?.error_code && (
                  <p className="font-mono text-xs text-[#A1A1AA] pt-1">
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
                className="inline-flex items-center gap-2 rounded-lg bg-[#8B5CF6] px-4 py-2 text-sm font-medium text-white hover:bg-[#7C3AED] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${retrying ? 'animate-spin' : ''}`} />
                Retry Scan
              </button>
              <Link
                to="/"
                className="inline-flex items-center gap-2 rounded-lg border border-[#2B3342] bg-[#11151D] px-4 py-2 text-sm font-medium text-[#F3F4F6] hover:bg-[#202735]"
              >
                <Home className="w-4 h-4" />
                Return Home
              </Link>
            </div>
          </div>
        ) : (
          /* Stage checklist */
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
                      ? 'border-[#34D399]/30 bg-[#34D399]/5 text-[#F3F4F6]'
                      : active
                        ? 'border-[#8B5CF6]/60 bg-[#8B5CF6]/10 text-[#F3F4F6]'
                        : 'border-[#2B3342]/60 bg-[#11151D]/60 text-[#A1A1AA]'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" />
                  ) : active ? (
                    <Loader2 className="w-4 h-4 text-[#8B5CF6] animate-spin shrink-0" />
                  ) : (
                    <span className="h-4 w-4 rounded-full border border-[#2B3342] shrink-0" />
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
