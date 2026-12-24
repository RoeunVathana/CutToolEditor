import React, { useId } from 'react';

export interface CutToolLogoProps {
  /** Emblem width & height in px (default 38) */
  size?: number;
  /** 'mark' renders the standalone emblem; 'wordmark' adds the CutTool Studio title lockup */
  variant?: 'mark' | 'wordmark';
  /** Optional pill badge next to CutTool (default 'STUDIO') */
  badge?: string;
  /** Optional sub-tagline under the wordmark */
  subtitle?: string;
  /** Extra ambient emerald-violet glow shadow */
  glow?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Original CutTool Studio Brand Emblem:
 * Obsidian squircle + precision emerald-to-violet "C" aperture cleanly sliced
 * by a luminous studio razor beam + 4-point creative AI spark.
 */
export const CutToolLogo: React.FC<CutToolLogoProps> = ({
  size = 38,
  variant = 'mark',
  badge = 'STUDIO',
  subtitle,
  glow = true,
  className,
  style,
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `ct-bg-${uid}`;
  const rimId = `ct-rim-${uid}`;
  const glowId = `ct-glow-${uid}`;
  const arcId = `ct-arc-${uid}`;
  const bladeId = `ct-blade-${uid}`;
  const sparkId = `ct-spark-${uid}`;
  const maskId = `ct-mask-${uid}`;

  const svgMark = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={variant === 'wordmark' ? true : undefined}
      role={variant === 'mark' ? 'img' : undefined}
      aria-label={variant === 'mark' ? 'CutTool Studio Logo' : undefined}
      style={{
        display: 'block',
        flexShrink: 0,
        filter: glow
          ? 'drop-shadow(0 8px 20px rgba(154, 242, 193, 0.28)) drop-shadow(0 2px 10px rgba(188, 166, 255, 0.2))'
          : undefined,
      }}
    >
      <defs>
        <linearGradient id={bgId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#172238" />
          <stop offset="55%" stopColor="#0C1220" />
          <stop offset="100%" stopColor="#070B13" />
        </linearGradient>
        <linearGradient id={rimId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9AF2C1" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#5EEAD4" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#BCA6FF" stopOpacity="0.9" />
        </linearGradient>
        <radialGradient id={glowId} cx="30%" cy="24%" r="72%">
          <stop offset="0%" stopColor="#9AF2C1" stopOpacity="0.24" />
          <stop offset="55%" stopColor="#BCA6FF" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#070B13" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={arcId} x1="16" y1="14" x2="46" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A7F3D0" />
          <stop offset="46%" stopColor="#5EEAD4" />
          <stop offset="100%" stopColor="#BCA6FF" />
        </linearGradient>
        <linearGradient id={bladeId} x1="14" y1="44" x2="49" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9AF2C1" stopOpacity="0" />
          <stop offset="28%" stopColor="#FFFFFF" stopOpacity="0.96" />
          <stop offset="72%" stopColor="#9AF2C1" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#BCA6FF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={sparkId} x1="36" y1="26" x2="47" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#9AF2C1" />
          <stop offset="100%" stopColor="#BCA6FF" />
        </linearGradient>
        <mask id={maskId}>
          <rect width="64" height="64" fill="#FFFFFF" />
          <line
            x1="10"
            y1="46"
            x2="52"
            y2="17"
            stroke="#000000"
            strokeWidth="4.4"
            strokeLinecap="round"
          />
        </mask>
      </defs>

      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${bgId})`} />
      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${glowId})`} />
      <rect
        x="2.75"
        y="2.75"
        width="58.5"
        height="58.5"
        rx="15.25"
        stroke={`url(#${rimId})`}
        strokeWidth="1.5"
      />

      <path
        d="M 43.5 21.6 A 15.5 15.5 0 1 0 43.5 42.4"
        stroke={`url(#${arcId})`}
        strokeWidth="8.2"
        strokeLinecap="round"
        mask={`url(#${maskId})`}
      />

      <line
        x1="14"
        y1="43.5"
        x2="48.5"
        y2="19.5"
        stroke={`url(#${bladeId})`}
        strokeWidth="2"
        strokeLinecap="round"
      />

      <path
        d="M 41.5 25.5 Q 41.5 32 48 32 Q 41.5 32 41.5 38.5 Q 41.5 32 35 32 Q 41.5 32 41.5 25.5 Z"
        fill={`url(#${sparkId})`}
      />
    </svg>
  );

  if (variant === 'mark') {
    return (
      <span
        className={className}
        style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', ...style }}
      >
        {svgMark}
      </span>
    );
  }

  return (
    <div
      className={className}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 11, minWidth: 0, ...style }}
    >
      {svgMark}
      <div style={{ minWidth: 0 }}>
        <div
          className="display-title"
          style={{
            fontWeight: 800,
            fontSize: Math.max(14, Math.round(size * 0.41)),
            lineHeight: 1.15,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <span>CutTool</span>
          {badge && (
            <span
              style={{
                fontSize: 9,
                fontWeight: 800,
                letterSpacing: '0.08em',
                padding: '2px 5px',
                borderRadius: 5,
                background:
                  'linear-gradient(135deg, rgba(154,242,193,0.18), rgba(188,166,255,0.22))',
                border: '1px solid rgba(154,242,193,0.32)',
                color: 'var(--accent)',
              }}
            >
              {badge}
            </span>
          )}
        </div>
        {subtitle && (
          <div className="subtext-meta" style={{ fontSize: 11, marginTop: 2 }}>
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
};
