export interface UrlValidationResult {
  valid: boolean;
  owner?: string;
  repo?: string;
  canonicalUrl?: string;
  error?: string;
}

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;

const RESERVED_OWNERS = new Set([
  'about',
  'account',
  'apps',
  'blog',
  'collections',
  'contact',
  'customer-stories',
  'enterprise',
  'events',
  'explore',
  'features',
  'gist',
  'issues',
  'join',
  'login',
  'logout',
  'marketplace',
  'new',
  'notifications',
  'organizations',
  'orgs',
  'pricing',
  'pulls',
  'search',
  'security',
  'sessions',
  'settings',
  'signup',
  'site',
  'sponsors',
  'team',
  'topics',
  'trending',
  'users',
]);

export function validateGitHubRepoUrl(rawInput: string): UrlValidationResult {
  const cleaned = rawInput.trim();
  if (!cleaned) {
    return { valid: false };
  }

  if (cleaned.length > 300) {
    return { valid: false, error: 'Repository URL is too long.' };
  }

  if (/^[A-Za-z]:\\/.test(cleaned) || cleaned.startsWith('/') || cleaned.startsWith('\\')) {
    return { valid: false, error: 'Local file paths are not supported. Enter a public https://github.com/owner/repository URL.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    return {
      valid: false,
      error: 'Enter a valid HTTPS GitHub repository URL (e.g., https://github.com/owner/repository).',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'Only HTTPS GitHub URLs are supported (https://github.com/owner/repository).',
    };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'URL must not contain embedded credentials.' };
  }

  if (parsed.port) {
    return { valid: false, error: 'Custom ports are not allowed in GitHub URLs.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') {
    return {
      valid: false,
      error: 'Only github.com repository URLs are supported.',
    };
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length < 2) {
    return {
      valid: false,
      error: 'Include both owner and repository name (https://github.com/owner/repository).',
    };
  }

  if (segments.length > 2) {
    return {
      valid: false,
      error: 'Use the repository root URL (https://github.com/owner/repository) without file or branch subpaths.',
    };
  }

  const owner = segments[0];
  let repo = segments[1];
  if (repo.endsWith('.git')) {
    repo = repo.slice(0, -4);
  }

  if (RESERVED_OWNERS.has(owner.toLowerCase())) {
    return {
      valid: false,
      error: `'${owner}' is a GitHub system path, not a repository owner.`,
    };
  }

  if (!OWNER_RE.test(owner)) {
    return { valid: false, error: 'Invalid GitHub owner username.' };
  }

  if (!repo || repo === '.' || repo === '..' || !REPO_RE.test(repo)) {
    return { valid: false, error: 'Invalid GitHub repository name.' };
  }

  return {
    valid: true,
    owner,
    repo,
    canonicalUrl: `https://github.com/${owner}/${repo}`,
  };
}
