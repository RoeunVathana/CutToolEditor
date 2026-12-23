import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Sparkles, X } from 'lucide-react';

interface GuidedTourOverlayProps {
  onClose: () => void;
}

const TOUR_STEPS = [
  {
    title: '1. Top Toolbar & Mode Switcher',
    body: 'Rename your project, switch between Design and Video modes, press Ctrl+K for the Command Palette, or open Gemini AI Tools.',
  },
  {
    title: '2. Center Canvas & Live Preview',
    body: 'Drag elements with center alignment snapping, double-click text to edit inline, or click Preview to inspect without handles.',
  },
  {
    title: '3. Layers & Pages Panel',
    body: 'Manage multiple pages, reorder stacking order, lock brand logos, hide/show layers, and duplicate or delete with confirmation.',
  },
  {
    title: '4. Properties & Object/Face Edit',
    body: 'Select any element to adjust typography, color filters, template fields, or open the non-destructive Object & Face Edit Studio.',
  },
  {
    title: '5. Video, Audio & Captions Timeline',
    body: 'Switch to Video mode to mix Voiceover & BGM volume, style captions, download SRT/VTT, and Undo/Redo every change safely.',
  },
  {
    title: '6. Immutable Export History',
    body: 'Export PNG, JPG, PDF, JSON, or versioned Export v1 / v2 snapshots. Previous exports remain immutable and recoverable.',
  },
];

export const GuidedTourOverlay: React.FC<GuidedTourOverlayProps> = ({ onClose }) => {
  const [step, setStep] = useState(0);
  const current = TOUR_STEPS[step];

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 52,
        right: 24,
        width: 340,
        background: 'var(--bg-panel)',
        border: '1px solid var(--accent)',
        borderRadius: 12,
        padding: 16,
        boxShadow: '0 20px 48px rgba(0,0,0,0.65)',
        zIndex: 75,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="badge" style={{ color: 'var(--accent)' }}>
          <Sparkles size={11} /> Guided Tour ({step + 1}/{TOUR_STEPS.length})
        </span>
        <button className="btn btn-ghost" style={{ padding: 4 }} onClick={onClose} aria-label="Close tour">
          <X size={14} />
        </button>
      </div>
      <div style={{ fontWeight: 700, fontSize: 14 }}>{current.title}</div>
      <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
        {current.body}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
        <button
          className="btn btn-ghost"
          style={{ fontSize: 11, padding: '4px 8px' }}
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
        >
          <ArrowLeft size={12} /> Back
        </button>
        {step < TOUR_STEPS.length - 1 ? (
          <button
            className="btn btn-primary"
            style={{ fontSize: 11, padding: '5px 10px' }}
            onClick={() => setStep((s) => s + 1)}
          >
            Next <ArrowRight size={12} />
          </button>
        ) : (
          <button
            className="btn btn-primary"
            style={{ fontSize: 11, padding: '5px 10px' }}
            onClick={onClose}
          >
            <Check size={12} /> Finish tour
          </button>
        )}
      </div>
    </div>
  );
};
