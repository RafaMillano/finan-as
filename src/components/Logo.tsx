interface LogoProps {
  size?: number;
  withWordmark?: boolean;
  className?: string;
}

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="junto-logo-gradient" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#0d9488" />
          <stop offset="1" stopColor="#4338ca" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" rx="24" fill="url(#junto-logo-gradient)" />
      <circle cx="38" cy="50" r="22" fill="#ffffff" />
      <circle cx="62" cy="50" r="22" fill="#ffffff" fillOpacity="0.55" />
    </svg>
  );
}

export function Logo({ size = 40, withWordmark = true, className }: LogoProps) {
  return (
    <div className={className} style={{ display: "flex", alignItems: "center", gap: size * 0.28 }}>
      <LogoMark size={size} />
      {withWordmark && (
        <span
          className="font-display"
          style={{ fontSize: size * 0.62, fontWeight: 800, letterSpacing: "-0.02em", color: "var(--color-text)" }}
        >
          Junto
        </span>
      )}
    </div>
  );
}
