import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ExternalLink, History, Menu, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

const GITHUB_REPO_URL = 'https://github.com/basha27/repolens';

export function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleAnalyzeClick = () => {
    setMobileOpen(false);
    if (location.pathname === '/') {
      const input = document.getElementById('repo-url-input');
      if (input) {
        input.scrollIntoView({ behavior: 'smooth', block: 'center' });
        input.focus();
        return;
      }
    }
    navigate('/#analyze');
  };

  const navLinkClass = (active: boolean) =>
    `font-mono text-xs uppercase tracking-[0.1em] transition-colors duration-150 ${
      active
        ? 'text-[#EFECE4] font-semibold border-b border-[#D6CEBC] pb-0.5'
        : 'text-[#B4B9C2] hover:text-[#EFECE4]'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-[#2B3D54] bg-[#0A1018]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B82A6] rounded-md"
        >
          <BrandLogo />
        </Link>

        <nav className="hidden md:flex items-center gap-7" aria-label="Primary">
          <a href="/#product" className={navLinkClass(false)}>
            Product
          </a>
          <a href="/#how-it-works" className={navLinkClass(false)}>
            How It Works
          </a>
          <a href="/#features" className={navLinkClass(false)}>
            Features
          </a>
          <Link to="/history" className={navLinkClass(location.pathname === '/history')}>
            History
          </Link>
          <Link to="/docs" className={navLinkClass(location.pathname.startsWith('/docs'))}>
            Docs
          </Link>
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-mono text-xs uppercase tracking-[0.1em] text-[#B4B9C2] hover:text-[#EFECE4] transition-colors"
          >
            GitHub
            <ExternalLink className="w-3 h-3 text-[#788290]" />
          </a>
        </nav>

        <div className="hidden md:flex items-center gap-3">
          <button
            type="button"
            onClick={handleAnalyzeClick}
            className="platinum-cta inline-flex items-center justify-center rounded-lg px-4 py-2 font-mono text-xs font-semibold uppercase tracking-[0.1em] active:scale-[0.99] transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D6CEBC] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A1018]"
          >
            Analyze Repository
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden inline-flex items-center justify-center rounded-lg border border-[#D6CEBC]/35 bg-[#131E2C] p-2 text-[#EFECE4]"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#2B3D54] bg-[#0F1722] px-4 py-4 space-y-3">
          <div className="flex flex-col space-y-2.5">
            <a
              href="/#product"
              onClick={() => setMobileOpen(false)}
              className="font-mono text-xs uppercase tracking-[0.1em] text-[#B4B9C2] hover:text-[#EFECE4] py-1"
            >
              Product
            </a>
            <a
              href="/#how-it-works"
              onClick={() => setMobileOpen(false)}
              className="font-mono text-xs uppercase tracking-[0.1em] text-[#B4B9C2] hover:text-[#EFECE4] py-1"
            >
              How It Works
            </a>
            <a
              href="/#features"
              onClick={() => setMobileOpen(false)}
              className="font-mono text-xs uppercase tracking-[0.1em] text-[#B4B9C2] hover:text-[#EFECE4] py-1"
            >
              Features
            </a>
            <Link
              to="/history"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.1em] text-[#B4B9C2] hover:text-[#EFECE4] py-1"
            >
              <History className="w-3.5 h-3.5" />
              Scan History
            </Link>
            <Link
              to="/docs"
              onClick={() => setMobileOpen(false)}
              className="font-mono text-xs uppercase tracking-[0.1em] text-[#B4B9C2] hover:text-[#EFECE4] py-1"
            >
              Documentation
            </Link>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono text-xs uppercase tracking-[0.1em] text-[#B4B9C2] hover:text-[#EFECE4] py-1"
            >
              GitHub
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <button
            type="button"
            onClick={handleAnalyzeClick}
            className="platinum-cta w-full rounded-lg px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.1em] transition-colors"
          >
            Analyze Repository
          </button>
        </div>
      )}
    </header>
  );
}
