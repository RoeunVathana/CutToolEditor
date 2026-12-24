import { describe, expect, it } from 'vitest';
import {
  buildVideoOpenSteps,
  computeActiveStepIndex,
  computeMultiFileProgress,
  createVideoLoadingState,
  formatMediaFileSize,
  formatTransferProgress,
  formatVideoDurationBadge,
  mapUploadProgressToStage,
} from './videoLoadingProcess';

describe('videoLoadingProcess', () => {
  it('formats file sizes cleanly across B, KB, MB, and GB', () => {
    expect(formatMediaFileSize(0)).toBe('');
    expect(formatMediaFileSize(512)).toBe('512 B');
    expect(formatMediaFileSize(24 * 1024)).toBe('24.0 KB');
    expect(formatMediaFileSize(25.6 * 1024 * 1024)).toBe('25.6 MB');
    expect(formatMediaFileSize(1.5 * 1024 * 1024 * 1024)).toBe('1.50 GB');
    expect(formatTransferProgress(12 * 1024 * 1024, 24 * 1024 * 1024)).toBe('12.0 MB / 24.0 MB');
  });

  it('formats duration badges and clamps upload/multi-file progress accurately', () => {
    expect(formatVideoDurationBadge(25.6)).toBe('00:25.6');
    expect(formatVideoDurationBadge(228)).toBe('03:48.0');
    expect(formatVideoDurationBadge(0)).toBe('');

    expect(mapUploadProgressToStage(0)).toBe(16);
    expect(mapUploadProgressToStage(50)).toBe(42);
    expect(mapUploadProgressToStage(100)).toBe(68);

    expect(computeMultiFileProgress(0, 2, 50)).toBe(25);
    expect(computeMultiFileProgress(1, 2, 50)).toBe(75);
    expect(computeMultiFileProgress(1, 2, 100)).toBe(100);
  });

  it('builds stage checklists and default video loading popup states', () => {
    const steps = buildVideoOpenSteps('import-media');
    expect(steps).toEqual(['Validating File', 'Saving Media', 'Decoding Frames', 'Adding to Timeline']);
    expect(computeActiveStepIndex(10, steps.length)).toBe(0);
    expect(computeActiveStepIndex(55, steps.length)).toBe(2);
    expect(computeActiveStepIndex(100, steps.length)).toBe(3);

    const popup = createVideoLoadingState('open-studio', {
      title: 'Opening "Comfirm"',
      progress: 40,
    });
    expect(popup.open).toBe(true);
    expect(popup.badge).toBe('VIDEO STUDIO');
    expect(popup.cancellable).toBe(false);
    expect(popup.activeStepIndex).toBe(1);
  });
});
