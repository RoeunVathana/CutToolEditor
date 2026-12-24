import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns2,
  Eraser,
  EyeOff,
  Grid,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  Undo2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import type { CanvasLayer, DesignPage } from '../../types/studio';
import { buildFilterCss } from '../../utils/canvasHelpers';
import { getMaskClipPath } from '../../utils/editorCutterHelpers';
import { formatPresenterTimer } from '../../data/slideDeckTemplates';
import { ProjectMiniPreview } from '../Dashboard/ProjectMiniPreview';
import {
  PRESENTER_MAGIC_SHORTCUTS,
  PRESENTER_PEN_COLORS,
  buildBubbleParticles,
  buildConfettiParticles,
  computePresenterStageMetrics,
  formatCountdownClock,
  pointsToSvgPath,
  resolveCountdownDigit,
  type InkStroke,
  type PresenterViewMode,
} from '../../utils/presenterHelpers';

interface SlidePresenterModalProps {
  pages: DesignPage[];
  initialIndex: number;
  width: number;
  height: number;
  projectTitle: string;
  onClose: () => void;
}

const SHADOW_CSS: Record<NonNullable<CanvasLayer['shadow']>, string> = {
  none: 'none',
  soft: '0 8px 20px rgba(0, 0, 0, 0.28)',
  elevated: '0 22px 48px rgba(0, 0, 0, 0.44), 0 4px 12px rgba(0, 0, 0, 0.2)',
  glow: '0 0 28px rgba(154, 242, 193, 0.55)',
};

