import { describe, expect, it } from 'vitest';
import { validateGitHubRepoUrl } from '../src/lib/urlValidation';

describe('validateGitHubRepoUrl', () => {
  it('accepts valid public GitHub repository URLs and normalizes them', () => {
    expect(validateGitHubRepoUrl('https://github.com/fastapi/fastapi')).toEqual({
      valid: true,
      owner: 'fastapi',
      repo: 'fastapi',
      canonicalUrl: 'https://github.com/fastapi/fastapi',
    });

    expect(validateGitHubRepoUrl('https://github.com/basha27/repolens.git')).toEqual({
      valid: true,
      owner: 'basha27',
      repo: 'repolens',
      canonicalUrl: 'https://github.com/basha27/repolens',
    });

    expect(validateGitHubRepoUrl('https://www.github.com/owner/repo/?tab=readme')).toEqual({
      valid: true,
      owner: 'owner',
      repo: 'repo',
      canonicalUrl: 'https://github.com/owner/repo',
    });
  });

  it('rejects arbitrary domains, local paths, HTTP, and GitHub subpaths', () => {
    const invalidCases = [
      'http://github.com/owner/repo',
      'https://gitlab.com/owner/repo',
      'https://github.com/owner/repo/tree/main',
      'https://github.com/owner/repo/issues',
      'https://github.com/settings/profile',
      'C:\\Users\\dev\\project',
      '/var/tmp/repo',
      'not-a-url',
    ];

    for (const url of invalidCases) {
      const res = validateGitHubRepoUrl(url);
      expect(res.valid).toBe(false);
      expect(res.error).toBeTruthy();
    }
  });
});
