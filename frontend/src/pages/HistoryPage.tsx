import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  GitCompareArrows,
  History,
  Shield,
  Trash2,
} from 'lucide-react';
import { getScoreColor } from '../components/ScoreRing';
import { useToast } from '../components/Toast';
import { ApiError, deleteScanRecord, listRecentScans } from '../lib/api';
import { getLocalHistory, removeFromLocalHistory } from '../lib/history';
import type { ScanSummaryItem } from '../types/repolens';

export function HistoryPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [items, setItems] = useState<ScanSummaryItem[]>(() => getLocalHistory());
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listRecentScans(40)
      .then((serverItems) => {
        if (cancelled) return;
        const local = getLocalHistory();
        const byId = new Map<string, ScanSummaryItem>();
        for (const s of serverItems) byId.set(s.scan_id, s);
        for (const l of local) {
          if (!byId.has(l.scan_id)) byId.set(l.scan_id, l);
        }
        const merged = Array.from(byId.values()).sort(
          (a, b) => new Date(b.scanned_at).getTime() - new Date(a.scanned_at).getTime()
        );
        setItems(merged);
      })
      .catch(() => {
        if (!cancelled) setItems(getLocalHistory());
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const toggleSelect = (scanId: string) => {
    setSelected((prev) => {
      if (prev.includes(scanId)) return prev.filter((id) => id !== scanId);
      if (prev.length >= 2) return [prev[1], scanId];
      return [...prev, scanId];
    });
  };

  const handleDelete = async (scanId: string) => {
    setDeletingId(scanId);
    try {
      await deleteScanRecord(scanId).catch((err) => {
        if (!(err instanceof ApiError && err.status === 404)) throw err;
      });
      removeFromLocalHistory(scanId);
      setItems((prev) => prev.filter((item) => item.scan_id !== scanId));
      setSelected((prev) => prev.filter((id) => id !== scanId));
      showToast('Scan record deleted.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to delete scan record.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleCompareSelected = () => {
    if (selected.length !== 2) return;
    const first = items.find((i) => i.scan_id === selected[0]);
    const second = items.find((i) => i.scan_id === selected[1]);
    if (!first || !second) return;

    const [older, newer] =
      new Date(first.scanned_at).getTime() <= new Date(second.scanned_at).getTime()
        ? [first, second]
        : [second, first];

    const sameRepo = older.full_name.toLowerCase() === newer.full_name.toLowerCase();
    const query = sameRepo ? '' : '?allowDifferent=1';
    navigate(
      `/compare/${encodeURIComponent(older.scan_id)}/${encodeURIComponent(newer.scan_id)}${query}`
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#D6CEBC]">
            <History className="w-3.5 h-3.5 text-[#5B82A6]" />
            Scan History &amp; Comparison
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#EFECE4]">Recent Repository Scans</h1>
          <p className="text-sm text-[#B4B9C2]">
            Revisit previous reports or select two completed scans to track score changes and fixed
            checks.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {selected.length === 2 && (
            <button
              type="button"
              onClick={handleCompareSelected}
              className="platinum-outline inline-flex items-center gap-2 rounded-lg px-4 py-2 font-mono text-xs font-semibold uppercase tracking-[0.1em] border-[#5B82A6] text-[#EFECE4] cursor-pointer"
            >
              <GitCompareArrows className="w-4 h-4 text-[#5B82A6]" />
              Compare Selected (2)
            </button>
          )}
          <Link
            to="/#analyze"
            className="platinum-cta inline-flex items-center gap-1.5 rounded-lg px-4 py-2 font-mono text-xs font-semibold uppercase tracking-[0.1em]"
          >
            New Scan
          </Link>
        </div>
      </div>

      {/* Privacy notice */}
      <div className="rounded-xl border border-[#2B3D54] bg-[#0F1722] p-4 flex items-start gap-3 text-xs text-[#B4B9C2]">
        <Shield className="w-4 h-4 text-[#5B82A6] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-[#EFECE4]">Privacy notice:</strong> RepoLens does not require user
          accounts. Recent scan references are cached locally in your browser (
          <code className="text-[#D6CEBC]">localStorage</code>) and completed public repository
          reports are stored on the backend for report retrieval and comparison. No GitHub
          passwords, private repository data, or personal account credentials are collected. You can
          delete individual records below at any time.
        </p>
      </div>

      {loading && items.length === 0 ? (
        <div className="chronometer-card rounded-xl p-10 text-center text-sm text-[#B4B9C2]">
          Loading scan history...
        </div>
      ) : items.length === 0 ? (
        <div className="chronometer-card rounded-xl p-12 text-center space-y-3">
          <History className="w-8 h-8 text-[#788290] mx-auto" />
          <h2 className="text-lg font-semibold text-[#EFECE4]">No scans recorded yet</h2>
          <p className="text-sm text-[#B4B9C2] max-w-md mx-auto">
            Analyze a public GitHub repository to generate your first health report and start
            tracking improvements over time.
          </p>
          <div className="pt-2">
            <Link
              to="/"
              className="platinum-cta inline-flex items-center gap-2 rounded-lg px-4 py-2 font-mono text-xs font-semibold uppercase tracking-[0.1em]"
            >
              Analyze Repository
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      ) : (
        <div className="chronometer-card rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#2B3D54] bg-[#0F1722] font-mono text-[11px] uppercase tracking-[0.12em] text-[#788290]">
                <tr>
                  <th className="py-3.5 pl-4 pr-2 w-10">
                    <span className="sr-only">Compare</span>
                  </th>
                  <th className="py-3.5 px-4">Repository</th>
                  <th className="py-3.5 px-4">Scan Date</th>
                  <th className="py-3.5 px-4">Score</th>
                  <th className="py-3.5 px-4">Grade</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2B3D54]/70">
                {items.map((item) => {
                  const isCompleted = item.status === 'completed';
                  const isSelected = selected.includes(item.scan_id);
                  const color = getScoreColor(item.overall_score);
                  return (
                    <tr
                      key={item.scan_id}
                      className={`transition-colors hover:bg-[#1A283A]/55 ${
                        isSelected ? 'bg-[#5B82A6]/15' : ''
                      }`}
                    >
                      <td className="py-3.5 pl-4 pr-2">
                        <input
                          type="checkbox"
                          disabled={!isCompleted}
                          checked={isSelected}
                          onChange={() => toggleSelect(item.scan_id)}
                          aria-label={`Select ${item.full_name} scan for comparison`}
                          className="h-4 w-4 rounded border-[#2B3D54] bg-[#0F1722] accent-[#5B82A6] cursor-pointer disabled:opacity-30"
                        />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-mono font-medium text-[#EFECE4]">
                          {item.full_name}
                        </div>
                        <div className="font-mono text-[11px] text-[#788290]">{item.scan_id}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#B4B9C2] whitespace-nowrap tabular-nums">
                        {new Date(item.scanned_at).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold tabular-nums" style={{ color }}>
                        {item.overall_score !== null ? `${item.overall_score.toFixed(1)}/100` : '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        {item.grade ? (
                          <span
                            className="inline-flex rounded border px-2.5 py-0.5 font-mono text-xs font-semibold"
                            style={{ borderColor: `${color}66`, color }}
                          >
                            {item.grade}
                          </span>
                        ) : (
                          <span className="text-[#788290]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex rounded border px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.08em] font-medium ${
                            item.status === 'completed'
                              ? 'border-[#6E9E8B]/40 bg-[#6E9E8B]/10 text-[#6E9E8B]'
                              : item.status === 'failed'
                                ? 'border-[#B86B5E]/40 bg-[#B86B5E]/10 text-[#B86B5E]'
                                : 'border-[#5B82A6]/40 bg-[#5B82A6]/12 text-[#5B82A6]'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {isCompleted ? (
                            <Link
                              to={`/report/${encodeURIComponent(item.scan_id)}`}
                              className="platinum-outline rounded-md px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors"
                            >
                              View Report
                            </Link>
                          ) : (
                            <Link
                              to={`/scan?scanId=${encodeURIComponent(item.scan_id)}`}
                              className="rounded-md border border-[#2B3D54] bg-[#0F1722] px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[#B4B9C2] hover:text-[#EFECE4]"
                            >
                              Status
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(item.scan_id)}
                            disabled={deletingId === item.scan_id}
                            aria-label={`Delete scan ${item.scan_id}`}
                            className="rounded-md border border-[#2B3D54] bg-[#0F1722] p-1.5 text-[#788290] hover:text-[#B86B5E] hover:border-[#B86B5E]/45 transition-colors cursor-pointer disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </motion.div>
  );
}
