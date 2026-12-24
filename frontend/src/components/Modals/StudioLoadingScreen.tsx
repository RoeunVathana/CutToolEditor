import React, { useEffect, useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { CutToolLogo } from '../Brand/CutToolLogo';

export interface StudioLoadingScreenProps {
  title?: string;
  subtitle?: string;
  badge?: string;
  variant?: 'fullscreen' | 'inline';
  exiting?: boolean;
  steps?: string[];
  /** Optional explicit progress 0..100; animates automatically when omitted */
  progress?: number;
}

const DEFAULT_STEPS = [
  'Canvas Engine',
  'Video & Cut FX',
  'Audio Studio',
  'PostgreSQL Sync',
];

const PARTICLES = [
  { left: '12%', bottom: '18%', delay: '0s', dur: '3.1s' },
  { left: '24%', bottom: '10%', delay: '0.7s', dur: '3.8s' },
  { left: '78%', bottom: '14%', delay: '0.4s', dur: '3.4s' },
  { left: '86%', bottom: '24%', delay: '1.3s', dur: '3.9s' },
  { left: '46%', bottom: '8%', delay: '1.0s', dur: '3.2s' },
  { left: '64%', bottom: '16%', delay: '1.8s', dur: '3.6s' },
];

const EQ_DELAYS = ['0s', '0.14s', '0.28s', '0.08s', '0.22s', '0.36s', '0.18s'];

export const StudioLoadingScreen: React.FC<StudioLoadingScreenProps> = ({
  title = 'CutTool Studio',
  subtitle = 'Preparing your visual, video & audio workspace…',
  badge = 'CREATIVE SUITE',
  variant = 'fullscreen',
  exiting = false,
  steps = DEFAULT_STEPS,
  progress,
}) => {
  const [autoPct, setAutoPct] = useState(14);

  useEffect(() => {
    if (typeof progress === 'number') return;
    const timer = window.setInterval(() => {
      setAutoPct((prev) => {
        if (prev >= 94) return 94;
        const step = prev < 45 ? 11 : prev < 75 ? 7 : 3;
        return Math.min(94, prev + step);
      });
    }, 115);
    return () => window.clearInterval(timer);
  }, [progress]);

  const displayPct = exiting ? 100 : Math.max(0, Math.min(100, Math.round(progress ?? autoPct)));
  const activeStepIdx = Math.min(
    steps.length - 1,
    Math.floor((displayPct / 100) * steps.length)
  );

  const containerClass =
    variant === 'fullscreen'
      ? `studio-loader-overlay${exiting ? ' is-exiting' : ''}`
      : 'studio-loader-inline';

  return (
    <div
      className={containerClass}
      role="status"
      aria-live="polite"
      aria-label={`${title} — ${subtitle}`}
    >
      <div className="studio-loader-grid" aria-hidden="true" />
      <div className="studio-loader-aurora-a" aria-hidden="true" />
      <div className="studio-loader-aurora-b" aria-hidden="true" />

      {PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className="studio-loader-particle"
          aria-hidden="true"
          style={{
            left: p.left,
            bottom: p.bottom,
            animationDelay: p.delay,
            animationDuration: p.dur,
          }}
        />
      ))}

      <div className="studio-loader-card">
        <span
          className="glass-pill"
          style={{
            padding: '4px 11px',
            fontSize: 10,
            letterSpacing: '0.14em',
            color: 'var(--accent)',
            borderColor: 'rgba(154, 242, 193, 0.3)',
            background: 'rgba(154, 242, 193, 0.08)',
          }}
        >
          <Sparkles size={11} color="#9AF2C1" />
          {badge}
        </span>

        {/* Concentric Neon Orbital Emblem */}
        <div className="studio-loader-emblem" aria-hidden="true">
          <div className="studio-loader-sonar" />
          <div className="studio-loader-sonar delay" />
          <div className="studio-loader-ring-outer" />
          <div className="studio-loader-ring-dashed" />
          <div className="studio-loader-core">
            <CutToolLogo size={66} glow={false} />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div
            className="display-title"
            style={{ fontSize: variant === 'fullscreen' ? 24 : 19, fontWeight: 800, letterSpacing: '-0.03em' }}
          >
            {title.includes('Studio') ? (
              <>
                {title.replace('Studio', '').trim()}{' '}
                <span className="gradient-text-mint">Studio</span>
              </>
            ) : (
              <span className="gradient-text-mint">{title}</span>
            )}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            {subtitle}
          </div>
        </div>

        {/* Glowing Shimmer Progress Bar */}
        <div className="studio-loader-progress-wrap">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 11,
              color: 'var(--text-muted)',
              fontFamily: 'var(--mono)',
            }}
          >
            <span>{steps[activeStepIdx] || 'Loading…'}</span>
            <span style={{ color: 'var(--accent)', fontWeight: 700 }}>{displayPct}%</span>
          </div>
          <div className="studio-loader-progress-track">
            <div
              className="studio-loader-progress-fill"
              style={{ width: `${displayPct}%` }}
            />
          </div>
        </div>

        {/* Subsystem Status Pills */}
        {steps.length > 0 && (
          <div className="studio-loader-pills">
            {steps.map((label, idx) => {
              const isDone = exiting || idx < activeStepIdx;
              const isActive = !exiting && idx === activeStepIdx;
              return (
                <span
                  key={label}
                  className={`studio-loader-pill${isDone ? ' done' : isActive ? ' active' : ''}`}
                >
                  {isDone ? (
                    <Check size={10} strokeWidth={3} />
                  ) : (
                    <span
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: '50%',
                        background: isActive ? '#BCA6FF' : 'rgba(255,255,255,0.28)',
                      }}
                    />
                  )}
                  {label}
                </span>
              );
            })}
          </div>
        )}

        {/* Dancing Studio Audio/Video Equalizer Bars */}
        <div className="studio-loader-eq" aria-hidden="true">
          {EQ_DELAYS.map((d, i) => (
            <span key={i} style={{ animationDelay: d }} />
          ))}
        </div>
      </div>
    </div>
  );
};
