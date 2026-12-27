import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  Code2,
  Download,
  ExternalLink,
  FileCode,
  FileJson,
  GitBranch,
  Globe,
  Info,
  RefreshCw,
  Search,
  Share2,
  Star,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CategoryCard } from '../components/CategoryCard';
import { CheckRow } from '../components/CheckRow';
import { RecommendationCard } from '../components/RecommendationCard';
import { getScoreColor, ScoreRing } from '../components/ScoreRing';
import { ReportSkeleton } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import {
  ApiError,
  getReport,
  getReportHtmlDownloadUrl,
  getReportJsonDownloadUrl,
  rescanRepository,
} from '../lib/api';
import { saveReportToLocalHistory } from '../lib/history';
import { SAMPLE_REPORT } from '../lib/sampleData';
import type { ReportResponse } from '../types/repolens';

interface ReportPageProps {
  isSample?: boolean;
}

export function ReportPage({ isSample = false }: ReportPageProps) {
  const { scanId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [report, setReport] = useState<ReportResponse | null>(isSample ? SAMPLE_REPORT : null);
  const [loading, setLoading] = useState(!isSample);
  const [error, setError] = useState<string | null>(null);
  const [rescanning, setRescanning] = useState(false);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    if (isSample) {
      setReport(SAMPLE_REPORT);
      setLoading(false);
      setError(null);
      return;
    }

    if (!scanId) {
      setError('Missing scan identifier.');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    getReport(scanId)
      .then((data) => {
        if (cancelled) return;
        setReport(data);
        saveReportToLocalHistory(data);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load repository report.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [scanId, isSample]);

  const filteredFindings = useMemo(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.findings.filter((f) => {
      if (statusFilter !== 'all' && f.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      if (severityFilter !== 'all' && f.severity !== severityFilter) return false;
      if (
        q &&
        !f.rule_id.toLowerCase().includes(q) &&
        !f.rule_name.toLowerCase().includes(q) &&
        !f.explanation.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [report, statusFilter, categoryFilter, severityFilter, searchQuery]);

  const handleRescan = async () => {
    if (!report || report.is_sample) return;
    setRescanning(true);
    try {
      const next = await rescanRepository(report.scan_id);
      navigate(`/scan?scanId=${encodeURIComponent(next.scan_id)}`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not trigger rescan.', 'error');
    } finally {
      setRescanning(false);
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Report link copied to clipboard.', 'success');
    } catch {
      showToast('Copy failed — copy the URL directly from your address bar.', 'info');
    }
  };

  const handleSampleJsonDownload = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `repolens-sample-report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) return <ReportSkeleton />;

  if (error || !report) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-[#F87171] mx-auto" />
        <h1 className="text-2xl font-bold text-[#F3F4F6]">Report unavailable</h1>
        <p className="text-sm text-[#A1A1AA]">{error || 'The requested report was not found.'}</p>
        <div className="flex justify-center gap-3 pt-2">
          <Link
            to="/"
            className="rounded-lg bg-[#8B5CF6] px-4 py-2 text-sm font-medium text-white hover:bg-[#7C3AED]"
          >
            Analyze Another Repository
          </Link>
          <Link
            to="/history"
            className="rounded-lg border border-[#2B3342] bg-[#171C27] px-4 py-2 text-sm font-medium text-[#F3F4F6] hover:bg-[#202735]"
          >
            View History
          </Link>
        </div>
      </div>
    );
  }

  const repo = report.repository;
  const chartData = report.categories.map((c) => ({
    name: c.label.replace('Security & Dependency Hygiene', 'Security & Deps').replace('Collaboration Readiness', 'Collaboration'),
    score: c.score ?? 0,
    rawScore: c.score,
    weight: c.weight,
  }));

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8"
    >
      {/* Sample data banner */}
      {report.is_sample && (
        <div className="rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-2 text-[#FBBF24]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>Sample Report:</strong> This view displays illustrative sample data—not a live
              GitHub scan.
            </span>
          </div>
          <Link
            to="/#analyze"
            className="rounded-md bg-[#FBBF24] px-3 py-1 text-xs font-semibold text-[#0B0D12] hover:bg-[#F59E0B]"
          >
            Scan a Real Repository
          </Link>
        </div>
      )}

      {/* Report Header */}
      <div className="rounded-2xl border border-[#2B3342] bg-[#171C27] p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#2B3342] bg-[#11151D] px-2.5 py-0.5 font-mono text-xs text-[#A1A1AA]">
                <Globe className="w-3 h-3 text-[#22D3EE]" />
                {repo.visibility}
              </span>
              {repo.primary_language && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#8B5CF6]/35 bg-[#8B5CF6]/10 px-2.5 py-0.5 font-mono text-xs text-[#8B5CF6]">
                  <Code2 className="w-3 h-3" />
                  {repo.primary_language}
                </span>
              )}
              {repo.default_branch && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#2B3342] bg-[#11151D] px-2.5 py-0.5 font-mono text-xs text-[#A1A1AA]">
                  <GitBranch className="w-3 h-3" />
                  {repo.default_branch}
                </span>
              )}
              {repo.archived && (
                <span className="rounded-full border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-2.5 py-0.5 font-mono text-xs text-[#FBBF24]">
                  Archived
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-[#F3F4F6] break-words">
              {repo.full_name}
            </h1>

            <p className="text-sm text-[#A1A1AA] max-w-3xl leading-relaxed">
              {repo.description || 'No repository description set on GitHub.'}
            </p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-[#A1A1AA] font-mono">
              <a
                href={repo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#22D3EE] hover:underline break-all"
              >
                {repo.url}
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                Scanned {new Date(report.scanned_at).toLocaleString()}
              </span>
              {repo.updated_at && (
                <span>Updated {new Date(repo.updated_at).toLocaleDateString()}</span>
              )}
              {typeof repo.stars === 'number' && (
                <span className="inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 text-[#FBBF24]" />
                  {repo.stars.toLocaleString()}
                </span>
              )}
              <span>{repo.file_count} files</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!report.is_sample && (
              <button
                type="button"
                onClick={handleRescan}
                disabled={rescanning}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B5CF6] px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-[#7C3AED] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${rescanning ? 'animate-spin' : ''}`} />
                Rescan
              </button>
            )}

            {report.is_sample ? (
              <button
                type="button"
                onClick={handleSampleJsonDownload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3342] bg-[#11151D] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#F3F4F6] hover:bg-[#202735] cursor-pointer"
              >
                <FileJson className="w-4 h-4 text-[#22D3EE]" />
                Download JSON
              </button>
            ) : (
              <>
                <a
                  href={getReportJsonDownloadUrl(report.scan_id)}
                  download
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3342] bg-[#11151D] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#F3F4F6] hover:bg-[#202735] transition-colors"
                >
                  <FileJson className="w-4 h-4 text-[#22D3EE]" />
                  Download JSON
                </a>
                <a
                  href={getReportHtmlDownloadUrl(report.scan_id)}
                  download
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3342] bg-[#11151D] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#F3F4F6] hover:bg-[#202735] transition-colors"
                >
                  <FileCode className="w-4 h-4 text-[#34D399]" />
                  Export HTML
                </a>
              </>
            )}

            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3342] bg-[#11151D] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#F3F4F6] hover:bg-[#202735] transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-[#A1A1AA]" />
              Share Report
            </button>
          </div>
        </div>
      </div>

      {/* Overall Score + Category Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl border border-[#2B3342] bg-[#171C27] p-6 flex flex-col items-center justify-between text-center space-y-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
              Overall Health Score
            </h2>
            <p className="font-mono text-xs text-[#A1A1AA]">
              Scanner v{report.scanner_version} · Rubric v{report.rubric_version}
            </p>
          </div>

          <ScoreRing
            score={report.overall_score}
            grade={report.grade}
            label={report.health_label}
          />

          <p className="text-sm text-[#F3F4F6]/90 leading-relaxed max-w-sm">
            {report.score_explanation}
          </p>

          <div className="w-full rounded-lg border border-[#2B3342] bg-[#11151D] p-3 text-left text-xs text-[#A1A1AA] flex items-start gap-2">
            <Info className="w-4 h-4 text-[#8B5CF6] shrink-0 mt-0.5" />
            <span>{report.disclaimer}</span>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-[#2B3342] bg-[#171C27] p-6 flex flex-col justify-between space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#F3F4F6]">Category Score Distribution</h2>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Each category is scored 0–100 across evaluated checks and weighted toward the overall
              score.
            </p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#2B3342" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tick={{ fill: '#A1A1AA', fontSize: 11 }}
                  axisLine={{ stroke: '#2B3342' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={126}
                  tick={{ fill: '#F3F4F6', fontSize: 12 }}
                  axisLine={{ stroke: '#2B3342' }}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(139, 92, 246, 0.08)' }}
                  contentStyle={{
                    backgroundColor: '#11151D',
                    borderColor: '#2B3342',
                    borderRadius: '8px',
                    color: '#F3F4F6',
                    fontSize: '12px',
                  }}
                  formatter={(value: number, _name: string, props: { payload?: { rawScore?: number | null; weight?: number } }) => [
                    props.payload?.rawScore === null
                      ? 'Not Evaluated'
                      : `${Number(value).toFixed(1)} / 100 (weight ${props.payload?.weight}%)`,
                    'Score',
                  ]}
                />
                <Bar dataKey="score" radius={[0, 6, 6, 0]} barSize={20}>
                  {chartData.map((entry, idx) => (
                    <Cell key={idx} fill={getScoreColor(entry.rawScore)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {report.limitations.length > 0 && (
            <div className="rounded-lg border border-[#FBBF24]/30 bg-[#FBBF24]/8 p-3 text-xs text-[#F3F4F6]/90 space-y-1">
              <div className="font-semibold text-[#FBBF24]">Scan Limitations</div>
              <ul className="list-disc pl-4 space-y-0.5 text-[#A1A1AA]">
                {report.limitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Category Breakdown Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-[#F3F4F6]">Category Breakdown</h2>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Click any category to expand its individual check findings and evidence.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
          {report.categories.map((cat) => (
            <CategoryCard
              key={cat.category}
              category={cat}
              findings={report.findings.filter((f) => f.category === cat.category)}
            />
          ))}
        </div>
      </section>

      {/* Prioritized Recommendations */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-[#F3F4F6]">
              Prioritized Recommendations ({report.recommendations.length})
            </h2>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Ordered by priority (High → Medium → Low) and potential score impact.
            </p>
          </div>
        </div>

        {report.recommendations.length === 0 ? (
          <div className="rounded-xl border border-[#34D399]/30 bg-[#34D399]/5 p-6 text-sm text-[#34D399]">
            All evaluated checks passed under the current RepoLens rubric—no open recommendations.
          </div>
        ) : (
          <div className="space-y-3">
            {report.recommendations.map((rec, idx) => (
              <RecommendationCard
                key={rec.rule_id}
                recommendation={rec}
                defaultExpanded={idx === 0}
              />
            ))}
          </div>
        )}
      </section>

      {/* Full Check Results with Filters */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#F3F4F6]">
              All Check Results ({filteredFindings.length} / {report.findings.length})
            </h2>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Filter by status, category, or severity to inspect exact evidence for each rule.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search rule ID or text..."
              aria-label="Search check results"
              className="w-full rounded-lg border border-[#2B3342] bg-[#11151D] pl-9 pr-3 py-2 text-sm text-[#F3F4F6] placeholder-[#A1A1AA]/60 focus:border-[#8B5CF6] focus:outline-none"
            />
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#2B3342] bg-[#171C27] p-3.5">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
            {[
              { id: 'all', label: 'All' },
              { id: 'passed', label: 'Passed' },
              { id: 'failed', label: 'Failed' },
              { id: 'warning', label: 'Warning' },
              { id: 'not_evaluated', label: 'Not Evaluated' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  statusFilter === st.id
                    ? 'bg-[#8B5CF6] text-white'
                    : 'bg-[#11151D] text-[#A1A1AA] hover:text-[#F3F4F6] border border-[#2B3342]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-[#2B3342] bg-[#11151D] px-3 py-1.5 text-xs text-[#F3F4F6] focus:border-[#8B5CF6] focus:outline-none"
            >
              <option value="all">All Categories</option>
              {report.categories.map((c) => (
                <option key={c.category} value={c.category}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="rounded-lg border border-[#2B3342] bg-[#11151D] px-3 py-1.5 text-xs text-[#F3F4F6] focus:border-[#8B5CF6] focus:outline-none"
            >
              <option value="all">All Severities</option>
              <option value="high">High Severity</option>
              <option value="medium">Medium Severity</option>
              <option value="low">Low Severity</option>
            </select>
          </div>
        </div>

        {filteredFindings.length === 0 ? (
          <div className="rounded-xl border border-[#2B3342] bg-[#171C27] p-8 text-center text-sm text-[#A1A1AA]">
            No checks match your active filters.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredFindings.map((finding) => (
              <CheckRow key={finding.rule_id} finding={finding} />
            ))}
          </div>
        )}
      </section>

      {/* Bottom export bar */}
      {!report.is_sample && (
        <div className="rounded-xl border border-[#2B3342] bg-[#11151D] p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#A1A1AA]">
          <span className="font-mono">
            Scan ID: {report.scan_id} · Duration: {report.duration_ms ?? 0}ms
          </span>
          <div className="flex items-center gap-3">
            <a
              href={getReportJsonDownloadUrl(report.scan_id)}
              download
              className="inline-flex items-center gap-1 text-[#22D3EE] hover:underline"
            >
              <Download className="w-3.5 h-3.5" />
              JSON Report
            </a>
            <a
              href={getReportHtmlDownloadUrl(report.scan_id)}
              download
              className="inline-flex items-center gap-1 text-[#34D399] hover:underline"
            >
              <Download className="w-3.5 h-3.5" />
              Printable HTML Report
            </a>
          </div>
        </div>
      )}
    </motion.div>
  );
}
