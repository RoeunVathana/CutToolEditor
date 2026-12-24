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
        className="modal-card"
        style={{ width: 440, maxWidth: '94vw' }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          }
        }}
      >
        <div
          style={{
            padding: '15px 18px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: 9,
                background: config.danger
                  ? 'rgba(248, 113, 113, 0.16)'
                  : 'rgba(154, 242, 193, 0.14)',
                border: `1px solid ${config.danger ? 'rgba(248, 113, 113, 0.35)' : 'rgba(154, 242, 193, 0.32)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {config.danger ? (
                <AlertTriangle size={15} color="var(--danger)" />
              ) : (
                <Sparkles size={15} color="var(--accent)" />
              )}
            </div>
            <span className="display-title" style={{ fontWeight: 700, fontSize: 15 }}>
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
