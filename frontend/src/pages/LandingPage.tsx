import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  FileCode2,
  FolderTree,
  GitPullRequest,
  Lightbulb,
  ShieldCheck,
  Sparkles,
  Terminal,
  TestTube2,
} from 'lucide-react';
import { RepoInput } from '../components/RepoInput';
import { getScoreColor, ScoreRing } from '../components/ScoreRing';
import { useToast } from '../components/Toast';
import { ApiError, startScan } from '../lib/api';
import { SAMPLE_REPORT } from '../lib/sampleData';

const FEATURES = [
  {
    icon: Activity,
    title: 'Repository Health Score',
    description:
      'Transparent 0–100 weighted rubric across six engineering categories with deterministic grading and clear caveats.',
  },
  {
    icon: BookOpen,
    title: 'Documentation Analysis',
    description:
      'Inspects README substance, project description, installation steps, usage code snippets, architecture docs, and structure.',
  },
  {
    icon: TestTube2,
    title: 'Testing & CI Checks',
    description:
      'Detects language-appropriate test runners, test suites, CI workflow files, and automated verification commands.',
  },
  {
    icon: FolderTree,
    title: 'Project Structure Analysis',
    description:
      'Evaluates module organization, build manifests, .gitignore hygiene, and root cleanliness without assuming one language.',
  },
  {
    icon: GitPullRequest,
    title: 'Collaboration Readiness',
    description:
      'Checks open-source licensing, CONTRIBUTING.md, issue and pull request templates, and community Code of Conduct.',
  },
  {
    icon: Lightbulb,
    title: 'Actionable Recommendations',
    description:
      'Prioritizes high-impact gaps with concrete evidence, clear explanations of why they matter, and practical next steps.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Enter your GitHub repository',
    description:
      'Paste any public github.com repository URL. RepoLens validates the URL format strictly before making any API call.',
  },
  {
    step: '02',
    title: 'RepoLens evaluates measurable practices',
    description:
      'Our read-only scanner inspects metadata, file structure, README content, CI workflows, and manifests via GitHub’s REST API.',
  },
  {
    step: '03',
    title: 'Receive your report & recommendations',
    description:
      'Review category breakdowns, inspect rule-by-rule evidence, export JSON or HTML reports, and compare improvements over time.',
  },
];

const BENEFITS = [
  'Improve project documentation so first-time visitors understand setup in minutes',
  'Make portfolio and open-source projects easier to install, run, and evaluate',
  'Prepare repositories for external contributors with clear guidelines and templates',
  'Strengthen engineering practices with consistent linting, formatting, and CI checks',
  'Identify missing development infrastructure before releasing or sharing a repo',
  'Track repository improvements across rescans with side-by-side comparisons',
];

