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
    `text-sm transition-colors duration-150 ${
      active ? 'text-[#F3F4F6] font-medium' : 'text-[#A1A1AA] hover:text-[#F3F4F6]'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-[#2B3342]/80 bg-[#0B0D12]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-md"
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
            Documentation
          </Link>
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-sm text-[#A1A1AA] hover:text-[#F3F4F6] transition-colors"
          >
            GitHub
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </nav>

        <div className="hidden md:flex items-center gap-3">
          <button
            type="button"
            onClick={handleAnalyzeClick}
            className="inline-flex items-center justify-center rounded-lg bg-[#8B5CF6] px-4 py-2 text-sm font-medium text-white hover:bg-[#7C3AED] active:scale-[0.99] transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0D12]"
          >
            Analyze Repository
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden inline-flex items-center justify-center rounded-lg border border-[#2B3342] bg-[#171C27] p-2 text-[#F3F4F6]"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#2B3342] bg-[#11151D] px-4 py-4 space-y-3">
          <div className="flex flex-col space-y-2.5">
            <a
              href="/#product"
              onClick={() => setMobileOpen(false)}
              className="text-sm text-[#A1A1AA] hover:text-[#F3F4F6] py-1"
            >
              Product
            </a>
            <a
              href="/#how-it-works"
              onClick={() => setMobileOpen(false)}
              className="text-sm text-[#A1A1AA] hover:text-[#F3F4F6] py-1"
            >
              How It Works
            </a>
            <a
              href="/#features"
              onClick={() => setMobileOpen(false)}
              className="text-sm text-[#A1A1AA] hover:text-[#F3F4F6] py-1"
            >
              Features
            </a>
            <Link
              to="/history"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center gap-1.5 text-sm text-[#A1A1AA] hover:text-[#F3F4F6] py-1"
            >
              <History className="w-4 h-4" />
              Scan History
            </Link>
            <Link
              to="/docs"
              onClick={() => setMobileOpen(false)}
              className="text-sm text-[#A1A1AA] hover:text-[#F3F4F6] py-1"
            >
              Documentation
            </Link>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm text-[#A1A1AA] hover:text-[#F3F4F6] py-1"
            >
              GitHub
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
          <button
            type="button"
            onClick={handleAnalyzeClick}
            className="w-full rounded-lg bg-[#8B5CF6] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#7C3AED] transition-colors"
          >
            Analyze Repository
          </button>
        </div>
      )}
    </header>
  );
}
