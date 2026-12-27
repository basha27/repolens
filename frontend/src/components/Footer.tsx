import { Link } from 'react-router-dom';
import { BrandLogo } from './BrandLogo';

const GITHUB_REPO_URL = 'https://github.com/basha27/repolens';

export function Footer() {
  return (
    <footer className="border-t border-[#2B3D54] bg-[#0F1722] mt-20">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2 space-y-3">
            <BrandLogo size={28} />
            <p className="text-sm text-[#B4B9C2] max-w-md leading-relaxed">
              Open-source repository health analyzer evaluating documentation, testing, structure,
              maintainability, collaboration readiness, and dependency hygiene for public GitHub
              repositories.
            </p>
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#788290] tabular-nums">
              RepoLens v1.0.0 · Scanner v1.0.0 · Rubric v1.0.0
            </p>
          </div>

          <div className="space-y-2.5">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D6CEBC]">
              Resources
            </h3>
            <ul className="space-y-2 text-sm text-[#B4B9C2]">
              <li>
                <Link to="/docs" className="hover:text-[#EFECE4] transition-colors">
                  Documentation
                </Link>
              </li>
              <li>
                <Link to="/sample-report" className="hover:text-[#EFECE4] transition-colors">
                  Sample Report
                </Link>
              </li>
              <li>
                <Link to="/history" className="hover:text-[#EFECE4] transition-colors">
                  Scan History
                </Link>
              </li>
              <li>
                <a
                  href={GITHUB_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#EFECE4] transition-colors"
                >
                  GitHub Repository
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D6CEBC]">
              Project &amp; Policies
            </h3>
            <ul className="space-y-2 text-sm text-[#B4B9C2]">
              <li>
                <Link to="/docs#privacy" className="hover:text-[#EFECE4] transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/docs#terms" className="hover:text-[#EFECE4] transition-colors">
                  Terms of Use
                </Link>
              </li>
              <li>
                <a
                  href={`${GITHUB_REPO_URL}/issues/new/choose`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#EFECE4] transition-colors"
                >
                  Feedback &amp; Issues
                </a>
              </li>
              <li>
                <Link to="/docs#limitations" className="hover:text-[#EFECE4] transition-colors">
                  Limitations &amp; Transparency
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-[#2B3D54] pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#788290]">
          <p>MIT Licensed · Built for transparent, evidence-based repository engineering.</p>
          <p>Public GitHub repositories only. RepoLens never executes repository code.</p>
        </div>
      </div>
    </footer>
  );
}
