import crypto from 'node:crypto';
import type {
  CategoryScore,
  CheckStatus,
  Finding,
  Priority,
  Recommendation,
  ReportResponse,
  RepositoryInfo,
  Severity,
} from '../../src/types/repolens';
import { validateGitHubRepoUrl } from '../../src/lib/urlValidation';

export const APP_VERSION = '1.0.0';
export const SCANNER_VERSION = '1.0.0';
export const RUBRIC_VERSION = '1.0.0';

export const SCORE_DISCLAIMER =
  'RepoLens health score is based on repository practices detected by its current ruleset. It is not a measure of code correctness, production readiness, or security certification.';

const ALLOWED_API_HOSTS = new Set(['api.github.com']);
const MAX_DECODED_BYTES = 200_000;

export class ScannerApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 502) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function generateScanId(): string {
  return `rl_${crypto.randomBytes(12).toString('base64url')}`;
}

function assertAllowedGitHubApiUrl(url: string): void {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !ALLOWED_API_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new ScannerApiError('SSRF_BLOCKED', 'Outbound host is not allowlisted.', 400);
  }
}

async function ghGetJson(
  path: string,
  token?: string,
  opts: { allow404?: boolean; allow409?: boolean } = {}
): Promise<{ status: number; data: unknown }> {
  const url = `https://api.github.com${path}`;
  assertAllowedGitHubApiUrl(url);

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': `RepoLens/${APP_VERSION} (+https://github.com/basha27/repolens)`,
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  for (let attempt = 0; attempt <= 2; attempt++) {
    let resp: Response;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 14_000);
      try {
        resp = await fetch(url, { headers, redirect: 'manual', signal: controller.signal });
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        continue;
      }
      throw new ScannerApiError(
        'GITHUB_TIMEOUT',
        'Timed out while communicating with the GitHub API. Please retry.',
        504
      );
    }

    if (resp.status === 404 && opts.allow404) return { status: 404, data: null };
    if (resp.status === 409 && opts.allow409) return { status: 409, data: null };

    if (
      resp.status === 429 ||
      (resp.status === 403 && resp.headers.get('x-ratelimit-remaining') === '0')
    ) {
      throw new ScannerApiError(
        'GITHUB_RATE_LIMITED',
        'GitHub API rate limit was reached while fetching repository data. Please try again shortly or configure GITHUB_TOKEN on the server.',
        429
      );
    }

    if (resp.status === 403) {
      throw new ScannerApiError(
        'GITHUB_FORBIDDEN',
        'GitHub denied access to this repository. Ensure the repository is public.',
        403
      );
    }

    if (resp.status >= 500) {
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        continue;
      }
      throw new ScannerApiError(
        'GITHUB_UPSTREAM_ERROR',
        'GitHub API returned a server error. Please try again shortly.',
        502
      );
    }

    if (resp.status >= 400) {
      throw new ScannerApiError(
        'GITHUB_API_ERROR',
        `GitHub API returned an unexpected status (${resp.status}).`,
        502
      );
    }

    const data = await resp.json().catch(() => null);
    return { status: resp.status, data };
  }

  throw new ScannerApiError('GITHUB_NETWORK_ERROR', 'Failed to reach GitHub API.', 502);
}

interface TreeBlob {
  path: string;
  lowerPath: string;
  name: string;
  lowerName: string;
  suffix: string;
  depth: number;
  type: 'blob' | 'tree';
  size: number;
}

interface ScanCtx {
  owner: string;
  repo: string;
  canonicalUrl: string;
  repoData: Record<string, unknown>;
  languages: Record<string, number>;
  blobs: TreeBlob[];
  dirs: TreeBlob[];
  blobMap: Map<string, TreeBlob>;
  treeTruncated: boolean;
  isEmpty: boolean;
  readmePath: string | null;
  readmeContent: string | null;
  fileContents: Map<string, string>;
  releases: Array<Record<string, unknown>>;
  primaryLanguage: string | null;
  detectedLanguages: Set<string>;
}

function makeBlob(path: string, type: string, size: number): TreeBlob {
  const parts = path.split('/');
  const name = parts[parts.length - 1] || path;
  const dot = name.lastIndexOf('.');
  const suffix = dot > 0 ? name.slice(dot).toLowerCase() : '';
  return {
    path,
    lowerPath: path.toLowerCase(),
    name,
    lowerName: name.toLowerCase(),
    suffix,
    depth: parts.length - 1,
    type: type === 'tree' ? 'tree' : 'blob',
    size: Number.isFinite(size) ? size : 0,
  };
}

function hasMeaningful(ctx: ScanCtx, entry: TreeBlob, minBytes = 20): boolean {
  const content = ctx.fileContents.get(entry.lowerPath);
  if (content !== undefined) return content.trim().length >= minBytes;
  return entry.size > 0 ? entry.size >= minBytes : true;
}

function decodeBase64Content(obj: Record<string, unknown> | null): string | null {
  if (!obj) return null;
  const content = obj.content;
  if (typeof content !== 'string') return null;
  if (obj.encoding === 'base64') {
    const buf = Buffer.from(content, 'base64');
    return buf.subarray(0, MAX_DECODED_BYTES).toString('utf8');
  }
  return content.slice(0, MAX_DECODED_BYTES);
}

