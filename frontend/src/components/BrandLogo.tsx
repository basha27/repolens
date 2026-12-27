interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

export function BrandLogo({ size = 30, showWordmark = true, className = '' }: BrandLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="14" fill="#11151D" />
        <rect x="1.5" y="1.5" width="61" height="61" rx="12.5" stroke="#2B3342" strokeWidth="2" />
        <path
          d="M10 32C15.5 21.5 23.2 16 32 16C40.8 16 48.5 21.5 54 32C48.5 42.5 40.8 48 32 48C23.2 48 15.5 42.5 10 32Z"
          stroke="#8B5CF6"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="32" r="10.5" stroke="#22D3EE" strokeWidth="2.5" strokeOpacity="0.9" />
        <path
          d="M28.5 28.5L25 32L28.5 35.5"
          stroke="#F3F4F6"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M35.5 28.5L39 32L35.5 35.5"
          stroke="#F3F4F6"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="32" r="1.8" fill="#8B5CF6" />
      </svg>
      {showWordmark && (
        <span className="font-semibold text-lg tracking-tight text-[#F3F4F6]">
          Repo<span className="text-[#8B5CF6]">Lens</span>
        </span>
      )}
    </span>
  );
}
