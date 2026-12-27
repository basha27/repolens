import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, Search } from 'lucide-react';

interface DocSection {
  id: string;
  title: string;
  keywords: string;
  content: React.ReactNode;
}

const RULE_TABLE = [
  ['DOC-001', 'Documentation', '5', 'README exists and contains meaningful prose'],
  ['DOC-002', 'Documentation', '4', 'Clear GitHub description and README opening summary'],
  ['DOC-003', 'Documentation', '5', 'Installation & setup instructions with commands'],
  ['DOC-004', 'Documentation', '4', 'Usage section and fenced code examples'],
  ['DOC-005', 'Documentation', '4', 'Architecture or project overview documentation'],
  ['DOC-006', 'Documentation', '3', 'README section structure and formatting readability'],
  ['TEST-001', 'Testing & CI', '5', 'Language-appropriate automated test configuration'],
  ['TEST-002', 'Testing & CI', '5', 'Recognized test files or test directories'],
  ['CI-001', 'Testing & CI', '5', 'GitHub Actions or CI pipeline configuration'],
  ['CI-002', 'Testing & CI', '5', 'CI executes build, lint, or test verification commands'],
  ['STRUCT-001', 'Project Structure', '4', 'Organized source directory layout'],
  ['STRUCT-002', 'Project Structure', '4', 'Ecosystem dependency or build manifest'],
  ['STRUCT-003', 'Project Structure', '4', '.gitignore hygiene and absence of tracked caches'],
  ['STRUCT-004', 'Project Structure', '3', 'Coherent root layout and cleanliness'],
  ['MAINT-001', 'Maintainability', '3', '.editorconfig editor consistency file'],
  ['MAINT-002', 'Maintainability', '5', 'Static analysis / linter configuration'],
  ['MAINT-003', 'Maintainability', '4', 'Automated code formatter configuration'],
  ['MAINT-004', 'Maintainability', '3', 'Dev tooling (Docker/Makefile), changelog, or releases'],
  ['COLLAB-001', 'Collaboration', '5', 'Recognized open-source LICENSE file'],
  ['COLLAB-002', 'Collaboration', '4', 'CONTRIBUTING.md guidelines'],
  ['COLLAB-003', 'Collaboration', '3', 'Issue templates and pull request template'],
  ['COLLAB-004', 'Collaboration', '3', 'Community CODE_OF_CONDUCT.md'],
  ['SEC-001', 'Security & Deps', '3', 'SECURITY.md vulnerability reporting policy'],
  ['SEC-002', 'Security & Deps', '2.5', 'Dependency lockfile or version pinning'],
  ['SEC-003', 'Security & Deps', '2', 'Automated dependency updates (Dependabot / Renovate)'],
  ['SEC-004', 'Security & Deps', '2.5', 'Static check for commonly miscommitted secret filenames'],
];

