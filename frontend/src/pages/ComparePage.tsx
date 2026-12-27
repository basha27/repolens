import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  GitCompareArrows,
  Minus,
  XCircle,
} from 'lucide-react';
import { ApiError, compareScans } from '../lib/api';
import type { ScanComparisonResponse } from '../types/repolens';

export function ComparePage() {
  const { scanId1, scanId2 } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const allowDifferent = searchParams.get('allowDifferent') === '1';

  const [data, setData] = useState<ScanComparisonResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  useEffect(() => {
    if (!scanId1 || !scanId2) {
      setError({ code: 'INVALID_PARAMS', message: 'Two scan IDs are required for comparison.' });
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    compareScans(scanId1, scanId2, allowDifferent)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError) {
          setError({ code: err.code, message: err.message });
        } else {
          setError({ code: 'UNKNOWN', message: 'Failed to compare scans.' });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [scanId1, scanId2, allowDifferent]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-center text-sm text-[#A1A1AA]">
        Comparing repository scans...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-[#FBBF24] mx-auto" />
        <h1 className="text-2xl font-bold text-[#F3F4F6]">Cannot compare scans</h1>
        <p className="text-sm text-[#A1A1AA]">{error?.message}</p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          {error?.code === 'DIFFERENT_REPOSITORIES' && (
            <button
              type="button"
              onClick={() => setSearchParams({ allowDifferent: '1' })}
              className="rounded-lg bg-[#8B5CF6] px-4 py-2 text-sm font-medium text-white hover:bg-[#7C3AED] cursor-pointer"
            >
              Compare Different Repositories Anyway
            </button>
          )}
          <Link
            to="/history"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3342] bg-[#171C27] px-4 py-2 text-sm font-medium text-[#F3F4F6] hover:bg-[#202735]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to History
          </Link>
        </div>
      </div>
    );
  }

  const delta = data.score_delta;
  const deltaColor = delta > 0 ? '#34D399' : delta < 0 ? '#F87171' : '#A1A1AA';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#22D3EE]">
            <GitCompareArrows className="w-3.5 h-3.5" />
            Scan Comparison
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F3F4F6]">
            {data.same_repository
              ? data.current_scan.full_name
              : `${data.previous_scan.full_name} vs ${data.current_scan.full_name}`}
          </h1>
        </div>
        <Link
          to="/history"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3342] bg-[#171C27] px-3.5 py-2 text-sm text-[#F3F4F6] hover:bg-[#202735]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to History
        </Link>
      </div>

      {data.warning && (
        <div className="rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 p-4 flex items-center gap-2.5 text-sm text-[#FBBF24]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{data.warning}</span>
        </div>
      )}

      {/* Score Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#2B3342] bg-[#171C27] p-5 space-y-1">
          <div className="text-xs uppercase tracking-wider text-[#A1A1AA]">Previous Scan</div>
          <div className="font-mono text-3xl font-bold text-[#F3F4F6]">
            {data.previous_score.toFixed(1)}
            <span className="text-sm text-[#A1A1AA] font-normal"> / 100</span>
          </div>
          <div className="font-mono text-xs text-[#A1A1AA]">
            {data.previous_scan.full_name} · {new Date(data.previous_scan.scanned_at).toLocaleString()}
          </div>
        </div>

        <div className="rounded-xl border border-[#2B3342] bg-[#171C27] p-5 space-y-1">
          <div className="text-xs uppercase tracking-wider text-[#A1A1AA]">Current Scan</div>
          <div className="font-mono text-3xl font-bold text-[#F3F4F6]">
            {data.current_score.toFixed(1)}
            <span className="text-sm text-[#A1A1AA] font-normal"> / 100</span>
          </div>
          <div className="font-mono text-xs text-[#A1A1AA]">
            {data.current_scan.full_name} · {new Date(data.current_scan.scanned_at).toLocaleString()}
          </div>
        </div>

        <div className="rounded-xl border border-[#2B3342] bg-[#171C27] p-5 space-y-1">
          <div className="text-xs uppercase tracking-wider text-[#A1A1AA]">Score Change</div>
          <div className="flex items-center gap-2 font-mono text-3xl font-bold" style={{ color: deltaColor }}>
            {delta > 0 ? (
              <ArrowUpRight className="w-7 h-7" />
            ) : delta < 0 ? (
              <ArrowDownRight className="w-7 h-7" />
            ) : (
              <Minus className="w-6 h-6" />
            )}
            <span>
              {delta > 0 ? '+' : ''}
              {delta.toFixed(1)}
            </span>
          </div>
          <div className="text-xs text-[#A1A1AA]">
            {data.improvements.length} improvement(s) · {data.regressions.length} regression(s)
          </div>
        </div>
      </div>

      {/* Category Changes */}
      <section className="rounded-xl border border-[#2B3342] bg-[#171C27] p-6 space-y-4">
        <h2 className="text-lg font-bold text-[#F3F4F6]">Category Changes</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.category_changes.map((cat) => {
            const cDelta = cat.delta;
            const cColor =
              cDelta === null || cDelta === 0
                ? '#A1A1AA'
                : cDelta > 0
                  ? '#34D399'
                  : '#F87171';
            return (
              <div
                key={cat.category}
                className="rounded-lg border border-[#2B3342] bg-[#11151D] p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-medium text-[#F3F4F6]">{cat.label}</div>
                  <div className="font-mono text-xs text-[#A1A1AA] mt-0.5">
                    {cat.previous_score !== null ? cat.previous_score.toFixed(1) : 'N/A'} →{' '}
                    {cat.current_score !== null ? cat.current_score.toFixed(1) : 'N/A'}
                  </div>
                </div>
                <span className="font-mono text-sm font-bold" style={{ color: cColor }}>
                  {cDelta === null ? '—' : `${cDelta > 0 ? '+' : ''}${cDelta.toFixed(1)}`}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Improvements & Regressions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[#2B3342] bg-[#171C27] p-6 space-y-3">
          <h2 className="text-base font-bold text-[#34D399] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            Improvements & Newly Passed ({data.improvements.length})
          </h2>
          {data.improvements.length === 0 ? (
            <p className="text-sm text-[#A1A1AA]">No check status improvements between these scans.</p>
          ) : (
            <ul className="space-y-2">
              {data.improvements.map((item) => (
                <li
                  key={item.rule_id}
                  className="rounded-lg border border-[#34D399]/25 bg-[#34D399]/5 p-3 text-xs space-y-1"
                >
                  <div className="font-mono font-semibold text-[#F3F4F6]">
                    {item.rule_id} · {item.rule_name}
                  </div>
                  <div className="font-mono text-[#A1A1AA]">
                    {item.previous_status} → <span className="text-[#34D399]">{item.current_status}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-[#2B3342] bg-[#171C27] p-6 space-y-3">
          <h2 className="text-base font-bold text-[#F87171] flex items-center gap-2">
            <XCircle className="w-4 h-4" />
            Regressions & Newly Failed ({data.regressions.length})
          </h2>
          {data.regressions.length === 0 ? (
            <p className="text-sm text-[#A1A1AA]">No regressions detected between these scans.</p>
          ) : (
            <ul className="space-y-2">
              {data.regressions.map((item) => (
                <li
                  key={item.rule_id}
                  className="rounded-lg border border-[#F87171]/25 bg-[#F87171]/5 p-3 text-xs space-y-1"
                >
                  <div className="font-mono font-semibold text-[#F3F4F6]">
                    {item.rule_id} · {item.rule_name}
                  </div>
                  <div className="font-mono text-[#A1A1AA]">
                    {item.previous_status} → <span className="text-[#F87171]">{item.current_status}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </motion.div>
  );
}
