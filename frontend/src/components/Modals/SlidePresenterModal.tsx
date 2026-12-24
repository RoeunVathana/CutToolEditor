import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import type { CanvasLayer, DesignPage } from '../../types/studio';
import { buildFilterCss } from '../../utils/canvasHelpers';
import { formatPresenterTimer } from '../../data/slideDeckTemplates';

interface SlidePresenterModalProps {
  pages: DesignPage[];
  initialIndex: number;
  width: number;
  height: number;
  projectTitle: string;
  onClose: () => void;
}

export const SlidePresenterModal: React.FC<SlidePresenterModalProps> = ({
  pages,
  initialIndex,
  width,
  height,
  projectTitle,
  onClose,
}) => {
  const [slideIdx, setSlideIdx] = useState(() =>
    Math.max(0, Math.min(pages.length - 1, initialIndex))
  );
  const [autoPlay, setAutoPlay] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [laserOn, setLaserOn] = useState(false);
  const [blackout, setBlackout] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const rootRef = useRef<HTMLDivElement | null>(null);

  const currentPage = pages[slideIdx] || pages[0];
  const transition = currentPage?.transition || 'fade';

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!autoPlay) return;
    const ms = Math.max(2000, Math.round((currentPage?.durationSec || 5) * 1000));
    const id = window.setTimeout(() => {
      setSlideIdx((idx) => (idx + 1 < pages.length ? idx + 1 : 0));
    }, ms);
    return () => window.clearTimeout(id);
  }, [autoPlay, slideIdx, pages.length, currentPage?.durationSec]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        }
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter' || e.key === 'PageDown') {
        e.preventDefault();
        setBlackout(false);
        setSlideIdx((i) => Math.min(pages.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setBlackout(false);
        setSlideIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Home') {
        setSlideIdx(0);
      } else if (e.key === 'End') {
        setSlideIdx(pages.length - 1);
      } else if (e.key.toLowerCase() === 'n') {
        setShowNotes((v) => !v);
      } else if (e.key.toLowerCase() === 'l') {
        setLaserOn((v) => !v);
      } else if (e.key.toLowerCase() === 'b') {
        setBlackout((v) => !v);
      } else if (e.key.toLowerCase() === 'a') {
        setAutoPlay((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, pages.length]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleBrowserFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (rootRef.current?.requestFullscreen) {
      void rootRef.current.requestFullscreen().catch(() => {});
    }
  };

  const safeW = Math.max(200, width || 1280);
  const safeH = Math.max(200, height || 720);
  const availW = Math.max(320, viewport.w - 48);
  const availH = Math.max(240, viewport.h - (showNotes ? 210 : 120));
  const scale = Math.min(availW / safeW, availH / safeH);
  const stageW = Math.round(safeW * scale);
  const stageH = Math.round(safeH * scale);

  const renderSlideLayer = (layer: CanvasLayer) => {
    if (!layer.visible) return null;
    const baseStyle: React.CSSProperties = {
      position: 'absolute',
      left: layer.x,
      top: layer.y,
      width: layer.width,
      height: layer.height,
      opacity: layer.opacity ?? 1,
      transform: [
        layer.rotation ? `rotate(${layer.rotation}deg)` : '',
        layer.flipX ? 'scaleX(-1)' : '',
        layer.flipY ? 'scaleY(-1)' : '',
      ]
        .filter(Boolean)
        .join(' ') || undefined,
      mixBlendMode:
        layer.blendMode && layer.blendMode !== 'normal'
          ? (layer.blendMode as React.CSSProperties['mixBlendMode'])
          : undefined,
      boxShadow:
        layer.shadow === 'glow'
          ? '0 0 28px rgba(154,242,193,0.5)'
          : layer.shadow === 'elevated'
            ? '0 18px 40px rgba(0,0,0,0.45)'
            : layer.shadow === 'soft'
              ? '0 8px 20px rgba(0,0,0,0.28)'
              : undefined,
    };

    if (layer.type === 'image' && layer.src) {
      const f = buildFilterCss(layer.filters);
      return (
        <img
          key={layer.id}
          src={layer.src}
          alt={layer.name}
          style={{
            ...baseStyle,
            objectFit: layer.fit || 'cover',
            borderRadius: layer.maskShape === 'circle' || layer.maskShape === 'pill' ? '999px' : layer.cornerRadius || 0,
            filter: f !== 'none' ? f : undefined,
            border: layer.borderWidth ? `${layer.borderWidth}px solid ${layer.borderColor || '#FFFFFF'}` : undefined,
          }}
        />
      );
    }

    if (layer.type === 'shape') {
      if (layer.shapeKind === 'path' && layer.pathData) {
        return (
          <svg
            key={layer.id}
            style={{ ...baseStyle, overflow: 'visible' }}
            viewBox={`0 0 ${Math.max(1, layer.width)} ${Math.max(1, layer.height)}`}
          >
            <path
              d={layer.pathData}
              fill="none"
              stroke={layer.stroke || layer.fill || '#9AF2C1'}
              strokeWidth={layer.strokeWidth || 5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      }
      if (layer.shapeKind === 'triangle') {
        return (
          <div
            key={layer.id}
            style={{
              ...baseStyle,
              background: layer.fillGradient || layer.fill || '#9AF2C1',
              clipPath: 'polygon(50% 0%, 100% 100%, 0% 100%)',
            }}
          />
        );
      }
      if (layer.shapeKind === 'star') {
        return (
          <div
            key={layer.id}
            style={{
              ...baseStyle,
              background: layer.fillGradient || layer.fill || '#F4C56B',
              clipPath:
                'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)',
            }}
          />
        );
      }
      return (
        <div
          key={layer.id}
          style={{
            ...baseStyle,
            background: layer.fillGradient || layer.fill || '#9AF2C1',
            borderRadius:
              layer.shapeKind === 'circle' || layer.shapeKind === 'pill'
                ? '999px'
                : layer.cornerRadius ?? 0,
            border: layer.strokeWidth
              ? `${layer.strokeWidth}px solid ${layer.stroke || '#111827'}`
              : undefined,
            filter: layer.blurPx ? `blur(${layer.blurPx}px)` : undefined,
          }}
        />
      );
    }

    if (layer.type === 'text') {
      const effect = layer.textEffect || (layer.textShadow ? 'shadow' : 'none');
      return (
        <div
          key={layer.id}
          style={{
            ...baseStyle,
            color: layer.color || '#0F172A',
            fontFamily: layer.fontFamily || "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
            fontSize: layer.fontSize || 24,
            fontWeight: layer.fontWeight || 600,
            fontStyle: layer.fontStyle || 'normal',
            textAlign: layer.textAlign || 'left',
            lineHeight: layer.lineHeight || 1.35,
            letterSpacing: layer.letterSpacing ? `${layer.letterSpacing}px` : undefined,
            textTransform: layer.textTransform || 'none',
            whiteSpace: 'pre-wrap',
            background: effect === 'pill' ? layer.textBgColor || '#111827' : undefined,
            borderRadius: effect === 'pill' ? 999 : undefined,
            padding: effect === 'pill' ? '6px 16px' : undefined,
            textShadow:
              effect === 'neon'
                ? `0 0 18px ${layer.color || '#9AF2C1'}`
                : effect === 'shadow'
                  ? '0 4px 14px rgba(0,0,0,0.42)'
                  : effect === 'retro'
                    ? '4px 4px 0 rgba(0,0,0,0.4)'
                    : undefined,
            WebkitTextStroke:
              effect === 'outline' ? `1.5px ${layer.textStrokeColor || '#0F172A'}` : undefined,
          }}
        >
          {layer.text}
        </div>
      );
    }

    return null;
  };

  return (
    <div
      ref={rootRef}
      className="presenter-backdrop"
      style={{ cursor: laserOn ? 'none' : 'default' }}
      onMouseMove={(e) => {
        if (laserOn) setLaserPos({ x: e.clientX, y: e.clientY });
      }}
      onMouseLeave={() => setLaserPos(null)}
    >
      {/* Glowing Live Laser Pointer */}
      {laserOn && laserPos && (
        <div
          className="presenter-laser-dot"
          style={{ left: laserPos.x, top: laserPos.y }}
          aria-hidden="true"
        />
      )}

      {/* Top Subtle Presenter Info Bar */}
      <div className="presenter-top-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="badge" style={{ color: 'var(--accent)', borderColor: 'rgba(154,242,193,0.4)' }}>
            PRESENTING
          </span>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#F8FAFC' }}>{projectTitle}</span>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            — {currentPage?.name}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Clock size={12} /> {formatPresenterTimer(elapsedSec)}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onClose}
          >
            <X size={13} /> Exit (Esc)
          </button>
        </div>
      </div>

      {/* Main Centered Slide Stage */}
      <div
        className="presenter-stage-wrap"
        onClick={() => {
          if (blackout) {
            setBlackout(false);
            return;
          }
          if (slideIdx + 1 < pages.length) setSlideIdx((i) => i + 1);
        }}
      >
        {blackout ? (
          <div style={{ color: '#64748B', fontSize: 13, fontFamily: 'var(--mono)' }}>
            Screen Paused (Blackout) — press B or click to resume
          </div>
        ) : (
          <div
            key={`${currentPage?.id}-${slideIdx}`}
            className={`presenter-slide-frame presenter-tr-${transition}`}
            style={{
              width: stageW,
              height: stageH,
              background: currentPage?.background || '#FFFFFF',
            }}
          >
            <div
              style={{
                width: safeW,
                height: safeH,
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
                position: 'relative',
              }}
            >
              {(currentPage?.layers || []).map(renderSlideLayer)}
            </div>
          </div>
        )}
      </div>

      {/* Optional Speaker Notes Overlay Drawer */}
      {showNotes && (
        <div className="presenter-notes-box">
          <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>
            Speaker Notes · Slide {slideIdx + 1} / {pages.length}
          </div>
          <div style={{ fontSize: 13, color: '#E2E8F0', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
            {currentPage?.notes?.trim() || 'No speaker notes added for this slide yet.'}
          </div>
        </div>
      )}

      {/* Bottom Floating Canva-Style Presenter Controls Dock */}
      <div className="presenter-dock" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="icon-btn"
          style={{ width: 32, height: 32 }}
          disabled={slideIdx <= 0}
          onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
          title="Previous Slide (←)"
        >
          <ChevronLeft size={17} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 6px' }}>
          <span style={{ fontFamily: 'var(--mono)', fontSize: 12.5, fontWeight: 800, color: '#F8FAFC', minWidth: 52, textAlign: 'center' }}>
            {slideIdx + 1} / {pages.length}
          </span>
          <div style={{ display: 'flex', gap: 4, maxWidth: 200, overflowX: 'auto' }}>
            {pages.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSlideIdx(i)}
                title={`Jump to Slide ${i + 1}: ${p.name}`}
                style={{
                  width: i === slideIdx ? 18 : 7,
                  height: 7,
                  borderRadius: 999,
                  background: i === slideIdx ? '#9AF2C1' : 'rgba(255,255,255,0.24)',
                  transition: 'width 0.18s ease, background 0.18s ease',
                  flexShrink: 0,
                }}
              />
            ))}
          </div>
        </div>

        <button
          type="button"
          className="icon-btn"
          style={{ width: 32, height: 32 }}
          disabled={slideIdx >= pages.length - 1}
          onClick={() => setSlideIdx((i) => Math.min(pages.length - 1, i + 1))}
          title="Next Slide (→ / Space)"
        >
          <ChevronRight size={17} />
        </button>

        <div style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.12)', margin: '0 4px' }} />

        <button
          type="button"
          className={autoPlay ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
          style={{ padding: '5px 9px', fontSize: 11 }}
          onClick={() => setAutoPlay((v) => !v)}
          title="Auto-play slides every 5s (A)"
        >
          {autoPlay ? <Pause size={12} /> : <Play size={12} />} Auto
        </button>

        <button
          type="button"
          className={laserOn ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
          style={{ padding: '5px 9px', fontSize: 11 }}
          onClick={() => setLaserOn((v) => !v)}
          title="Toggle Glowing Laser Pointer (L)"
        >
          <Sparkles size={12} /> Laser
        </button>

        <button
          type="button"
          className={showNotes ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
          style={{ padding: '5px 9px', fontSize: 11 }}
          onClick={() => setShowNotes((v) => !v)}
          title="Toggle Speaker Notes (N)"
        >
          <FileText size={12} /> Notes
        </button>

        <button
          type="button"
          className={blackout ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
          style={{ padding: '5px 9px', fontSize: 11 }}
          onClick={() => setBlackout((v) => !v)}
          title="Pause / Blackout screen (B)"
        >
          <Moon size={12} />
        </button>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ padding: '5px 9px', fontSize: 11 }}
          onClick={toggleBrowserFullscreen}
          title="Toggle browser fullscreen"
        >
          {isFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
        </button>
      </div>
    </div>
  );
};
