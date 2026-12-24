import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  FileText,
  LayoutGrid,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Presentation,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { DesignPage, SlideTransitionType } from '../../types/studio';
import {
  formatPresenterTimer,
  SLIDE_TRANSITION_OPTIONS,
  type QuickSlideLayoutId,
} from '../../data/slideDeckTemplates';
import { ProjectMiniPreview } from '../Dashboard/ProjectMiniPreview';

interface SlideDeckFilmstripProps {
  pages: DesignPage[];
  activePageId: string;
  canvasWidth: number;
  canvasHeight: number;
  onSelectPage: (pageId: string) => void;
  onAddSlide: (layout: QuickSlideLayoutId, afterPageId?: string) => void;
  onDuplicateSlide: (pageId: string) => void;
  onDeleteSlide: (pageId: string) => void;
  onReorderSlides: (srcId: string, targetId: string) => void;
  onUpdateSlideNotes: (pageId: string, notes: string) => void;
  onUpdateSlideTransition: (pageId: string, transition: SlideTransitionType, applyAll?: boolean) => void;
  onOpenPresentMode: () => void;
  onOpenAiSlideGenerator?: () => void;
}

const LAYOUT_PICKER_OPTIONS: Array<{ id: QuickSlideLayoutId; label: string; desc: string; dot: string }> = [
  { id: 'blank', label: 'Blank Slide', desc: 'Clean matching canvas', dot: '#94A3B8' },
  { id: 'khmer-lecture', label: 'Khmer + EN Ribbon', desc: 'Cream ribbon + study points', dot: '#F6EDB4' },
  { id: 'title', label: 'Title Cover', desc: 'Centered big headline', dot: '#9AF2C1' },
  { id: 'two-column', label: 'Two-Column', desc: 'Side-by-side cards', dot: '#38BDF8' },
  { id: 'kpi-metrics', label: '3 KPI Metrics', desc: 'Highlight big numbers', dot: '#BCA6FF' },
  { id: 'closing', label: 'Thank You & Q&A', desc: 'Clean closing slide', dot: '#F472B6' },
];

interface FixedAnchor {
  x: number;
  y: number;
}

function clampPopoverX(centerX: number, width: number): number {
  const winW = typeof window !== 'undefined' ? window.innerWidth : 1440;
  return Math.max(12, Math.min(winW - width - 12, Math.round(centerX - width / 2)));
}

function computePopoverBottom(anchorTopY: number, gapPx = 10): number {
  const winH = typeof window !== 'undefined' ? window.innerHeight : 900;
  return Math.max(16, Math.min(winH - 80, Math.round(winH - anchorTopY + gapPx)));
}

