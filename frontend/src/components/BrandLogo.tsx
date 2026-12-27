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
        <rect width="64" height="64" rx="14" fill="#0F1722" />
        <rect x="1.25" y="1.25" width="61.5" height="61.5" rx="12.75" stroke="#2B3D54" strokeWidth="1.5" />
        <circle
          cx="32"
          cy="32"
          r="24"
          stroke="#D6CEBC"
          strokeOpacity="0.28"
          strokeWidth="1"
          strokeDasharray="1.5 3.5"
        />
        <path
          d="M10.5 32C15.8 22 23.4 16.5 32 16.5C40.6 16.5 48.2 22 53.5 32C48.2 42 40.6 47.5 32 47.5C23.4 47.5 15.8 42 10.5 32Z"
          stroke="#D6CEBC"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="32" r="10.2" stroke="#5B82A6" strokeWidth="2.2" />
        <path
          d="M28.5 28.5L25 32L28.5 35.5"
          stroke="#EFECE4"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M35.5 28.5L39 32L35.5 35.5"
          stroke="#EFECE4"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="32" r="1.6" fill="#D6CEBC" />
      </svg>
      {showWordmark && (
        <span className="font-semibold text-lg tracking-tight text-[#EFECE4]">
          Repo<span className="text-[#D6CEBC]">Lens</span>
        </span>
      )}
    </span>
  );
}