export function DocsPage() {
  const [query, setQuery] = useState('');

  const sections: DocSection[] = useMemo(
    () => [
      {
        id: 'overview',
        title: 'What RepoLens Does',
        keywords: 'overview introduction product purpose',
        content: (
          <div className="space-y-3 text-sm text-[#A1A1AA] leading-relaxed">
            <p>
              <strong className="text-[#F3F4F6]">RepoLens</strong> is an open-source repository
              intelligence platform that evaluates public GitHub repositories against measurable
              software engineering, documentation, testing, structure, collaboration, and dependency
              hygiene practices.
            </p>
            <p>
              Every check is read-only and powered by GitHub&apos;s public REST API. RepoLens never
              clones repositories by default, never installs third-party packages, and never
              executes code from analyzed repositories.
            </p>
          </div>
        ),
      },
      {
        id: 'how-to-use',
        title: 'How to Use RepoLens',
        keywords: 'usage quickstart scan report export compare',
        content: (
          <ol className="list-decimal pl-5 space-y-2 text-sm text-[#A1A1AA] leading-relaxed">
            <li>
              Paste any public GitHub repository root URL (such as{' '}
              <code className="text-[#22D3EE]">https://github.com/owner/repository</code>) on the
              landing page.
            </li>
            <li>
              Click <strong className="text-[#F3F4F6]">Analyze Repository</strong>. RepoLens
              validates the URL and advances through nine live scan stages.
            </li>
            <li>
              Review your overall score, six category breakdowns, rule evidence, and prioritized
              recommendations.
            </li>
            <li>
              Export the report as <strong className="text-[#F3F4F6]">JSON</strong> or printable{' '}
              <strong className="text-[#F3F4F6]">HTML</strong>, apply improvements to your repo, and
              use <strong className="text-[#F3F4F6]">Rescan</strong> +{' '}
              <strong className="text-[#F3F4F6]">History → Compare</strong> to measure progress.
            </li>
          </ol>
        ),
      },
      {
        id: 'rules',
        title: 'What Is Checked (26 Rules)',
        keywords: 'rules checks documentation testing ci structure maintainability collaboration security',
        content: (
          <div className="space-y-4">
            <p className="text-sm text-[#A1A1AA]">
              RepoLens v1.0.0 runs 26 deterministic, language-aware rules across six categories.
              Empty files are not rewarded.
            </p>
            <div className="overflow-x-auto rounded-lg border border-[#2B3342]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#11151D] text-[#A1A1AA] border-b border-[#2B3342]">
                  <tr>
                    <th className="p-3 font-mono">Rule ID</th>
                    <th className="p-3">Category</th>
                    <th className="p-3 font-mono">Weight</th>
                    <th className="p-3">What is evaluated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2B3342]/70 bg-[#171C27]">
                  {RULE_TABLE.map(([id, cat, weight, desc]) => (
                    <tr key={id} id={`rules-${cat.toLowerCase().split(' ')[0]}`}>
                      <td className="p-3 font-mono text-[#8B5CF6] font-semibold whitespace-nowrap">
                        {id}
                      </td>
                      <td className="p-3 text-[#F3F4F6] whitespace-nowrap">{cat}</td>
                      <td className="p-3 font-mono text-[#A1A1AA]">{weight}</td>
                      <td className="p-3 text-[#A1A1AA]">{desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ),
      },
      {
        id: 'scoring',
        title: 'Scoring Methodology',
        keywords: 'scoring rubric weights grades normalization not evaluated',
        content: (
          <div className="space-y-4 text-sm text-[#A1A1AA] leading-relaxed">
            <p>
              The RepoLens Rubric (v1.0.0) assigns explicit weights totaling 100 points:
              Documentation (25), Testing &amp; CI (20), Project Structure (15), Maintainability
              (15), Collaboration Readiness (15), and Security &amp; Dependency Hygiene (10).
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong className="text-[#34D399]">Passed</strong> earns 100% of the rule&apos;s
                weight.
              </li>
              <li>
                <strong className="text-[#FBBF24]">Warning</strong> earns 50% (partial evidence).
              </li>
              <li>
                <strong className="text-[#F87171]">Failed</strong> earns 0%.
              </li>
              <li>
                <strong className="text-[#F3F4F6]">Not Evaluated</strong> is excluded from the
                category denominator so unapplicable checks neither inflate nor penalize your
                score.
              </li>
            </ul>
            <p className="font-mono text-xs bg-[#11151D] border border-[#2B3342] rounded-lg p-3 text-[#F3F4F6]">
              Grade Bands: A (90–100 Excellent) · B (80–89 Good) · C (65–79 Developing) · D (50–64
              Needs Improvement) · F (0–49 Poor)
            </p>
          </div>
        ),
      },
      {
        id: 'limitations',
        title: 'Limitations & Transparency',
        keywords: 'limitations disclaimer code review security audit truncated',
        content: (
          <div className="space-y-3 text-sm text-[#A1A1AA] leading-relaxed">
            <p>
              RepoLens evaluates measurable repository hygiene indicators. It is{' '}
              <strong className="text-[#F3F4F6]">not</strong> a replacement for human code review, a
              bug-free guarantee, a comprehensive vulnerability scanner, or a security certification.
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Only public GitHub repositories are supported.</li>
              <li>
                Very large repositories may return truncated trees from GitHub&apos;s Git Trees API;
                when that happens, RepoLens explicitly surfaces a limitation warning.
              </li>
              <li>
                Unconventional test locations or inline tests may be reported with lower confidence.
              </li>
            </ul>
          </div>
        ),
      },
      {
        id: 'api',
        title: 'REST API Reference',
        keywords: 'api rest endpoints json html health scans reports',
        content: (
          <div className="space-y-3 text-sm text-[#A1A1AA]">
            <p>All API routes are versioned under <code className="text-[#22D3EE]">/api/v1</code>:</p>
            <pre className="rounded-lg border border-[#2B3342] bg-[#0B0D12] p-4 font-mono text-xs text-[#F3F4F6] overflow-x-auto">
              <code>{`GET    /health
GET    /api/v1/health
POST   /api/v1/scans                     # Body: { "url": "https://github.com/owner/repo" }
GET    /api/v1/scans/{scan_id}           # Live stage & status
GET    /api/v1/reports/{scan_id}         # Complete JSON report object
GET    /api/v1/reports/{scan_id}/json    # Download JSON attachment
GET    /api/v1/reports/{scan_id}/html    # Download printable HTML report
POST   /api/v1/scans/{scan_id}/rescan    # Trigger fresh scan for same repository
GET    /api/v1/repositories/{owner}/{repo}
GET    /api/v1/compare/{scan_id_1}/{scan_id_2}
DELETE /api/v1/history/{scan_id}`}</code>
            </pre>
          </div>
        ),
      },
      {
        id: 'cli',
        title: 'CLI & GitHub Action Usage',
        keywords: 'cli terminal command line github action workflow ci',
        content: (
          <div className="space-y-4 text-sm text-[#A1A1AA]">
            <p>Install the Python package in editable mode from <code className="text-[#F3F4F6]">backend/</code> to use the CLI:</p>
            <pre className="rounded-lg border border-[#2B3342] bg-[#0B0D12] p-4 font-mono text-xs text-[#F3F4F6] overflow-x-auto">
              <code>{`pip install -e ./backend

# Print colored terminal summary
repolens analyze https://github.com/owner/repository

# Export JSON or HTML report
repolens analyze https://github.com/owner/repository --format json -o report.json
repolens report report.json --format html -o report.html

# Compare two saved reports
repolens compare before.json after.json

# Fail CI only when you explicitly set --min-score
repolens analyze https://github.com/owner/repository --min-score 75`}</code>
            </pre>
          </div>
        ),
      },
      {
        id: 'contributing',
        title: 'Contributing',
        keywords: 'contributing open source pull request issues',
        content: (
          <div className="space-y-2 text-sm text-[#A1A1AA] leading-relaxed">
            <p>
              Contributions are welcome! Check <code className="text-[#F3F4F6]">CONTRIBUTING.md</code>{' '}
              in the GitHub repository for local development setup, rule authoring conventions, and
              test expectations.
            </p>
            <p>
              New scanner rules should be deterministic, language-aware, non-empty-checking, and
              backed by mocked fixture unit tests.
            </p>
          </div>
        ),
      },
      {
        id: 'privacy',
        title: 'Privacy & Security',
        keywords: 'privacy policy security ssrf tokens rate limit',
        content: (
          <div className="space-y-2 text-sm text-[#A1A1AA] leading-relaxed">
            <p>
              RepoLens enforces strict HTTPS <code className="text-[#F3F4F6]">github.com</code> URL
              validation, allowlists outbound API calls exclusively to{' '}
              <code className="text-[#F3F4F6]">api.github.com</code> (SSRF protection), redacts any
              configured server tokens from structured logs, and sanitizes all repository metadata
              in exported HTML reports.
            </p>
            <p>
              No user credentials or private repository contents are collected. Scan history in the
              browser is stored locally in <code className="text-[#F3F4F6]">localStorage</code>,
              and public scan results can be deleted via the History page or{' '}
              <code className="text-[#F3F4F6]">DELETE /api/v1/history/&#123;scan_id&#125;</code>.
            </p>
          </div>
        ),
      },
      {
        id: 'terms',
        title: 'Terms of Use & FAQ',
        keywords: 'terms faq license mit rate limits',
        content: (
          <div className="space-y-3 text-sm text-[#A1A1AA] leading-relaxed">
            <p>
              RepoLens is released under the MIT License and provided &ldquo;as is&rdquo; without
              warranty. Please respect GitHub&apos;s API terms and avoid automated high-frequency
              scraping against hosted instances.
            </p>
            <div className="space-y-2 pt-2">
              <p>
                <strong className="text-[#F3F4F6]">Q: Why do I need no GitHub login?</strong>
                <br />
                A: Public repositories can be inspected via GitHub&apos;s public REST API. Hosting
                administrators may optionally configure a server-side <code>GITHUB_TOKEN</code> to
                increase GitHub&apos;s hourly API rate limit from 60 to 5,000 requests/hour.
              </p>
              <p>
                <strong className="text-[#F3F4F6]">Q: Can RepoLens scan private repos?</strong>
                <br />
                A: Not in v1.0.0. RepoLens intentionally scans public repositories only so users do
                not have to grant repository OAuth credentials.
              </p>
            </div>
          </div>
        ),
      },
    ],
    []
  );

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sections;
    return sections.filter(
      (s) => s.title.toLowerCase().includes(q) || s.keywords.toLowerCase().includes(q)
    );
  }, [sections, query]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Sidebar */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="lg:sticky lg:top-24 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F4F6]">
              <BookOpen className="w-4 h-4 text-[#8B5CF6]" />
              Documentation
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter docs..."
                aria-label="Filter documentation sections"
                className="w-full rounded-lg border border-[#2B3342] bg-[#11151D] pl-9 pr-3 py-2 text-xs text-[#F3F4F6] placeholder-[#A1A1AA]/60 focus:border-[#8B5CF6] focus:outline-none"
              />
            </div>

            <nav aria-label="Documentation sections" className="space-y-1">
              {filteredSections.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="block rounded-md px-3 py-1.5 text-sm text-[#A1A1AA] hover:bg-[#171C27] hover:text-[#F3F4F6] transition-colors"
                >
                  {sec.title}
                </a>
              ))}
            </nav>
          </div>
        </aside>

        {/* Main Docs Content */}
        <div className="lg:col-span-9 space-y-8">
          <div className="border-b border-[#2B3342] pb-6 space-y-2">
            <div className="font-mono text-xs uppercase tracking-wider text-[#22D3EE]">
              RepoLens v1.0.0 Documentation
            </div>
            <h1 className="text-3xl font-bold text-[#F3F4F6]">
              Rules, Scoring Rubric, API &amp; CLI Guide
            </h1>
            <p className="text-sm text-[#A1A1AA]">
              Everything you need to understand how RepoLens inspects public repositories and
              calculates transparent health scores.
            </p>
          </div>

          {filteredSections.length === 0 ? (
            <div className="rounded-xl border border-[#2B3342] bg-[#171C27] p-8 text-center text-sm text-[#A1A1AA]">
              No documentation sections match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filteredSections.map((sec) => (
              <section
                key={sec.id}
                id={sec.id}
                className="scroll-mt-24 rounded-xl border border-[#2B3342] bg-[#171C27] p-6 space-y-4"
              >
                <h2 className="text-xl font-bold text-[#F3F4F6]">{sec.title}</h2>
                {sec.content}
              </section>
            ))
          )}
        </div>
      </div>
    </motion.div>
  );
}
