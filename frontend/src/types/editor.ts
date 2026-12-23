export type CaptionPosition = 'top' | 'center' | 'bottom';

export interface EditorState {
  // Audio controls
  voiceoverVolume: number; // 0 - 100
  backgroundMusicVolume: number; // 0 - 100
  voiceoverMuted: boolean;
  backgroundMusicMuted: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  audioTrimStart: number;
  audioTrimEnd: number;

  // Caption controls
  captionsEnabled: boolean;
  captionText: string;
  captionColor: string;
  captionPosition: CaptionPosition;
  captionFontSize: number;
  captionFontFamily: string;
  captionBackground: string;
}

export interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

export type ExportStatus = 'completed' | 'failed';

export interface ExportSnapshot {
  id: string;
  version: number;
  createdAt: string;
  editorState: EditorState;
  fileName: string;
  status: ExportStatus;
}

export const DEFAULT_SCHOOL_PROMO_EDITOR_STATE: EditorState = {
  voiceoverVolume: 100,
  backgroundMusicVolume: 40,
  voiceoverMuted: false,
  backgroundMusicMuted: false,
  fadeInSec: 0.5,
  fadeOutSec: 1.0,
  audioTrimStart: 0,
  audioTrimEnd: 20,
  captionsEnabled: true,
  captionText: 'Welcome to Oakridge Academy — Fall Admissions Open!',
  captionColor: '#ffffff',
  captionPosition: 'bottom',
  captionFontSize: 22,
  captionFontFamily: 'Inter, system-ui, sans-serif',
  captionBackground: 'rgba(0, 0, 0, 0.72)',
};