const CONFETTI_PIECES = buildConfettiParticles(44);
const BUBBLE_PIECES = buildBubbleParticles(22);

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
  const [viewMode, setViewMode] = useState<PresenterViewMode>('standard');
  const [showStrip, setShowStrip] = useState(false);
  const [showMagicMenu, setShowMagicMenu] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [laserOn, setLaserOn] = useState(false);
  const [drawOn, setDrawOn] = useState(false);
  const [penColor, setPenColor] = useState<string>(PRESENTER_PEN_COLORS[0].hex);
  const [strokesByPage, setStrokesByPage] = useState<Record<string, InkStroke[]>>({});
  const [activeStroke, setActiveStroke] = useState<InkStroke | null>(null);

  // Canva Magic Shortcuts state
  const [blurScreen, setBlurScreen] = useState(false);
  const [quietOverlay, setQuietOverlay] = useState(false);
  const [blackout, setBlackout] = useState(false);
  const [confettiBurstKey, setConfettiBurstKey] = useState(0);
  const [bubblesBurstKey, setBubblesBurstKey] = useState(0);

  // Speaker Timer + On-Screen Countdown (Canva 0–9 keys!)
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerPaused, setTimerPaused] = useState(false);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [countdownRunning, setCountdownRunning] = useState(false);
  const [notesFontSize, setNotesFontSize] = useState(15);

  // Auto-hiding Canva Cinema chrome
  const [chromeVisible, setChromeVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  const rootRef = useRef<HTMLDivElement | null>(null);
  const stageFrameRef = useRef<HTMLDivElement | null>(null);
  const hideChromeTimerRef = useRef<number | null>(null);

  const currentPage = pages[slideIdx] || pages[0];
  const nextPage = slideIdx + 1 < pages.length ? pages[slideIdx + 1] : null;
  const currentPageKey = currentPage?.id || `slide-${slideIdx}`;
  const currentStrokes = strokesByPage[currentPageKey] || [];
  const transition = currentPage?.transition || 'fade';

  const revealChrome = useCallback(() => {
    setChromeVisible(true);
    if (hideChromeTimerRef.current) window.clearTimeout(hideChromeTimerRef.current);
    hideChromeTimerRef.current = window.setTimeout(() => {
      setChromeVisible(false);
    }, 3200);
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => setChromeVisible(false), 3200);
    hideChromeTimerRef.current = id;
    return () => {
      if (hideChromeTimerRef.current) window.clearTimeout(hideChromeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (timerPaused) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [timerPaused]);

  useEffect(() => {
    if (!countdownRunning || countdownSec === null) return;
    if (countdownSec <= 0) return;
    const id = window.setInterval(() => {
      setCountdownSec((prev) => {
        if (prev === null || prev <= 1) {
          setCountdownRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [countdownRunning, countdownSec]);

  useEffect(() => {
    if (!autoPlay) return;
    const ms = Math.max(2000, Math.round((currentPage?.durationSec || 5) * 1000));
    const id = window.setTimeout(() => {
      setSlideIdx((idx) => (idx + 1 < pages.length ? idx + 1 : 0));
    }, ms);
    return () => window.clearTimeout(id);
  }, [autoPlay, slideIdx, pages.length, currentPage?.durationSec]);

  // Clear temporary confetti / bubbles bursts after animation finishes
  useEffect(() => {
    if (!confettiBurstKey) return;
    const t = window.setTimeout(() => setConfettiBurstKey(0), 3600);
    return () => window.clearTimeout(t);
  }, [confettiBurstKey]);

  useEffect(() => {
    if (!bubblesBurstKey) return;
    const t = window.setTimeout(() => setBubblesBurstKey(0), 4200);
    return () => window.clearTimeout(t);
  }, [bubblesBurstKey]);

  const toggleBrowserFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (rootRef.current?.requestFullscreen) {
      void rootRef.current.requestFullscreen().catch(() => {});
    }
  }, []);

  const triggerConfetti = useCallback(() => {
    setConfettiBurstKey((k) => k + 1);
  }, []);

  const triggerBubbles = useCallback(() => {
    setBubblesBurstKey((k) => k + 1);
  }, []);

  const clearCurrentInk = useCallback(() => {
    setStrokesByPage((prev) => ({ ...prev, [currentPageKey]: [] }));
  }, [currentPageKey]);

  const undoCurrentInk = useCallback(() => {
    setStrokesByPage((prev) => ({
      ...prev,
      [currentPageKey]: (prev[currentPageKey] || []).slice(0, -1),
    }));
  }, [currentPageKey]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const lower = e.key.toLowerCase();
      if (e.key === 'Escape') {
        e.preventDefault();
        if (showMagicMenu) {
          setShowMagicMenu(false);
          return;
        }
        if (blurScreen || quietOverlay || blackout) {
          setBlurScreen(false);
          setQuietOverlay(false);
          setBlackout(false);
          return;
        }
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        }
        onClose();
        return;
      }

      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter' || e.key === 'PageDown') {
        e.preventDefault();
        setBlackout(false);
        setBlurScreen(false);
        setQuietOverlay(false);
        setSlideIdx((i) => Math.min(pages.length - 1, i + 1));
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setBlackout(false);
        setBlurScreen(false);
        setQuietOverlay(false);
        setSlideIdx((i) => Math.max(0, i - 1));
        return;
      }
      if (e.key === 'Home') {
        setSlideIdx(0);
        return;
      }
      if (e.key === 'End') {
        setSlideIdx(pages.length - 1);
        return;
      }

      // Canva 0–9 instant countdown timer!
      const digitSecs = resolveCountdownDigit(e.key);
      if (digitSecs !== null) {
        e.preventDefault();
        setCountdownSec(digitSecs);
        setCountdownRunning(true);
        revealChrome();
        return;
      }

      if (lower === 'c') {
        triggerConfetti();
      } else if (lower === 'o') {
        triggerBubbles();
      } else if (lower === 'b') {
        setBlurScreen((v) => !v);
      } else if (lower === 'q') {
        setQuietOverlay((v) => !v);
      } else if (lower === 'k') {
        setBlackout((v) => !v);
      } else if (lower === 'l') {
        setLaserOn((v) => {
          const next = !v;
          if (next) setDrawOn(false);
          return next;
        });
      } else if (lower === 'p') {
        setDrawOn((v) => {
          const next = !v;
          if (next) setLaserOn(false);
          return next;
        });
        revealChrome();
      } else if (lower === 'e') {
        clearCurrentInk();
      } else if (lower === 'v' || lower === 'n') {
        setViewMode((m) => (m === 'standard' ? 'presenter' : 'standard'));
      } else if (lower === 'g') {
        setShowStrip((v) => !v);
        revealChrome();
      } else if (lower === 'm' || e.key === '?') {
        setShowMagicMenu((v) => !v);
        revealChrome();
      } else if (lower === 'a') {
        setAutoPlay((v) => !v);
      } else if (lower === 'f') {
        toggleBrowserFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    onClose,
    pages.length,
    showMagicMenu,
    blurScreen,
    quietOverlay,
    blackout,
    revealChrome,
    triggerConfetti,
    triggerBubbles,
    clearCurrentInk,
    toggleBrowserFullscreen,
  ]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const safeW = Math.max(200, width || 1280);
  const safeH = Math.max(200, height || 720);
  const { scale, stageW, stageH } = useMemo(
    () =>
      computePresenterStageMetrics(
        viewport.w,
        viewport.h,
        safeW,
        safeH,
        viewMode,
        showStrip
      ),
    [viewport.w, viewport.h, safeW, safeH, viewMode, showStrip]
  );

  // Live Draw Pointer Handlers mapped into native slide coordinates
  const toSlidePoint = (clientX: number, clientY: number) => {
    const rect = stageFrameRef.current?.getBoundingClientRect();
    if (!rect || scale <= 0) return null;
    return {
      x: (clientX - rect.left) / scale,
      y: (clientY - rect.top) / scale,
    };
  };

  const handleStageMouseDown = (e: React.MouseEvent) => {
    if (!drawOn || e.button !== 0) return;
    e.stopPropagation();
    const pt = toSlidePoint(e.clientX, e.clientY);
    if (!pt) return;
    setActiveStroke({
      id: `ink-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      color: penColor,
      width: Math.max(4, Math.round(6 / Math.max(0.4, scale))),
      points: [pt],
    });
  };

  const handleStageMouseMove = (e: React.MouseEvent) => {
    if (!activeStroke || !drawOn) return;
    const pt = toSlidePoint(e.clientX, e.clientY);
    if (!pt) return;
    setActiveStroke((prev) => (prev ? { ...prev, points: [...prev.points, pt] } : null));
  };

  const commitActiveStroke = () => {
    if (!activeStroke) return;
    const finished = activeStroke;
    setActiveStroke(null);
    setStrokesByPage((prev) => ({
      ...prev,
      [currentPageKey]: [...(prev[currentPageKey] || []), finished],
    }));
  };

  /** Pixel-faithful renderer matching StudioCanvas.tsx 100% */
  const renderSlideLayer = (layer: CanvasLayer) => {
    if (!layer.visible) return null;

    const activeObjectEdits = (layer.objectEdits || []).filter((oe) => oe.enabled);
    const extraFilter = activeObjectEdits
      .map((oe) => oe.appliedFilterCss)
      .filter(Boolean)
      .join(' ');
    const bgOverride = activeObjectEdits.find((oe) => oe.backgroundOverride)?.backgroundOverride;
    const filterCss = buildFilterCss(layer.filters, extraFilter);
    const contentFlipTransform =
      layer.flipX || layer.flipY
        ? `scale(${layer.flipX ? -1 : 1}, ${layer.flipY ? -1 : 1})`
        : undefined;
    const boxShadow = layer.shadow && layer.shadow !== 'none' ? SHADOW_CSS[layer.shadow] : undefined;

    const wrapperStyle: React.CSSProperties = {
      position: 'absolute',
      left: layer.x,
      top: layer.y,
      width: layer.width,
      height: layer.height,
      transform: layer.rotation ? `rotate(${layer.rotation}deg)` : undefined,
      opacity: layer.opacity ?? 1,
      mixBlendMode:
        layer.blendMode && layer.blendMode !== 'normal'
          ? (layer.blendMode as React.CSSProperties['mixBlendMode'])
          : undefined,
      pointerEvents: 'none',
    };

    if (layer.type === 'shape') {
      return (
        <div key={layer.id} style={wrapperStyle}>
          {layer.shapeKind === 'path' && layer.pathData ? (
            <svg
              width="100%"
              height="100%"
              viewBox={`0 0 ${Math.max(1, layer.width)} ${Math.max(1, layer.height)}`}
              preserveAspectRatio="none"
              style={{ overflow: 'visible', transform: contentFlipTransform, display: 'block' }}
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
          ) : layer.shapeKind === 'triangle' ? (
            <svg
              width="100%"
              height="100%"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              style={{ transform: contentFlipTransform, display: 'block' }}
            >
              <polygon
                points="50,4 96,96 4,96"
                fill={layer.fill || '#9AF2C1'}
                stroke={layer.strokeWidth ? layer.stroke || '#111827' : 'none'}
                strokeWidth={layer.strokeWidth || 0}
              />
            </svg>
          ) : layer.shapeKind === 'star' ? (
            <svg
              width="100%"
              height="100%"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              style={{ transform: contentFlipTransform, display: 'block' }}
            >
              <polygon
                points="50,4 63,36 97,38 71,60 79,94 50,76 21,94 29,60 3,38 37,36"
                fill={layer.fill || '#F4C56B'}
                stroke={layer.strokeWidth ? layer.stroke || '#111827' : 'none'}
                strokeWidth={layer.strokeWidth || 0}
              />
            </svg>
          ) : layer.shapeKind === 'line' ? (
            <svg
              width="100%"
              height="100%"
              viewBox="0 0 100 24"
              preserveAspectRatio="none"
              style={{ transform: contentFlipTransform, display: 'block' }}
            >
              <line
                x1="2"
                y1="12"
                x2="92"
                y2="12"
                stroke={layer.fill || '#9AF2C1'}
                strokeWidth={Math.max(3, layer.strokeWidth || 5)}
                strokeLinecap="round"
              />
              <polygon points="98,12 85,5 85,19" fill={layer.fill || '#9AF2C1'} />
            </svg>
          ) : (
            <div
              style={{
                width: '100%',
                height: '100%',
                background: layer.fillGradient || layer.fill || '#6366f1',
                filter: layer.blurPx && layer.blurPx > 0 ? `blur(${layer.blurPx}px)` : undefined,
                transform: contentFlipTransform,
                boxShadow,
                border:
                  layer.strokeWidth && layer.strokeWidth > 0
                    ? `${layer.strokeWidth}px solid ${layer.stroke || '#111827'}`
                    : 'none',
                borderRadius:
                  layer.shapeKind === 'circle'
                    ? '50%'
                    : layer.shapeKind === 'pill'
                      ? 999
                      : layer.cornerRadius ?? 8,
              }}
            />
          )}
        </div>
      );
    }

    if (layer.type === 'image') {
      return (
        <div key={layer.id} style={wrapperStyle}>
          <div
            style={{
              width: '100%',
              height: '100%',
              borderRadius:
                layer.maskShape && layer.maskShape !== 'none' ? 0 : (layer.cornerRadius ?? 0),
              clipPath: getMaskClipPath(layer.maskShape),
              overflow: 'hidden',
              background: bgOverride || 'transparent',
              boxShadow,
              border:
                layer.borderWidth && layer.borderWidth > 0
                  ? `${layer.borderWidth}px solid ${layer.borderColor || '#FFFFFF'}`
                  : 'none',
              boxSizing: 'border-box',
            }}
          >
            {layer.src && (
              <img
                src={layer.src}
                alt={layer.name}
                draggable={false}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: layer.fit || 'cover',
                  filter:
                    layer.blurPx && layer.blurPx > 0
                      ? `${filterCss === 'none' ? '' : filterCss} blur(${layer.blurPx}px)`.trim()
                      : filterCss,
                  transform: contentFlipTransform,
                  display: 'block',
                }}
              />
            )}
          </div>
        </div>
      );
    }

    if (layer.type === 'text') {
      const effect = layer.textEffect || (layer.textShadow ? 'shadow' : 'none');
      const baseColor = layer.color || '#111827';
      const effectStyle: React.CSSProperties = {};

      if (effect === 'shadow') {
        effectStyle.textShadow = '0 6px 20px rgba(0, 0, 0, 0.35), 0 2px 6px rgba(0, 0, 0, 0.22)';
      } else if (effect === 'neon') {
        effectStyle.textShadow = `0 0 8px ${baseColor}, 0 0 22px ${baseColor}, 0 0 42px ${baseColor}`;
      } else if (effect === 'retro') {
        effectStyle.textShadow = `3px 3px 0px ${layer.textStrokeColor || '#0F172A'}, 6px 6px 0px rgba(99,102,241,0.45)`;
      } else if (effect === 'outline') {
        effectStyle.WebkitTextStroke = `2px ${layer.textStrokeColor || '#0F172A'}`;
        effectStyle.paintOrder = 'stroke fill';
      } else if (effect === 'gradient') {
        effectStyle.backgroundImage =
          layer.textGradient || 'linear-gradient(135deg, #9AF2C1 0%, #BCA6FF 100%)';
        effectStyle.WebkitBackgroundClip = 'text';
        effectStyle.backgroundClip = 'text';
        effectStyle.WebkitTextFillColor = 'transparent';
      } else if (effect === 'pill') {
        effectStyle.background = layer.textBgColor || '#111827';
        effectStyle.padding = '8px 18px';
        effectStyle.borderRadius = 999;
        effectStyle.boxShadow = '0 8px 24px rgba(0,0,0,0.28)';
        effectStyle.display = 'flex';
        effectStyle.alignItems = 'center';
        effectStyle.justifyContent =
          layer.textAlign === 'center'
            ? 'center'
            : layer.textAlign === 'right'
              ? 'flex-end'
              : 'flex-start';
      }

      return (
        <div key={layer.id} style={wrapperStyle}>
          <div
            style={{
              width: '100%',
              height: '100%',
              transform: contentFlipTransform,
              fontFamily: layer.fontFamily || "'Plus Jakarta Sans', 'Khmer OS Siemreap', sans-serif",
              fontSize: layer.fontSize || 24,
              fontWeight: layer.fontWeight || 600,
              fontStyle: layer.fontStyle || 'normal',
              textAlign: layer.textAlign || 'left',
              lineHeight: layer.lineHeight || 1.25,
              letterSpacing: layer.letterSpacing ? `${layer.letterSpacing}px` : undefined,
              textTransform: layer.textTransform || 'none',
              color: baseColor,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              ...effectStyle,
            }}
          >
            {layer.text}
          </div>
        </div>
      );
    }

    return null;
  };

  const renderSlideStage = () => (
    <div
      className="presenter-stage-wrap"
      style={{ position: 'relative' }}
      onClick={() => {
        if (drawOn) return;
        if (blackout || blurScreen || quietOverlay) {
          setBlackout(false);
          setBlurScreen(false);
          setQuietOverlay(false);
          return;
        }
        if (slideIdx + 1 < pages.length) setSlideIdx((i) => i + 1);
      }}
    >
      {/* Canva-Style Large Translucent Side Arrows */}
      {pages.length > 1 && (
        <>
          <button
            type="button"
            className={`presenter-side-nav is-left${chromeVisible || viewMode === 'presenter' ? ' is-shown' : ''}`}
            disabled={slideIdx <= 0}
            onClick={(e) => {
              e.stopPropagation();
              setSlideIdx((i) => Math.max(0, i - 1));
            }}
            aria-label="Previous slide"
            title="Previous Slide (←)"
          >
            <ChevronLeft size={26} />
          </button>
          <button
            type="button"
            className={`presenter-side-nav is-right${chromeVisible || viewMode === 'presenter' ? ' is-shown' : ''}`}
            disabled={slideIdx >= pages.length - 1}
            onClick={(e) => {
              e.stopPropagation();
              setSlideIdx((i) => Math.min(pages.length - 1, i + 1));
            }}
            aria-label="Next slide"
            title="Next Slide (→)"
          >
            <ChevronRight size={26} />
          </button>
        </>
      )}

      {blackout ? (
        <div
          style={{
            width: stageW,
            height: stageH,
            borderRadius: 12,
            background: '#000000',
            border: '1px solid rgba(255,255,255,0.08)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            color: '#64748B',
          }}
        >
          <Moon size={28} color="#9AF2C1" />
          <div style={{ fontSize: 13, fontFamily: 'var(--mono)' }}>
            Screen Blackout — press K or click to resume
          </div>
        </div>
      ) : (
        <div
          ref={stageFrameRef}
          key={`${currentPage?.id}-${slideIdx}`}
          className={`presenter-slide-frame presenter-tr-${transition}`}
          style={{
            width: stageW,
            height: stageH,
            background: currentPage?.background || '#FFFFFF',
            cursor: drawOn ? 'crosshair' : laserOn ? 'none' : 'pointer',
          }}
          onMouseDown={handleStageMouseDown}
          onMouseMove={handleStageMouseMove}
          onMouseUp={commitActiveStroke}
          onMouseLeave={commitActiveStroke}
        >
          <div
            style={{
              width: safeW,
              height: safeH,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              position: 'relative',
              filter: blurScreen ? 'blur(26px) brightness(0.75)' : undefined,
              transition: 'filter 0.35s ease',
            }}
          >
            {(currentPage?.layers || []).map(renderSlideLayer)}

            {/* Live Draw Annotation SVG Layer */}
            {(currentStrokes.length > 0 || activeStroke) && (
              <svg
                width={safeW}
                height={safeH}
                viewBox={`0 0 ${safeW} ${safeH}`}
                style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 20 }}
              >
                {currentStrokes.map((st) => (
                  <path
                    key={st.id}
                    d={pointsToSvgPath(st.points)}
                    fill="none"
                    stroke={st.color}
                    strokeWidth={st.width}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
                {activeStroke && (
                  <path
                    d={pointsToSvgPath(activeStroke.points)}
                    fill="none"
                    stroke={activeStroke.color}
                    strokeWidth={activeStroke.width}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </svg>
            )}
          </div>

          {/* Canva Blur Screen Pill */}
          {blurScreen && (
            <div className="presenter-magic-center-badge">
              <EyeOff size={18} color="#60A5FA" /> Slide Blurred — press <strong>B</strong> to reveal
            </div>
          )}

          {/* Canva Quiet ("Shhh") Overlay */}
          {quietOverlay && (
            <div className="presenter-quiet-overlay">
              <div className="presenter-quiet-card">
                <VolumeX size={34} color="#BCA6FF" />
                <div style={{ fontSize: 28, fontWeight: 800, color: '#FFFFFF' }}>Shhh… Quiet Please</div>
                <div style={{ fontSize: 12.5, color: '#94A3B8' }}>Press Q or click anywhere to continue</div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const showFloatingChrome = chromeVisible || showStrip || showMagicMenu || drawOn || viewMode === 'presenter';

  return (
    <div
      ref={rootRef}
      className="presenter-backdrop"
      style={{ cursor: laserOn ? 'none' : 'default' }}
      onMouseMove={(e) => {
        revealChrome();
        if (laserOn) setLaserPos({ x: e.clientX, y: e.clientY });
      }}
      onMouseLeave={() => setLaserPos(null)}
    >
      {/* Confetti Celebration Burst (Canva 'C' shortcut) */}
      {confettiBurstKey > 0 && (
        <div key={confettiBurstKey} className="presenter-fx-layer" aria-hidden="true">
          {CONFETTI_PIECES.map((p) => (
            <span
              key={p.id}
              className="presenter-confetti-piece"
              style={{
                left: `${p.leftPct}%`,
                width: p.width,
                height: p.height,
                background: p.color,
                animationDelay: `${p.delaySec}s`,
                animationDuration: `${p.durationSec}s`,
                transform: `rotate(${p.rotateDeg}deg)`,
              }}
            />
          ))}
        </div>
      )}

      {/* Floating Bubbles Burst (Canva 'O' shortcut) */}
      {bubblesBurstKey > 0 && (
        <div key={bubblesBurstKey} className="presenter-fx-layer" aria-hidden="true">
          {BUBBLE_PIECES.map((b) => (
            <span
              key={b.id}
              className="presenter-bubble-piece"
              style={{
                left: `${b.leftPct}%`,
                width: b.sizePx,
                height: b.sizePx,
                animationDelay: `${b.delaySec}s`,
                animationDuration: `${b.durationSec}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Glowing Laser Pointer */}
      {laserOn && laserPos && (
        <div
          className="presenter-laser-dot"
          style={{ left: laserPos.x, top: laserPos.y }}
          aria-hidden="true"
        />
      )}

      {/* Canva Floating Countdown Timer Pill (Keys 0–9) */}
      {countdownSec !== null && (
        <div className="presenter-countdown-pill" onClick={(e) => e.stopPropagation()}>
          <Timer size={15} color="#F4C56B" />
          <span
            style={{
              fontFamily: 'var(--mono)',
              fontSize: 18,
              fontWeight: 800,
              color: countdownSec <= 10 ? '#FCA5A5' : '#FFFFFF',
              minWidth: 58,
              textAlign: 'center',
            }}
          >
            {formatCountdownClock(countdownSec)}
          </span>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 26, height: 26 }}
            onClick={() => setCountdownRunning((r) => !r)}
            title={countdownRunning ? 'Pause timer' : 'Resume timer'}
          >
            {countdownRunning ? <Pause size={12} /> : <Play size={12} />}
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 26, height: 26 }}
            onClick={() => {
              setCountdownSec(null);
              setCountdownRunning(false);
            }}
            title="Dismiss timer"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {/* Subtle Auto-Hiding Top-Right Floating Controls (Never clipped!) */}
      <div
        className={`presenter-floating-top${showFloatingChrome ? ' is-shown' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="presenter-top-pill">
          <span style={{ width: 7, height: 7, borderRadius: 99, background: '#9AF2C1' }} />
          <span style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 700, fontSize: 12, color: '#F8FAFC' }}>
            {projectTitle}
          </span>
          <span style={{ fontFamily: 'var(--mono)', fontSize: 11.5, color: '#9AF2C1', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Clock size={11} /> {formatPresenterTimer(elapsedSec)}
          </span>
        </div>

        <button
          type="button"
          className={viewMode === 'presenter' ? 'btn btn-primary btn-sm' : 'presenter-glass-btn'}
          onClick={() => setViewMode((m) => (m === 'standard' ? 'presenter' : 'standard'))}
          title="Toggle Canva Presenter View (V)"
        >
          <Columns2 size={13} /> {viewMode === 'presenter' ? 'Full Screen' : 'Presenter View'}
        </button>

        <button
          type="button"
          className="presenter-glass-btn"
          onClick={onClose}
          title="Exit Presentation (Esc)"
        >
          <X size={13} /> Exit
        </button>
      </div>

      {/* Main Content: Full-Bleed Cinema OR Canva Split Presenter View */}
      {viewMode === 'presenter' ? (
        <div className="presenter-split-grid">
          <div className="presenter-split-left">
            {renderSlideStage()}

            {/* Live Horizontal Slide Filmstrip inside Presenter View */}
            <div className="presenter-inline-strip" onClick={(e) => e.stopPropagation()}>
              {pages.map((pg, i) => (
                <button
                  key={pg.id}
                  type="button"
                  className={`presenter-strip-thumb${i === slideIdx ? ' is-active' : ''}`}
                  onClick={() => setSlideIdx(i)}
                >
                  <ProjectMiniPreview width={safeW} height={safeH} page={pg} maxWidth={112} maxHeight={64} />
                  <span className="presenter-strip-num">{i + 1}</span>
                </button>
              ))}
            </div>
          </div>

          <aside className="presenter-split-right" onClick={(e) => e.stopPropagation()}>
            {/* Speaker Timer Card */}
            <div className="presenter-side-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="presenter-side-label">PRESENTER TIMER</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '3px 8px', fontSize: 10.5 }}
                    onClick={() => setTimerPaused((p) => !p)}
                  >
                    {timerPaused ? <Play size={11} /> : <Pause size={11} />} {timerPaused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '3px 7px', fontSize: 10.5 }}
                    onClick={() => setElapsedSec(0)}
                    title="Reset timer"
                  >
                    <RotateCcw size={11} />
                  </button>
                </div>
              </div>
              <div style={{ fontFamily: 'var(--mono)', fontSize: 30, fontWeight: 800, color: '#9AF2C1', marginTop: 4 }}>
                {formatPresenterTimer(elapsedSec)}
              </div>
            </div>

            {/* Up Next Slide Preview */}
            <div className="presenter-side-card">
              <span className="presenter-side-label">
                UP NEXT {nextPage ? `· SLIDE ${slideIdx + 2}` : '· END'}
              </span>
              {nextPage ? (
                <div
                  style={{
                    marginTop: 8,
                    padding: 8,
                    borderRadius: 10,
                    background: 'rgba(6, 9, 16, 0.85)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6,
                    cursor: 'pointer',
                  }}
                  onClick={() => setSlideIdx((i) => Math.min(pages.length - 1, i + 1))}
                >
                  <ProjectMiniPreview width={safeW} height={safeH} page={nextPage} maxWidth={240} maxHeight={132} />
                  <span style={{ fontSize: 11.5, color: '#CBD5E1', fontWeight: 600 }}>{nextPage.name}</span>
                </div>
              ) : (
                <div style={{ marginTop: 10, fontSize: 12, color: '#64748B' }}>
                  You are on the final slide of this presentation.
                </div>
              )}
            </div>

            {/* Speaker Notes */}
            <div className="presenter-side-card" style={{ flex: 1, minHeight: 140, display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="presenter-side-label">SPEAKER NOTES</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '2px 7px', fontSize: 10.5 }}
                    onClick={() => setNotesFontSize((s) => Math.max(12, s - 2))}
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '2px 7px', fontSize: 10.5 }}
                    onClick={() => setNotesFontSize((s) => Math.min(24, s + 2))}
                  >
                    A+
                  </button>
                </div>
              </div>
              <div
                style={{
                  marginTop: 10,
                  flex: 1,
                  overflowY: 'auto',
                  fontSize: notesFontSize,
                  lineHeight: 1.6,
                  color: '#E2E8F0',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {currentPage?.notes?.trim() ||
                  'No speaker notes on this slide yet. Add notes from the bottom filmstrip in Design Mode.'}
              </div>
            </div>
          </aside>
        </div>
      ) : (
        renderSlideStage()
      )}

      {/* Canva-Style Slide Thumbnail Strip Drawer (Standard Mode) */}
      {viewMode === 'standard' && showStrip && (
        <div className="presenter-strip-drawer" onClick={(e) => e.stopPropagation()}>
          {pages.map((pg, i) => (
            <button
              key={pg.id}
              type="button"
              className={`presenter-strip-thumb${i === slideIdx ? ' is-active' : ''}`}
              onClick={() => setSlideIdx(i)}
            >
              <ProjectMiniPreview width={safeW} height={safeH} page={pg} maxWidth={128} maxHeight={74} />
              <span className="presenter-strip-num">{i + 1}</span>
            </button>
          ))}
        </div>
      )}

      {/* Canva Magic Shortcuts Popover */}
      {showMagicMenu && (
        <div className="presenter-magic-popover" onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 800, color: '#F8FAFC', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Wand2 size={14} color="#BCA6FF" /> Canva Magic Shortcuts
            </span>
            <button type="button" className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => setShowMagicMenu(false)}>
              <X size={13} />
            </button>
          </div>
          <div className="presenter-magic-grid">
            {PRESENTER_MAGIC_SHORTCUTS.map((sc) => (
              <button
                key={sc.key}
                type="button"
                className="presenter-magic-btn"
                onClick={() => {
                  if (sc.key === 'C') triggerConfetti();
                  else if (sc.key === 'O') triggerBubbles();
                  else if (sc.key === 'B') setBlurScreen((v) => !v);
                  else if (sc.key === 'Q') setQuietOverlay((v) => !v);
                  else if (sc.key === 'P') {
                    setDrawOn((v) => !v);
                    setLaserOn(false);
                  } else if (sc.key === 'L') {
                    setLaserOn((v) => !v);
                    setDrawOn(false);
                  } else if (sc.key === '1–9') {
                    setCountdownSec(60);
                    setCountdownRunning(true);
                  } else if (sc.key === 'V') {
                    setViewMode((m) => (m === 'standard' ? 'presenter' : 'standard'));
                  } else if (sc.key === 'G') {
                    setShowStrip((v) => !v);
                  } else if (sc.key === 'K') {
                    setBlackout((v) => !v);
                  }
                  setShowMagicMenu(false);
                }}
              >
                <span className="presenter-magic-kbd" style={{ color: sc.accent, borderColor: `${sc.accent}44` }}>
                  {sc.key}
                </span>
                <div style={{ textAlign: 'left', minWidth: 0 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#F8FAFC' }}>{sc.label}</div>
                  <div style={{ fontSize: 10, color: '#94A3B8' }}>{sc.description}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Canva Floating Bottom Control Dock */}
      <div
        className={`presenter-floating-dock-wrap${showFloatingChrome ? ' is-shown' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Live Draw Marker Palette when Pen is active */}
        {drawOn && (
          <div className="presenter-pen-bar">
            {PRESENTER_PEN_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                title={c.label}
                onClick={() => setPenColor(c.hex)}
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 99,
                  background: c.hex,
                  border: penColor === c.hex ? '2.5px solid #FFFFFF' : '1px solid rgba(255,255,255,0.28)',
                  transform: penColor === c.hex ? 'scale(1.15)' : 'scale(1)',
                }}
              />
            ))}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ padding: '3px 7px', fontSize: 10.5 }}
              onClick={undoCurrentInk}
              disabled={currentStrokes.length === 0}
              title="Undo last stroke"
            >
              <Undo2 size={12} />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ padding: '3px 7px', fontSize: 10.5, color: '#FCA5A5' }}
              onClick={clearCurrentInk}
              disabled={currentStrokes.length === 0}
              title="Clear all ink (E)"
            >
              <Eraser size={12} /> Clear
            </button>
          </div>
        )}

        <div className="presenter-dock">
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

          <button
            type="button"
            className={showStrip ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
            style={{ fontFamily: 'var(--mono)', fontSize: 12, fontWeight: 800, padding: '5px 10px' }}
            onClick={() => setShowStrip((v) => !v)}
            title="Toggle Slide Thumbnail Strip (G)"
          >
            <Grid size={12} /> {slideIdx + 1} / {pages.length}
          </button>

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

          <div style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.12)', margin: '0 3px' }} />

          <button
            type="button"
            className={drawOn ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
            style={{ padding: '5px 9px', fontSize: 11 }}
            onClick={() => {
              setDrawOn((v) => !v);
              setLaserOn(false);
            }}
            title="Live Draw / Annotate on slide (P)"
          >
            <PenTool size={12} /> Draw
          </button>

          <button
            type="button"
            className={laserOn ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
            style={{ padding: '5px 9px', fontSize: 11 }}
            onClick={() => {
              setLaserOn((v) => !v);
              setDrawOn(false);
            }}
            title="Glowing Laser Pointer (L)"
          >
            <Sparkles size={12} /> Laser
          </button>

          <button
            type="button"
            className={showMagicMenu ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
            style={{ padding: '5px 9px', fontSize: 11 }}
            onClick={() => setShowMagicMenu((v) => !v)}
            title="Canva Magic Shortcuts: Confetti (C), Blur (B), Quiet (Q), Bubbles (O), Timer (1–9)"
          >
            <Wand2 size={12} /> Magic
          </button>

          <button
            type="button"
            className={autoPlay ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
            style={{ padding: '5px 9px', fontSize: 11 }}
            onClick={() => setAutoPlay((v) => !v)}
            title="Auto-play slideshow (A)"
          >
            {autoPlay ? <Pause size={12} /> : <Play size={12} />} Auto
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '5px 9px', fontSize: 11 }}
            onClick={toggleBrowserFullscreen}
            title="Browser Fullscreen (F)"
          >
            {isFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
          </button>
        </div>
      </div>

      {/* Ultra-slim Canva Progress Bar along bottom edge */}
      <div className="presenter-progress-track" aria-hidden="true">
        <div
          className="presenter-progress-fill"
          style={{ width: `${((slideIdx + 1) / Math.max(1, pages.length)) * 100}%` }}
        />
      </div>
    </div>
  );
};
