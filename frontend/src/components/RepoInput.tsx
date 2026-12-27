import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, GitBranch, Loader2 } from 'lucide-react';
import { validateGitHubRepoUrl } from '../lib/urlValidation';

interface RepoInputProps {
  onSubmit: (canonicalUrl: string, owner: string, repo: string) => Promise<void> | void;
  isSubmitting?: boolean;
  initialValue?: string;
}

export function RepoInput({ onSubmit, isSubmitting = false, initialValue = '' }: RepoInputProps) {
  const [value, setValue] = useState(initialValue);
  const [touched, setTouched] = useState(false);

  const validation = validateGitHubRepoUrl(value);
  const showError = touched && value.trim().length > 0 && !validation.valid && validation.error;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!validation.valid || !validation.canonicalUrl || !validation.owner || !validation.repo) {
      return;
    }
    if (isSubmitting) return;
    await onSubmit(validation.canonicalUrl, validation.owner, validation.repo);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="w-full">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <label htmlFor="repo-url-input" className="sr-only">
            Public GitHub repository URL
          </label>
          <input
            id="repo-url-input"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (!touched) setTouched(true);
            }}
            onBlur={() => setTouched(true)}
            placeholder="https://github.com/owner/repository"
            aria-invalid={Boolean(showError)}
            aria-describedby="repo-url-feedback"
            className={`w-full rounded-xl border bg-[#11151D] px-4 py-3.5 font-mono text-sm text-[#F3F4F6] placeholder-[#A1A1AA]/60 transition-colors focus:outline-none focus:ring-2 ${
              showError
                ? 'border-[#F87171] focus:ring-[#F87171]/40'
                : validation.valid
                  ? 'border-[#34D399]/70 focus:ring-[#34D399]/30'
                  : 'border-[#2B3342] focus:border-[#8B5CF6] focus:ring-[#8B5CF6]/30'
            }`}
          />
        </div>

        <button
          type="submit"
          disabled={!validation.valid || isSubmitting}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B5CF6] px-6 py-3.5 text-sm font-semibold text-white transition-all duration-150 hover:bg-[#7C3AED] active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0D12]"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Starting Scan...
            </>
          ) : (
            <>
              Analyze Repository
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>

      <div id="repo-url-feedback" className="mt-2.5 min-h-[24px] flex items-center">
        {validation.valid && validation.owner && validation.repo && (
          <div className="inline-flex items-center gap-2 rounded-md border border-[#34D399]/30 bg-[#34D399]/10 px-2.5 py-1 text-xs text-[#34D399]">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <GitBranch className="w-3.5 h-3.5 shrink-0 opacity-80" />
            <span className="font-mono font-medium">
              {validation.owner}/{validation.repo}
            </span>
          </div>
        )}
        {showError && (
          <div className="inline-flex items-center gap-1.5 text-xs text-[#F87171]" role="alert">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{validation.error}</span>
          </div>
        )}
      </div>
    </form>
  );
}
