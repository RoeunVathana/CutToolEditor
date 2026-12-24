import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Check, Play, Sparkles, X } from 'lucide-react';
import type { ClipTransition, TransitionEasing } from '../../types/studio';
import type { HoverPreviewPayload } from './CapCutMediaHub';

export interface ActiveJunctionPopoverState {
  prevClipId: string;
  nextClipId: string;
  cutSec: number;
  anchorX: number;
  anchorY: number;
}

interface CapCutTransitionPopoverProps {
  junction: ActiveJunctionPopoverState;
  currentTransition: ClipTransition;
  currentDurationSec: number;
  currentEasing: TransitionEasing;
  totalJunctionCount: number;
  previewThumbSrc?: string;
  onSelectTransition: (transition: ClipTransition) => void;
  onChangeDuration: (durationSec: number) => void;
  onChangeEasing: (easing: TransitionEasing) => void;
  onPreviewCut: () => void;
  onApplyToAll: () => void;
  onHoverPreview?: (payload: HoverPreviewPayload | null) => void;
  onClose: () => void;
}

type TransitionGroup = 'All' | 'Overlay' | 'Camera' | 'Slide' | 'Glitch & FX';

const CAPCUT_TRANSITION_ITEMS: Array<{
  id: ClipTransition;
  label: string;
  group: Exclude<TransitionGroup, 'All'>;
  gradient: string;
  symbol: string;
}> = [
  { id: 'none', label: 'None', group: 'Overlay', gradient: 'linear-gradient(135deg, #1E293B, #0F172A)', symbol: '⊘' },
  { id: 'fade', label: 'Fade Black', group: 'Overlay', gradient: 'linear-gradient(135deg, #0F172A, #475569)', symbol: '◐' },
  { id: 'dissolve', label: 'Mix Dissolve', group: 'Overlay', gradient: 'linear-gradient(135deg, #312E81, #9AF2C1)', symbol: '◈' },
  { id: 'flash', label: 'White Flash', group: 'Overlay', gradient: 'linear-gradient(135deg, #F8FAFC, #38BDF8)', symbol: '⚡' },
  { id: 'zoom', label: 'Pull In', group: 'Camera', gradient: 'linear-gradient(135deg, #10B981, #065F46)', symbol: '⊕' },
  { id: 'zoom-out', label: 'Pull Out', group: 'Camera', gradient: 'linear-gradient(135deg, #6366F1, #1E1B4B)', symbol: '⊖' },
  { id: 'spin', label: 'Spin Vortex', group: 'Camera', gradient: 'linear-gradient(135deg, #A855F7, #EC4899)', symbol: '↻' },
  { id: 'blur', label: 'Whip Blur', group: 'Camera', gradient: 'linear-gradient(135deg, #38BDF8, #6366F1)', symbol: '≋' },
  { id: 'slide', label: 'Slide Left', group: 'Slide', gradient: 'linear-gradient(135deg, #0EA5E9, #1D4ED8)', symbol: '←' },
  { id: 'slide-right', label: 'Slide Right', group: 'Slide', gradient: 'linear-gradient(135deg, #06B6D4, #0F766E)', symbol: '→' },
  { id: 'slide-up', label: 'Slide Up', group: 'Slide', gradient: 'linear-gradient(135deg, #8B5CF6, #4C1D95)', symbol: '↑' },
  { id: 'slide-down', label: 'Slide Down', group: 'Slide', gradient: 'linear-gradient(135deg, #EC4899, #831843)', symbol: '↓' },
  { id: 'wipe', label: 'Curtain Wipe', group: 'Glitch & FX', gradient: 'linear-gradient(135deg, #F59E0B, #92400E)', symbol: '◧' },
  { id: 'glitch', label: 'RGB Glitch', group: 'Glitch & FX', gradient: 'linear-gradient(135deg, #22D3EE, #E11D48)', symbol: '⌘' },
];

const EASING_OPTIONS: Array<{ id: TransitionEasing; label: string }> = [
  { id: 'smooth', label: 'Smooth' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'snappy', label: 'Snappy' },
  { id: 'linear', label: 'Linear' },
];

function formatJunctionTime(sec: number): string {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
}

