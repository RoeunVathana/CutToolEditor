import React, { useEffect, useRef } from 'react';
import { AudioLines, Captions, Mic, ZoomIn, ZoomOut } from 'lucide-react';
import type { DramaSubtitleSegment } from '../../utils/khmerDramaEngine';

interface DubTimelineCanvasProps {
  segments: DramaSubtitleSegment[];
  durationMs: number;
  playheadMs: number;
  zoomPct: number;
  waveformPeaks: number[];
  activeSegmentId: number | null;
  onSeekMs: (ms: number) => void;
  onSelectSegment: (seg: DramaSubtitleSegment) => void;
  onChangeZoom: (nextZoom: number) => void;
}

function formatTimecodeMs(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const totalSec = Math.floor(safe / 1000);
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  const rem = String(safe % 1000).padStart(3, '0');
  return `${h}:${m}:${s}.${rem}`;
}

function formatTickSec(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = String(Math.floor(s / 60)).padStart(2, '0');
  const r = String(s % 60).padStart(2, '0');
  return `${m}:${r}`;
}

export const DubTimelineCanvas: React.FC<DubTimelineCanvasProps> = ({
  segments,
  durationMs,
  playheadMs,
  zoomPct,
  waveformPeaks,
  activeSegmentId,
  onSeekMs,
  onSelectSegment,
  onChangeZoom,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  const safeDurMs = Math.max(10000, durationMs || 60000);
  const baseWidthPx = Math.max(920, Math.round((safeDurMs / 1000) * 18));
  const trackWidthPx = Math.max(880, Math.round((baseWidthPx * zoomPct) / 100));
  const playheadPx = Math.max(0, Math.min(trackWidthPx, (playheadMs / safeDurMs) * trackWidthPx));

  // Render real symmetric blue PCM waveform onto a single lightweight canvas (120fps scrolling)
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const height = 42;
    const width = Math.min(12000, trackWidthPx);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const peaks =
      waveformPeaks.length > 0
        ? waveformPeaks
        : Array.from({ length: 180 }, (_, idx) => {
            const p = Math.abs(Math.sin(idx * 0.42) * 0.55 + Math.cos(idx * 1.13) * 0.35);
            return Math.max(0.12, Math.min(0.95, p));
          });

    const barGap = 2;
    const barW = 2;
    const step = barW + barGap;
    const totalBars = Math.max(1, Math.floor(width / step));
    const midY = height / 2;

    ctx.fillStyle = '#5B8DEF';
    for (let i = 0; i < totalBars; i++) {
      const peakIdx = Math.min(peaks.length - 1, Math.floor((i / totalBars) * peaks.length));
      const amp = Math.max(0.08, Math.min(1, peaks[peakIdx] ?? 0.25));
      const halfH = Math.max(2, amp * (height * 0.44));
      ctx.fillRect(i * step, midY - halfH, barW, halfH * 2);
    }

    // Subtle center baseline
    ctx.fillStyle = 'rgba(147, 197, 253, 0.22)';
    ctx.fillRect(0, midY - 0.5, width, 1);
  }, [waveformPeaks, trackWidthPx]);

  const seekFromClientX = (clientX: number) => {
    const sc = scrollRef.current;
    if (!sc) return;
    const rect = sc.getBoundingClientRect();
    const x = clientX - rect.left + sc.scrollLeft;
    const ratio = Math.max(0, Math.min(1, x / trackWidthPx));
    onSeekMs(Math.round(ratio * safeDurMs));
  };

  // Compute crisp ruler ticks (5s, 10s, 30s, or 60s depending on zoom)
  const totalSec = safeDurMs / 1000;
  const pxPerSec = trackWidthPx / Math.max(1, totalSec);
  const tickStepSec = pxPerSec >= 18 ? 5 : pxPerSec >= 8 ? 10 : pxPerSec >= 3 ? 30 : 60;
  const ticks: number[] = [];
  for (let s = 0; s <= totalSec; s += tickStepSec) {
    ticks.push(s);
  }

  return (
    <div className="sd-timeline-card">
      {/* Timeline Header Bar */}
      <div
        style={{
          height: 36,
          padding: '0 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          background: '#12151b',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#E5E7EB' }}>Timeline</span>
          <span style={{ fontFamily: 'var(--mono)', fontSize: 11.5, fontWeight: 700, color: '#9AF2C1' }}>
            {formatTimecodeMs(playheadMs)}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="sd-action-btn"
            style={{ height: 22, padding: '0 8px', fontSize: 10.5 }}
            onClick={() => onChangeZoom(100)}
          >
            Fit
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 22, height: 22 }}
            onClick={() => onChangeZoom(Math.max(50, zoomPct - 25))}
            title="Zoom Out"
          >
            <ZoomOut size={13} />
          </button>
          <input
            type="range"
            className="sd-range"
            min={50}
            max={350}
            value={zoomPct}
            onChange={(e) => onChangeZoom(Number(e.target.value))}
            style={{ width: 88 }}
            aria-label="Timeline zoom"
          />
          <button
            type="button"
            className="icon-btn"
            style={{ width: 22, height: 22 }}
            onClick={() => onChangeZoom(Math.min(350, zoomPct + 25))}
            title="Zoom In"
          >
            <ZoomIn size={13} />
          </button>
        </div>
      </div>

      {/* Track Labels + Scrollable Synchronized 3-Track Canvas */}
      <div style={{ display: 'flex', minHeight: 136 }}>
        {/* Fixed Left Track Header Column */}
        <div style={{ width: 82, flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              height: 22,
              background: '#11141a',
              borderRight: '1px solid rgba(255,255,255,0.07)',
              borderBottom: '1px solid rgba(255,255,255,0.06)',
            }}
          />
          <div className="sd-tl-track-label" style={{ height: 46, borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <AudioLines size={12} color="#60A5FA" /> Source
          </div>
          <div className="sd-tl-track-label" style={{ height: 34, borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <Captions size={12} color="#9AF2C1" /> Khmer
          </div>
          <div className="sd-tl-track-label" style={{ height: 32 }}>
            <Mic size={12} color="#93C5FD" /> Voices
          </div>
        </div>

        {/* Horizontally Scrollable Timeline Lane Area */}
        <div
          ref={scrollRef}
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && scrollRef.current) {
              scrollRef.current.scrollLeft += e.deltaY;
            }
          }}
          style={{
            flex: 1,
            overflowX: 'auto',
            overflowY: 'hidden',
            position: 'relative',
            background: '#0e1116',
          }}
        >
          <div style={{ width: trackWidthPx, position: 'relative', minHeight: 134 }}>
            {/* Time Ruler (Click / Drag to Scrub) */}
            <div
              onPointerDown={(e) => {
                draggingRef.current = true;
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                seekFromClientX(e.clientX);
              }}
              onPointerMove={(e) => {
                if (!draggingRef.current) return;
                seekFromClientX(e.clientX);
              }}
              onPointerUp={(e) => {
                draggingRef.current = false;
                try {
                  (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
              }}
              style={{
                height: 22,
                position: 'relative',
                borderBottom: '1px solid rgba(255,255,255,0.06)',
                background: '#11141a',
                cursor: 'ew-resize',
                userSelect: 'none',
              }}
            >
              {ticks.map((sec) => {
                const left = (sec / Math.max(1, totalSec)) * trackWidthPx;
                return (
                  <div
                    key={sec}
                    style={{
                      position: 'absolute',
                      left,
                      top: 0,
                      bottom: 0,
                      borderLeft: '1px solid rgba(255,255,255,0.08)',
                      paddingLeft: 4,
                      fontSize: 9.5,
                      fontFamily: 'var(--mono)',
                      color: '#6B7280',
                      display: 'flex',
                      alignItems: 'center',
                      pointerEvents: 'none',
                    }}
                  >
                    {formatTickSec(sec)}
                  </div>
                );
              })}
            </div>

            {/* Track 1: Source Real Blue PCM Waveform */}
            <div
              onClick={(e) => seekFromClientX(e.clientX)}
              style={{
                height: 46,
                position: 'relative',
                borderBottom: '1px solid rgba(255,255,255,0.05)',
                display: 'flex',
                alignItems: 'center',
                cursor: 'pointer',
              }}
            >
              <canvas
                ref={waveCanvasRef}
                style={{ width: trackWidthPx, height: 42, display: 'block', pointerEvents: 'none' }}
              />
            </div>

            {/* Track 2: Khmer Subtitle Blocks */}
            <div
              style={{
                height: 34,
                position: 'relative',
                borderBottom: '1px solid rgba(255,255,255,0.05)',
              }}
            >
              {segments.map((seg) => {
                const left = Math.max(0, (seg.start_ms / safeDurMs) * trackWidthPx);
                const width = Math.max(
                  18,
                  ((Math.max(seg.end_ms, seg.start_ms + 400) - seg.start_ms) / safeDurMs) * trackWidthPx - 2
                );
                const isActive = seg.id === activeSegmentId;
                return (
                  <div
                    key={`km-${seg.id}`}
                    className={`sd-khmer-clip${isActive ? ' active' : ''}`}
                    style={{ left, width }}
                    title={seg.translated_text || seg.source_text}
                    onClick={() => onSelectSegment(seg)}
                  >
                    {seg.translated_text || seg.source_text || `#${seg.id}`}
                  </div>
                );
              })}
            </div>

            {/* Track 3: Voices (Piseth Blue / Sreymom Purple) */}
            <div style={{ height: 32, position: 'relative' }}>
              {segments.map((seg) => {
                const left = Math.max(0, (seg.start_ms / safeDurMs) * trackWidthPx);
                const width = Math.max(
                  18,
                  ((Math.max(seg.end_ms, seg.start_ms + 400) - seg.start_ms) / safeDurMs) * trackWidthPx - 2
                );
                const isFemale = (seg.voice || '').toLowerCase().includes('sreymom');
                const isActive = seg.id === activeSegmentId;
                return (
                  <div
                    key={`vc-${seg.id}`}
                    className={`sd-voice-clip ${isFemale ? 'female' : 'male'}${isActive ? ' active' : ''}`}
                    style={{ left, width }}
                    title={`${isFemale ? 'Sreymom' : 'Piseth'} · ${formatTimecodeMs(seg.start_ms)}`}
                    onClick={() => onSelectSegment(seg)}
                  >
                    {isFemale ? 'Sreymom' : 'Piseth'}
                  </div>
                );
              })}
            </div>

            {/* Crisp Electric Lime Playhead */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: playheadPx,
                width: 1.5,
                background: '#9AF2C1',
                pointerEvents: 'none',
                zIndex: 12,
                boxShadow: '0 0 8px rgba(154, 242, 193, 0.55)',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: -5,
                  width: 11,
                  height: 10,
                  borderRadius: '2px 2px 4px 4px',
                  background: '#9AF2C1',
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
