import React, { useMemo, useState } from 'react';
import { ArrowRight, FilePlus2, Film, Layers, Music, Sparkles, X } from 'lucide-react';
import type { TemplateItem } from '../../types/studio';
import { TEMPLATE_GALLERY } from '../../data/presets';

type GoalId = 'social' | 'product' | 'video' | 'audio' | 'presentation' | 'template';

interface OnboardingWizardProps {
  onSkip: () => void;
  onStartBlank: (projectName: string, mode: 'design' | 'video') => void;
  onUseTemplate: (template: TemplateItem, customName?: string) => void;
}

const GOALS: { id: GoalId; label: string; desc: string; icon: React.ReactNode; tint: string }[] = [
  {
    id: 'social',
    label: 'Social media',
    desc: 'Posts, stories & promos',
    icon: <Sparkles size={16} color="#9AF2C1" />,
    tint: 'rgba(154, 242, 193, 0.14)',
  },
  {
    id: 'product',
    label: 'Product ads',
    desc: 'Product cards & banners',
    icon: <Layers size={16} color="#BCA6FF" />,
    tint: 'rgba(188, 166, 255, 0.15)',
  },
  {
    id: 'video',
    label: 'Short video',
    desc: 'Reels with timeline',
    icon: <Film size={16} color="#60A5FA" />,
    tint: 'rgba(96, 165, 250, 0.15)',
  },
  {
    id: 'audio',
    label: 'Audio & captions',
    desc: 'Voiceover & music mix',
    icon: <Music size={16} color="#F4C56B" />,
    tint: 'rgba(244, 197, 107, 0.15)',
  },
  {
    id: 'template',
    label: 'Template',
    desc: 'Reusable brand layouts',
    icon: <FilePlus2 size={16} color="#8DE9B8" />,
    tint: 'rgba(141, 233, 184, 0.15)',
  },
];

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  onSkip,
  onStartBlank,
  onUseTemplate,
}) => {
  const [goal, setGoal] = useState<GoalId>('product');
  const [projectName, setProjectName] = useState('My First Studio Project');

  const recommended = useMemo(() => {
    if (goal === 'video' || goal === 'audio') {
      return TEMPLATE_GALLERY.filter((t) => t.mode === 'video');
    }
    if (goal === 'social') {
      return TEMPLATE_GALLERY.filter(
        (t) => t.category === 'Social Post' || t.category === 'Ad Banner'
      );
    }
    return TEMPLATE_GALLERY.slice(0, 3);
  }, [goal]);

  return (
    <div className="modal-backdrop">
      <div className="modal-card" style={{ width: 820, maxWidth: '96vw' }}>
        {/* Branded Hero Header */}
        <div
          style={{
            padding: '22px 24px 18px',
            borderBottom: '1px solid var(--border)',
            background:
              'radial-gradient(circle at 12% 0%, rgba(154, 242, 193, 0.14), transparent 48%), radial-gradient(circle at 88% 0%, rgba(188, 166, 255, 0.14), transparent 45%)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 11,
                background: 'linear-gradient(135deg, #9AF2C1 0%, #BCA6FF 100%)',
                color: '#090B0F',
                fontWeight: 900,
                fontSize: 19,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 8px 20px rgba(154, 242, 193, 0.25)',
                flexShrink: 0,
              }}
            >
              C
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontWeight: 800, fontSize: 19, letterSpacing: '-0.02em' }}>
                  Create anything. Edit everything.
                </span>
                <span
                  className="badge"
                  style={{
                    background: 'rgba(154, 242, 193, 0.14)',
                    color: 'var(--accent)',
                    borderColor: 'rgba(154, 242, 193, 0.3)',
                  }}
                >
                  CutTool Studio
                </span>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                Design graphics, edit videos, mix audio &amp; captions, and export reusable templates.
              </div>
            </div>
          </div>

          <button className="btn btn-ghost" onClick={onSkip} aria-label="Skip onboarding">
            Skip <X size={15} />
          </button>
        </div>

        <div style={{ padding: '20px 24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Step 1: Goal Selector */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: 10 }}>
              1. What are you creating today?
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 10 }}>
              {GOALS.map((g) => {
                const active = goal === g.id;
                return (
                  <button
                    key={g.id}
                    onClick={() => setGoal(g.id)}
                    style={{
                      textAlign: 'left',
                      padding: 12,
                      borderRadius: 11,
                      background: active ? 'rgba(154, 242, 193, 0.1)' : 'var(--bg-surface)',
                      border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                      boxShadow: active ? '0 0 0 1px rgba(154, 242, 193, 0.25), 0 8px 20px rgba(0,0,0,0.35)' : 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 8,
                        background: g.tint,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {g.icon}
                    </div>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 12.5, color: active ? '#FFFFFF' : 'var(--text-primary)' }}>
                        {g.label}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        {g.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Project Name */}
          <div>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: 8 }}>
              2. Project name
            </label>
            <input
              className="input"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="My First Studio Project"
              style={{ fontSize: 13.5, padding: '10px 12px' }}
            />
          </div>

          {/* Step 3: Visual Recommended Templates */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: 10 }}>
              3. Start from a template (or blank below)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
              {recommended.map((tpl) => {
                const img = tpl.pages[0]?.layers.find((l) => l.type === 'image')?.src;
                return (
                  <button
                    key={tpl.id}
                    className="studio-card"
                    onClick={() => onUseTemplate(tpl, projectName)}
                    style={{
                      textAlign: 'left',
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                      background: 'var(--bg-surface)',
                    }}
                  >
                    <div
                      style={{
                        height: 104,
                        width: '100%',
                        background: tpl.pages[0]?.background || '#1E2530',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 10,
                        position: 'relative',
                      }}
                    >
                      {img && (
                        <img
                          src={img}
                          alt={tpl.name}
                          style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                        />
                      )}
                      <span
                        className="badge"
                        style={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          background: 'rgba(9, 11, 15, 0.78)',
                          color: '#F4F6F8',
                        }}
                      >
                        {tpl.category}
                      </span>
                    </div>
                    <div style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {tpl.name}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {tpl.formatLabel}
                        </div>
                      </div>
                      <ArrowRight size={14} color="var(--accent)" style={{ flexShrink: 0 }} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div
          style={{
            padding: '14px 24px',
            borderTop: '1px solid var(--border)',
            background: 'rgba(9, 11, 15, 0.5)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <button className="btn btn-ghost" onClick={onSkip}>
            Skip to dashboard
          </button>
          <button
            className="btn btn-primary"
            style={{ padding: '9px 18px' }}
            onClick={() =>
              onStartBlank(projectName, goal === 'video' || goal === 'audio' ? 'video' : 'design')
            }
          >
            Start blank {goal === 'video' || goal === 'audio' ? 'video' : 'design'}
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};
