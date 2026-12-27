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
            className={`w-full rounded-lg border bg-[#0F1722] px-4 py-3.5 font-mono text-sm text-[#EFECE4] placeholder-[#788290] transition-colors focus:outline-none focus:ring-2 ${
              showError
                ? 'border-[#B86B5E] focus:ring-[#B86B5E]/30'
                : validation.valid
                  ? 'border-[#6E9E8B]/80 focus:ring-[#6E9E8B]/25'
                  : 'border-[#2B3D54] focus:border-[#D6CEBC]/70 focus:ring-[#5B82A6]/25'
            }`}
          />
        </div>

        <button
          type="submit"
          disabled={!validation.valid || isSubmitting}
          className="platinum-cta inline-flex items-center justify-center gap-2 rounded-lg px-6 py-3.5 font-mono text-xs font-semibold uppercase tracking-[0.11em] transition-all duration-150 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D6CEBC] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A1018]"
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
          <div className="inline-flex items-center gap-2 rounded border border-[#6E9E8B]/45 bg-[#6E9E8B]/10 px-2.5 py-1 text-xs text-[#6E9E8B]">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <GitBranch className="w-3.5 h-3.5 shrink-0 opacity-80" />
            <span className="font-mono font-medium">
              {validation.owner}/{validation.repo}
            </span>
          </div>
        )}
        {showError && (
          <div className="inline-flex items-center gap-1.5 text-xs text-[#B86B5E]" role="alert">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{validation.error}</span>
          </div>
        )}
      </div>
    </form>
  );
}
