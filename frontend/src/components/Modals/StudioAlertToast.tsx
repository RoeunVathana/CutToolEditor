import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Sparkles, X, XCircle } from 'lucide-react';
import {
  ALERT_THEMES,
  inferAlertVariant,
  type AlertVariant,
} from '../../utils/alertHelpers';

interface StudioAlertToastProps {
  message: string;
  variant?: AlertVariant;
  title?: string;
  position?: 'bottom' | 'top' | 'top-right';
  durationMs?: number;
  onDismiss?: () => void;
}

export const StudioAlertToast: React.FC<StudioAlertToastProps> = ({
  message,
  variant,
  title,
  position = 'bottom',
  durationMs = 3000,
  onDismiss,
}) => {
  const [exiting, setExiting] = useState(false);
  const resolvedVariant = variant ?? inferAlertVariant(message);
  const theme = ALERT_THEMES[resolvedVariant];

  const handleClose = () => {
    if (!onDismiss) return;
    setExiting(true);
    window.setTimeout(() => onDismiss(), 180);
  };

  const iconEl =
    resolvedVariant === 'success' ? (
      <CheckCircle2 size={16} />
    ) : resolvedVariant === 'warning' ? (
      <AlertTriangle size={16} />
    ) : resolvedVariant === 'error' ? (
      <XCircle size={16} />
    ) : resolvedVariant === 'ai' ? (
      <Sparkles size={16} />
    ) : (
      <Info size={16} />
    );

  return (
    <div
      key={message}
      role="status"
      aria-live="polite"
      className={`studio-alert-toast pos-${position}${exiting ? ' exiting' : ''}`}
      style={
        {
          border: `1px solid ${theme.border}`,
          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.12), 0 18px 46px rgba(0,0,0,0.68), 0 0 28px ${theme.glow}`,
          '--alert-duration': `${durationMs}ms`,
        } as React.CSSProperties
      }
    >
      {/* Animated Diagonal Glass Shimmer */}
      <span className="studio-alert-shimmer" aria-hidden="true" />

      {/* Subtle Ambient Corner Glow */}
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: -18,
          top: -18,
          width: 78,
          height: 78,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${theme.glow} 0%, transparent 70%)`,
          pointerEvents: 'none',
        }}
      />

      {/* Animated Variant Icon Pill */}
      <div
        className={`studio-alert-icon${resolvedVariant === 'error' ? ' shake' : ''}`}
        style={{
          background: theme.bgTint,
          border: `1px solid ${theme.border}`,
          color: theme.accent,
        }}
      >
        {iconEl}
      </div>

      {/* Text Content */}
      <div style={{ flex: 1, minWidth: 0, position: 'relative' }}>
        <div
          style={{
            fontSize: 10,
            fontWeight: 800,
            letterSpacing: '0.09em',
            textTransform: 'uppercase',
            color: theme.accent,
            lineHeight: 1.15,
            marginBottom: 2,
          }}
        >
          {title || theme.label}
        </div>
        <div
          style={{
            fontSize: 12.5,
            fontWeight: 600,
            color: '#F8FAFC',
            lineHeight: 1.35,
            wordBreak: 'break-word',
          }}
        >
          {message}
        </div>
      </div>

      {/* Dismiss Button */}
      {onDismiss && (
        <button
          type="button"
          className="icon-btn"
          style={{ width: 24, height: 24, flexShrink: 0, position: 'relative' }}
          onClick={handleClose}
          aria-label="Dismiss notification"
        >
          <X size={13} />
        </button>
      )}

      {/* Draining Glowing Countdown Bar (pauses on hover) */}
      <span
        aria-hidden="true"
        className="studio-alert-progress"
        style={{
          background: `linear-gradient(90deg, ${theme.accent}, rgba(255,255,255,0.85))`,
          boxShadow: `0 0 10px ${theme.accent}`,
        }}
      />
    </div>
  );
};
