export type AlertVariant = 'success' | 'warning' | 'error' | 'ai' | 'info';

export interface AlertTheme {
  variant: AlertVariant;
  label: string;
  accent: string;
  glow: string;
  border: string;
  bgTint: string;
}

export const ALERT_THEMES: Record<AlertVariant, AlertTheme> = {
  success: {
    variant: 'success',
    label: 'Success',
    accent: '#9AF2C1',
    glow: 'rgba(154, 242, 193, 0.24)',
    border: 'rgba(154, 242, 193, 0.44)',
    bgTint: 'rgba(154, 242, 193, 0.12)',
  },
  warning: {
    variant: 'warning',
    label: 'Notice',
    accent: '#F4C56B',
    glow: 'rgba(244, 197, 107, 0.24)',
    border: 'rgba(244, 197, 107, 0.46)',
    bgTint: 'rgba(244, 197, 107, 0.12)',
  },
  error: {
    variant: 'error',
    label: 'Alert',
    accent: '#F87171',
    glow: 'rgba(248, 113, 113, 0.26)',
    border: 'rgba(248, 113, 113, 0.5)',
    bgTint: 'rgba(248, 113, 113, 0.14)',
  },
  ai: {
    variant: 'ai',
    label: 'AI Studio',
    accent: '#BCA6FF',
    glow: 'rgba(188, 166, 255, 0.28)',
    border: 'rgba(188, 166, 255, 0.48)',
    bgTint: 'rgba(188, 166, 255, 0.14)',
  },
  info: {
    variant: 'info',
    label: 'Studio',
    accent: '#5EEAD4',
    glow: 'rgba(94, 234, 212, 0.22)',
    border: 'rgba(94, 234, 212, 0.42)',
    bgTint: 'rgba(94, 234, 212, 0.12)',
  },
};

export function inferAlertVariant(message: string): AlertVariant {
  const lower = message.toLowerCase();
  if (
    /\b(fail|failed|error|invalid|unable|permanently|deleted|removed)\b/.test(lower)
  ) {
    return 'error';
  }
  if (
    /\b(cannot|requires|offline|missing|move playhead|select a clip|place playhead|trash|please pick|choose an)\b/.test(
      lower
    )
  ) {
    return 'warning';
  }
  if (/\b(ai|neural|cutout|gemini|caption|generated|magic)\b/.test(lower)) {
    return 'ai';
  }
  if (
    /\b(saved|exported|published|restored|copied|duplicated|added|applied|split|trimmed|razor|freeze|downloaded|synced|created|inserted|updated)\b/.test(
      lower
    )
  ) {
    return 'success';
  }
  return 'info';
}
