import React, { useEffect, useState } from 'react';
import {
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
}

const LAYOUT_PICKER_OPTIONS: Array<{ id: QuickSlideLayoutId; label: string; desc: string }> = [
  { id: 'blank', label: 'Blank Slide', desc: 'Clean matching canvas' },
  { id: 'khmer-lecture', label: 'Khmer + EN Ribbon', desc: 'Cream ribbon + study points' },
  { id: 'title', label: 'Title Cover', desc: 'Centered big headline' },
  { id: 'two-column', label: 'Two-Column', desc: 'Side-by-side cards' },
  { id: 'kpi-metrics', label: '3 KPI Metrics', desc: 'Highlight big numbers' },
  { id: 'closing', label: 'Thank You & Q&A', desc: 'Clean closing slide' },
];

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
}) => {
  const [stripExpanded, setStripExpanded] = useState(true);
  const [showNotes, setShowNotes] = useState(false);
  const [showTimer, setShowTimer] = useState(false);
  const [showGridView, setShowGridView] = useState(false);
  const [showLayoutPicker, setShowLayoutPicker] = useState(false);
  const [menuPageId, setMenuPageId] = useState<string | null>(null);
  const [transitionPopoverPageId, setTransitionPopoverPageId] = useState<string | null>(null);
  const [dragSlideId, setDragSlideId] = useState<string | null>(null);

  // Live Presentation Timer (Stopwatch or Countdown)
  const [timerMode, setTimerMode] = useState<'countdown' | 'stopwatch'>('countdown');
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSec, setTimerSec] = useState(300); // default 05:00
  const [countdownInitialSec, setCountdownInitialSec] = useState(300);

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

  const handleSetPresetMinutes = (mins: number) => {
    setTimerMode('countdown');
    setTimerRunning(false);
    setCountdownInitialSec(mins * 60);
    setTimerSec(mins * 60);
  };

  return (
    <div
      className="slide-dock-root"
      onClick={() => {
        if (menuPageId) setMenuPageId(null);
        if (transitionPopoverPageId) setTransitionPopoverPageId(null);
        if (showLayoutPicker) setShowLayoutPicker(false);
      }}
    >
      {/* Expandable Speaker Notes Drawer (just like Canva Notes!) */}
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

      {/* Canva-Style Horizontal Slide Filmstrip */}
      {stripExpanded && (
        <div className="slide-filmstrip-bar">
          <div className="slide-filmstrip-scroll">
            {pages.map((pg, idx) => {
              const isActive = pg.id === activePageId;
              const isMenuOpen = menuPageId === pg.id;
              const tr = pg.transition || 'none';
              return (
                <React.Fragment key={pg.id}>
                  {/* Slide Card */}
                  <div
                    className={`slide-thumb-card${isActive ? ' active' : ''}`}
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
                    onClick={() => onSelectPage(pg.id)}
                  >
                    <div className="slide-thumb-preview-box">
                      <ProjectMiniPreview width={canvasWidth} height={canvasHeight} page={pg} />
                    </div>
                    <span className="slide-thumb-num">{idx + 1}</span>
                    {pg.notes?.trim() && (
                      <span className="slide-thumb-note-dot" title="Has speaker notes" />
                    )}
                    <button
                      type="button"
                      className="slide-thumb-more-btn"
                      title="Slide actions"
                      onClick={(e) => {
                        e.stopPropagation();
                        setTransitionPopoverPageId(null);
                        setMenuPageId(isMenuOpen ? null : pg.id);
                      }}
                    >
                      <MoreHorizontal size={12} />
                    </button>

                    {isMenuOpen && (
                      <div
                        className="slide-mini-popover"
                        style={{ bottom: 'calc(100% + 6px)', right: 0 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className="slide-mini-menu-btn"
                          onClick={() => {
                            onAddSlide('blank', pg.id);
                            setMenuPageId(null);
                          }}
                        >
                          <Plus size={12} /> Add slide after
                        </button>
                        <button
                          type="button"
                          className="slide-mini-menu-btn"
                          onClick={() => {
                            onDuplicateSlide(pg.id);
                            setMenuPageId(null);
                          }}
                        >
                          <Copy size={12} /> Duplicate slide
                        </button>
                        <button
                          type="button"
                          className="slide-mini-menu-btn danger"
                          disabled={pages.length <= 1}
                          onClick={() => {
                            onDeleteSlide(pg.id);
                            setMenuPageId(null);
                          }}
                        >
                          <Trash2 size={12} /> Delete slide
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Slide-to-Slide Transition Pill (between slides, like Canva!) */}
                  {idx < pages.length - 1 && (
                    <div style={{ position: 'relative', flexShrink: 0 }}>
                      <button
                        type="button"
                        className={`slide-trans-btn${tr !== 'none' ? ' has-tr' : ''}`}
                        title={`Slide transition: ${tr.toUpperCase()} — click to change`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenuPageId(null);
                          const nextPgId = pages[idx + 1].id;
                          setTransitionPopoverPageId(
                            transitionPopoverPageId === nextPgId ? null : nextPgId
                          );
                        }}
                      >
                        <Sparkles size={10} />
                      </button>

                      {transitionPopoverPageId === pages[idx + 1].id && (
                        <div
                          className="slide-mini-popover"
                          style={{ bottom: 'calc(100% + 8px)', left: '50%', transform: 'translateX(-50%)', width: 224 }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--accent)', padding: '3px 6px 5px' }}>
                            Slide {idx + 1} → {idx + 2} Transition
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                            {SLIDE_TRANSITION_OPTIONS.map((opt) => {
                              const curTr = pages[idx + 1].transition || 'none';
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  className={curTr === opt.id ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                                  style={{ padding: '4px 6px', fontSize: 10.5, justifyContent: 'flex-start' }}
                                  onClick={() => {
                                    onUpdateSlideTransition(pages[idx + 1].id, opt.id, false);
                                    setTransitionPopoverPageId(null);
                                  }}
                                >
                                  <span>{opt.symbol}</span> {opt.label}
                                </button>
                              );
                            })}
                          </div>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ width: '100%', marginTop: 6, fontSize: 10.5 }}
                            onClick={() => {
                              onUpdateSlideTransition(
                                pages[idx + 1].id,
                                pages[idx + 1].transition || 'slide',
                                true
                              );
                              setTransitionPopoverPageId(null);
                            }}
                          >
                            Apply to all {pages.length} slides
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </React.Fragment>
              );
            })}

            {/* + Add Slide Card with Smart Layout Picker */}
            <div style={{ position: 'relative', flexShrink: 0, display: 'flex', gap: 4 }}>
              <button
                type="button"
                className="slide-add-card"
                onClick={() => onAddSlide('blank', activePageId)}
                title="Add new slide"
              >
                <Plus size={18} color="var(--accent)" />
                <span>Add slide</span>
              </button>
              <button
                type="button"
                className="slide-add-layout-btn"
                title="Choose slide layout (Title, Khmer Ribbon, 2-Column, KPI…)"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowLayoutPicker((v) => !v);
                }}
              >
                <ChevronUp size={13} />
              </button>

              {showLayoutPicker && (
                <div
                  className="slide-mini-popover"
                  style={{ bottom: 'calc(100% + 8px)', right: 0, width: 220 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--accent)', padding: '3px 6px 5px' }}>
                    Insert Slide Layout
                  </div>
                  {LAYOUT_PICKER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="slide-mini-menu-btn"
                      onClick={() => {
                        onAddSlide(opt.id, activePageId);
                        setShowLayoutPicker(false);
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        <span style={{ fontWeight: 700, fontSize: 11.5 }}>{opt.label}</span>
                        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{opt.desc}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Canva-Style Bottom Slide Utility Strip: Notes · Timer · Pages X/Y · Grid View · Present */}
      <div className="slide-util-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, position: 'relative' }}>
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
            className={showTimer || timerRunning ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
            style={{ padding: '3px 9px', fontSize: 11, fontFamily: timerRunning ? 'var(--mono)' : undefined }}
            onClick={() => setShowTimer((v) => !v)}
            title="Presentation Timer & Stopwatch"
          >
            <Clock size={12} /> {timerRunning ? formatPresenterTimer(timerSec) : 'Timer'}
          </button>

          {showTimer && (
            <div
              className="slide-mini-popover"
              style={{ bottom: 'calc(100% + 8px)', left: 60, width: 238, padding: 11 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: '#F8FAFC' }}>Presentation Timer</span>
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
                  padding: '6px 0 10px',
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
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '3px 9px', fontSize: 11, fontFamily: 'var(--mono)' }}
            onClick={() => setStripExpanded((v) => !v)}
            title={stripExpanded ? 'Collapse slide filmstrip' : 'Show slide filmstrip'}
          >
            Pages {activeIdx + 1} / {pages.length}
            {stripExpanded ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: '3px 8px', fontSize: 11 }}
            onClick={() => setShowGridView(true)}
            title="Grid View — inspect & reorder all slides at once"
          >
            <LayoutGrid size={12} /> Grid
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ padding: '3px 11px', fontSize: 11 }}
            onClick={onOpenPresentMode}
            title="Start Fullscreen Presentation Slideshow"
          >
            <Presentation size={12} /> Present
          </button>
        </div>
      </div>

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
                        {pages.length > 1 && (
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 22, height: 22, color: '#FCA5A5' }}
                            title="Delete slide"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteSlide(pg.id);
                            }}
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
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