function extractHeadings(text: string): string[] {
  const headings: string[] = [];
  for (const m of text.matchAll(/^\s{0,3}#{1,6}\s+(.+)$/gm)) {
    headings.push(m[1].trim());
  }
  for (const m of text.matchAll(/^([^\n]+)\n[=-]{3,}\s*$/gm)) {
    headings.push(m[1].trim());
  }
  return headings;
}

function stripMarkdownNoise(text: string): string {
  return text
    .replace(/```[\s\S]*?```/gm, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const CATEGORY_META: Array<{ key: string; label: string; weight: number }> = [
  { key: 'documentation', label: 'Documentation', weight: 25 },
  { key: 'testing_ci', label: 'Testing & CI', weight: 20 },
  { key: 'structure', label: 'Project Structure', weight: 15 },
  { key: 'maintainability', label: 'Maintainability', weight: 15 },
  { key: 'collaboration', label: 'Collaboration Readiness', weight: 15 },
  { key: 'security', label: 'Security & Dependency Hygiene', weight: 10 },
];

const CAT_LABELS: Record<string, string> = Object.fromEntries(
  CATEGORY_META.map((c) => [c.key, c.label])
);

interface RawRuleEval {
  rule_id: string;
  rule_name: string;
  category: string;
  weight: number;
  severity: Severity;
  status: CheckStatus;
  confidence: 'high' | 'medium' | 'low';
  explanation: string;
  evidence: string[];
  recommendation: string | null;
  why_it_matters: string;
  docs_url: string;
}

function evaluateAllRules(ctx: ScanCtx): RawRuleEval[] {
  const res: RawRuleEval[] = [];
  const push = (r: RawRuleEval) => res.push(r);

  const readme = (ctx.readmeContent || '').trim();
  const headings = readme ? extractHeadings(readme) : [];
  const repoDesc = typeof ctx.repoData.description === 'string' ? ctx.repoData.description.trim() : '';

  // DOC-001
  if (ctx.isEmpty) {
    push({
      rule_id: 'DOC-001', rule_name: 'README Exists & Has Meaningful Content', category: 'documentation',
      weight: 5, severity: 'high', status: 'failed', confidence: 'high',
      explanation: 'Repository appears empty and has no README file.',
      evidence: ['No files detected on default branch.'],
      recommendation: 'Add a README.md explaining the project purpose, setup, and usage.',
      why_it_matters: 'The README is the primary entry point for developers, contributors, and evaluators.',
      docs_url: '/docs#rules-documentation',
    });
  } else if (!ctx.readmePath || !readme) {
    push({
      rule_id: 'DOC-001', rule_name: 'README Exists & Has Meaningful Content', category: 'documentation',
      weight: 5, severity: 'high', status: 'failed', confidence: 'high',
      explanation: 'No non-empty README file was detected in the repository.',
      evidence: ['Checked GitHub README endpoint and repository tree; no readable README found.'],
      recommendation: 'Create a README.md at the repository root introducing the project, installation steps, and usage examples.',
      why_it_matters: 'The README is the primary entry point for developers, contributors, and evaluators.',
      docs_url: '/docs#rules-documentation',
    });
  } else {
    const words = stripMarkdownNoise(readme).split(/\s+/).filter(Boolean).length;
    const isShort = words < 25;
    push({
      rule_id: 'DOC-001', rule_name: 'README Exists & Has Meaningful Content', category: 'documentation',
      weight: 5, severity: 'high', status: isShort ? 'warning' : 'passed', confidence: 'high',
      explanation: isShort
        ? `${ctx.readmePath} exists but contains very little explanatory text (${words} words).`
        : `${ctx.readmePath} exists and contains substantial content (${words} words).`,
      evidence: [`File: ${ctx.readmePath}`, `Readable prose length: ${words} words (${readme.split('\n').length} lines)`],
      recommendation: isShort ? 'Expand the README with a clear project summary, features, setup steps, and usage examples.' : null,
      why_it_matters: 'The README is the primary entry point for developers, contributors, and evaluators.',
      docs_url: '/docs#rules-documentation',
    });
  }

  // DOC-002
  {
    const introWords = readme ? stripMarkdownNoise(readme.slice(0, 1500)).split(/\s+/).filter(Boolean).length : 0;
    const ev: string[] = [
      repoDesc ? `GitHub description (${repoDesc.length} chars): "${repoDesc.slice(0, 120)}"` : 'GitHub repository description is not set.',
      `README opening section contains ~${introWords} words of descriptive prose.`,
    ];
    let status: CheckStatus = 'failed';
    let explanation = 'Project lacks a meaningful description explaining its purpose.';
    let rec: string | null = 'Add a concise GitHub repository About description and an introductory paragraph in README.md.';
    if (repoDesc.length >= 20 && introWords >= 20) {
      status = 'passed';
      explanation = 'Repository has both a clear GitHub description and an informative README introduction.';
      rec = null;
    } else if (repoDesc.length >= 15 || introWords >= 20) {
      status = 'warning';
      explanation = 'Project description is partially present, but either GitHub metadata or README introduction could be clearer.';
    }
    push({
      rule_id: 'DOC-002', rule_name: 'Meaningful Project Description', category: 'documentation',
      weight: 4, severity: 'high', status, confidence: 'high', explanation, evidence: ev,
      recommendation: rec,
      why_it_matters: 'A concise description helps visitors decide whether the repository solves their problem within seconds.',
      docs_url: '/docs#rules-documentation',
    });
  }

  // DOC-003
  {
    const installKw = ['install', 'installation', 'getting started', 'quick start', 'quickstart', 'setup', 'set up', 'prerequisites', 'requirements', 'building', 'deployment'];
    const matchedH = headings.filter((h) => installKw.some((k) => h.toLowerCase().includes(k)));
    const cmdHits = Array.from(new Set(Array.from(readme.matchAll(/\b(pip\s+install|npm\s+install|npm\s+i\b|pnpm\s+install|yarn\s+install|poetry\s+install|uv\s+sync|cargo\s+build|cargo\s+install|go\s+get|go\s+install|mvn\s+|gradle\s+|\.\/gradlew|docker\s+compose|docker\s+build|brew\s+install|git\s+clone|dotnet\s+restore)\b/gi), (m) => m[0].trim())));
    const installDocs = ctx.blobs.filter((b) => b.lowerPath.startsWith('docs/') && /(install|setup|getting-started|quickstart)/.test(b.lowerName)).map((b) => b.path);
    const ev: string[] = [];
    if (matchedH.length) ev.push(`Matched README heading(s): ${matchedH.slice(0, 3).join(', ')}`);
    if (cmdHits.length) ev.push(`Detected setup commands: ${cmdHits.slice(0, 4).join(', ')}`);
    if (installDocs.length) ev.push(`Found setup docs: ${installDocs.slice(0, 3).join(', ')}`);

    let status: CheckStatus = 'failed';
    let explanation = 'No recognized installation or setup instructions were detected in the README or docs.';
    let rec: string | null = 'Add an Installation section listing prerequisites, dependency installation commands, and environment setup.';
    if ((matchedH.length && cmdHits.length) || (matchedH.length && installDocs.length)) {
      status = 'passed';
      explanation = 'Documentation includes explicit installation/setup sections with concrete commands.';
      rec = null;
    } else if (matchedH.length || cmdHits.length || installDocs.length) {
      status = 'warning';
      explanation = 'Some installation hints were detected, but explicit setup sections and commands could be more complete.';
    }
    push({
      rule_id: 'DOC-003', rule_name: 'Installation & Setup Instructions', category: 'documentation',
      weight: 5, severity: 'high', status, confidence: status === 'warning' ? 'medium' : 'high',
      explanation, evidence: ev.length ? ev : ['No installation/setup headings or commands found.'],
      recommendation: rec,
      why_it_matters: 'Clear setup steps reduce onboarding friction and enable others to run or evaluate the project reliably.',
      docs_url: '/docs#rules-documentation',
    });
  }

  // DOC-004
  {
    const usageKw = ['usage', 'example', 'examples', 'how to use', 'quickstart', 'quick start', 'demo', 'api', 'commands', 'cli', 'running'];
    const usageH = headings.filter((h) => usageKw.some((k) => h.toLowerCase().includes(k)));
    const codeBlocks = readme.match(/```[\s\S]*?```/gm) || [];
    const exampleFiles = ctx.blobs.filter((b) => /^(examples|example|samples)\//.test(b.lowerPath)).map((b) => b.path);
    const ev: string[] = [];
    if (usageH.length) ev.push(`Usage heading(s): ${usageH.slice(0, 3).join(', ')}`);
    if (codeBlocks.length) ev.push(`Found ${codeBlocks.length} fenced code block(s) in README.`);
    if (exampleFiles.length) ev.push(`Found ${exampleFiles.length} example file(s) (e.g., ${exampleFiles[0]}).`);

    let status: CheckStatus = 'failed';
    let explanation = 'No usage section or code examples were detected in the README.';
    let rec: string | null = 'Add a Usage section with concrete fenced code examples demonstrating common workflows.';
    if ((usageH.length && codeBlocks.length) || (codeBlocks.length >= 2 && exampleFiles.length)) {
      status = 'passed';
      explanation = 'Documentation includes usage guidance backed by fenced code examples.';
      rec = null;
    } else if (codeBlocks.length || usageH.length || exampleFiles.length) {
      status = 'warning';
      explanation = 'Partial usage information found, but a dedicated Usage section with fenced examples would improve clarity.';
    }
    push({
      rule_id: 'DOC-004', rule_name: 'Usage Examples & Code Snippets', category: 'documentation',
      weight: 4, severity: 'medium', status, confidence: status === 'warning' ? 'medium' : 'high',
      explanation, evidence: ev.length ? ev : ['0 fenced code blocks and no Usage headings found.'],
      recommendation: rec,
      why_it_matters: 'Practical examples show how to invoke the software and shorten time-to-first-success.',
      docs_url: '/docs#rules-documentation',
    });
  }

  // DOC-005
  if (ctx.isEmpty) {
    push({
      rule_id: 'DOC-005', rule_name: 'Architecture or Project Overview', category: 'documentation',
      weight: 4, severity: 'medium', status: 'not_evaluated', confidence: 'high',
      explanation: 'Cannot evaluate architecture documentation for an empty repository.',
      evidence: ['Repository contains no files.'], recommendation: null,
      why_it_matters: 'Architecture docs help contributors navigate modules and make consistent changes.',
      docs_url: '/docs#rules-documentation',
    });
  } else {
    const archKw = ['architecture', 'overview', 'how it works', 'design', 'project structure', 'directory structure', 'system design', 'components', 'modules', 'internals'];
    const archH = headings.filter((h) => archKw.some((k) => h.toLowerCase().includes(k)));
    const archFiles = ctx.blobs
      .filter((b) => (b.lowerName.includes('architecture') || b.lowerName.includes('design') || b.lowerPath.startsWith('docs/')) && ['.md', '.rst', '.adoc', '.txt'].includes(b.suffix) && hasMeaningful(ctx, b, 30))
      .map((b) => b.path);
    const ev: string[] = [];
    if (archH.length) ev.push(`README overview/architecture heading(s): ${archH.slice(0, 3).join(', ')}`);
    if (archFiles.length) ev.push(`Documentation file(s): ${archFiles.slice(0, 4).join(', ')}`);

    let status: CheckStatus = 'failed';
    let explanation = 'No architecture documentation, docs/ guides, or project overview section was detected.';
    let rec: string | null = 'Add an Architecture or Project Structure section in README.md or docs/architecture.md.';
    if (archH.length || archFiles.length >= 2 || archFiles.some((f) => f.toLowerCase().includes('arch'))) {
      status = 'passed';
      explanation = 'Project provides architecture or technical overview documentation.';
      rec = null;
    } else if (archFiles.length) {
      status = 'warning';
      explanation = 'A docs file exists, but no explicit architecture or system overview section was identified.';
    }
    push({
      rule_id: 'DOC-005', rule_name: 'Architecture or Project Overview', category: 'documentation',
      weight: 4, severity: 'medium', status, confidence: status === 'warning' ? 'medium' : 'high',
      explanation, evidence: ev.length ? ev : ['Checked README headings and repository tree for docs/ or ARCHITECTURE.md.'],
      recommendation: rec,
      why_it_matters: 'Architecture docs help contributors navigate modules and make consistent changes.',
      docs_url: '/docs#rules-documentation',
    });
  }

  // DOC-006
  if (!readme) {
    push({
      rule_id: 'DOC-006', rule_name: 'README Structure & Readability', category: 'documentation',
      weight: 3, severity: 'low', status: 'not_evaluated', confidence: 'high',
      explanation: 'README readability could not be evaluated because no README content was found.',
      evidence: ['No README content available.'], recommendation: null,
      why_it_matters: 'Well-structured documentation with scannable headings and lists is far easier for developers to read quickly.',
      docs_url: '/docs#rules-documentation',
    });
  } else {
    const hasLists = /^\s*(?:[-*+]|\d+\.)\s+\S+/m.test(readme);
    const lines = readme.split('\n').length;
    const ev = [`Headings detected: ${headings.length}`, `Lines: ${lines}`, `Formatted lists: ${hasLists ? 'yes' : 'no'}`];
    let status: CheckStatus = 'failed';
    let explanation = 'README lacks sufficient section headings and formatting for quick navigation.';
    let rec: string | null = 'Organize the README into clear Markdown sections using headings, lists, and code blocks.';
    if (headings.length >= 3 && hasLists && lines >= 25) {
      status = 'passed';
      explanation = 'README is clearly structured with multiple sections, lists, and readable formatting.';
      rec = null;
    } else if (headings.length >= 2 && lines >= 12) {
      status = 'warning';
      explanation = 'README has basic structure, but additional headings or bulleted summaries would improve scannability.';
    }
    push({
      rule_id: 'DOC-006', rule_name: 'README Structure & Readability', category: 'documentation',
      weight: 3, severity: 'low', status, confidence: 'high', explanation, evidence: ev, recommendation: rec,
      why_it_matters: 'Well-structured documentation with scannable headings and lists is far easier for developers to read quickly.',
      docs_url: '/docs#rules-documentation',
    });
  }

  // TEST-001 & TEST-002
  const testConfigFiles = new Set([
    'pytest.ini', 'conftest.py', 'tox.ini', 'noxfile.py', '.coveragerc',
    'jest.config.js', 'jest.config.ts', 'jest.config.mjs', 'jest.config.cjs', 'jest.config.json',
    'vitest.config.ts', 'vitest.config.js', 'vitest.config.mts',
    'playwright.config.ts', 'playwright.config.js', 'cypress.config.ts', 'cypress.config.js',
    'phpunit.xml', 'phpunit.xml.dist', '.rspec', 'spec_helper.rb',
  ]);
  const testFileRe = /(^|\/)(test_[^/]+\.(py|c|cpp|rs|rb|php)|[^/]+_test\.(py|go|rs|rb|ts|js|dart|swift)|[^/]+\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs|rb|php|swift)|[^/]+Test\.(java|kt|cs|scala|swift)|[^/]+Tests\.(java|kt|cs|scala|swift))$/i;
  const testDirMarkers = ['test/', 'tests/', '__tests__/', 'spec/', 'specs/', 'src/test/', 'e2e/', 'integration/'];
  const codeExts = new Set(['.py', '.ts', '.tsx', '.js', '.jsx', '.java', '.kt', '.go', '.rs', '.rb', '.php', '.cs', '.cpp', '.c', '.swift', '.dart']);

  const matchedTestFiles = ctx.blobs
    .filter((b) => {
      const byName = testFileRe.test(b.path);
      const byDir = testDirMarkers.some((m) => `/${b.lowerPath}`.includes(`/${m}`)) && codeExts.has(b.suffix);
      return (byName || byDir) && hasMeaningful(ctx, b, 15);
    })
    .map((b) => b.path);

  if (ctx.isEmpty) {
    push({
      rule_id: 'TEST-001', rule_name: 'Automated Test Configuration Detected', category: 'testing_ci',
      weight: 5, severity: 'high', status: 'not_evaluated', confidence: 'high',
      explanation: 'Cannot check test configuration in an empty repository.',
      evidence: ['Repository contains no files.'], recommendation: null,
      why_it_matters: 'A declared test runner ensures tests can be executed consistently by contributors and CI.',
      docs_url: '/docs#rules-testing',
    });
    push({
      rule_id: 'TEST-002', rule_name: 'Automated Test Files Detected', category: 'testing_ci',
      weight: 5, severity: 'high', status: 'not_evaluated', confidence: 'high',
      explanation: 'Cannot search for test files in an empty repository.',
      evidence: ['Repository contains no files.'], recommendation: null,
      why_it_matters: 'Automated tests verify expected behavior and give maintainers confidence during code review.',
      docs_url: '/docs#rules-testing',
    });
  } else {
    const tcEv: string[] = [];
    for (const b of ctx.blobs) {
      if (testConfigFiles.has(b.lowerName)) tcEv.push(`Test config file: ${b.path}`);
    }
    for (const [lp, text] of ctx.fileContents.entries()) {
      const nm = lp.split('/').pop() || lp;
      const low = text.toLowerCase();
      if (nm === 'package.json' && (low.includes('"test"') || low.includes('vitest') || low.includes('jest')) && !low.includes('no test specified')) {
        tcEv.push(`Test script/framework configured in ${lp}`);
      } else if (nm === 'pyproject.toml' && (low.includes('pytest') || low.includes('unittest'))) {
        tcEv.push(`Pytest/test configuration declared in ${lp}`);
      } else if (['pom.xml', 'build.gradle', 'build.gradle.kts'].includes(nm) && /(junit|testng|spock|surefire)/.test(low)) {
        tcEv.push(`JVM test framework declared in ${lp}`);
      } else if (nm === 'cargo.toml' && (low.includes('[dev-dependencies]') || low.includes('[[test]]'))) {
        tcEv.push(`Rust test targets declared in ${lp}`);
      }
    }
    if (!tcEv.length && ctx.blobs.some((b) => b.lowerName.endsWith('_test.go'))) {
      tcEv.push('Go standard `go test` files detected.');
    }

    if (tcEv.length) {
      push({
        rule_id: 'TEST-001', rule_name: 'Automated Test Configuration Detected', category: 'testing_ci',
        weight: 5, severity: 'high', status: 'passed', confidence: 'high',
        explanation: 'Recognized automated test configuration or framework setup was detected.',
        evidence: tcEv.slice(0, 5), recommendation: null,
        why_it_matters: 'A declared test runner ensures tests can be executed consistently by contributors and CI.',
        docs_url: '/docs#rules-testing',
      });
    } else if (matchedTestFiles.length) {
      push({
        rule_id: 'TEST-001', rule_name: 'Automated Test Configuration Detected', category: 'testing_ci',
        weight: 5, severity: 'high', status: 'warning', confidence: 'medium',
        explanation: 'Test files were detected, but no explicit test runner configuration file was identified.',
        evidence: [`Detected test file(s), e.g. ${matchedTestFiles[0]}`],
        recommendation: 'Add explicit test runner configuration (e.g., pyproject.toml, package.json test script, or JUnit in pom.xml).',
        why_it_matters: 'A declared test runner ensures tests can be executed consistently by contributors and CI.',
        docs_url: '/docs#rules-testing',
      });
    } else {
      push({
        rule_id: 'TEST-001', rule_name: 'Automated Test Configuration Detected', category: 'testing_ci',
        weight: 5, severity: 'high', status: 'failed', confidence: ctx.treeTruncated ? 'medium' : 'high',
        explanation: 'No recognized automated test configuration was detected.',
        evidence: ['Scanned repository tree and manifests for language-appropriate test runner configs.'],
        recommendation: 'Configure a test framework suitable for the repository primary language and document the test command.',
        why_it_matters: 'A declared test runner ensures tests can be executed consistently by contributors and CI.',
        docs_url: '/docs#rules-testing',
      });
    }

    // TEST-002
    if (matchedTestFiles.length >= 2) {
      push({
        rule_id: 'TEST-002', rule_name: 'Automated Test Files Detected', category: 'testing_ci',
        weight: 5, severity: 'high', status: 'passed', confidence: 'high',
        explanation: `Detected ${matchedTestFiles.length} test file(s) across the repository.`,
        evidence: [`Sample test files: ${matchedTestFiles.slice(0, 5).join(', ')}`], recommendation: null,
        why_it_matters: 'Automated tests verify expected behavior and give maintainers confidence during code review.',
        docs_url: '/docs#rules-testing',
      });
    } else if (matchedTestFiles.length === 1) {
      push({
        rule_id: 'TEST-002', rule_name: 'Automated Test Files Detected', category: 'testing_ci',
        weight: 5, severity: 'high', status: 'warning', confidence: 'medium',
        explanation: 'Only 1 recognized test file was detected.',
        evidence: [`Detected: ${matchedTestFiles[0]}`],
        recommendation: 'Expand test coverage across core modules and edge cases.',
        why_it_matters: 'Automated tests verify expected behavior and give maintainers confidence during code review.',
        docs_url: '/docs#rules-testing',
      });
    } else if (ctx.treeTruncated) {
      push({
        rule_id: 'TEST-002', rule_name: 'Automated Test Files Detected', category: 'testing_ci',
        weight: 5, severity: 'high', status: 'not_evaluated', confidence: 'low',
        explanation: 'No test files found in retrieved tree portion, but GitHub truncated the repository tree.',
        evidence: ['GitHub git tree API response was truncated due to repository size.'], recommendation: null,
        why_it_matters: 'Automated tests verify expected behavior and give maintainers confidence during code review.',
        docs_url: '/docs#rules-testing',
      });
    } else {
      push({
        rule_id: 'TEST-002', rule_name: 'Automated Test Files Detected', category: 'testing_ci',
        weight: 5, severity: 'high', status: 'failed', confidence: 'medium',
        explanation: 'No conventional test files or test directories were detected.',
        evidence: [`Inspected ${ctx.blobs.length} files without finding conventional test filenames or directories.`],
        recommendation: 'Add automated unit or integration tests in a clear test location (tests/, __tests__/, src/test/, or *_test.go).',
        why_it_matters: 'Automated tests verify expected behavior and give maintainers confidence during code review.',
        docs_url: '/docs#rules-testing',
      });
    }
  }

  // CI-001 & CI-002
  const otherCi = new Set(['.gitlab-ci.yml', '.travis.yml', 'jenkinsfile', 'azure-pipelines.yml', 'bitbucket-pipelines.yml', '.circleci/config.yml', '.drone.yml']);
  const ciFiles = ctx.blobs.filter(
    (b) => ((b.lowerPath.startsWith('.github/workflows/') && ['.yml', '.yaml'].includes(b.suffix)) || otherCi.has(b.lowerPath) || otherCi.has(b.lowerName)) && hasMeaningful(ctx, b, 20)
  );
  if (ctx.isEmpty) {
    push({
      rule_id: 'CI-001', rule_name: 'Continuous Integration Workflow Exists', category: 'testing_ci',
      weight: 5, severity: 'high', status: 'not_evaluated', confidence: 'high',
      explanation: 'Cannot inspect CI configuration in an empty repository.', evidence: ['Repository contains no files.'],
      recommendation: null, why_it_matters: 'Automated CI catches regressions, broken builds, and formatting drift on every PR.', docs_url: '/docs#rules-testing',
    });
    push({
      rule_id: 'CI-002', rule_name: 'CI Executes Build, Lint, or Test Checks', category: 'testing_ci',
      weight: 5, severity: 'medium', status: 'not_evaluated', confidence: 'high',
      explanation: 'Cannot inspect CI workflow commands in an empty repository.', evidence: ['Repository contains no files.'],
      recommendation: null, why_it_matters: 'CI is most valuable when it actively verifies builds, linting, or automated tests.', docs_url: '/docs#rules-testing',
    });
  } else {
    push({
      rule_id: 'CI-001', rule_name: 'Continuous Integration Workflow Exists', category: 'testing_ci',
      weight: 5, severity: 'high', status: ciFiles.length ? 'passed' : 'failed', confidence: 'high',
      explanation: ciFiles.length
        ? `Detected ${ciFiles.length} continuous integration workflow/configuration file(s).`
        : 'No recognized CI/CD configuration (such as .github/workflows/*.yml) was detected.',
      evidence: ciFiles.length ? [`CI file(s): ${ciFiles.slice(0, 5).map((b) => b.path).join(', ')}`] : ['Checked .github/workflows/ and common CI provider paths.'],
      recommendation: ciFiles.length ? null : 'Add a GitHub Actions workflow under .github/workflows/ci.yml to run linting, tests, and build checks.',
      why_it_matters: 'Automated CI catches regressions, broken builds, and formatting drift on every PR.',
      docs_url: '/docs#rules-testing',
    });

    if (!ciFiles.length) {
      push({
        rule_id: 'CI-002', rule_name: 'CI Executes Build, Lint, or Test Checks', category: 'testing_ci',
        weight: 5, severity: 'medium', status: 'failed', confidence: 'high',
        explanation: 'No CI workflow files exist to verify build or test execution.',
        evidence: ['No CI configuration files detected.'],
        recommendation: 'Create a CI pipeline that installs dependencies and executes your test suite and linter.',
        why_it_matters: 'CI is most valuable when it actively verifies builds, linting, or automated tests.',
        docs_url: '/docs#rules-testing',
      });
    } else {
      const ciCmdRe = /\b(pytest|unittest|npm\s+test|npm\s+run\s+(test|build|lint|check)|pnpm\s+(test|build|lint)|yarn\s+(test|build|lint)|vitest|jest|playwright|mvn\s+(test|verify|package)|gradle\s+(test|check|build)|\.\/gradlew\s+(test|check|build)|go\s+(test|vet|build)|cargo\s+(test|check|clippy|build)|dotnet\s+(test|build)|rspec|phpunit|ruff\s+check|flake8|eslint|tsc)\b/gi;
      const inspected: string[] = [];
      const cmds: string[] = [];
      for (const f of ciFiles) {
        const text = ctx.fileContents.get(f.lowerPath);
        if (text && text.trim()) {
          inspected.push(f.path);
          for (const m of text.matchAll(ciCmdRe)) cmds.push(m[0].trim());
        }
      }
      if (!inspected.length) {
        push({
          rule_id: 'CI-002', rule_name: 'CI Executes Build, Lint, or Test Checks', category: 'testing_ci',
          weight: 5, severity: 'medium', status: 'not_evaluated', confidence: 'low',
          explanation: 'CI files exist, but their contents could not be retrieved for static command inspection.',
          evidence: [`Detected CI file(s): ${ciFiles.slice(0, 4).map((b) => b.path).join(', ')}`],
          recommendation: null,
          why_it_matters: 'CI is most valuable when it actively verifies builds, linting, or automated tests.',
          docs_url: '/docs#rules-testing',
        });
      } else if (cmds.length) {
        const uniq = Array.from(new Set(cmds)).slice(0, 6);
        push({
          rule_id: 'CI-002', rule_name: 'CI Executes Build, Lint, or Test Checks', category: 'testing_ci',
          weight: 5, severity: 'medium', status: 'passed', confidence: 'high',
          explanation: 'CI workflows include recognized test, lint, or build verification commands.',
          evidence: [`Inspected workflow(s): ${inspected.slice(0, 3).join(', ')}`, `Detected command(s): ${uniq.join(', ')}`],
          recommendation: null,
          why_it_matters: 'CI is most valuable when it actively verifies builds, linting, or automated tests.',
          docs_url: '/docs#rules-testing',
        });
      } else {
        push({
          rule_id: 'CI-002', rule_name: 'CI Executes Build, Lint, or Test Checks', category: 'testing_ci',
          weight: 5, severity: 'medium', status: 'warning', confidence: 'medium',
          explanation: 'CI workflow files were found, but no conventional test/lint/build command pattern was recognized.',
          evidence: [`Inspected: ${inspected.slice(0, 3).join(', ')}`],
          recommendation: 'Ensure your CI workflow executes automated tests, static checks, and build verification.',
          why_it_matters: 'CI is most valuable when it actively verifies builds, linting, or automated tests.',
          docs_url: '/docs#rules-testing',
        });
      }
    }
  }

  // STRUCT-001..004
  const sourceExts = new Set(['.py', '.js', '.jsx', '.ts', '.tsx', '.java', '.kt', '.go', '.rs', '.rb', '.php', '.cs', '.cpp', '.cc', '.c', '.h', '.hpp', '.swift', '.dart', '.scala']);
  const organizedDirs = new Set(['src', 'app', 'lib', 'pkg', 'cmd', 'internal', 'backend', 'frontend', 'packages', 'modules', 'services', 'server', 'client', 'core', 'api', 'cli']);
  const manifestFiles = new Set(['pyproject.toml', 'requirements.txt', 'setup.py', 'setup.cfg', 'pipfile', 'package.json', 'deno.json', 'pom.xml', 'build.gradle', 'build.gradle.kts', 'go.mod', 'cargo.toml', 'cmakelists.txt', 'makefile', 'gemfile', 'composer.json', 'package.swift', 'pubspec.yaml', 'mix.exs']);

  const sourceFiles = ctx.blobs.filter((b) => sourceExts.has(b.suffix));
  if (ctx.isEmpty) {
    for (const [rid, rname, w, sev] of [
      ['STRUCT-001', 'Organized Source Directory Layout', 4, 'medium'],
      ['STRUCT-002', 'Dependency or Build Manifest Exists', 4, 'high'],
      ['STRUCT-003', 'Git Ignore & Environment Configuration Hygiene', 4, 'medium'],
      ['STRUCT-004', 'Coherent Project Structure & Root Cleanliness', 3, 'low'],
    ] as const) {
      push({
        rule_id: rid, rule_name: rname, category: 'structure', weight: w, severity: sev,
        status: 'not_evaluated', confidence: 'high', explanation: 'Cannot evaluate structure on an empty repository.',
        evidence: ['Repository has no files.'], recommendation: null,
        why_it_matters: 'Clear project structure makes repositories maintainable and approachable.',
        docs_url: '/docs#rules-structure',
      });
    }
  } else {
    // STRUCT-001
    if (!sourceFiles.length) {
      push({
        rule_id: 'STRUCT-001', rule_name: 'Organized Source Directory Layout', category: 'structure',
        weight: 4, severity: 'medium', status: 'not_evaluated', confidence: 'medium',
        explanation: 'No conventional programming source files were detected.',
        evidence: [`Inspected ${ctx.blobs.length} files.`], recommendation: null,
        why_it_matters: 'Separating source modules from root config keeps repositories navigable.',
        docs_url: '/docs#rules-structure',
      });
    } else {
      const nested = sourceFiles.filter((b) => b.depth >= 1).length;
      const rootDirNames = ctx.dirs.filter((d) => d.depth === 0).map((d) => d.lowerName);
      const recDirs = rootDirNames.filter((n) => organizedDirs.has(n));
      const ok = nested / sourceFiles.length >= 0.7 || recDirs.length > 0 || sourceFiles.length <= 3;
      push({
        rule_id: 'STRUCT-001', rule_name: 'Organized Source Directory Layout', category: 'structure',
        weight: 4, severity: 'medium', status: ok ? 'passed' : 'warning', confidence: 'high',
        explanation: ok
          ? 'Source files are organized into structured directories.'
          : `Many source files (${sourceFiles.length - nested} of ${sourceFiles.length}) reside directly in the root.`,
        evidence: [
          `Source files: ${sourceFiles.length} total (${nested} inside subdirectories).`,
          ...(recDirs.length ? [`Recognized directories: ${recDirs.slice(0, 5).join(', ')}`] : []),
        ],
        recommendation: ok ? null : 'Group source files into a dedicated directory (such as src/, app/, or pkg/).',
        why_it_matters: 'Separating source modules from root config keeps repositories navigable.',
        docs_url: '/docs#rules-structure',
      });
    }

    // STRUCT-002
    const manifests = ctx.blobs.filter(
      (b) => (manifestFiles.has(b.lowerName) || ['.csproj', '.sln', '.gemspec'].includes(b.suffix)) && hasMeaningful(ctx, b, 10)
    );
    if (manifests.length) {
      push({
        rule_id: 'STRUCT-002', rule_name: 'Dependency or Build Manifest Exists', category: 'structure',
        weight: 4, severity: 'high', status: 'passed', confidence: 'high',
        explanation: `Detected ${manifests.length} dependency/build manifest file(s).`,
        evidence: [`Manifest(s): ${manifests.slice(0, 6).map((m) => m.path).join(', ')}`], recommendation: null,
        why_it_matters: 'Manifest files declare dependencies and build entry points for reproducible environments.',
        docs_url: '/docs#rules-structure',
      });
    } else if (!sourceFiles.length) {
      push({
        rule_id: 'STRUCT-002', rule_name: 'Dependency or Build Manifest Exists', category: 'structure',
        weight: 4, severity: 'high', status: 'not_evaluated', confidence: 'medium',
        explanation: 'No dependency manifest or standard source code files detected.',
        evidence: ['Repository appears to be documentation or static assets only.'], recommendation: null,
        why_it_matters: 'Manifest files declare dependencies and build entry points for reproducible environments.',
        docs_url: '/docs#rules-structure',
      });
    } else {
      push({
        rule_id: 'STRUCT-002', rule_name: 'Dependency or Build Manifest Exists', category: 'structure',
        weight: 4, severity: 'high', status: 'failed', confidence: 'high',
        explanation: 'No recognized dependency or build manifest was detected.',
        evidence: [`Primary language: ${ctx.primaryLanguage || 'Unknown'}; inspected ${ctx.blobs.length} files.`],
        recommendation: 'Add a standard dependency/build manifest (e.g., pyproject.toml, package.json, pom.xml, go.mod, Cargo.toml).',
        why_it_matters: 'Manifest files declare dependencies and build entry points for reproducible environments.',
        docs_url: '/docs#rules-structure',
      });
    }

    // STRUCT-003
    const gitignore = ctx.blobMap.get('.gitignore');
    const junk = ctx.blobs.filter(
      (b) => b.lowerPath.split('/').some((seg) => ['node_modules', '__pycache__', '.pytest_cache', '.venv', 'venv'].includes(seg)) || ['.ds_store', 'thumbs.db'].includes(b.lowerName)
    );
    const hasGi = Boolean(gitignore && hasMeaningful(ctx, gitignore, 10));
    push({
      rule_id: 'STRUCT-003', rule_name: 'Git Ignore & Environment Configuration Hygiene', category: 'structure',
      weight: 4, severity: 'medium',
      status: hasGi && !junk.length ? 'passed' : hasGi ? 'warning' : 'failed',
      confidence: 'high',
      explanation: hasGi && !junk.length
        ? 'Repository includes a non-empty .gitignore and no obvious tracked cache or OS artifacts.'
        : hasGi
          ? '.gitignore exists, but generated cache or OS artifact files appear committed in the repository.'
          : 'No meaningful .gitignore file was detected at the repository root.',
      evidence: [
        hasGi ? `.gitignore detected (${gitignore!.size} bytes).` : 'No .gitignore file found at root.',
        ...(junk.length ? [`Detected ${junk.length} tracked cache/OS artifact path(s), e.g. ${junk[0].path}`] : []),
      ],
      recommendation: hasGi && !junk.length
        ? null
        : hasGi
          ? 'Remove committed cache or OS artifacts from git tracking and update .gitignore.'
          : 'Add a language-appropriate .gitignore file to exclude build outputs, caches, and .env files.',
      why_it_matters: 'A proper .gitignore prevents build outputs, caches, and local secrets from polluting git history.',
      docs_url: '/docs#rules-structure',
    });

    // STRUCT-004
    const rootBlobs = ctx.blobs.filter((b) => b.depth === 0);
    const rootDirs = ctx.dirs.filter((d) => d.depth === 0);
    const coherent = rootBlobs.length <= 25 && ctx.blobs.length >= 3 && (rootDirs.length >= 1 || ctx.blobs.length <= 10);
    push({
      rule_id: 'STRUCT-004', rule_name: 'Coherent Project Structure & Root Cleanliness', category: 'structure',
      weight: 3, severity: 'low', status: coherent ? 'passed' : 'warning', confidence: 'high',
      explanation: coherent
        ? 'Repository maintains a clean, coherent root layout.'
        : rootBlobs.length > 25
          ? `Repository root contains ${rootBlobs.length} top-level files, which can feel cluttered.`
          : 'Repository structure is minimal and contains very few organized directories.',
      evidence: [`Total files: ${ctx.blobs.length}`, `Root files: ${rootBlobs.length}, root directories: ${rootDirs.length}`],
      recommendation: coherent ? null : 'Organize source code, scripts, tests, and documentation into clearly named subdirectories.',
      why_it_matters: 'An uncluttered repository root makes a project immediately approachable.',
      docs_url: '/docs#rules-structure',
    });
  }

  // MAINT-001..004
  const linterFiles = new Set(['ruff.toml', '.ruff.toml', '.flake8', '.pylintrc', 'mypy.ini', '.mypy.ini', 'pyrightconfig.json', '.eslintrc', '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.json', 'eslint.config.js', 'eslint.config.mjs', 'eslint.config.ts', 'biome.json', '.golangci.yml', '.golangci.yaml', 'clippy.toml', 'checkstyle.xml', 'pmd.xml', '.rubocop.yml', '.clang-tidy', '.pre-commit-config.yaml']);
  const formatterFiles = new Set(['.prettierrc', '.prettierrc.json', '.prettierrc.yml', '.prettierrc.js', 'prettier.config.js', 'biome.json', 'ruff.toml', '.ruff.toml', 'rustfmt.toml', '.clang-format', '.scalafmt.conf', 'dprint.json']);
  const devToolFiles = new Set(['dockerfile', 'docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'makefile', 'justfile', '.nvmrc', '.node-version', '.python-version', '.tool-versions', '.pre-commit-config.yaml', 'devcontainer.json']);

  if (ctx.isEmpty) {
    for (const [rid, rname, w, sev] of [
      ['MAINT-001', 'Editor Configuration (.editorconfig)', 3, 'low'],
      ['MAINT-002', 'Static Analysis / Linter Configuration', 5, 'medium'],
      ['MAINT-003', 'Code Formatter Configuration', 4, 'low'],
      ['MAINT-004', 'Development Tooling & Release Practices', 3, 'low'],
    ] as const) {
      push({
        rule_id: rid, rule_name: rname, category: 'maintainability', weight: w, severity: sev,
        status: 'not_evaluated', confidence: 'high', explanation: 'Cannot evaluate maintainability on an empty repository.',
        evidence: ['Repository has no files.'], recommendation: null,
        why_it_matters: 'Consistent editor, lint, and formatting settings keep diffs clean and maintainable.',
        docs_url: '/docs#rules-maintainability',
      });
    }
  } else {
    const ec = ctx.blobMap.get('.editorconfig');
    const hasEc = Boolean(ec && hasMeaningful(ctx, ec, 15));
    push({
      rule_id: 'MAINT-001', rule_name: 'Editor Configuration (.editorconfig)', category: 'maintainability',
      weight: 3, severity: 'low', status: hasEc ? 'passed' : 'failed', confidence: 'high',
      explanation: hasEc ? 'Detected a non-empty .editorconfig file at the repository root.' : 'No .editorconfig file was detected.',
      evidence: hasEc ? [`File: ${ec!.path} (${ec!.size} bytes)`] : ['Checked repository root for .editorconfig.'],
      recommendation: hasEc ? null : 'Add an .editorconfig file defining charset, indentation style, indent size, and line endings.',
      why_it_matters: 'Prevents whitespace and line-ending churn across different developer IDEs.',
      docs_url: '/docs#rules-maintainability',
    });

    const lintEv: string[] = ctx.blobs.filter((b) => linterFiles.has(b.lowerName) && hasMeaningful(ctx, b, 10)).slice(0, 4).map((b) => `Linter config: ${b.path}`);
    for (const [lp, text] of ctx.fileContents.entries()) {
      const nm = lp.split('/').pop() || lp;
      const low = text.toLowerCase();
      if (nm === 'pyproject.toml' && /(tool\.ruff|tool\.flake8|tool\.pylint|tool\.mypy|\bruff\b)/.test(low)) lintEv.push(`Python linter config in ${lp}`);
      if (nm === 'package.json' && /("eslint|"biome|"oxlint|"lint")/.test(low)) lintEv.push(`JS/TS linter config in ${lp}`);
      if (['pom.xml', 'build.gradle', 'build.gradle.kts'].includes(nm) && /(checkstyle|spotbugs|pmd|ktlint|detekt)/.test(low)) lintEv.push(`JVM static analysis plugin in ${lp}`);
    }
    push({
      rule_id: 'MAINT-002', rule_name: 'Static Analysis / Linter Configuration', category: 'maintainability',
      weight: 5, severity: 'medium', status: lintEv.length ? 'passed' : 'failed', confidence: lintEv.length ? 'high' : 'medium',
      explanation: lintEv.length ? 'Detected recognized static analysis or linter configuration.' : 'No recognized linter or static analysis configuration was detected.',
      evidence: lintEv.length ? lintEv.slice(0, 5) : [`Primary language: ${ctx.primaryLanguage || 'Unknown'}; checked config files and manifests.`],
      recommendation: lintEv.length ? null : 'Configure an ecosystem-appropriate linter (e.g., Ruff, ESLint/Biome, Checkstyle, golangci-lint, or Clippy).',
      why_it_matters: 'Automated linting catches common bugs and style drift before code review.',
      docs_url: '/docs#rules-maintainability',
    });

    const fmtEv: string[] = ctx.blobs.filter((b) => formatterFiles.has(b.lowerName) && hasMeaningful(ctx, b, 10)).slice(0, 4).map((b) => `Formatter config: ${b.path}`);
    for (const [lp, text] of ctx.fileContents.entries()) {
      const nm = lp.split('/').pop() || lp;
      const low = text.toLowerCase();
      if (nm === 'pyproject.toml' && /(tool\.black|tool\.ruff|tool\.isort)/.test(low)) fmtEv.push(`Python formatter config in ${lp}`);
      if (nm === 'package.json' && /("prettier|"biome|"format")/.test(low)) fmtEv.push(`JS/TS formatter config in ${lp}`);
      if (['pom.xml', 'build.gradle', 'build.gradle.kts'].includes(nm) && /(spotless|google-java-format|ktfmt)/.test(low)) fmtEv.push(`JVM formatter plugin in ${lp}`);
    }
    if (!fmtEv.length && ctx.detectedLanguages.has('go')) fmtEv.push('Go ecosystem uses standard `gofmt` convention.');
    push({
      rule_id: 'MAINT-003', rule_name: 'Code Formatter Configuration', category: 'maintainability',
      weight: 4, severity: 'low', status: fmtEv.length ? 'passed' : 'failed', confidence: 'high',
      explanation: fmtEv.length ? 'Detected automated code formatting configuration.' : 'No recognized automated code formatter configuration was detected.',
      evidence: fmtEv.length ? fmtEv.slice(0, 5) : ['Checked root and manifests for Prettier, Ruff, Black, Biome, Rustfmt, Spotless, or clang-format.'],
      recommendation: fmtEv.length ? null : 'Adopt an automated formatter for your language (such as Ruff format/Black, Prettier/Biome, or rustfmt).',
      why_it_matters: 'Automated formatting removes style debates from reviews and keeps diffs clean.',
      docs_url: '/docs#rules-maintainability',
    });

    const devEv: string[] = [];
    const dt = ctx.blobs.filter((b) => (devToolFiles.has(b.lowerName) || b.lowerName.startsWith('dockerfile')) && hasMeaningful(ctx, b, 10));
    if (dt.length) devEv.push(`Dev/build tooling: ${dt.slice(0, 4).map((b) => b.path).join(', ')}`);
    const ch = ctx.blobs.filter((b) => ['changelog.md', 'changelog', 'changes.md'].includes(b.lowerName) && hasMeaningful(ctx, b, 20));
    if (ch.length) devEv.push(`Changelog detected: ${ch[0].path}`);
    if (ctx.releases.length) devEv.push(`Published GitHub releases detected (${ctx.releases.length} recent, latest: ${ctx.releases[0].tag_name || 'release'}).`);
    push({
      rule_id: 'MAINT-004', rule_name: 'Development Tooling & Release Practices', category: 'maintainability',
      weight: 3, severity: 'low', status: devEv.length ? 'passed' : 'warning', confidence: 'high',
      explanation: devEv.length ? 'Repository provides reproducible development tooling and/or release tracking.' : 'No container config, task runner, changelog, or published release was detected.',
      evidence: devEv.length ? devEv : ['Checked Dockerfile, docker-compose, Makefile, CHANGELOG.md, and GitHub Releases.'],
      recommendation: devEv.length ? null : 'Add a CHANGELOG.md, Docker/Makefile dev commands, or tagged GitHub Releases.',
      why_it_matters: 'Reproducible tooling and versioned releases make projects easier to run and upgrade.',
      docs_url: '/docs#rules-maintainability',
    });
  }

  // COLLAB-001..004
  {
    const licObj = ctx.repoData.license as Record<string, unknown> | null | undefined;
    const spdx = licObj && typeof licObj.spdx_id === 'string' && licObj.spdx_id !== 'NOASSERTION' ? licObj.spdx_id : null;
    const licName = licObj && typeof licObj.name === 'string' ? licObj.name : null;
    const licFile = ctx.blobs.find((b) => b.depth === 0 && ['license', 'license.md', 'license.txt', 'licence', 'copying'].includes(b.lowerName) && hasMeaningful(ctx, b, 40));
    const ev: string[] = [];
    if (licName && spdx) ev.push(`GitHub detected license: ${licName} (${spdx})`);
    if (licFile) ev.push(`License file: ${licFile.path} (${licFile.size} bytes)`);
    push({
      rule_id: 'COLLAB-001', rule_name: 'Open-Source License Detected', category: 'collaboration',
      weight: 5, severity: 'high', status: ev.length ? 'passed' : 'failed', confidence: 'high',
      explanation: ev.length ? 'Repository declares a clear license.' : 'No recognized LICENSE file was detected.',
      evidence: ev.length ? ev : ['Checked GitHub license metadata and repository root files.'],
      recommendation: ev.length ? null : 'Add a standard open-source LICENSE file (e.g., MIT or Apache-2.0) at the repository root.',
      why_it_matters: 'Without a clear license, others legally cannot safely reuse or contribute to the code.',
      docs_url: '/docs#rules-collaboration',
    });
  }

  if (ctx.isEmpty) {
    for (const [rid, rname, w, sev] of [
      ['COLLAB-002', 'Contribution Guidelines (CONTRIBUTING.md)', 4, 'medium'],
      ['COLLAB-003', 'Issue & Pull Request Templates', 3, 'medium'],
      ['COLLAB-004', 'Code of Conduct', 3, 'low'],
    ] as const) {
      push({
        rule_id: rid, rule_name: rname, category: 'collaboration', weight: w, severity: sev,
        status: 'not_evaluated', confidence: 'high', explanation: 'Cannot evaluate collaboration docs on an empty repository.',
        evidence: ['Repository has no files.'], recommendation: null,
        why_it_matters: 'Contributor docs help external developers participate effectively.',
        docs_url: '/docs#rules-collaboration',
      });
    }
  } else {
    const contrib = ctx.blobs.find((b) => ['contributing.md', 'contributing.rst', 'contributing.txt', '.github/contributing.md', 'docs/contributing.md'].includes(b.lowerPath) && hasMeaningful(ctx, b, 50));
    const hasReadmeContrib = /##?\s+contributing/i.test(readme);
    push({
      rule_id: 'COLLAB-002', rule_name: 'Contribution Guidelines (CONTRIBUTING.md)', category: 'collaboration',
      weight: 4, severity: 'medium',
      status: contrib ? 'passed' : hasReadmeContrib ? 'warning' : 'failed',
      confidence: 'high',
      explanation: contrib ? 'Repository provides contribution guidelines.' : hasReadmeContrib ? 'A Contributing section was found in README, but no standalone CONTRIBUTING.md exists.' : 'No CONTRIBUTING.md file was detected.',
      evidence: contrib ? [`File: ${contrib.path} (${contrib.size} bytes)`] : hasReadmeContrib ? ["Detected 'Contributing' heading in README."] : ['Checked root, .github/, and docs/ for CONTRIBUTING.md.'],
      recommendation: contrib ? null : 'Add a dedicated CONTRIBUTING.md explaining local setup, testing, and pull request expectations.',
      why_it_matters: 'Clear contribution guidelines explain workflows and testing expectations to contributors.',
      docs_url: '/docs#rules-collaboration',
    });

    const issueT = ctx.blobs.filter((b) => (b.lowerPath.startsWith('.github/issue_template/') || ['.github/issue_template.md', 'issue_template.md'].includes(b.lowerPath)) && hasMeaningful(ctx, b, 30));
    const prT = ctx.blobs.filter((b) => (['pull_request_template.md', '.github/pull_request_template.md', 'docs/pull_request_template.md'].includes(b.lowerPath) || b.lowerPath.startsWith('.github/pull_request_template/')) && hasMeaningful(ctx, b, 30));
    const tEv: string[] = [];
    if (issueT.length) tEv.push(`Issue template(s): ${issueT.slice(0, 3).map((b) => b.path).join(', ')}`);
    if (prT.length) tEv.push(`PR template(s): ${prT.slice(0, 2).map((b) => b.path).join(', ')}`);
    push({
      rule_id: 'COLLAB-003', rule_name: 'Issue & Pull Request Templates', category: 'collaboration',
      weight: 3, severity: 'medium',
      status: issueT.length && prT.length ? 'passed' : issueT.length || prT.length ? 'warning' : 'failed',
      confidence: 'high',
      explanation: issueT.length && prT.length ? 'Both issue templates and a pull request template were detected.' : issueT.length || prT.length ? 'Partial template setup detected.' : 'Neither issue templates nor a pull request template were detected.',
      evidence: tEv.length ? tEv : ['Checked .github/ISSUE_TEMPLATE/ and .github/PULL_REQUEST_TEMPLATE.md.'],
      recommendation: issueT.length && prT.length ? null : 'Add issue templates under .github/ISSUE_TEMPLATE/ and a .github/PULL_REQUEST_TEMPLATE.md checklist.',
      why_it_matters: 'Templates prompt contributors for reproduction steps and verification checklists.',
      docs_url: '/docs#rules-collaboration',
    });

    const coc = ctx.blobs.find((b) => ['code_of_conduct.md', 'code-of-conduct.md', '.github/code_of_conduct.md', 'docs/code_of_conduct.md'].includes(b.lowerPath) && hasMeaningful(ctx, b, 50));
    push({
      rule_id: 'COLLAB-004', rule_name: 'Code of Conduct', category: 'collaboration',
      weight: 3, severity: 'low', status: coc ? 'passed' : 'failed', confidence: 'high',
      explanation: coc ? 'Community Code of Conduct file detected.' : 'No CODE_OF_CONDUCT.md file was detected.',
      evidence: coc ? [`File: ${coc.path} (${coc.size} bytes)`] : ['Checked repository root, .github/, and docs/ for CODE_OF_CONDUCT.md.'],
      recommendation: coc ? null : 'Add a CODE_OF_CONDUCT.md (such as the Contributor Covenant) to set clear community standards.',
      why_it_matters: 'Establishes welcoming community standards and expectations for discussions.',
      docs_url: '/docs#rules-collaboration',
    });
  }

  // SEC-001..004
  const ecoManifests = ctx.blobs.filter((b) => ['package.json', 'pyproject.toml', 'requirements.txt', 'pipfile', 'go.mod', 'cargo.toml', 'gemfile', 'composer.json', 'pubspec.yaml', 'pom.xml', 'build.gradle', 'build.gradle.kts'].includes(b.lowerName));
  const lockfiles = ctx.blobs.filter((b) => ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb', 'bun.lock', 'poetry.lock', 'uv.lock', 'pipfile.lock', 'pdm.lock', 'go.sum', 'cargo.lock', 'gemfile.lock', 'composer.lock', 'gradle.lockfile', 'pubspec.lock'].includes(b.lowerName) && hasMeaningful(ctx, b, 10));

  if (ctx.isEmpty) {
    for (const [rid, rname, w, sev] of [
      ['SEC-001', 'Security Policy (SECURITY.md)', 3, 'medium'],
      ['SEC-002', 'Dependency Lockfile or Version Pinning', 2.5, 'medium'],
      ['SEC-003', 'Automated Dependency Updates', 2, 'low'],
      ['SEC-004', 'Static Repository Safety Hygiene', 2.5, 'high'],
    ] as const) {
      push({
        rule_id: rid, rule_name: rname, category: 'security', weight: w, severity: sev,
        status: 'not_evaluated', confidence: 'high', explanation: 'Cannot evaluate security hygiene on an empty repository.',
        evidence: ['Repository has no files.'], recommendation: null,
        why_it_matters: 'Dependency hygiene and responsible disclosure protect users and maintainers.',
        docs_url: '/docs#rules-security',
      });
    }
  } else {
    const secMd = ctx.blobs.find((b) => ['security.md', '.github/security.md', 'docs/security.md'].includes(b.lowerPath) && hasMeaningful(ctx, b, 40));
    push({
      rule_id: 'SEC-001', rule_name: 'Security Policy (SECURITY.md)', category: 'security',
      weight: 3, severity: 'medium', status: secMd ? 'passed' : 'failed', confidence: 'high',
      explanation: secMd ? 'Repository provides a SECURITY.md vulnerability reporting policy.' : 'No SECURITY.md file was detected.',
      evidence: secMd ? [`File: ${secMd.path} (${secMd.size} bytes)`] : ['Checked root, .github/, and docs/ for SECURITY.md.'],
      recommendation: secMd ? null : 'Add a SECURITY.md file describing supported versions and private vulnerability reporting.',
      why_it_matters: 'Gives researchers a safe, private channel to report vulnerabilities.',
      docs_url: '/docs#rules-security',
    });

    if (lockfiles.length) {
      push({
        rule_id: 'SEC-002', rule_name: 'Dependency Lockfile or Version Pinning', category: 'security',
        weight: 2.5, severity: 'medium', status: 'passed', confidence: 'high',
        explanation: `Detected ${lockfiles.length} dependency lockfile(s) supporting reproducible installs.`,
        evidence: [`Lockfile(s): ${lockfiles.slice(0, 4).map((b) => b.path).join(', ')}`], recommendation: null,
        why_it_matters: 'Lockfiles ensure deterministic builds and guard against unexpected dependency drift.',
        docs_url: '/docs#rules-security',
      });
    } else if (!ecoManifests.length) {
      push({
        rule_id: 'SEC-002', rule_name: 'Dependency Lockfile or Version Pinning', category: 'security',
        weight: 2.5, severity: 'medium', status: 'not_evaluated', confidence: 'medium',
        explanation: 'No standard package manifest was detected, so lockfile checking does not apply.',
        evidence: ['No package ecosystem manifest found.'], recommendation: null,
        why_it_matters: 'Lockfiles ensure deterministic builds and guard against unexpected dependency drift.',
        docs_url: '/docs#rules-security',
      });
    } else {
      const pinnedReq = Array.from(ctx.fileContents.entries()).find(([k, v]) => k.endsWith('requirements.txt') && v.includes('=='));
      push({
        rule_id: 'SEC-002', rule_name: 'Dependency Lockfile or Version Pinning', category: 'security',
        weight: 2.5, severity: 'medium', status: pinnedReq ? 'passed' : 'warning', confidence: 'medium',
        explanation: pinnedReq ? `Pinned dependency versions detected inside ${pinnedReq[0]}.` : 'Dependency manifest(s) detected without a corresponding lockfile.',
        evidence: pinnedReq ? [`Exact '==' specifiers found in ${pinnedReq[0]}.`] : [`Manifest(s): ${ecoManifests.slice(0, 4).map((b) => b.path).join(', ')}`, 'No lockfile detected.'],
        recommendation: pinnedReq ? null : 'If this is an application, commit a lockfile (package-lock.json, pnpm-lock.yaml, uv.lock, poetry.lock, go.sum, or Cargo.lock).',
        why_it_matters: 'Lockfiles ensure deterministic builds and guard against unexpected dependency drift.',
        docs_url: '/docs#rules-security',
      });
    }

    const depBot = ctx.blobs.filter((b) => ['.github/dependabot.yml', '.github/dependabot.yaml', 'renovate.json', '.renovaterc', '.renovaterc.json', '.github/renovate.json'].includes(b.lowerPath) && hasMeaningful(ctx, b, 10));
    if (depBot.length) {
      push({
        rule_id: 'SEC-003', rule_name: 'Automated Dependency Updates', category: 'security',
        weight: 2, severity: 'low', status: 'passed', confidence: 'high',
        explanation: 'Automated dependency update configuration detected.',
        evidence: [`Config: ${depBot.slice(0, 3).map((b) => b.path).join(', ')}`], recommendation: null,
        why_it_matters: 'Automated update PRs help teams patch advisories and prevent dependency staleness.',
        docs_url: '/docs#rules-security',
      });
    } else if (!ecoManifests.length) {
      push({
        rule_id: 'SEC-003', rule_name: 'Automated Dependency Updates', category: 'security',
        weight: 2, severity: 'low', status: 'not_evaluated', confidence: 'medium',
        explanation: 'No dependency manifests detected, so automated update workflows may not apply.',
        evidence: ['No package manifests found.'], recommendation: null,
        why_it_matters: 'Automated update PRs help teams patch advisories and prevent dependency staleness.',
        docs_url: '/docs#rules-security',
      });
    } else {
      push({
        rule_id: 'SEC-003', rule_name: 'Automated Dependency Updates', category: 'security',
        weight: 2, severity: 'low', status: 'failed', confidence: 'high',
        explanation: 'No Dependabot or Renovate configuration file was detected.',
        evidence: ['Checked .github/dependabot.yml and Renovate config locations.'],
        recommendation: 'Add .github/dependabot.yml (or Renovate) to schedule automated dependency update pull requests.',
        why_it_matters: 'Automated update PRs help teams patch advisories and prevent dependency staleness.',
        docs_url: '/docs#rules-security',
      });
    }

    const unsafeNames = new Set(['.env', '.env.local', '.env.production', '.env.prod', '.env.development', 'id_rsa', 'id_dsa', 'id_ecdsa', 'id_ed25519', '.npmrc', '.pypirc', 'credentials.json', 'service-account.json', 'secrets.yml', 'secrets.yaml']);
    const unsafeExts = new Set(['.pem', '.key', '.p12', '.pfx', '.jks', '.keystore']);
    const ignoreTokens = ['example', 'sample', 'template', 'fixture', 'mock', 'testdata', 'tests/', 'test/', '__tests__/', 'spec/'];
    const flagged = ctx.blobs
      .filter((b) => {
        if (ignoreTokens.some((tok) => b.lowerPath.includes(tok))) return false;
        if (unsafeNames.has(b.lowerName)) return true;
        return unsafeExts.has(b.suffix) && !b.lowerName.includes('cert') && !b.lowerName.includes('public') && !b.lowerName.includes('ca');
      })
      .map((b) => b.path);

    push({
      rule_id: 'SEC-004', rule_name: 'Static Repository Safety Hygiene', category: 'security',
      weight: 2.5, severity: 'high', status: flagged.length ? 'failed' : 'passed',
      confidence: flagged.length || ctx.treeTruncated ? 'medium' : 'high',
      explanation: flagged.length
        ? `Detected ${flagged.length} file(s) matching sensitive credential or environment filename patterns.`
        : 'No commonly miscommitted .env or private key filenames were detected in the repository tree.',
      evidence: flagged.length
        ? [`Flagged path(s): ${flagged.slice(0, 5).join(', ')}`]
        : [`Checked ${ctx.blobs.length} tracked file paths against common secret-file patterns.`, 'Limitation: RepoLens does not perform deep secret scanning or vulnerability auditing.'],
      recommendation: flagged.length ? 'Verify whether these files contain secrets, remove them from git, rotate credentials, and add them to .gitignore.' : null,
      why_it_matters: 'Committing .env files or private keys to a public repo exposes credentials immediately.',
      docs_url: '/docs#rules-security',
    });
  }

  return res;
}

function assignGrade(score: number): [string, string, string] {
  if (score >= 90) return ['A', 'Excellent', 'Strong engineering, documentation, testing, and collaboration practices detected across categories.'];
  if (score >= 80) return ['B', 'Good', 'Solid repository foundations with a few targeted opportunities to tighten documentation, tooling, or automation.'];
  if (score >= 65) return ['C', 'Developing', 'Core project structure is present, but key practices such as testing, CI, or contributor docs have noticeable gaps.'];
  if (score >= 50) return ['D', 'Needs Improvement', 'Several important engineering and documentation practices are missing or incomplete.'];
  return ['F', 'Poor', 'Few measurable repository health practices were detected. Addressing high-priority recommendations will substantially improve usability.'];
}

export async function runLiveGitHubScan(rawUrl: string, token?: string): Promise<ReportResponse> {
  const startedMs = Date.now();
  const parsed = validateGitHubRepoUrl(rawUrl);
  if (!parsed.valid || !parsed.owner || !parsed.repo || !parsed.canonicalUrl) {
    throw new ScannerApiError('INVALID_REPOSITORY_URL', parsed.error || 'Invalid GitHub URL.', 422);
  }

  const { owner, repo, canonicalUrl } = parsed;
  const encOwner = encodeURIComponent(owner);
  const encRepo = encodeURIComponent(repo);

  const repoResp = await ghGetJson(`/repos/${encOwner}/${encRepo}`, token, { allow404: true });
  if (repoResp.status === 404 || !repoResp.data || typeof repoResp.data !== 'object') {
    throw new ScannerApiError(
      'REPOSITORY_NOT_FOUND',
      `Repository '${owner}/${repo}' was not found or is private. RepoLens currently analyzes public GitHub repositories only.`,
      404
    );
  }
  const repoData = repoResp.data as Record<string, unknown>;
  if (repoData.private === true) {
    throw new ScannerApiError(
      'REPOSITORY_NOT_FOUND',
      `Repository '${owner}/${repo}' was not found or is private. RepoLens currently analyzes public GitHub repositories only.`,
      404
    );
  }

  const defaultBranch = typeof repoData.default_branch === 'string' ? repoData.default_branch : null;

  const [langsResp, relResp, treeResp] = await Promise.all([
    ghGetJson(`/repos/${encOwner}/${encRepo}/languages`, token, { allow404: true }),
    ghGetJson(`/repos/${encOwner}/${encRepo}/releases?per_page=5`, token, { allow404: true }),
    defaultBranch
      ? ghGetJson(`/repos/${encOwner}/${encRepo}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`, token, { allow404: true, allow409: true })
      : Promise.resolve({ status: 409, data: null }),
  ]);

  const languages: Record<string, number> =
    langsResp.status === 200 && langsResp.data && typeof langsResp.data === 'object'
      ? (langsResp.data as Record<string, number>)
      : {};
  const releases = Array.isArray(relResp.data) ? (relResp.data as Array<Record<string, unknown>>) : [];

  let treeItems: TreeBlob[] = [];
  let treeTruncated = false;
  let isEmpty = false;

  if (treeResp.status === 409 || !treeResp.data || typeof treeResp.data !== 'object') {
    isEmpty = true;
  } else {
    const td = treeResp.data as { tree?: Array<{ path?: string; type?: string; size?: number }>; truncated?: boolean };
    treeTruncated = Boolean(td.truncated);
    treeItems = (td.tree || [])
      .filter((i) => typeof i.path === 'string' && i.path.length > 0)
      .map((i) => makeBlob(i.path!, i.type || 'blob', i.size || 0));
    isEmpty = treeItems.length === 0;
  }

  const blobs = treeItems.filter((t) => t.type === 'blob');
  const dirs = treeItems.filter((t) => t.type === 'tree');
  const blobMap = new Map(blobs.map((b) => [b.lowerPath, b]));

  let readmePath: string | null = null;
  let readmeContent: string | null = null;
  const fileContents = new Map<string, string>();

  if (!isEmpty) {
    const readmeResp = await ghGetJson(`/repos/${encOwner}/${encRepo}/readme`, token, { allow404: true, allow409: true });
    if (readmeResp.status === 200 && readmeResp.data && typeof readmeResp.data === 'object') {
      const rd = readmeResp.data as Record<string, unknown>;
      readmePath = typeof rd.path === 'string' ? rd.path : 'README.md';
      readmeContent = decodeBase64Content(rd);
    }

    const ciCandidates = blobs
      .filter((b) => (b.lowerPath.startsWith('.github/workflows/') && ['.yml', '.yaml'].includes(b.suffix)) || ['.gitlab-ci.yml', '.circleci/config.yml', 'jenkinsfile'].includes(b.lowerPath))
      .slice(0, 4);
    const manifestSet = new Set(['package.json', 'pyproject.toml', 'requirements.txt', 'pom.xml', 'build.gradle', 'build.gradle.kts', 'cargo.toml', 'go.mod']);
    const manifestCandidates = blobs
      .filter((b) => manifestSet.has(b.lowerName) && b.depth <= 1)
      .sort((a, b) => a.depth - b.depth || a.lowerPath.localeCompare(b.lowerPath))
      .slice(0, 4);

    const uniquePaths = Array.from(new Set([...ciCandidates, ...manifestCandidates].map((b) => b.path)));
    await Promise.all(
      uniquePaths.map(async (p) => {
        const encPath = p.split('/').map(encodeURIComponent).join('/');
        const q = defaultBranch ? `?ref=${encodeURIComponent(defaultBranch)}` : '';
        const fResp = await ghGetJson(`/repos/${encOwner}/${encRepo}/contents/${encPath}${q}`, token, { allow404: true, allow409: true });
        if (fResp.status === 200 && fResp.data && typeof fResp.data === 'object') {
          const text = decodeBase64Content(fResp.data as Record<string, unknown>);
          if (text !== null) fileContents.set(p.toLowerCase(), text);
        }
      })
    );
  }

  const primaryLanguage =
    typeof repoData.language === 'string' && repoData.language.trim()
      ? repoData.language.trim()
      : Object.keys(languages).sort((a, b) => (languages[b] || 0) - (languages[a] || 0))[0] || null;
  const detectedLanguages = new Set<string>(Object.keys(languages).map((l) => l.toLowerCase()));
  if (primaryLanguage) detectedLanguages.add(primaryLanguage.toLowerCase());

  const ctx: ScanCtx = {
    owner, repo, canonicalUrl, repoData, languages, blobs, dirs, blobMap,
    treeTruncated, isEmpty, readmePath, readmeContent, fileContents, releases,
    primaryLanguage, detectedLanguages,
  };

  const rawRules = evaluateAllRules(ctx);

  // Scoring engine (exact parity with Python rubric)
  const limitations: string[] = [];
  if (isEmpty) limitations.push('Repository appears empty on its default branch; most structural and tooling checks could not be evaluated.');
  if (treeTruncated) limitations.push('GitHub truncated the recursive repository tree because of repository size; deeply nested files may not have been inspected.');

  const categories: CategoryScore[] = [];
  const findings: Finding[] = [];
  const mults: Record<string, number> = { passed: 1.0, warning: 0.5, failed: 0.0 };

  let evalCatWeight = 0;
  let evalWeightedSum = 0;

  for (const catMeta of CATEGORY_META) {
    const catRules = rawRules.filter((r) => r.category === catMeta.key);
    const passed = catRules.filter((r) => r.status === 'passed').length;
    const warned = catRules.filter((r) => r.status === 'warning').length;
    const failed = catRules.filter((r) => r.status === 'failed').length;
    const notEval = catRules.filter((r) => r.status === 'not_evaluated').length;

    const evaluated = catRules.filter((r) => r.status !== 'not_evaluated');
    const totalEvalW = evaluated.reduce((sum, r) => sum + r.weight, 0);

    let catScore: number | null = null;
    let weightedScore: number | null = null;
    let explanation: string;

    if (!evaluated.length || totalEvalW <= 0) {
      for (const r of catRules) {
        findings.push({
          rule_id: r.rule_id, rule_name: r.rule_name, rule_version: '1.0',
          category: r.category, category_label: catMeta.label, status: r.status,
          severity: r.severity, weight: r.weight, score_contribution: 0, max_score: 0,
          confidence: r.confidence, explanation: r.explanation, evidence: r.evidence,
          recommendation: r.recommendation, docs_url: r.docs_url,
        });
      }
      explanation = `None of the ${catRules.length} check(s) in ${catMeta.label} could be evaluated; excluded from weighted average.`;
      limitations.push(`Category '${catMeta.label}' had 0 evaluated checks and was excluded from weighting.`);
    } else {
      let earnedRaw = 0;
      for (const r of catRules) {
        if (r.status === 'not_evaluated') {
          findings.push({
            rule_id: r.rule_id, rule_name: r.rule_name, rule_version: '1.0',
            category: r.category, category_label: catMeta.label, status: r.status,
            severity: r.severity, weight: r.weight, score_contribution: 0, max_score: 0,
            confidence: r.confidence, explanation: r.explanation, evidence: r.evidence,
            recommendation: r.recommendation, docs_url: r.docs_url,
          });
        } else {
          const normMax = Number(((r.weight / totalEvalW) * catMeta.weight).toFixed(2));
          const mult = mults[r.status] ?? 0;
          const contrib = Number((normMax * mult).toFixed(2));
          earnedRaw += r.weight * mult;
          findings.push({
            rule_id: r.rule_id, rule_name: r.rule_name, rule_version: '1.0',
            category: r.category, category_label: catMeta.label, status: r.status,
            severity: r.severity, weight: r.weight, score_contribution: contrib, max_score: normMax,
            confidence: r.confidence, explanation: r.explanation, evidence: r.evidence,
            recommendation: r.recommendation, docs_url: r.docs_url,
          });
        }
      }
      catScore = Number(((earnedRaw / totalEvalW) * 100).toFixed(1));
      weightedScore = Number(((catScore / 100) * catMeta.weight).toFixed(2));
      evalCatWeight += catMeta.weight;
      evalWeightedSum += weightedScore;
      explanation =
        notEval > 0
          ? `${passed} passed, ${warned} warning, ${failed} failed, ${notEval} not evaluated. Score normalized across ${evaluated.length} evaluated check(s).`
          : `${passed} passed, ${warned} warning, ${failed} failed out of ${catRules.length} checks.`;
    }

    categories.push({
      category: catMeta.key, label: catMeta.label, weight: catMeta.weight,
      score: catScore, weighted_score: weightedScore,
      passed_count: passed, warning_count: warned, failed_count: failed,
      not_evaluated_count: notEval, total_checks: catRules.length, explanation,
    });
  }

  const overall = evalCatWeight > 0 ? Math.max(0, Math.min(100, Number(((evalWeightedSum / evalCatWeight) * 100).toFixed(1)))) : 0;
  const [grade, healthLabel, scoreExplanation] = assignGrade(overall);

  // Recommendations sorted High -> Medium -> Low
  const prioRank: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
  const recommendations: Recommendation[] = rawRules
    .filter((r) => (r.status === 'failed' || r.status === 'warning') && r.recommendation)
    .map((r) => {
      const priority: Priority =
        r.status === 'failed'
          ? r.severity === 'high' ? 'high' : r.severity === 'medium' ? 'medium' : 'low'
          : r.severity === 'high' ? 'medium' : 'low';
      return {
        rule_id: r.rule_id,
        title: `${r.status === 'failed' ? 'Missing or incomplete: ' : 'Improve: '}${r.rule_name}`,
        priority,
        severity: r.severity,
        category: r.category,
        category_label: CAT_LABELS[r.category] || r.category,
        problem: r.explanation,
        why_it_matters: r.why_it_matters,
        evidence: r.evidence,
        suggested_fix: r.recommendation!,
        docs_url: r.docs_url,
      };
    })
    .sort((a, b) => prioRank[a.priority] - prioRank[b.priority] || a.rule_id.localeCompare(b.rule_id));

  const licObj = repoData.license as Record<string, unknown> | null | undefined;
  const licenseName = licObj && licObj.spdx_id !== 'NOASSERTION' && typeof licObj.name === 'string' ? licObj.name : null;

  const repoInfo: RepositoryInfo = {
    owner, name: repo, full_name: `${owner}/${repo}`, url: canonicalUrl,
    description: typeof repoData.description === 'string' ? repoData.description : null,
    primary_language: primaryLanguage, languages,
    default_branch: defaultBranch, visibility: 'public',
    stars: typeof repoData.stargazers_count === 'number' ? repoData.stargazers_count : null,
    forks: typeof repoData.forks_count === 'number' ? repoData.forks_count : null,
    open_issues: typeof repoData.open_issues_count === 'number' ? repoData.open_issues_count : null,
    license_name: licenseName,
    archived: Boolean(repoData.archived),
    is_empty: isEmpty, tree_truncated: treeTruncated, file_count: blobs.length,
    latest_release: releases[0] && typeof releases[0].tag_name === 'string' ? releases[0].tag_name : null,
    updated_at: typeof repoData.updated_at === 'string' ? repoData.updated_at : null,
    pushed_at: typeof repoData.pushed_at === 'string' ? repoData.pushed_at : null,
  };

  const nowIso = new Date().toISOString();
  return {
    scan_id: generateScanId(),
    is_sample: false,
    status: 'completed',
    scanner_version: SCANNER_VERSION,
    rubric_version: RUBRIC_VERSION,
    scanned_at: nowIso,
    completed_at: nowIso,
    duration_ms: Date.now() - startedMs,
    repository: repoInfo,
    overall_score: overall,
    grade,
    health_label: healthLabel,
    score_explanation: scoreExplanation,
    disclaimer: SCORE_DISCLAIMER,
    limitations,
    categories,
    findings,
    recommendations,
  };
}

function escapeHtml(text: string | null | undefined): string {
  if (!text) return '';
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderHtmlReport(report: ReportResponse): string {
  const repo = report.repository;
  const color = (s: number | null) =>
    s === null ? '#606B78' : s >= 80 ? '#6E9E8B' : s >= 65 ? '#5B82A6' : s >= 50 ? '#C5A059' : '#B86B5E';

  const catCards = report.categories
    .map(
      (c) => `<div class="card"><div class="row"><strong>${escapeHtml(c.label)}</strong><span class="mono" style="color:${color(c.score)}">${c.score !== null ? `${c.score.toFixed(1)}/100` : 'N/A'}</span></div><div class="small muted">Weight ${c.weight}% · ${c.passed_count} passed · ${c.warning_count} warning · ${c.failed_count} failed · ${c.not_evaluated_count} not evaluated</div><p class="small muted">${escapeHtml(c.explanation)}</p></div>`
    )
    .join('');

  const rows = report.findings
    .map(
      (f) => `<tr><td class="mono">${escapeHtml(f.rule_id)}</td><td><strong>${escapeHtml(f.rule_name)}</strong><div class="small muted">${escapeHtml(f.explanation)}</div></td><td>${escapeHtml(f.category_label)}</td><td class="mono">${escapeHtml(f.status)}</td><td class="small muted">${escapeHtml(f.evidence.join('; '))}</td></tr>`
    )
    .join('');

  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RepoLens Report — ${escapeHtml(repo.full_name)}</title><style>body{margin:0;font-family:Inter,system-ui,sans-serif;background:#0A1018;color:#EFECE4;padding:32px 20px;line-height:1.55}.wrap{max-width:1040px;margin:0 auto}.mono{font-family:ui-monospace,Menlo,monospace;font-variant-numeric:tabular-nums}.muted{color:#B4B9C2}.small{font-size:13px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px}.card{background:#131E2C;border:1px solid #2B3D54;border-radius:10px;padding:16px}.row{display:flex;justify-content:space-between;align-items:baseline;gap:12px}.notice{background:#0F1722;border:1px solid #2B3D54;border-left:3px solid #D6CEBC;border-radius:8px;padding:12px 16px;margin:16px 0;font-size:13px;color:#B4B9C2}table{width:100%;border-collapse:collapse;font-size:13px;background:#131E2C;border:1px solid #2B3D54}th,td{text-align:left;padding:10px;border-bottom:1px solid #2B3D54;vertical-align:top}th{background:#0F1722;color:#788290;font-family:ui-monospace,Menlo,monospace;font-size:11px;text-transform:uppercase;letter-spacing:0.08em}@media print{body{background:#F7F5EF;color:#0F1722}.card,table,.notice{background:#F7F5EF;border-color:#C7C2B5;color:#0F1722}}</style></head><body><div class="wrap"><div class="row"><div><div class="mono small" style="color:#D6CEBC;font-weight:600;letter-spacing:0.12em">REPOLENS REPOSITORY HEALTH REPORT</div><h1>${escapeHtml(repo.full_name)}</h1><p class="muted">${escapeHtml(repo.description || 'No description provided.')}</p></div><div class="card" style="text-align:center;min-width:180px"><div class="small muted">Overall Score</div><div class="mono" style="font-size:36px;font-weight:700;color:${color(report.overall_score)}">${report.overall_score.toFixed(1)}</div><div class="mono small" style="text-transform:uppercase;letter-spacing:0.08em">Grade ${escapeHtml(report.grade)} · ${escapeHtml(report.health_label)}</div></div></div><div class="notice">${escapeHtml(report.disclaimer)}</div><h2>Category Breakdown</h2><div class="grid">${catCards}</div><h2>All Checks (${report.findings.length})</h2><table><thead><tr><th>Rule</th><th>Check</th><th>Category</th><th>Status</th><th>Evidence</th></tr></thead><tbody>${rows}</tbody></table><p class="small muted" style="margin-top:24px">Generated by RepoLens v${escapeHtml(report.scanner_version)} (Rubric v${escapeHtml(report.rubric_version)}) · Scan ID: ${escapeHtml(report.scan_id)}</p></div></body></html>`;
}
