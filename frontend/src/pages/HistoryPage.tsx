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
        // If already absent on server (404), still remove locally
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

    // Order chronologically (older first -> newer second)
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
          <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-[#8B5CF6]">
            <History className="w-3.5 h-3.5" />
            Scan History & Comparison
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F3F4F6]">Recent Repository Scans</h1>
          <p className="text-sm text-[#A1A1AA]">
            Revisit previous reports or select two completed scans to track score changes and fixed
            checks.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {selected.length === 2 && (
            <button
              type="button"
              onClick={handleCompareSelected}
              className="inline-flex items-center gap-2 rounded-lg bg-[#22D3EE] px-4 py-2 text-sm font-semibold text-[#0B0D12] hover:bg-[#06B6D4] transition-colors cursor-pointer"
            >
              <GitCompareArrows className="w-4 h-4" />
              Compare Selected (2)
            </button>
          )}
          <Link
            to="/#analyze"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B5CF6] px-4 py-2 text-sm font-medium text-white hover:bg-[#7C3AED]"
          >
            New Scan
          </Link>
        </div>
      </div>

      {/* Privacy notice */}
      <div className="rounded-xl border border-[#2B3342] bg-[#11151D] p-4 flex items-start gap-3 text-xs text-[#A1A1AA]">
        <Shield className="w-4 h-4 text-[#22D3EE] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-[#F3F4F6]">Privacy notice:</strong> RepoLens does not require user
          accounts. Recent scan references are cached locally in your browser (
          <code className="text-[#F3F4F6]/80">localStorage</code>) and completed public repository
          reports are stored on the backend database for report retrieval and comparison. No GitHub
          passwords, private repository data, or personal account credentials are collected. You can
          delete individual records below at any time.
        </p>
      </div>

      {/* Table / Cards */}
      {loading && items.length === 0 ? (
        <div className="rounded-xl border border-[#2B3342] bg-[#171C27] p-10 text-center text-sm text-[#A1A1AA]">
          Loading scan history...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-[#2B3342] bg-[#171C27] p-12 text-center space-y-3">
          <History className="w-8 h-8 text-[#A1A1AA] mx-auto" />
          <h2 className="text-lg font-semibold text-[#F3F4F6]">No scans recorded yet</h2>
          <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">
            Analyze a public GitHub repository to generate your first health report and start
            tracking improvements over time.
          </p>
          <div className="pt-2">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-lg bg-[#8B5CF6] px-4 py-2 text-sm font-medium text-white hover:bg-[#7C3AED]"
            >
              Analyze Repository
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[#2B3342] bg-[#171C27] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#2B3342] bg-[#11151D] text-xs uppercase tracking-wider text-[#A1A1AA]">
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
              <tbody className="divide-y divide-[#2B3342]/70">
                {items.map((item) => {
                  const isCompleted = item.status === 'completed';
                  const isSelected = selected.includes(item.scan_id);
                  const color = getScoreColor(item.overall_score);
                  return (
                    <tr
                      key={item.scan_id}
                      className={`transition-colors hover:bg-[#202735]/40 ${
                        isSelected ? 'bg-[#8B5CF6]/10' : ''
                      }`}
                    >
                      <td className="py-3.5 pl-4 pr-2">
                        <input
                          type="checkbox"
                          disabled={!isCompleted}
                          checked={isSelected}
                          onChange={() => toggleSelect(item.scan_id)}
                          aria-label={`Select ${item.full_name} scan for comparison`}
                          className="h-4 w-4 rounded border-[#2B3342] bg-[#11151D] accent-[#8B5CF6] cursor-pointer disabled:opacity-30"
                        />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-mono font-medium text-[#F3F4F6]">
                          {item.full_name}
                        </div>
                        <div className="font-mono text-[11px] text-[#A1A1AA]">{item.scan_id}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#A1A1AA] whitespace-nowrap">
                        {new Date(item.scanned_at).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold" style={{ color }}>
                        {item.overall_score !== null ? `${item.overall_score.toFixed(1)}/100` : '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        {item.grade ? (
                          <span
                            className="inline-flex rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold"
                            style={{ borderColor: `${color}55`, color }}
                          >
                            {item.grade}
                          </span>
                        ) : (
                          <span className="text-[#A1A1AA]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                            item.status === 'completed'
                              ? 'bg-[#34D399]/10 text-[#34D399]'
                              : item.status === 'failed'
                                ? 'bg-[#F87171]/10 text-[#F87171]'
                                : 'bg-[#8B5CF6]/10 text-[#8B5CF6]'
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
                              className="rounded-md border border-[#2B3342] bg-[#11151D] px-2.5 py-1 text-xs font-medium text-[#F3F4F6] hover:border-[#8B5CF6] transition-colors"
                            >
                              View Report
                            </Link>
                          ) : (
                            <Link
                              to={`/scan?scanId=${encodeURIComponent(item.scan_id)}`}
                              className="rounded-md border border-[#2B3342] bg-[#11151D] px-2.5 py-1 text-xs font-medium text-[#A1A1AA] hover:text-[#F3F4F6]"
                            >
                              View Status
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(item.scan_id)}
                            disabled={deletingId === item.scan_id}
                            aria-label={`Delete scan ${item.scan_id}`}
                            className="rounded-md border border-[#2B3342] bg-[#11151D] p-1.5 text-[#A1A1AA] hover:text-[#F87171] hover:border-[#F87171]/40 transition-colors cursor-pointer disabled:opacity-40"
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