export const CapCutTransitionPopover: React.FC<CapCutTransitionPopoverProps> = ({
  junction,
  currentTransition,
  currentDurationSec,
  currentEasing,
  totalJunctionCount,
  previewThumbSrc,
  onSelectTransition,
  onChangeDuration,
  onChangeEasing,
  onPreviewCut,
  onApplyToAll,
  onHoverPreview,
  onClose,
}) => {
  const [group, setGroup] = useState<TransitionGroup>('All');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onHoverPreview?.(null);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      onHoverPreview?.(null);
    };
  }, [onClose, onHoverPreview]);

  const popW = 412;
  const popH = 428;
  const winW = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const winH = typeof window !== 'undefined' ? window.innerHeight : 900;
  const left = Math.max(14, Math.min(winW - popW - 14, junction.anchorX - popW / 2));
  const top = Math.max(66, Math.min(winH - popH - 14, junction.anchorY - popH - 16));

  const visibleItems = CAPCUT_TRANSITION_ITEMS.filter((item) =>
    group === 'All' ? true : item.group === group
  );

  return (
    <div
      role="dialog"
      aria-label="CapCut Cut Animation Picker"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onMouseLeave={() => onHoverPreview?.(null)}
      style={{
        position: 'fixed',
        left,
        top,
        width: popW,
        maxHeight: popH,
        zIndex: 110,
        borderRadius: 18,
        background: 'linear-gradient(180deg, rgba(18, 24, 38, 0.97) 0%, rgba(10, 14, 24, 0.99) 100%)',
        backdropFilter: 'blur(26px) saturate(165%)',
        WebkitBackdropFilter: 'blur(26px) saturate(165%)',
        border: '1px solid rgba(154, 242, 193, 0.34)',
        boxShadow:
          'inset 0 1px 0 rgba(255,255,255,0.14), 0 28px 72px rgba(0,0,0,0.82), 0 0 36px rgba(154,242,193,0.12)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        animation: 'popIn 0.16s cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '11px 14px 10px',
          borderBottom: '1px solid rgba(255,255,255,0.085)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          background: 'rgba(154, 242, 193, 0.05)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            style={{
              width: 26,
              height: 26,
              borderRadius: 8,
              background: 'linear-gradient(135deg, #10B981, #0EA5E9)',
              color: '#FFFFFF',
              display: 'grid',
              placeItems: 'center',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.4)',
            }}
          >
            <ArrowLeftRight size={13} />
          </span>
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: '#F8FAFC', lineHeight: 1.2 }}>
              Cut Transition Animation
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--mono)' }}>
              Junction @ {formatJunctionTime(junction.cutSec)} · Hover card to preview live
            </div>
          </div>
        </div>
        <button
          type="button"
          className="icon-btn"
          style={{ width: 26, height: 26 }}
          onClick={() => {
            onHoverPreview?.(null);
            onClose();
          }}
          aria-label="Close transition picker"
        >
          <X size={14} />
        </button>
      </div>

      {/* CapCut Category Tabs */}
      <div
        style={{
          padding: '8px 12px 6px',
          display: 'flex',
          gap: 5,
          overflowX: 'auto',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
        }}
      >
        {(['All', 'Overlay', 'Camera', 'Slide', 'Glitch & FX'] as TransitionGroup[]).map((g) => (
          <button
            key={g}
            type="button"
            className={group === g ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
            style={{ padding: '4px 10px', fontSize: 10.5, borderRadius: 999 }}
            onClick={() => setGroup(g)}
          >
            {g}
          </button>
        ))}
      </div>

      {/* Animated Transition Cards Grid */}
      <div
        style={{
          padding: '10px 12px',
          overflowY: 'auto',
          flex: 1,
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: 8,
        }}
      >
        {visibleItems.map((item) => {
          const active = currentTransition === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`capcut-tile${active ? ' active' : ''}`}
              style={{ padding: 0, background: 'transparent', border: 'none' }}
              onMouseEnter={() => {
                if (item.id !== 'none') {
                  onHoverPreview?.({ kind: 'transition', id: item.id, label: item.label });
                } else {
                  onHoverPreview?.(null);
                }
              }}
              onClick={() => onSelectTransition(item.id)}
            >
              <div
                className="capcut-tile-thumb"
                style={{
                  aspectRatio: '16 / 11',
                  background: item.gradient,
                  position: 'relative',
                }}
              >
                {previewThumbSrc && item.id !== 'none' ? (
                  <img
                    src={previewThumbSrc}
                    alt={item.label}
                    className={`cc-tr-${item.id}`}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      opacity: 0.78,
                      pointerEvents: 'none',
                    }}
                  />
                ) : null}
                <span
                  className={item.id !== 'none' ? `cc-tr-${item.id}` : undefined}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: 18,
                    fontWeight: 800,
                    color: '#FFFFFF',
                    textShadow: '0 2px 10px rgba(0,0,0,0.85)',
                    pointerEvents: 'none',
                  }}
                >
                  {item.symbol}
                </span>

                {active && (
                  <span
                    style={{
                      position: 'absolute',
                      top: 4,
                      right: 4,
                      width: 18,
                      height: 18,
                      borderRadius: 999,
                      background: '#9AF2C1',
                      color: '#061015',
                      display: 'grid',
                      placeItems: 'center',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.45)',
                    }}
                  >
                    <Check size={11} strokeWidth={3} />
                  </span>
                )}
              </div>
              <span className="capcut-tile-label" style={{ fontSize: 10 }}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* CapCut Duration Slider + Easing Curve + Apply to All Footer */}
      <div
        style={{
          padding: '10px 14px 12px',
          borderTop: '1px solid rgba(255,255,255,0.085)',
          background: 'rgba(8, 12, 20, 0.9)',
          display: 'flex',
          flexDirection: 'column',
          gap: 9,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-secondary)', minWidth: 52 }}>
            Duration
          </span>
          <input
            type="range"
            aria-label="Transition duration"
            min={0.2}
            max={2.0}
            step={0.1}
            value={currentDurationSec}
            onChange={(e) => onChangeDuration(Number(e.target.value))}
            style={{ flex: 1 }}
          />
          <span
            style={{
              fontFamily: 'var(--mono)',
              fontSize: 11,
              fontWeight: 700,
              color: 'var(--accent)',
              minWidth: 34,
              textAlign: 'right',
            }}
          >
            {currentDurationSec.toFixed(1)}s
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ fontSize: 10, color: 'var(--text-muted)', minWidth: 52 }}>Curve</span>
          {EASING_OPTIONS.map((es) => (
            <button
              key={es.id}
              type="button"
              className={currentEasing === es.id ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
              style={{ flex: 1, fontSize: 10, padding: '3px 4px' }}
              onClick={() => onChangeEasing(es.id)}
            >
              {es.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ flex: 1, fontSize: 11 }}
            onClick={onPreviewCut}
          >
            <Play size={12} /> Preview Cut
          </button>
          <button
            type="button"
            className="btn btn-ai btn-sm"
            style={{ flex: 1.15, fontSize: 11 }}
            onClick={onApplyToAll}
          >
            <Sparkles size={12} color="var(--accent)" /> Apply to All ({totalJunctionCount})
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ fontSize: 11, padding: '5px 10px' }}
            onClick={() => {
              onHoverPreview?.(null);
              onClose();
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