export function LandingPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const handleAnalyze = async (canonicalUrl: string) => {
    setSubmitting(true);
    try {
      const scan = await startScan(canonicalUrl);
      navigate(`/scan?scanId=${encodeURIComponent(scan.scan_id)}`);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Failed to start repository scan. Please try again.';
      showToast(message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
    >
      {/* HERO */}
      <section id="product" className="scroll-mt-24 relative overflow-hidden border-b border-[#2B3D54]">
        <div className="repolens-grid-bg absolute inset-0 opacity-55 pointer-events-none" />
        <div
          aria-hidden="true"
          className="repolens-ambient-drift pointer-events-none absolute -top-24 right-1/4 h-72 w-72 rounded-full bg-[#5B82A6]/12 blur-3xl"
        />

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-22 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded border border-[#D6CEBC]/35 bg-[#131E2C] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#B4B9C2] shadow-[inset_0_1px_0_rgba(214,206,188,0.12)]">
                <Eye className="w-3.5 h-3.5 text-[#D6CEBC]" />
                <span>Repository Intelligence</span>
                <span className="text-[#2B3D54]">|</span>
                <span className="text-[#5B82A6] tabular-nums">26 Calibrated Rules</span>
              </div>

              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#EFECE4] leading-[1.12]">
                Your Repository. <span className="text-[#D6CEBC]">Under the Lens.</span>
              </h1>

              <p className="text-base sm:text-lg text-[#B4B9C2] leading-relaxed max-w-2xl">
                Discover what makes your GitHub repository professional, maintainable, and ready for
                contributors. Analyze documentation, testing, structure, collaboration, and
                engineering practices in seconds.
              </p>

              <div id="analyze" className="scroll-mt-24 pt-2 space-y-3">
                <RepoInput onSubmit={handleAnalyze} isSubmitting={submitting} />

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <Link
                    to="/sample-report"
                    className="platinum-outline inline-flex items-center gap-2 rounded-lg px-4 py-2 font-mono text-xs uppercase tracking-[0.1em] transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#D6CEBC]" />
                    View Sample Report
                  </Link>
                  <span className="font-mono text-[11px] text-[#788290]">
                    Public repositories · Transparent checks · Actionable recommendations
                  </span>
                </div>
              </div>
            </div>

            {/* Hero Example Chronometer Card */}
            <div className="lg:col-span-5">
              <div className="chronometer-card rounded-2xl p-6 shadow-2xl">
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#2B3D54]">
                  <div className="min-w-0">
                    <div className="font-mono text-xs text-[#EFECE4]">
                      {SAMPLE_REPORT.repository.full_name}
                    </div>
                    <div className="font-mono text-[11px] text-[#788290] mt-0.5 tabular-nums">
                      TypeScript · branch: main · 68 files
                    </div>
                  </div>
                  <span className="rounded border border-[#C5A059]/45 bg-[#C5A059]/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#C5A059] shrink-0">
                    Sample Preview
                  </span>
                </div>

                <div className="py-5 flex flex-col sm:flex-row items-center gap-6">
                  <ScoreRing
                    score={SAMPLE_REPORT.overall_score}
                    grade={SAMPLE_REPORT.grade}
                    label={SAMPLE_REPORT.health_label}
                    size={156}
                    strokeWidth={5}
                  />
                  <div className="flex-1 w-full space-y-2.5">
                    {SAMPLE_REPORT.categories.map((cat) => (
                      <div key={cat.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#B4B9C2] truncate pr-2">{cat.label}</span>
                          <span className="font-mono text-[#D6CEBC] tabular-nums">
                            {cat.score !== null ? `${cat.score.toFixed(0)}%` : 'N/A'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#1A283A] overflow-hidden border border-[#2B3D54]/60">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${cat.score ?? 0}%`,
                              backgroundColor: getScoreColor(cat.score),
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#2B3D54] flex items-center justify-between text-xs text-[#788290]">
                  <span className="font-mono text-[11px] uppercase tracking-[0.08em]">
                    Illustrative sample data
                  </span>
                  <Link
                    to="/sample-report"
                    className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[#D6CEBC] hover:text-[#EFECE4] font-medium"
                  >
                    Inspect sample
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="scroll-mt-24 mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-3 mb-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#D6CEBC]">
            Capabilities
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#EFECE4]">
            Evidence-based checks across six engineering pillars
          </h2>
          <p className="text-sm sm:text-base text-[#B4B9C2]">
            RepoLens evaluates measurable repository practices using language-aware static rules—without
            cloning untrusted code or executing setup scripts.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="group rounded-xl border border-[#2B3D54] bg-[#131E2C] p-6 shadow-[inset_0_1px_0_rgba(214,206,188,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D6CEBC] hover:shadow-[inset_0_1px_0_rgba(214,206,188,0.28),0_0_0_1px_rgba(214,206,188,0.25)]"
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#2B3D54] bg-[#0F1722] text-[#D6CEBC] group-hover:border-[#D6CEBC]/75 group-hover:text-[#EFECE4] transition-colors">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#EFECE4]">{feature.title}</h3>
                <p className="mt-2 text-sm text-[#B4B9C2] leading-relaxed">
                  {feature.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="scroll-mt-24 border-y border-[#2B3D54] bg-[#0F1722]/80">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-3 mb-12">
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#5B82A6]">
              Workflow
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#EFECE4]">How RepoLens works</h2>
            <p className="text-sm sm:text-base text-[#B4B9C2]">
              No GitHub API tokens or setup required for public repositories.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {STEPS.map((item) => (
              <div
                key={item.step}
                className="chronometer-card rounded-xl p-6 space-y-3"
              >
                <span className="inline-block font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D6CEBC] rounded border border-[#D6CEBC]/35 bg-[#1A283A] px-2.5 py-1 tabular-nums">
                  STEP {item.step}
                </span>
                <h3 className="text-lg font-semibold text-[#EFECE4]">{item.title}</h3>
                <p className="text-sm text-[#B4B9C2] leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SAMPLE REPORT CALLOUT */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="chronometer-card rounded-2xl p-6 sm:p-8 lg:p-10">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-[#2B3D54]">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded border border-[#C5A059]/45 bg-[#C5A059]/10 px-3 py-0.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#C5A059]">
                Sample Data · Illustrative Example
              </span>
              <h2 className="text-2xl font-bold text-[#EFECE4]">
                See what a RepoLens health report looks like
              </h2>
              <p className="text-sm text-[#B4B9C2] max-w-2xl">
                Below is a sample report built from mock repository data so you can explore check
                evidence, scoring transparency, and prioritized recommendations before scanning your
                own repo.
              </p>
            </div>
            <Link
              to="/sample-report"
              className="platinum-outline inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-mono text-xs uppercase tracking-[0.1em] transition-colors shrink-0"
            >
              Open Full Sample Report
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
            {SAMPLE_REPORT.recommendations.slice(0, 3).map((rec) => (
              <div
                key={rec.rule_id}
                className="rounded-xl border border-[#2B3D54] bg-[#0F1722] p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-[#D6CEBC]">{rec.rule_id}</span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#C5A059]">
                    {rec.priority} priority
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-[#EFECE4]">{rec.title}</h3>
                <p className="text-xs text-[#B4B9C2] leading-relaxed">{rec.suggested_fix}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* DEVELOPER BENEFITS + CLI */}
      <section className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-5">
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#6E9E8B]">
              Built for Developers &amp; Maintainers
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#EFECE4]">
              Turn good code into a repository people trust
            </h2>
            <ul className="space-y-3 pt-1">
              {BENEFITS.map((benefit) => (
                <li key={benefit} className="flex items-start gap-3 text-sm text-[#B4B9C2]">
                  <CheckCircle2 className="w-4 h-4 text-[#6E9E8B] shrink-0 mt-0.5" />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-5 chronometer-card rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.1em] font-semibold text-[#EFECE4]">
              <Terminal className="w-4 h-4 text-[#D6CEBC]" />
              Also available via REST API &amp; CLI
            </div>
            <p className="text-xs text-[#B4B9C2] leading-relaxed">
              Automate repository health reviews locally or in CI using the included Python CLI and
              versioned REST API.
            </p>
            <pre className="rounded-lg border border-[#2B3D54] bg-[#0A1018] p-3.5 text-xs font-mono text-[#EFECE4] overflow-x-auto">
              <code>{`# Analyze from your terminal
repolens analyze https://github.com/owner/repo

# Export standalone HTML report
repolens analyze https://github.com/owner/repo \\
  --format html --output report.html`}</code>
            </pre>
            <div className="flex items-center justify-between text-xs pt-1">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#788290]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#6E9E8B]" />
                Read-only · Zero code execution
              </span>
              <Link
                to="/docs#cli"
                className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B82A6] hover:text-[#D6CEBC]"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                CLI &amp; API Docs
              </Link>
            </div>
          </div>
        </div>
      </section>
    </motion.div>
  );
}
