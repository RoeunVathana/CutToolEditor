import React, { useState } from 'react';
import { AlertTriangle, Check, Sparkles, X } from 'lucide-react';

export interface StudioDialogConfig {
  kind: 'confirm' | 'prompt';
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  defaultValue?: string;
  placeholder?: string;
  suggestions?: string[];
  onConfirm: (value?: string) => void;
}

interface StudioDialogModalProps {
  config: StudioDialogConfig;
  onClose: () => void;
}

export const StudioDialogModal: React.FC<StudioDialogModalProps> = ({ config, onClose }) => {
  const [inputValue, setInputValue] = useState(config.defaultValue ?? '');

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (config.kind === 'prompt') {
      config.onConfirm(inputValue.trim());
    } else {
      config.onConfirm();
    }
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 120 }}>
      <form
        className="modal-card modal-card-spring"
        style={{
          width: 444,
          maxWidth: '94vw',
          position: 'relative',
          borderColor: config.danger
            ? 'rgba(248, 113, 113, 0.42)'
            : 'rgba(154, 242, 193, 0.34)',
          boxShadow: config.danger
            ? 'inset 0 1px 0 rgba(255,255,255,0.1), 0 36px 90px rgba(0,0,0,0.84), 0 0 36px rgba(248,113,113,0.16)'
            : 'inset 0 1px 0 rgba(255,255,255,0.12), 0 36px 90px rgba(0,0,0,0.84), 0 0 36px rgba(154,242,193,0.12)',
        }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          }
        }}
      >
        {/* Top Glowing Accent Bar */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 2.5,
            background: config.danger
              ? 'linear-gradient(90deg, transparent, #F87171, #F4C56B, transparent)'
              : 'linear-gradient(90deg, transparent, #9AF2C1, #BCA6FF, transparent)',
          }}
        />
        <div
          style={{
            padding: '16px 18px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <div
              className="alert-icon-ring"
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                color: config.danger ? 'var(--danger)' : 'var(--accent)',
                background: config.danger
                  ? 'rgba(248, 113, 113, 0.16)'
                  : 'rgba(154, 242, 193, 0.14)',
                border: `1px solid ${config.danger ? 'rgba(248, 113, 113, 0.38)' : 'rgba(154, 242, 193, 0.36)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {config.danger ? (
                <AlertTriangle size={16} color="var(--danger)" />
              ) : (
                <Sparkles size={16} color="var(--accent)" />
              )}
            </div>
            <span className="display-title" style={{ fontWeight: 700, fontSize: 15.5 }}>
              {config.title}
            </span>
          </div>
          <button type="button" className="icon-btn" style={{ width: 28, height: 28 }} onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {config.message && (
            <div className="subtext-card" style={{ fontSize: 13 }}>
              {config.message}
            </div>
          )}

          {config.kind === 'prompt' && (
            <>
              <input
                autoFocus
                className="input"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={config.placeholder || 'Enter value…'}
                style={{ fontSize: 13.5, padding: '10px 12px' }}
              />
              {config.suggestions && config.suggestions.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {config.suggestions.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={inputValue === item ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                      style={{ borderRadius: 999, padding: '4px 10px', fontSize: 11 }}
                      onClick={() => setInputValue(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div
          style={{
            padding: '12px 18px',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
          }}
        >
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            {config.cancelLabel || 'Cancel'}
          </button>
          <button
            type="submit"
            className={config.danger ? 'btn btn-danger btn-sm' : 'btn btn-primary btn-sm'}
          >
            <Check size={13} />
            {config.confirmLabel || (config.kind === 'prompt' ? 'Save' : 'Confirm')}
          </button>
        </div>
      </form>
    </div>
  );
};
