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
import { ScoreRing } from '../components/ScoreRing';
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
      <section id="product" className="relative overflow-hidden border-b border-[#2B3342]/70">
        <div className="repolens-grid-bg absolute inset-0 opacity-60 pointer-events-none" />
        <div
          aria-hidden="true"
          className="repolens-ambient-drift pointer-events-none absolute -top-24 right-1/4 h-72 w-72 rounded-full bg-[#8B5CF6]/10 blur-3xl"
        />

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-22 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#2B3342] bg-[#171C27] px-3 py-1 text-xs text-[#A1A1AA]">
                <Eye className="w-3.5 h-3.5 text-[#8B5CF6]" />
                <span>Open-Source Repository Intelligence</span>
                <span className="text-[#2B3342]">•</span>
                <span className="font-mono text-[#22D3EE]">26 rules</span>
              </div>

              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#F3F4F6] leading-[1.12]">
                Your Repository. <span className="text-[#8B5CF6]">Under the Lens.</span>
              </h1>

              <p className="text-base sm:text-lg text-[#A1A1AA] leading-relaxed max-w-2xl">
                Discover what makes your GitHub repository professional, maintainable, and ready for
                contributors. Analyze documentation, testing, structure, collaboration, and
                engineering practices in seconds.
              </p>

              <div id="analyze" className="pt-2 space-y-3">
                <RepoInput onSubmit={handleAnalyze} isSubmitting={submitting} />

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <Link
                    to="/sample-report"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#2B3342] bg-[#171C27] px-4 py-2 text-sm font-medium text-[#F3F4F6] hover:bg-[#202735] hover:border-[#8B5CF6]/50 transition-colors"
                  >
                    <Sparkles className="w-4 h-4 text-[#22D3EE]" />
                    View Sample Report
                  </Link>
                  <span className="text-xs text-[#A1A1AA]">
                    Public repositories. Transparent checks. Actionable recommendations.
                  </span>
                </div>
              </div>
            </div>

            {/* Hero Example Visualization */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-[#2B3342] bg-[#171C27] p-6 shadow-2xl">
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#2B3342]">
                  <div className="min-w-0">
                    <div className="font-mono text-xs text-[#22D3EE]">
                      {SAMPLE_REPORT.repository.full_name}
                    </div>
                    <div className="text-xs text-[#A1A1AA] mt-0.5">
                      TypeScript · branch: main · 68 files
                    </div>
                  </div>
                  <span className="rounded-full border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#FBBF24] shrink-0">
                    Sample Preview
                  </span>
                </div>

                <div className="py-5 flex flex-col sm:flex-row items-center gap-6">
                  <ScoreRing
                    score={SAMPLE_REPORT.overall_score}
                    grade={SAMPLE_REPORT.grade}
                    label={SAMPLE_REPORT.health_label}
                    size={136}
                    strokeWidth={8}
                  />
                  <div className="flex-1 w-full space-y-2.5">
                    {SAMPLE_REPORT.categories.map((cat) => (
                      <div key={cat.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#F3F4F6]/90 truncate pr-2">{cat.label}</span>
                          <span className="font-mono text-[#A1A1AA]">
                            {cat.score !== null ? `${cat.score.toFixed(0)}%` : 'N/A'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#202735] overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${cat.score ?? 0}%`,
                              backgroundColor:
                                (cat.score ?? 0) >= 80
                                  ? '#34D399'
                                  : (cat.score ?? 0) >= 65
                                    ? '#22D3EE'
                                    : '#FBBF24',
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#2B3342] flex items-center justify-between text-xs text-[#A1A1AA]">
                  <span className="font-mono">Illustrative sample data</span>
                  <Link
                    to="/sample-report"
                    className="inline-flex items-center gap-1 text-[#8B5CF6] hover:text-[#A78BFA] font-medium"
                  >
                    Inspect full sample
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-3 mb-12">
          <div className="font-mono text-xs uppercase tracking-wider text-[#8B5CF6]">
            Capabilities
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#F3F4F6]">
            Evidence-based checks across six engineering pillars
          </h2>
          <p className="text-sm sm:text-base text-[#A1A1AA]">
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
                className="group rounded-xl border border-[#2B3342] bg-[#171C27] p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#8B5CF6]/55 hover:bg-[#1B2230]"
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#2B3342] bg-[#11151D] text-[#8B5CF6] group-hover:border-[#8B5CF6]/40 group-hover:text-[#22D3EE] transition-colors">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#F3F4F6]">{feature.title}</h3>
                <p className="mt-2 text-sm text-[#A1A1AA] leading-relaxed">
                  {feature.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="border-y border-[#2B3342]/70 bg-[#11151D]/70">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-3 mb-12">
            <div className="font-mono text-xs uppercase tracking-wider text-[#22D3EE]">
              Workflow
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#F3F4F6]">How RepoLens works</h2>
            <p className="text-sm sm:text-base text-[#A1A1AA]">
              No GitHub API tokens or setup required for public repositories.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-[#2B3342] bg-[#171C27] p-6 space-y-3"
              >
                <span className="inline-block font-mono text-xs font-semibold text-[#8B5CF6] rounded bg-[#8B5CF6]/10 border border-[#8B5CF6]/30 px-2.5 py-1">
                  STEP {item.step}
                </span>
                <h3 className="text-lg font-semibold text-[#F3F4F6]">{item.title}</h3>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SAMPLE REPORT CALLOUT */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-[#2B3342] bg-[#171C27] p-6 sm:p-8 lg:p-10">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-[#2B3342]">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-3 py-0.5 font-mono text-xs text-[#FBBF24]">
                Sample Data · Illustrative Example
              </span>
              <h2 className="text-2xl font-bold text-[#F3F4F6]">
                See what a RepoLens health report looks like
              </h2>
              <p className="text-sm text-[#A1A1AA] max-w-2xl">
                Below is a sample report built from mock repository data so you can explore check
                evidence, scoring transparency, and prioritized recommendations before scanning your
                own repo.
              </p>
            </div>
            <Link
              to="/sample-report"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#202735] border border-[#2B3342] px-5 py-2.5 text-sm font-medium text-[#F3F4F6] hover:border-[#8B5CF6] transition-colors shrink-0"
            >
              Open Full Sample Report
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
            {SAMPLE_REPORT.recommendations.slice(0, 3).map((rec) => (
              <div
                key={rec.rule_id}
                className="rounded-xl border border-[#2B3342] bg-[#11151D] p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-[#8B5CF6]">{rec.rule_id}</span>
                  <span className="font-mono text-[11px] uppercase text-[#FBBF24]">
                    {rec.priority} priority
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-[#F3F4F6]">{rec.title}</h3>
                <p className="text-xs text-[#A1A1AA] leading-relaxed">{rec.suggested_fix}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* DEVELOPER BENEFITS + CLI */}
      <section className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-5">
            <div className="font-mono text-xs uppercase tracking-wider text-[#34D399]">
              Built for Developers & Maintainers
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#F3F4F6]">
              Turn good code into a repository people trust
            </h2>
            <ul className="space-y-3 pt-1">
              {BENEFITS.map((benefit) => (
                <li key={benefit} className="flex items-start gap-3 text-sm text-[#A1A1AA]">
                  <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-[#2B3342] bg-[#11151D] p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F4F6]">
              <Terminal className="w-4 h-4 text-[#22D3EE]" />
              Also available via REST API & CLI
            </div>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Automate repository health reviews locally or in CI using the included Python CLI and
              versioned REST API.
            </p>
            <pre className="rounded-lg border border-[#2B3342] bg-[#0B0D12] p-3.5 text-xs font-mono text-[#F3F4F6] overflow-x-auto">
              <code>{`# Analyze from your terminal
repolens analyze https://github.com/owner/repo

# Export standalone HTML report
repolens analyze https://github.com/owner/repo \\
  --format html --output report.html`}</code>
            </pre>
            <div className="flex items-center justify-between text-xs pt-1">
              <span className="inline-flex items-center gap-1.5 text-[#A1A1AA]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />
                Read-only · Zero code execution
              </span>
              <Link
                to="/docs#cli"
                className="inline-flex items-center gap-1 text-[#22D3EE] hover:underline"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                CLI & API Docs
              </Link>
            </div>
          </div>
        </div>
      </section>
    </motion.div>
  );
}
