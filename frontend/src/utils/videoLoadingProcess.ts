export type VideoLoadingKind =
  | 'open-studio'
  | 'import-media'
  | 'open-clip'
  | 'relink-video'
  | 'buffer-playback';

export interface VideoLoadingState {
  open: boolean;
  exiting?: boolean;
  kind: VideoLoadingKind;
  title: string;
  subtitle: string;
  badge: string;
  fileName?: string;
  fileSizeLabel?: string;
  transferLabel?: string;
  durationLabel?: string;
  resolutionLabel?: string;
  thumbnailSrc?: string;
  progress: number;
  fileIndex?: number;
  fileCount?: number;
  steps: string[];
  activeStepIndex: number;
  cancellable?: boolean;
}

export function formatMediaFileSize(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export function formatVideoDurationBadge(sec?: number): string {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) return '';
  const mins = String(Math.floor(sec / 60)).padStart(2, '0');
  const rem = (sec % 60).toFixed(1).padStart(4, '0');
  return `${mins}:${rem}`;
}

export function formatTransferProgress(loadedBytes: number, totalBytes: number): string {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) return '';
  const clampedLoaded = Math.max(0, Math.min(totalBytes, loadedBytes));
  return `${formatMediaFileSize(clampedLoaded)} / ${formatMediaFileSize(totalBytes)}`;
}

export function clampLoadingProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Maps a single file's upload percentage (0..100) cleanly into the upload stage window (16..68%).
 */
export function mapUploadProgressToStage(uploadPercent: number): number {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(uploadPercent) ? uploadPercent : 0));
  return Math.round(16 + (clamped / 100) * 52);
}

/**
 * Maps an individual file's local progress (0..100) smoothly into total multi-file progress (0..100).
 */
export function computeMultiFileProgress(
  fileIndex: number,
  fileCount: number,
  fileStageProgress: number
): number {
  const safeCount = Math.max(1, Math.floor(fileCount));
  const safeIndex = Math.max(0, Math.min(safeCount - 1, Math.floor(fileIndex)));
  const localClamped = Math.max(0, Math.min(100, Number.isFinite(fileStageProgress) ? fileStageProgress : 0));
  return clampLoadingProgress(((safeIndex + localClamped / 100) / safeCount) * 100);
}

export function buildVideoOpenSteps(kind: VideoLoadingKind): string[] {
  switch (kind) {
    case 'import-media':
      return ['Validating File', 'Saving Media', 'Decoding Frames', 'Adding to Timeline'];
    case 'relink-video':
      return ['Reading File', 'Saving Permanently', 'Restoring Clips'];
    case 'open-clip':
      return ['Opening Video', 'Decoding Frame', 'Syncing Audio'];
    case 'buffer-playback':
      return ['Buffering Stream', 'Syncing Audio'];
    case 'open-studio':
    default:
      return ['Opening Video', 'Buffering Stream', 'Syncing Tracks', 'Ready to Edit'];
  }
}

export function getVideoLoadingBadge(kind: VideoLoadingKind): string {
  switch (kind) {
    case 'import-media':
      return 'IMPORTING VIDEO';
    case 'relink-video':
      return 'PERMANENT SAVE';
    case 'open-clip':
      return 'LOADING CLIP';
    case 'buffer-playback':
      return 'VIDEO STREAM';
    case 'open-studio':
    default:
      return 'VIDEO STUDIO';
  }
}

export function computeActiveStepIndex(progress: number, stepCount: number): number {
  if (stepCount <= 1) return 0;
  const clamped = clampLoadingProgress(progress);
  if (clamped >= 100) return stepCount - 1;
  return Math.min(stepCount - 1, Math.floor((clamped / 100) * stepCount));
}

export function createVideoLoadingState(
  kind: VideoLoadingKind,
  overrides: Partial<VideoLoadingState> = {}
): VideoLoadingState {
  const steps = overrides.steps ?? buildVideoOpenSteps(kind);
  const progress = clampLoadingProgress(overrides.progress ?? 12);
  return {
    open: true,
    exiting: false,
    kind,
    title: overrides.title ?? 'Opening Video…',
    subtitle: overrides.subtitle ?? 'Preparing cinema monitor, frames & audio sync…',
    badge: overrides.badge ?? getVideoLoadingBadge(kind),
    progress,
    steps,
    activeStepIndex: overrides.activeStepIndex ?? computeActiveStepIndex(progress, steps.length),
    cancellable: overrides.cancellable ?? (kind === 'import-media' || kind === 'relink-video'),
    ...overrides,
  };
}
