import React, { useState } from 'react';
import { Copy, Plus, Sparkles, X } from 'lucide-react';
import { apiPost } from '../../services/apiClient';

interface AIToolsModalProps {
  projectName: string;
  onClose: () => void;
  onInsertTextLayer: (text: string) => void;
}

const AI_PRESETS = [
  { id: 'captions', label: 'Generate caption ideas', prompt: 'Generate three short social media captions for' },
  { id: 'rewrite', label: 'Rewrite text', prompt: 'Rewrite this product headline to sound punchier and more modern for' },
  { id: 'desc', label: 'Generate product description', prompt: 'Write a concise 2-sentence e-commerce product description for' },
  { id: 'script', label: 'Generate video script', prompt: 'Write a 20-second promotional video script with 3 scenes for' },
  { id: 'palette', label: 'Suggest color palette', prompt: 'Suggest 4 hex colors (background, primary, accent, text) for' },
  { id: 'fonts', label: 'Suggest font pairing', prompt: 'Recommend a heading + body font pairing with rationale for' },
  { id: 'headline', label: 'Generate social media headline', prompt: 'Write 3 bold ad headlines (max 6 words each) for' },
  { id: 'timing', label: 'Create caption timing suggestions', prompt: 'Create timestamped 0s-20s caption cues for' },
  { id: 'bg', label: 'Remove background guidance', prompt: 'Suggest a clean studio background replacement concept for' },
  { id: 'variations', label: 'Generate design variations', prompt: 'Suggest 3 layout/copy variations for a campaign featuring' },
];

export const AIToolsModal: React.FC<AIToolsModalProps> = ({
  projectName,
  onClose,
  onInsertTextLayer,
}) => {
  const [selectedId, setSelectedId] = useState(AI_PRESETS[0].id);
  const [customPrompt, setCustomPrompt] = useState(
    `${AI_PRESETS[0].prompt} "${projectName}".`
  );
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSelectPreset = (preset: (typeof AI_PRESETS)[number]) => {
    setSelectedId(preset.id);
    setCustomPrompt(`${preset.prompt} "${projectName}".`);
  };

  const handleRun = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiPost<{ text?: string }>('/api/ai/generate', { prompt: customPrompt });
      setResult(data.text || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach backend AI endpoint.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ width: 780, maxWidth: '95vw' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15 }}>
            <Sparkles size={17} color="var(--accent)" />
            Gemini AI Tools
          </div>
          <button className="btn btn-ghost" style={{ padding: 6 }} onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', overflow: 'hidden', flex: 1 }}>
          <div
            style={{
              borderRight: '1px solid var(--border)',
              padding: 10,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            {AI_PRESETS.map((preset) => (
              <button
                key={preset.id}
                onClick={() => handleSelectPreset(preset)}
                style={{
                  textAlign: 'left',
                  padding: '8px 10px',
                  borderRadius: 7,
                  fontSize: 12,
                  fontWeight: selectedId === preset.id ? 600 : 500,
                  background: selectedId === preset.id ? 'var(--accent-soft)' : 'transparent',
                  color: selectedId === preset.id ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
            <div>
              <label style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                Prompt (sent securely to backend /api/ai/generate)
              </label>
              <textarea
                className="input"
                rows={3}
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" onClick={handleRun} disabled={loading}>
                <Sparkles size={14} />
                {loading ? 'Generating...' : 'Run Gemini AI'}
              </button>
            </div>

            {error && (
              <div style={{ color: 'var(--danger)', fontSize: 12 }}>{error}</div>
            )}

            {result && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 8,
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ whiteSpace: 'pre-wrap', fontSize: 12, color: 'var(--text-primary)' }}>
                  {result}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn btn-secondary"
                    style={{ fontSize: 11, padding: '5px 8px' }}
                    onClick={() => navigator.clipboard?.writeText(result)}
                  >
                    <Copy size={12} /> Copy
                  </button>
                  <button
                    className="btn btn-primary"
                    style={{ fontSize: 11, padding: '5px 8px' }}
                    onClick={() => {
                      onInsertTextLayer(result.slice(0, 140));
                      onClose();
                    }}
                  >
                    <Plus size={12} /> Add to canvas as text
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
