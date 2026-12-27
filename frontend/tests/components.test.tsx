import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { RepoInput } from '../src/components/RepoInput';
import { ReportPage } from '../src/pages/ReportPage';
import { ToastProvider } from '../src/components/Toast';
import { ApiError, startScan } from '../src/lib/api';

describe('RepoInput component', () => {
  it('validates GitHub URL live and enables submit only when valid', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<RepoInput onSubmit={onSubmit} />);

    const input = screen.getByPlaceholderText('https://github.com/owner/repository');
    const button = screen.getByRole('button', { name: /analyze repository/i });

    expect(button).toBeDisabled();

    await user.type(input, 'https://example.com/foo/bar');
    expect(screen.getByRole('alert')).toHaveTextContent(/only github\.com/i);
    expect(button).toBeDisabled();

    await user.clear(input);
    await user.type(input, 'https://github.com/basha27/repolens');
    expect(screen.getByText('basha27/repolens')).toBeInTheDocument();
    expect(button).toBeEnabled();

    await user.click(button);
    expect(onSubmit).toHaveBeenCalledWith(
      'https://github.com/basha27/repolens',
      'basha27',
      'repolens'
    );
  });
});

describe('ReportPage rendering and filtering (Sample Report)', () => {
  it('renders clearly labeled sample report and filters findings by status', async () => {
    const user = userEvent.setup();

    render(
      <ToastProvider>
        <MemoryRouter>
          <ReportPage isSample />
        </MemoryRouter>
      </ToastProvider>
    );

    expect(screen.getByText(/sample report:/i)).toBeInTheDocument();
    expect(screen.getByText('acme-oss/metric-stream')).toBeInTheDocument();
    expect(screen.getByText(/grade b/i)).toBeInTheDocument();

    const failedFilterBtn = screen.getByRole('button', { name: /^failed$/i });
    await user.click(failedFilterBtn);
    expect(screen.getAllByText('SEC-001').length).toBeGreaterThan(0);
    expect(screen.queryByText('DOC-001')).not.toBeInTheDocument();
  });
});

describe('API error handling', () => {
  it('surfaces structured backend error responses cleanly as ApiError', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'INVALID_REPOSITORY_URL',
            message: 'Only github.com repository URLs are supported.',
            request_id: 'req_123',
          },
        }),
        { status: 422, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(startScan('https://evil.com/a/b')).rejects.toMatchObject({
      name: 'ApiError',
      code: 'INVALID_REPOSITORY_URL',
      status: 422,
      requestId: 'req_123',
    } satisfies Partial<ApiError>);

    fetchSpy.mockRestore();
  });
});