export const SlideDeckFilmstrip: React.FC<SlideDeckFilmstripProps> = ({
  pages,
  activePageId,
  canvasWidth,
  canvasHeight,
  onSelectPage,
  onAddSlide,
  onDuplicateSlide,
  onDeleteSlide,
  onReorderSlides,
  onUpdateSlideNotes,
  onUpdateSlideTransition,
  onOpenPresentMode,
  onOpenAiSlideGenerator,
}) => {
  const [stripExpanded, setStripExpanded] = useState(true);
  const [showNotes, setShowNotes] = useState(false);
  const [timerAnchor, setTimerAnchor] = useState<FixedAnchor | null>(null);
  const [showGridView, setShowGridView] = useState(false);
  const [layoutAnchor, setLayoutAnchor] = useState<FixedAnchor | null>(null);
  const [menuPopover, setMenuPopover] = useState<{ pageId: string; x: number; y: number } | null>(null);
  const [transitionPopover, setTransitionPopover] = useState<{
    pageId: string;
    slideNum: number;
    x: number;
    y: number;
  } | null>(null);
  const [dragSlideId, setDragSlideId] = useState<string | null>(null);

  // Live Presentation Timer (Stopwatch or Countdown)
  const [timerMode, setTimerMode] = useState<'countdown' | 'stopwatch'>('countdown');
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSec, setTimerSec] = useState(300);
  const [countdownInitialSec, setCountdownInitialSec] = useState(300);

  const closeAllPopovers = () => {
    setMenuPopover(null);
    setTransitionPopover(null);
    setLayoutAnchor(null);
    setTimerAnchor(null);
  };

  useEffect(() => {
    const onGlobalClick = () => {
      setMenuPopover(null);
      setTransitionPopover(null);
      setLayoutAnchor(null);
      setTimerAnchor(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onGlobalClick();
    };
    window.addEventListener('click', onGlobalClick);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', onGlobalClick);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSec((prev) => {
        if (timerMode === 'countdown') {
          if (prev <= 1) {
            setTimerRunning(false);
            return 0;
          }
          return prev - 1;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, timerMode]);

  const activeIdx = Math.max(
    0,
    pages.findIndex((p) => p.id === activePageId)
  );
  const activePage = pages[activeIdx] || pages[0];

  // Dynamic proportional card width so 1:1, 9:16, and 16:9 slides fill their frame cleanly with zero awkward gaps!
  const aspect = Math.max(0.55, Math.min(2.1, (canvasWidth || 1280) / Math.max(1, canvasHeight || 720)));
  const cardInnerH = 68;
  const cardW = Math.max(76, Math.min(130, Math.round(cardInnerH * aspect) + 8));

  const handleSetPresetMinutes = (mins: number) => {
    setTimerMode('countdown');
    setTimerRunning(false);
    setCountdownInitialSec(mins * 60);
    setTimerSec(mins * 60);
  };

  const openSlideMenuAt = (e: React.MouseEvent, pageId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setTransitionPopover(null);
    setLayoutAnchor(null);
    setTimerAnchor(null);
    setMenuPopover((prev) =>
      prev?.pageId === pageId
        ? null
        : { pageId, x: rect.left + rect.width / 2, y: rect.top }
    );
  };

  const moveSlideByOffset = (pageId: string, delta: -1 | 1) => {
    const idx = pages.findIndex((p) => p.id === pageId);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= pages.length) return;
    onReorderSlides(pageId, pages[targetIdx].id);
  };

  return (
    <div className="slide-dock-root" onClick={(e) => e.stopPropagation()}>
      {/* Expandable Speaker Notes Drawer */}
      {showNotes && activePage && (
        <div className="slide-notes-drawer">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: 11.5, fontWeight: 800, color: '#F8FAFC', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <FileText size={13} color="var(--accent)" />
              Speaker Notes — Slide {activeIdx + 1}: {activePage.name}
            </span>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 22, height: 22 }}
              onClick={() => setShowNotes(false)}
              aria-label="Close speaker notes"
            >
              <X size={13} />
            </button>
          </div>
          <textarea
            className="input"
            rows={3}
            value={activePage.notes || ''}
            onChange={(e) => onUpdateSlideNotes(activePage.id, e.target.value)}
            placeholder="Type presenter speaking cues, talking points, or Khmer/English reminders for this slide…"
            style={{ width: '100%', resize: 'none', fontSize: 12.5, lineHeight: 1.5 }}
          />
        </div>
      )}

      {/* Refined Canva-Style Horizontal Slide Filmstrip */}
      {stripExpanded && (
        <div className="slide-filmstrip-bar">
          <div className="slide-filmstrip-scroll">
            {pages.map((pg, idx) => {
              const isActive = pg.id === activePageId;
              const nextPg = pages[idx + 1];
              const nextTr = nextPg?.transition || 'none';
              return (
                <React.Fragment key={pg.id}>
                  <div
                    className={`slide-thumb-card${isActive ? ' active' : ''}`}
                    style={{ width: cardW }}
                    draggable
                    onDragStart={(e) => {
                      setDragSlideId(pg.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragSlideId && dragSlideId !== pg.id) {
                        onReorderSlides(dragSlideId, pg.id);
                      }
                      setDragSlideId(null);
                    }}
                    onDragEnd={() => setDragSlideId(null)}
                    onContextMenu={(e) => openSlideMenuAt(e, pg.id)}
                    onClick={() => {
                      closeAllPopovers();
                      onSelectPage(pg.id);
                    }}
                    title={`Slide ${idx + 1}: ${pg.name} (Click to edit · Drag to reorder · Right-click for actions)`}
                  >
                    <div className="slide-thumb-preview-box">
                      <ProjectMiniPreview
                        width={canvasWidth}
                        height={canvasHeight}
                        page={pg}
                        maxWidth={cardW - 10}
                        maxHeight={64}
                      />
                    </div>

                    <span className="slide-thumb-num">{idx + 1}</span>
                    {pg.notes?.trim() && (
                      <span className="slide-thumb-note-dot" title="Has speaker notes" />
                    )}

                    {/* Direct 1-Click Hover/Active Quick Actions: Duplicate, Delete & More */}
                    <div
                      className="slide-thumb-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="slide-thumb-act-btn"
                        title="Duplicate slide"
                        aria-label={`Duplicate slide ${idx + 1}`}
                        onClick={() => {
                          closeAllPopovers();
                          onDuplicateSlide(pg.id);
                        }}
                      >
                        <Copy size={10} />
                      </button>
                      <button
                        type="button"
                        className="slide-thumb-act-btn danger"
                        title={pages.length > 1 ? `Delete slide ${idx + 1}` : 'Clear slide to blank'}
                        aria-label={pages.length > 1 ? `Delete slide ${idx + 1}` : 'Clear slide 1'}
                        onClick={() => {
                          closeAllPopovers();
                          onDeleteSlide(pg.id);
                        }}
                      >
                        <Trash2 size={10} />
                      </button>
                      <button
                        type="button"
                        className="slide-thumb-act-btn"
                        title="More slide actions"
                        aria-label={`More actions for slide ${idx + 1}`}
                        onClick={(e) => openSlideMenuAt(e, pg.id)}
                      >
                        <MoreHorizontal size={11} />
                      </button>
                    </div>
                  </div>

                  {/* Slide-to-Slide Transition Pill between slides */}
                  {nextPg && (
                    <button
                      type="button"
                      className={`slide-trans-btn${nextTr !== 'none' ? ' has-tr' : ''}`}
                      title={`Transition Slide ${idx + 1} → ${idx + 2}: ${nextTr.toUpperCase()} (Click to change)`}
                      onClick={(e) => {
                        e.stopPropagation();
                        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                        setMenuPopover(null);
                        setLayoutAnchor(null);
                        setTimerAnchor(null);
                        setTransitionPopover((prev) =>
                          prev?.pageId === nextPg.id
                            ? null
                            : {
                                pageId: nextPg.id,
                                slideNum: idx + 1,
                                x: rect.left + rect.width / 2,
                                y: rect.top,
                              }
                        );
                      }}
                    >
                      <Sparkles size={10} />
                    </button>
                  )}
                </React.Fragment>
              );
            })}

            {/* Unified Glass Split Add-Slide Control (No awkward floating border box!) */}
            <div className="slide-add-split">
              <button
                type="button"
                className="slide-add-main"
                onClick={() => {
                  closeAllPopovers();
                  onAddSlide('blank', activePageId);
                }}
                title="Add new blank slide"
              >
                <span className="slide-add-plus-circle">
                  <Plus size={14} strokeWidth={2.6} />
                </span>
                <span>Add slide</span>
              </button>
              <button
                type="button"
                className="slide-add-drop"
                title="Add slide from layout template (Khmer Ribbon, Title, 2-Column, KPI…)"
                aria-label="Choose slide layout"
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  setMenuPopover(null);
                  setTransitionPopover(null);
                  setTimerAnchor(null);
                  setLayoutAnchor((prev) =>
                    prev ? null : { x: rect.left + rect.width / 2, y: rect.top }
                  );
                }}
              >
                <ChevronUp size={13} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sleek Bottom Slide Utility Strip */}
      <div className="slide-util-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <button
            type="button"
            className={showNotes ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
            style={{ padding: '3px 9px', fontSize: 11 }}
            onClick={() => setShowNotes((v) => !v)}
            title="Toggle Speaker Notes for current slide"
          >
            <FileText size={12} /> Notes
          </button>

          <button
            type="button"
            className={timerAnchor || timerRunning ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
            style={{ padding: '3px 9px', fontSize: 11, fontFamily: timerRunning ? 'var(--mono)' : undefined }}
            onClick={(e) => {
              e.stopPropagation();
              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
              setMenuPopover(null);
              setTransitionPopover(null);
              setLayoutAnchor(null);
              setTimerAnchor((prev) =>
                prev ? null : { x: rect.left + rect.width / 2, y: rect.top }
              );
            }}
            title="Presentation Timer & Stopwatch"
          >
            <Clock size={12} /> {timerRunning ? formatPresenterTimer(timerSec) : 'Timer'}
          </button>

          <div style={{ width: 1, height: 15, background: 'rgba(255,255,255,0.1)', margin: '0 2px' }} />

          {onOpenAiSlideGenerator && (
            <button
              type="button"
              className="btn btn-ai btn-sm"
              style={{ padding: '3px 9px', fontSize: 11, color: '#9AF2C1' }}
              onClick={onOpenAiSlideGenerator}
              title="Generate a full presentation deck automatically from your prompt"
            >
              <Sparkles size={11} color="#9AF2C1" /> AI Slides
            </button>
          )}

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '3px 8px', fontSize: 11 }}
            onClick={() => activePage && onDuplicateSlide(activePage.id)}
            title="Duplicate active slide"
          >
            <Copy size={11} /> Duplicate
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '3px 8px', fontSize: 11, color: '#FCA5A5' }}
            onClick={() => activePage && onDeleteSlide(activePage.id)}
            title={pages.length > 1 ? 'Delete active slide (Ctrl+Z to undo)' : 'Clear active slide to blank'}
          >
            <Trash2 size={11} color="#FCA5A5" /> {pages.length > 1 ? 'Delete Slide' : 'Clear Slide'}
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '3px 9px', fontSize: 11, fontFamily: 'var(--mono)' }}
            onClick={() => setStripExpanded((v) => !v)}
            title={stripExpanded ? 'Collapse slide filmstrip' : 'Show slide filmstrip'}
          >
            Slides {activeIdx + 1} / {pages.length}
            {stripExpanded ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '3px 8px', fontSize: 11 }}
            onClick={() => setShowGridView(true)}
            title="Grid View — inspect, duplicate, delete & reorder all slides"
          >
            <LayoutGrid size={12} /> Grid
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ padding: '3px 12px', fontSize: 11 }}
            onClick={onOpenPresentMode}
            title="Start Fullscreen Presentation Slideshow"
          >
            <Presentation size={12} /> Present
          </button>
        </div>
      </div>

      {/* ===== PORTAL-MOUNTED FIXED FLOATING POPOVERS (100% unclipped, exact bottom-anchored!) ===== */}
      {typeof document !== 'undefined' &&
        createPortal(
          <>
            {/* 1. Slide Context / More Actions Popover */}
            {menuPopover && (() => {
              const idx = pages.findIndex((p) => p.id === menuPopover.pageId);
              const pg = pages[idx];
              if (!pg) return null;
              return (
                <div
                  className="slide-fixed-popover"
                  style={{
                    left: clampPopoverX(menuPopover.x, 190),
                    bottom: computePopoverBottom(menuPopover.y, 10),
                    width: 190,
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--accent)', padding: '3px 8px 5px', fontFamily: 'var(--mono)' }}>
                    SLIDE {idx + 1} · {pg.name.slice(0, 14)}
                  </div>
                  <button
                    type="button"
                    className="slide-mini-menu-btn"
                    onClick={() => {
                      onAddSlide('blank', pg.id);
                      setMenuPopover(null);
                    }}
                  >
                    <Plus size={12} color="var(--accent)" /> Add slide after
                  </button>
                  <button
                    type="button"
                    className="slide-mini-menu-btn"
                    onClick={() => {
                      onDuplicateSlide(pg.id);
                      setMenuPopover(null);
                    }}
                  >
                    <Copy size={12} /> Duplicate slide
                  </button>
                  <button
                    type="button"
                    className="slide-mini-menu-btn"
                    disabled={idx <= 0}
                    onClick={() => {
                      moveSlideByOffset(pg.id, -1);
                      setMenuPopover(null);
                    }}
                  >
                    <ArrowLeft size={12} /> Move left
                  </button>
                  <button
                    type="button"
                    className="slide-mini-menu-btn"
                    disabled={idx >= pages.length - 1}
                    onClick={() => {
                      moveSlideByOffset(pg.id, 1);
                      setMenuPopover(null);
                    }}
                  >
                    <ArrowRight size={12} /> Move right
                  </button>
                  <div style={{ height: 1, background: 'rgba(255,255,255,0.08)', margin: '3px 0' }} />
                  <button
                    type="button"
                    className="slide-mini-menu-btn danger"
                    onClick={() => {
                      onDeleteSlide(pg.id);
                      setMenuPopover(null);
                    }}
                  >
                    <Trash2 size={12} /> {pages.length > 1 ? 'Delete slide' : 'Clear slide'}
                  </button>
                </div>
              );
            })()}

            {/* 2. Slide-to-Slide Transition Popover */}
            {transitionPopover && (() => {
              const targetPg = pages.find((p) => p.id === transitionPopover.pageId);
              if (!targetPg) return null;
              const curTr = targetPg.transition || 'none';
              return (
                <div
                  className="slide-fixed-popover"
                  style={{
                    left: clampPopoverX(transitionPopover.x, 240),
                    bottom: computePopoverBottom(transitionPopover.y, 12),
                    width: 240,
                    padding: 10,
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--accent)', padding: '2px 4px 6px' }}>
                    Slide {transitionPopover.slideNum} → {transitionPopover.slideNum + 1} Transition
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                    {SLIDE_TRANSITION_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={curTr === opt.id ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                        style={{ padding: '5px 7px', fontSize: 10.5, justifyContent: 'flex-start' }}
                        onClick={() => {
                          onUpdateSlideTransition(targetPg.id, opt.id, false);
                          setTransitionPopover(null);
                        }}
                      >
                        <span>{opt.symbol}</span> {opt.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ width: '100%', marginTop: 8, fontSize: 10.5 }}
                    onClick={() => {
                      onUpdateSlideTransition(targetPg.id, curTr === 'none' ? 'slide' : curTr, true);
                      setTransitionPopover(null);
                    }}
                  >
                    Apply to all {pages.length} slides
                  </button>
                </div>
              );
            })()}

            {/* 3. Smart Slide Layout Picker Popover */}
            {layoutAnchor && (
              <div
                className="slide-fixed-popover"
                style={{
                  left: clampPopoverX(layoutAnchor.x, 244),
                  bottom: computePopoverBottom(layoutAnchor.y, 10),
                  width: 244,
                  padding: 8,
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--accent)', padding: '2px 6px 6px' }}>
                  Add Slide With Layout
                </div>
                {LAYOUT_PICKER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="slide-mini-menu-btn"
                    onClick={() => {
                      onAddSlide(opt.id, activePageId);
                      setLayoutAnchor(null);
                    }}
                  >
                    <span style={{ width: 7, height: 22, borderRadius: 99, background: opt.dot, flexShrink: 0 }} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                      <span style={{ fontWeight: 700, fontSize: 11.5 }}>{opt.label}</span>
                      <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{opt.desc}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* 4. Presentation Timer Popover */}
            {timerAnchor && (
              <div
                className="slide-fixed-popover"
                style={{
                  left: clampPopoverX(timerAnchor.x, 246),
                  bottom: computePopoverBottom(timerAnchor.y, 10),
                  width: 246,
                  padding: 12,
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: '#F8FAFC' }}>Timer</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className={timerMode === 'countdown' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                      style={{ padding: '2px 7px', fontSize: 10 }}
                      onClick={() => {
                        setTimerMode('countdown');
                        setTimerRunning(false);
                        setTimerSec(countdownInitialSec);
                      }}
                    >
                      Countdown
                    </button>
                    <button
                      type="button"
                      className={timerMode === 'stopwatch' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                      style={{ padding: '2px 7px', fontSize: 10 }}
                      onClick={() => {
                        setTimerMode('stopwatch');
                        setTimerRunning(false);
                        setTimerSec(0);
                      }}
                    >
                      Stopwatch
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    fontSize: 30,
                    fontWeight: 800,
                    fontFamily: 'var(--mono)',
                    textAlign: 'center',
                    color: timerSec <= 30 && timerMode === 'countdown' ? '#FCA5A5' : '#9AF2C1',
                    padding: '4px 0 10px',
                  }}
                >
                  {formatPresenterTimer(timerSec)}
                </div>

                {timerMode === 'countdown' && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, marginBottom: 8 }}>
                    {[3, 5, 10, 15].map((m) => (
                      <button
                        key={m}
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '3px 4px', fontSize: 10.5 }}
                        onClick={() => handleSetPresetMinutes(m)}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => setTimerRunning((r) => !r)}
                  >
                    {timerRunning ? <Pause size={12} /> : <Play size={12} />}
                    {timerRunning ? 'Pause' : 'Start'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setTimerRunning(false);
                      setTimerSec(timerMode === 'countdown' ? countdownInitialSec : 0);
                    }}
                    title="Reset timer"
                  >
                    <RotateCcw size={12} />
                  </button>
                </div>
              </div>
            )}
          </>,
          document.body
        )}

      {/* Canva-Style Full Slide Grid View Modal */}
      {showGridView && (
        <div className="modal-backdrop" onClick={() => setShowGridView(false)}>
          <div
            className="modal-card modal-card-spring"
            style={{ width: 'min(960px, 95vw)', maxHeight: '86vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                padding: '14px 18px',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <LayoutGrid size={16} color="var(--accent)" />
                <span className="display-title" style={{ fontWeight: 800, fontSize: 15 }}>
                  Slide Grid View ({pages.length} slides)
                </span>
                <span className="subtext-meta" style={{ fontSize: 11 }}>
                  Drag any slide to reorder · Click to edit
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setShowGridView(false);
                    onOpenPresentMode();
                  }}
                >
                  <Presentation size={13} /> Present Deck
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 28, height: 28 }}
                  onClick={() => setShowGridView(false)}
                  aria-label="Close grid view"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="slide-grid-modal-body">
              {pages.map((pg, idx) => {
                const isActive = pg.id === activePageId;
                return (
                  <div
                    key={pg.id}
                    className={`slide-grid-card${isActive ? ' active' : ''}`}
                    draggable
                    onDragStart={() => setDragSlideId(pg.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragSlideId && dragSlideId !== pg.id) {
                        onReorderSlides(dragSlideId, pg.id);
                      }
                      setDragSlideId(null);
                    }}
                    onClick={() => {
                      onSelectPage(pg.id);
                      setShowGridView(false);
                    }}
                  >
                    <div className="slide-grid-card-preview">
                      <ProjectMiniPreview width={canvasWidth} height={canvasHeight} page={pg} />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, padding: '6px 2px 0' }}>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: '#F8FAFC', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {idx + 1}. {pg.name}
                      </span>
                      <div style={{ display: 'flex', gap: 3 }}>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 22, height: 22 }}
                          title="Duplicate slide"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicateSlide(pg.id);
                          }}
                        >
                          <Copy size={11} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 22, height: 22, color: '#FCA5A5' }}
                          title={pages.length > 1 ? 'Delete slide' : 'Clear slide to blank'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteSlide(pg.id);
                          }}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                className="slide-grid-add-card"
                onClick={() => onAddSlide('blank', activePageId)}
              >
                <Plus size={24} color="var(--accent)" />
                <span>Add New Slide</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
