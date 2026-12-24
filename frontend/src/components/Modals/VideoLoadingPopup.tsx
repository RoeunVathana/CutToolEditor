import React from 'react';
import {
  Check,
  Clapperboard,
  Clock,
  Film,
  HardDrive,
  Monitor,
  Sparkles,
  X,
} from 'lucide-react';
import { CutToolLogo } from '../Brand/CutToolLogo';
import {
  clampLoadingProgress,
  computeActiveStepIndex,
  type VideoLoadingState,
} from '../../utils/videoLoadingProcess';

export interface VideoLoadingPopupProps {
  state: VideoLoadingState | null;
  onCancel?: () => void;
  onDismiss?: () => void;
}

const EQ_DELAYS = ['0s', '0.12s', '0.24s', '0.08s', '0.2s', '0.32s', '0.16s'];

export const VideoLoadingPopup: React.FC<VideoLoadingPopupProps> = ({
  state,
  onCancel,
  onDismiss,
}) => {
  if (!state || !state.open) return null;

  const pct = state.exiting ? 100 : clampLoadingProgress(state.progress);
  const steps = state.steps || [];
  const activeIdx =
    typeof state.activeStepIndex === 'number'
      ? Math.max(0, Math.min(Math.max(0, steps.length - 1), state.activeStepIndex))
      : computeActiveStepIndex(pct, steps.length);
  const isComplete = pct >= 100 || Boolean(state.exiting);

  return (
    <div
      className={`video-popup-backdrop${state.exiting ? ' is-exiting' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-live="polite"
      aria-label={`${state.title} — ${pct}%`}
    >
      <div className="video-popup-card">
        {/* Animated Cinema Filmstrip Sprocket Header Strip */}
        <div className="video-popup-filmstrip" aria-hidden="true" />

        {/* Ambient Aurora Glow Blobs inside Popup */}
        <div className="video-popup-glow-a" aria-hidden="true" />
        <div className="video-popup-glow-b" aria-hidden="true" />

        {/* Header Row: Studio Badge + File Counter + Optional Close */}
        <div className="video-popup-header">
          <span className="video-popup-badge">
            <Clapperboard size={11} color="#9AF2C1" />
            {state.badge}
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {state.fileCount && state.fileCount > 1 && (
              <span className="video-popup-meta-chip">
                File {(state.fileIndex ?? 0) + 1} / {state.fileCount}
              </span>
            )}
            {(onDismiss || (state.cancellable && onCancel)) && !state.exiting && (
              <button
                type="button"
                className="video-popup-close-btn"
                title={state.cancellable ? 'Cancel loading' : 'Hide popup'}
                aria-label={state.cancellable ? 'Cancel loading' : 'Hide popup'}
                onClick={state.cancellable && onCancel ? onCancel : onDismiss}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Center Visual: Live Video Preview Frame (with Laser Scan) OR Neon Orbital Emblem */}
        {state.thumbnailSrc ? (
          <div className="video-popup-preview-frame">
            <img
              src={state.thumbnailSrc}
              alt={state.fileName || state.title}
              className="video-popup-preview-img"
            />
            {!isComplete && <div className="video-popup-scanline" aria-hidden="true" />}
            <div className="video-popup-preview-vignette" aria-hidden="true" />
            <div className="video-popup-preview-spinner" aria-hidden="true">
              {isComplete ? (
                <Check size={16} color="#06120B" strokeWidth={3} />
              ) : (
                <Film size={15} color="#9AF2C1" />
              )}
            </div>
            {(state.resolutionLabel || state.durationLabel) && (
              <div className="video-popup-preview-pills">
                {state.resolutionLabel && (
                  <span>
                    <Monitor size={10} /> {state.resolutionLabel}
                  </span>
                )}
                {state.durationLabel && (
                  <span>
                    <Clock size={10} /> {state.durationLabel}
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="video-popup-emblem" aria-hidden="true">
            <div className="studio-loader-sonar" />
            <div className="studio-loader-sonar delay" />
            <div className="studio-loader-ring-outer" />
            <div className="studio-loader-ring-dashed" />
            <div className="video-popup-emblem-core">
              <CutToolLogo size={52} glow={false} />
            </div>
            <span className="video-popup-film-pip">
              {isComplete ? <Check size={11} strokeWidth={3} /> : <Film size={11} />}
            </span>
          </div>
        )}

        {/* Title & Subtitle */}
        <div className="video-popup-copy">
          <h3 className="video-popup-title" title={state.title}>
            {state.title}
          </h3>
          <p className="video-popup-subtitle">{state.subtitle}</p>
        </div>

        {/* Live Metadata Chips (File Name, MB Transfer / File Size, Duration, Resolution) */}
        {(state.fileName || state.transferLabel || state.fileSizeLabel || (!state.thumbnailSrc && (state.durationLabel || state.resolutionLabel))) && (
          <div className="video-popup-meta-row">
            {state.fileName && (
              <span className="video-popup-meta-chip filename" title={state.fileName}>
                <Film size={10} color="#9AF2C1" />
                <span>{state.fileName}</span>
              </span>
            )}
            {(state.transferLabel || state.fileSizeLabel) && (
              <span className="video-popup-meta-chip">
                <HardDrive size={10} color="#BCA6FF" />
                <span>{state.transferLabel || state.fileSizeLabel}</span>
              </span>
            )}
            {!state.thumbnailSrc && state.durationLabel && (
              <span className="video-popup-meta-chip">
                <Clock size={10} color="#5EEAD4" />
                <span>{state.durationLabel}</span>
              </span>
            )}
            {!state.thumbnailSrc && state.resolutionLabel && (
              <span className="video-popup-meta-chip">
                <Monitor size={10} color="#F4C56B" />
                <span>{state.resolutionLabel}</span>
              </span>
            )}
          </div>
        )}

        {/* Glowing Liquid Progress Bar */}
        <div className="studio-loader-progress-wrap" style={{ position: 'relative', zIndex: 2 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 11.5,
              color: 'var(--text-secondary)',
              fontFamily: 'var(--mono)',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Sparkles size={11} color="#9AF2C1" />
              {isComplete ? 'Video ready!' : steps[activeIdx] || 'Processing video…'}
            </span>
            <span style={{ color: 'var(--accent)', fontWeight: 800 }}>{pct}%</span>
          </div>
          <div className="studio-loader-progress-track">
            <div className="studio-loader-progress-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>

        {/* Step Checklist Pills */}
        {steps.length > 0 && (
          <div className="studio-loader-pills" style={{ position: 'relative', zIndex: 2 }}>
            {steps.map((label, idx) => {
              const isDone = isComplete || idx < activeIdx;
              const isActive = !isComplete && idx === activeIdx;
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

        {/* Footer: Animated Cinema Equalizer + Optional Cancel / Hide Action */}
        <div className="video-popup-footer">
          <div className="studio-loader-eq" aria-hidden="true">
            {EQ_DELAYS.map((d, i) => (
              <span key={i} style={{ animationDelay: d }} />
            ))}
          </div>
          {state.cancellable && onCancel && !isComplete && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ padding: '4px 12px', fontSize: 11 }}
              onClick={onCancel}
            >
              Cancel Import
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
